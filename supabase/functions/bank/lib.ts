// Pure helpers for the `bank` Edge Function: Enable Banking → MyLife mapping, the signed redirect `state`
// and the RS256 API JWT. No Deno APIs here, so the app's Vitest suite can test them (lib.test.ts).

export interface EbAccount {
  uid: string
  identification_hash?: string | null
  name?: string | null
  currency?: string | null
  account_id?: { iban?: string | null; other?: { identification?: string | null } | null } | null
}

export interface EbTransaction {
  entry_reference?: string | null
  transaction_id?: string | null
  transaction_amount: { amount: string; currency?: string | null }
  credit_debit_indicator?: 'CRDT' | 'DBIT' | string | null
  status?: string | null
  booking_date?: string | null
  value_date?: string | null
  transaction_date?: string | null
  creditor?: { name?: string | null } | null
  debtor?: { name?: string | null } | null
  remittance_information?: string[] | null
}

export interface EbBalance {
  balance_type?: string | null
  balance_amount: { amount: string; currency?: string | null }
}

export interface AccountRow {
  external_uid: string
  api_uid: string
  name: string | null
  iban_last4: string | null
  currency: string
}

export interface TransactionRow {
  external_id: string
  booking_date: string
  amount: number
  currency: string
  description: string | null
  counterparty: string | null
  status: 'booked' | 'pending'
}

const currencyOf = (c: string | null | undefined) => (c && /^[A-Z]{3}$/.test(c) ? c : 'DKK')

export function mapAccount(a: EbAccount): AccountRow {
  const raw = (a.account_id?.iban ?? a.account_id?.other?.identification ?? '').replace(/[^0-9A-Za-z]/g, '').toUpperCase()
  return {
    external_uid: (a.identification_hash || a.uid).slice(0, 200),
    api_uid: a.uid,
    name: a.name?.trim().slice(0, 120) || null,
    iban_last4: raw.length >= 4 ? raw.slice(-4) : null,
    currency: currencyOf(a.currency),
  }
}

/** FNV-1a, enough to give transactions without a bank reference a stable id. */
function fnv1a(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, '0')
}

/**
 * Maps one fetch of an account's transactions. Money out (DBIT) is negative. Transactions without a bank
 * reference get a content hash plus an occurrence number, so two identical coffees on one day stay two rows.
 */
export function mapTransactions(list: EbTransaction[]): TransactionRow[] {
  const seen = new Map<string, number>()
  const rows: TransactionRow[] = []
  for (const t of list) {
    const date = t.booking_date ?? t.value_date ?? t.transaction_date
    const value = Number.parseFloat(t.transaction_amount?.amount ?? '')
    if (!date || !/^\d{4}-\d{2}-\d{2}/.test(date) || !Number.isFinite(value)) continue
    const out = t.credit_debit_indicator === 'DBIT'
    const amount = Math.round(Math.abs(value) * 100) / 100 * (out ? -1 : 1)
    const counterparty = ((out ? t.creditor?.name : t.debtor?.name) ?? '').trim().slice(0, 200) || null
    const description = (t.remittance_information ?? []).join(' ').replace(/\s+/g, ' ').trim().slice(0, 500) || null
    let id = t.entry_reference || t.transaction_id
    if (!id) {
      const key = `${date.slice(0, 10)}|${amount}|${description ?? ''}|${counterparty ?? ''}`
      const n = (seen.get(key) ?? 0) + 1
      seen.set(key, n)
      id = `h:${fnv1a(key)}:${n}`
    }
    rows.push({
      external_id: id.slice(0, 200),
      booking_date: date.slice(0, 10),
      amount,
      currency: currencyOf(t.transaction_amount.currency),
      description,
      counterparty,
      status: t.status === 'BOOK' ? 'booked' : 'pending',
    })
  }
  return rows
}

// Available balance first (what the user can spend), then booked/closing balances.
const BALANCE_PREFERENCE = ['ITAV', 'CLAV', 'XPCD', 'ITBD', 'CLBD', 'OPBD']

export function pickBalance(balances: EbBalance[]): { amount: number; currency: string } | null {
  const ranked = [...balances].sort(
    (a, b) => rank(a.balance_type) - rank(b.balance_type),
  )
  for (const b of ranked) {
    const value = Number.parseFloat(b.balance_amount?.amount ?? '')
    if (Number.isFinite(value)) return { amount: Math.round(value * 100) / 100, currency: currencyOf(b.balance_amount.currency) }
  }
  return null
}
const rank = (type: string | null | undefined) => {
  const i = BALANCE_PREFERENCE.indexOf(type ?? '')
  return i === -1 ? BALANCE_PREFERENCE.length : i
}

const MAX_CONSENT_DAYS = 180

/** Consent end: the bank's maximum (seconds), capped at 180 days, minus a minute of clock slack. */
export function consentValidUntil(maxSeconds: number | null | undefined, now: Date): Date {
  const cap = MAX_CONSENT_DAYS * 86400
  const seconds = maxSeconds && maxSeconds > 0 ? Math.min(maxSeconds, cap) : 90 * 86400
  return new Date(now.getTime() + (seconds - 60) * 1000)
}

// ───────────── base64url / HMAC state / RS256 JWT (Web Crypto, works in Deno and Node) ─────────────
const enc = new TextEncoder()

export function b64url(bytes: Uint8Array | string): string {
  const data = typeof bytes === 'string' ? enc.encode(bytes) : bytes
  let bin = ''
  for (const b of data) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromB64url(text: string): Uint8Array {
  const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4))
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}

async function hmac(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return b64url(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(data))))
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

const STATE_TTL_MS = 30 * 60 * 1000

/** Redirect state binding the bank authorization to the user who started it, valid 30 minutes. */
export async function signState(userId: string, secret: string, now = Date.now()): Promise<string> {
  const nonce = b64url(crypto.getRandomValues(new Uint8Array(12)))
  const body = b64url(JSON.stringify({ u: userId, n: nonce, e: now + STATE_TTL_MS }))
  return `${body}.${await hmac(secret, body)}`
}

export async function verifyState(state: string, secret: string, now = Date.now()): Promise<string | null> {
  const [body, sig] = state.split('.')
  if (!body || !sig || !safeEqual(sig, await hmac(secret, body))) return null
  try {
    const { u, e } = JSON.parse(new TextDecoder().decode(fromB64url(body))) as { u?: string; e?: number }
    if (typeof u !== 'string' || typeof e !== 'number' || e < now) return null
    return u
  } catch {
    return null
  }
}

export function pemToDer(pem: string): Uint8Array {
  return fromB64url(pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '').replace(/\+/g, '-').replace(/\//g, '_'))
}

export function derToPem(der: ArrayBuffer, label: string): string {
  const b64 = b64url(new Uint8Array(der)).replace(/-/g, '+').replace(/_/g, '/')
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4)
  return `-----BEGIN ${label}-----\n${padded.match(/.{1,64}/g)!.join('\n')}\n-----END ${label}-----\n`
}

/** Enable Banking API token: RS256, kid = application id, valid one hour (their maximum is 24 h). */
export async function apiJwt(appId: string, privateKeyPem: string, now = Date.now()): Promise<string> {
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToDer(privateKeyPem),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const iat = Math.floor(now / 1000)
  const head = b64url(JSON.stringify({ typ: 'JWT', alg: 'RS256', kid: appId }))
  const body = b64url(JSON.stringify({ iss: 'enablebanking.com', aud: 'api.enablebanking.com', iat, exp: iat + 3600 }))
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(`${head}.${body}`)))
  return `${head}.${body}.${b64url(sig)}`
}
