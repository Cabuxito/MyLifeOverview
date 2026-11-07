// MyLife web push sender.
//   POST { action: "public-key" }               → VAPID public key for PushManager.subscribe (no auth)
//   POST { action: "test" }  + user JWT          → test notification to the caller's own devices
//   POST { action: "cron" }  + x-cron-secret     → send every due reminder and every full hero chest
//                                                  (called by pg_cron each minute)
//   POST ?sink=1                                 → 201, used as a fake push endpoint by the self-test
// The VAPID key pair is generated here on first use and stored in private.app_config; it never leaves the server.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SECRET_KEY')!
const SUBJECT = 'https://mylife-nine-lake.vercel.app'

const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

// Only real push services (plus our own sink for the self-test) — a stored endpoint can't make us call anything else.
const PUSH_HOSTS = [/(^|\.)push\.apple\.com$/, /^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/]
const OWN_HOST = new URL(SUPABASE_URL).host

interface ServerConfig {
  vapid_public_key: string
  vapid_private_key: string
  cron_secret: string
}

interface Subscription {
  id: string
  user_id: string
  endpoint: string
  p256dh: string
  auth: string
}

interface Payload {
  title: string
  body?: string | null
  url?: string
  tag?: string
}

let cached: ServerConfig | null = null

async function config(): Promise<ServerConfig> {
  if (cached) return cached
  const read = async () => {
    const { data, error } = await admin.rpc('push_server_config')
    if (error) throw error
    return data as Partial<ServerConfig>
  }
  let cfg = await read()
  if (!cfg.vapid_public_key || !cfg.vapid_private_key) {
    const keys = webpush.generateVAPIDKeys()
    const { error } = await admin.rpc('push_server_init_vapid', { p_public: keys.publicKey, p_private: keys.privateKey })
    if (error) throw error
    cfg = await read() // another cold start may have won the race; use whatever is stored
  }
  if (!cfg.vapid_public_key || !cfg.vapid_private_key || !cfg.cron_secret) throw new Error('push config incomplete')
  cached = cfg as ServerConfig
  webpush.setVapidDetails(SUBJECT, cached.vapid_public_key, cached.vapid_private_key)
  return cached
}

function allowedEndpoint(endpoint: string): boolean {
  try {
    const u = new URL(endpoint)
    if (u.protocol !== 'https:') return false
    if (PUSH_HOSTS.some((re) => re.test(u.host))) return true
    return u.host === OWN_HOST && u.pathname === '/functions/v1/push' && u.searchParams.get('sink') === '1'
  } catch {
    return false
  }
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

interface SendResult {
  sent: number
  failed: number
  removed: number
  errors: string[]
}

async function send(subs: Subscription[], payloadFor: (sub: Subscription) => Payload): Promise<SendResult> {
  const result: SendResult = { sent: 0, failed: 0, removed: 0, errors: [] }
  const expired: string[] = []
  await Promise.all(
    subs.map(async (sub) => {
      if (!allowedEndpoint(sub.endpoint)) {
        result.failed++
        result.errors.push('endpoint not allowed')
        return
      }
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          JSON.stringify(payloadFor(sub)),
          { TTL: 60 * 60, urgency: 'high' },
        )
        result.sent++
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode
        if (status === 404 || status === 410) expired.push(sub.id)
        result.failed++
        result.errors.push(status ? `status ${status}` : String((err as Error).message ?? err).slice(0, 120))
      }
    }),
  )
  if (expired.length) {
    await admin.from('push_subscriptions').delete().in('id', expired)
    result.removed = expired.length
  }
  return result
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

interface CronResult extends SendResult {
  claimed: number
}

/** One notification per claimed item, to every device of its user. */
async function sendEach<T extends { user_id: string }>(items: T[], payload: (item: T) => Payload): Promise<CronResult> {
  const totals: CronResult = { claimed: items.length, sent: 0, failed: 0, removed: 0, errors: [] }
  if (items.length === 0) return totals

  const userIds = [...new Set(items.map((i) => i.user_id))]
  const { data: subs, error } = await admin
    .from('push_subscriptions')
    .select('id, user_id, endpoint, p256dh, auth')
    .in('user_id', userIds)
  if (error) throw error

  for (const item of items) {
    const own = (subs ?? []).filter((s) => s.user_id === item.user_id)
    const res = await send(own, () => payload(item))
    totals.sent += res.sent
    totals.failed += res.failed
    totals.removed += res.removed
    totals.errors.push(...res.errors)
  }
  totals.errors = totals.errors.slice(0, 10)
  return totals
}

async function sendDueReminders(): Promise<CronResult> {
  const { data, error } = await admin.rpc('claim_due_reminders', { p_limit: 200 })
  if (error) throw error
  const reminders = (data ?? []) as Array<{ reminder_id: string; user_id: string; title: string; body: string | null; url: string }>
  return sendEach(reminders, (r) => ({ title: r.title, body: r.body, url: r.url, tag: r.reminder_id }))
}

/** Hero chests that just filled up (public.claim_full_chests: once per filling, never at night). */
async function sendFullChests(): Promise<CronResult> {
  const { data, error } = await admin.rpc('claim_full_chests', { p_limit: 200 })
  if (error) throw error
  const chests = (data ?? []) as Array<{ user_id: string; ready: number }>
  return sendEach(chests, (c) => ({
    title: '🎁 Cofre lleno',
    body: `Tu cazador ha llenado el cofre: +${c.ready} 💠. Ábrelo para que siga cazando.`,
    url: '/cazador',
    tag: 'hero-chest',
  }))
}

async function sendTest(req: Request): Promise<Response> {
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return json({ error: 'unauthorized' }, 401)
  const { data, error } = await admin.auth.getUser(token)
  if (error || !data.user) return json({ error: 'unauthorized' }, 401)

  const { data: subs, error: subsError } = await admin
    .from('push_subscriptions')
    .select('id, user_id, endpoint, p256dh, auth')
    .eq('user_id', data.user.id)
  if (subsError) throw subsError
  if (!subs?.length) return json({ error: 'no_subscriptions' }, 400)

  const res = await send(subs, () => ({ title: 'MyLife', body: '¡Las notificaciones funcionan! 🎉', url: '/perfil', tag: 'test' }))
  return json({ ...res, errors: res.errors.slice(0, 5) })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (new URL(req.url).searchParams.get('sink') === '1') return new Response(null, { status: 201 })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

  try {
    const { action } = (await req.json().catch(() => ({}))) as { action?: string }
    const cfg = await config()

    if (action === 'public-key') return json({ publicKey: cfg.vapid_public_key })
    if (action === 'test') return await sendTest(req)
    if (action === 'cron') {
      if (!safeEqual(req.headers.get('x-cron-secret') ?? '', cfg.cron_secret)) return json({ error: 'unauthorized' }, 401)
      return json({ reminders: await sendDueReminders(), chests: await sendFullChests() })
    }
    return json({ error: 'unknown_action' }, 400)
  } catch (err) {
    console.error(err)
    return json({ error: 'internal_error' }, 500)
  }
})
