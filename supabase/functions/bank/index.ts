// MyLife bank link: Enable Banking (restricted production app) → Nordea DK, read-only.
//   POST { action: "setup", app_id? } + x-cron-secret → creates the RSA key + self-signed certificate on first call
//                                                       (private key stays in private.app_config) and returns the
//                                                       certificate to upload in the Enable Banking control panel
//   POST { action: "connect" }    + user JWT → bank authorization URL (MitID happens there)
//   GET  /bank/callback?code&state           → stores the session + accounts, first sync, redirects to the app
//   POST { action: "sync" }       + user JWT → refresh now (user present, at most every 10 minutes)
//   POST { action: "disconnect" } + user JWT → ends the bank session, keeps the history
//   POST { action: "cron" }       + x-cron-secret → background sync of every active connection (pg_cron, 4×/day)
//   POST { action: "check" }      + x-cron-secret → signs a request to Enable Banking and reports the application
//                                                   and the Nordea DK entry (a health check, no user data)
import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'
import * as x509 from 'npm:@peculiar/x509@1.14.3'
import {
  apiJwt,
  consentValidUntil,
  derToPem,
  mapAccount,
  mapTransactions,
  pickBalance,
  signState,
  verifyState,
  type EbAccount,
  type EbBalance,
  type EbTransaction,
} from './lib.ts'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SECRET_KEY')!
const EB_API = 'https://api.enablebanking.com'
const APP_URL = 'https://mylife-nine-lake.vercel.app'
const CALLBACK_URL = `${SUPABASE_URL}/functions/v1/bank/callback`
const ASPSP = { name: 'Nordea', country: 'DK' }
const FIRST_SYNC_DAYS = 90
const OVERLAP_DAYS = 5
const USER_SYNC_MIN_INTERVAL_MS = 10 * 60 * 1000
const MAX_PAGES = 30

const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
const redirect = (query: string) =>
  new Response(null, { status: 302, headers: { Location: `${APP_URL}/banco-conectado.html?${query}` } })

interface Config {
  eb_app_id?: string
  eb_private_key?: string
  eb_certificate?: string
  bank_state_secret: string
  cron_secret: string
}

async function config(): Promise<Config> {
  const { data, error } = await admin.rpc('bank_server_config')
  if (error) throw error
  const cfg = data as Partial<Config>
  if (!cfg.bank_state_secret || !cfg.cron_secret) throw new Error('bank config incomplete')
  return cfg as Config
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

async function userFrom(req: Request): Promise<string | null> {
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return null
  const { data, error } = await admin.auth.getUser(token)
  return error || !data.user ? null : data.user.id
}

// ───────────── Enable Banking API ─────────────
class EbError extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(`Enable Banking ${status} ${code}`)
  }
}

interface Psu {
  ip?: string
  userAgent?: string
}

async function eb<T>(cfg: Config, path: string, init: { method?: string; body?: unknown; psu?: Psu | null } = {}): Promise<T> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${await apiJwt(cfg.eb_app_id!, cfg.eb_private_key!)}`,
    Accept: 'application/json',
  }
  if (init.body !== undefined) headers['Content-Type'] = 'application/json'
  // With PSU headers the bank treats the request as user-present (not counted in the ~4/day background limit).
  if (init.psu?.ip) headers['Psu-Ip-Address'] = init.psu.ip
  if (init.psu?.userAgent) headers['Psu-User-Agent'] = init.psu.userAgent
  const res = await fetch(`${EB_API}${path}`, {
    method: init.method ?? 'GET',
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new EbError(res.status, String((body as { error?: string }).error ?? res.statusText).slice(0, 80))
  }
  return (res.status === 204 ? undefined : await res.json()) as T
}

const psuOf = (req: Request): Psu => ({
  ip: req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || undefined,
  userAgent: req.headers.get('user-agent')?.slice(0, 300) || undefined,
})

const configured = (cfg: Config) => Boolean(cfg.eb_app_id && cfg.eb_private_key)

// ───────────── setup ─────────────
async function setup(cfg: Config, appId: unknown): Promise<Response> {
  if (appId !== undefined) {
    if (typeof appId !== 'string' || !/^[0-9a-f-]{36}$/i.test(appId)) return json({ error: 'invalid_app_id' }, 400)
    const { error } = await admin.rpc('bank_server_set', { p_key: 'eb_app_id', p_value: appId, p_overwrite: true })
    if (error) throw error
  }
  if (!cfg.eb_private_key || !cfg.eb_certificate) {
    x509.cryptoProvider.set(crypto)
    const alg = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256', publicExponent: new Uint8Array([1, 0, 1]), modulusLength: 4096 }
    const keys = (await crypto.subtle.generateKey(alg, true, ['sign', 'verify'])) as CryptoKeyPair
    const now = new Date()
    const cert = await x509.X509CertificateGenerator.createSelfSigned({
      serialNumber: Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join(''),
      name: 'CN=MyLife personal finance',
      notBefore: now,
      notAfter: new Date(now.getTime() + 10 * 365 * 86400 * 1000),
      signingAlgorithm: alg,
      keys,
      // strict X.509 parsers reject an empty extensions block, so state the usual end-entity extensions
      extensions: [
        new x509.BasicConstraintsExtension(false, undefined, true),
        new x509.KeyUsagesExtension(x509.KeyUsageFlags.digitalSignature, true),
        await x509.SubjectKeyIdentifierExtension.create(keys.publicKey),
      ],
    })
    const privatePem = derToPem(await crypto.subtle.exportKey('pkcs8', keys.privateKey), 'PRIVATE KEY')
    // first writer wins for both, so a concurrent setup can never pair one run's key with another's certificate
    const { error: keyError } = await admin.rpc('bank_server_set', { p_key: 'eb_private_key', p_value: privatePem })
    if (keyError) throw keyError
    const stored = await config()
    if (stored.eb_private_key === privatePem) {
      const { error: certError } = await admin.rpc('bank_server_set', { p_key: 'eb_certificate', p_value: cert.toString('pem') })
      if (certError) throw certError
    }
  }
  const final = await config()
  return json({ certificate: final.eb_certificate ?? null, app_id_configured: Boolean(final.eb_app_id), redirect_url: CALLBACK_URL })
}

// ───────────── connect / callback ─────────────
interface AspspInfo {
  name: string
  country: string
  maximum_consent_validity?: number
}

async function connect(cfg: Config, userId: string): Promise<Response> {
  if (!configured(cfg)) return json({ error: 'bank_not_configured' }, 503)
  const { aspsps } = await eb<{ aspsps: AspspInfo[] }>(cfg, `/aspsps?country=${ASPSP.country}`)
  const bank = aspsps.find((a) => a.name === ASPSP.name)
  if (!bank) return json({ error: 'bank_not_available' }, 502)
  const { url } = await eb<{ url: string }>(cfg, '/auth', {
    method: 'POST',
    body: {
      access: { valid_until: consentValidUntil(bank.maximum_consent_validity, new Date()).toISOString() },
      aspsp: ASPSP,
      state: await signState(userId, cfg.bank_state_secret),
      redirect_url: CALLBACK_URL,
      psu_type: 'personal',
    },
  })
  return json({ url })
}

interface SessionResponse {
  session_id: string
  accounts: EbAccount[]
  access?: { valid_until?: string }
  aspsp?: { name: string; country: string }
}

async function callback(req: Request, cfg: Config): Promise<Response> {
  const params = new URL(req.url).searchParams
  const userId = await verifyState(params.get('state') ?? '', cfg.bank_state_secret)
  if (!userId) return redirect('error=state')
  if (params.get('error') || !params.get('code')) return redirect('error=denied')
  if (!configured(cfg)) return redirect('error=server')
  try {
    const session = await eb<SessionResponse>(cfg, '/sessions', { method: 'POST', body: { code: params.get('code') } })
    const { error } = await admin.rpc('bank_save_session', {
      p_user: userId,
      p_aspsp_name: session.aspsp?.name ?? ASPSP.name,
      p_aspsp_country: session.aspsp?.country ?? ASPSP.country,
      p_session_id: session.session_id,
      p_valid_until: session.access?.valid_until ?? null,
      p_accounts: (session.accounts ?? []).map(mapAccount),
    })
    if (error) throw error
    // the user is right there in the browser, so the first (90-day) fetch counts as user-present
    await syncUser(cfg, userId, psuOf(req)).catch((err) => console.error('first sync failed', err))
    return redirect('ok=1')
  } catch (err) {
    console.error('callback failed', err)
    return redirect('error=server')
  }
}

// ───────────── sync ─────────────
interface Target {
  connection_id: string
  user_id: string
  session_id: string
  last_synced_at: string | null
  accounts: Array<{ id: string; api_uid: string }>
}

interface SyncResult {
  accounts: number
  written: number
  removed_pending: number
}

async function syncTarget(cfg: Config, t: Target, psu: Psu | null): Promise<SyncResult> {
  const from = new Date(t.last_synced_at ? Date.parse(t.last_synced_at) - OVERLAP_DAYS * 86400e3 : Date.now() - FIRST_SYNC_DAYS * 86400e3)
  const dateFrom = from.toISOString().slice(0, 10)
  const result: SyncResult = { accounts: 0, written: 0, removed_pending: 0 }
  try {
    for (const account of t.accounts) {
      const uid = encodeURIComponent(account.api_uid)
      const { balances } = await eb<{ balances: EbBalance[] }>(cfg, `/accounts/${uid}/balances`, { psu })
      const balance = pickBalance(balances ?? [])
      if (balance) {
        await admin
          .from('bank_accounts')
          .update({ balance: balance.amount, currency: balance.currency, balance_at: new Date().toISOString() })
          .eq('id', account.id)
      }

      const all: EbTransaction[] = []
      let continuation: string | null = null
      for (let page = 0; page < MAX_PAGES; page++) {
        const query = new URLSearchParams({ date_from: dateFrom })
        if (continuation) query.set('continuation_key', continuation)
        const res: { transactions?: EbTransaction[]; continuation_key?: string | null } = await eb(
          cfg,
          `/accounts/${uid}/transactions?${query}`,
          { psu },
        )
        all.push(...(res.transactions ?? []))
        continuation = res.continuation_key ?? null
        if (!continuation) break
      }
      const { data, error } = await admin.rpc('bank_store_transactions', {
        p_account: account.id,
        p_date_from: dateFrom,
        p_rows: mapTransactions(all),
      })
      if (error) throw error
      const stored = data as { written: number; removed_pending: number }
      result.accounts++
      result.written += stored.written
      result.removed_pending += stored.removed_pending
    }
    await admin
      .from('bank_connections')
      .update({ last_synced_at: new Date().toISOString(), last_error: null })
      .eq('id', t.connection_id)
    return result
  } catch (err) {
    const code = err instanceof EbError ? err.code : 'internal_error'
    // an invalid or revoked session will not come back on its own: the user has to renew with MitID
    const expired = err instanceof EbError && (err.status === 401 || err.status === 403)
    await admin
      .from('bank_connections')
      .update({ last_error: code, ...(expired ? { status: 'expired' } : {}) })
      .eq('id', t.connection_id)
    throw err
  }
}

async function targets(userId: string | null): Promise<Target[]> {
  const { data, error } = await admin.rpc('bank_sync_targets', { p_user: userId })
  if (error) throw error
  return (data ?? []) as Target[]
}

async function syncUser(cfg: Config, userId: string, psu: Psu): Promise<SyncResult[]> {
  const results: SyncResult[] = []
  for (const t of await targets(userId)) results.push(await syncTarget(cfg, t, psu))
  return results
}

async function userSync(req: Request, cfg: Config, userId: string): Promise<Response> {
  if (!configured(cfg)) return json({ error: 'bank_not_configured' }, 503)
  const list = await targets(userId)
  if (list.length === 0) return json({ error: 'not_connected' }, 409)
  const recent = list.every((t) => t.last_synced_at && Date.now() - Date.parse(t.last_synced_at) < USER_SYNC_MIN_INTERVAL_MS)
  if (recent) return json({ skipped: true })
  try {
    const results = await Promise.all(list.map((t) => syncTarget(cfg, t, psuOf(req))))
    return json({ ok: true, results })
  } catch (err) {
    if (err instanceof EbError) return json({ error: err.status === 429 ? 'rate_limited' : 'bank_error', code: err.code }, 502)
    throw err
  }
}

async function cronSync(cfg: Config): Promise<Response> {
  if (!configured(cfg)) return json({ skipped: 'not_configured' })
  const summary = { connections: 0, ok: 0, failed: 0, errors: [] as string[] }
  for (const t of await targets(null)) {
    summary.connections++
    try {
      await syncTarget(cfg, t, null)
      summary.ok++
    } catch (err) {
      summary.failed++
      summary.errors.push(err instanceof EbError ? `${err.status} ${err.code}` : 'internal_error')
    }
  }
  return json(summary)
}

// Proves the key, certificate and application id fit together before a user tries to connect.
async function check(cfg: Config): Promise<Response> {
  if (!configured(cfg)) return json({ ok: false, error: 'bank_not_configured' })
  try {
    const app = await eb<Record<string, unknown>>(cfg, '/application')
    const { aspsps } = await eb<{ aspsps: AspspInfo[] }>(cfg, `/aspsps?country=${ASPSP.country}`)
    const bank = aspsps.find((a) => a.name === ASPSP.name)
    return json({
      ok: true,
      application: { name: app.name, active: app.active, environment: app.environment, countries: app.countries },
      aspsp: bank ? { name: bank.name, country: bank.country, maximum_consent_days: (bank.maximum_consent_validity ?? 0) / 86400 } : null,
    })
  } catch (err) {
    if (err instanceof EbError) return json({ ok: false, status: err.status, error: err.code })
    throw err
  }
}

async function disconnect(cfg: Config, userId: string): Promise<Response> {
  const { data, error } = await admin.rpc('bank_session_for_user', { p_user: userId })
  if (error) throw error
  for (const s of (data ?? []) as Array<{ connection_id: string; session_id: string }>) {
    if (configured(cfg)) {
      await eb(cfg, `/sessions/${encodeURIComponent(s.session_id)}`, { method: 'DELETE' }).catch((err) =>
        console.error('session delete failed', err),
      )
    }
    const { error: revokeError } = await admin.rpc('bank_revoke', { p_connection: s.connection_id })
    if (revokeError) throw revokeError
  }
  return json({ ok: true })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  try {
    const cfg = await config()
    if (req.method === 'GET' && new URL(req.url).pathname.endsWith('/callback')) return await callback(req, cfg)
    if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

    const body = (await req.json().catch(() => ({}))) as { action?: string; app_id?: unknown }
    if (body.action === 'setup' || body.action === 'cron' || body.action === 'check') {
      if (!safeEqual(req.headers.get('x-cron-secret') ?? '', cfg.cron_secret)) return json({ error: 'unauthorized' }, 401)
      if (body.action === 'setup') return await setup(cfg, body.app_id)
      return body.action === 'check' ? await check(cfg) : await cronSync(cfg)
    }

    const userId = await userFrom(req)
    if (!userId) return json({ error: 'unauthorized' }, 401)
    if (body.action === 'connect') return await connect(cfg, userId)
    if (body.action === 'sync') return await userSync(req, cfg, userId)
    if (body.action === 'disconnect') return await disconnect(cfg, userId)
    return json({ error: 'unknown_action' }, 400)
  } catch (err) {
    console.error(err)
    return json({ error: 'internal_error' }, 500)
  }
})
