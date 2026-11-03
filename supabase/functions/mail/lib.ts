// Pure helpers for the `mail` Edge Function: OAuth URLs and the signed redirect `state`, and the mapping of
// Gmail / Microsoft Graph messages to one shape. No Deno APIs here, so the app's Vitest suite can test them
// (lib.test.ts).

export type Provider = 'google' | 'microsoft'

export interface MailItem {
  /** the provider's message id */
  id: string
  account_id: string
  provider: Provider
  from_name: string | null
  from_email: string | null
  subject: string
  snippet: string
  received_at: string
  unread: boolean
  /** Gmail "Importante" / Outlook "Prioritarios" (Focused) */
  important: boolean
  web_url: string
}

// gmail.modify: read, labels and archive — it cannot delete for good, and the app never sends or trashes.
export const GOOGLE_SCOPES = ['https://www.googleapis.com/auth/gmail.modify']
export const MICROSOFT_SCOPES = ['offline_access', 'User.Read', 'Mail.ReadWrite']
// personal Microsoft accounts (hotmail.com, outlook.com, live.com)
export const MICROSOFT_AUTHORITY = 'https://login.microsoftonline.com/consumers/oauth2/v2.0'

export function authUrl(provider: Provider, clientId: string, redirectUri: string, state: string): string {
  if (provider === 'google') {
    const q = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: GOOGLE_SCOPES.join(' '),
      // a refresh token every time, even when the account was connected before
      access_type: 'offline',
      prompt: 'consent',
      state,
    })
    return `https://accounts.google.com/o/oauth2/v2/auth?${q}`
  }
  const q = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    response_mode: 'query',
    scope: MICROSOFT_SCOPES.join(' '),
    prompt: 'select_account',
    state,
  })
  return `${MICROSOFT_AUTHORITY}/authorize?${q}`
}

// ───────────── addresses, text ─────────────

/** `"Ana López" <ana@x.dk>` → name + address; a bare address has no name. */
export function parseAddress(raw: string | null | undefined): { name: string | null; email: string | null } {
  const text = (raw ?? '').trim()
  if (!text) return { name: null, email: null }
  const m = text.match(/^(.*?)\s*<([^<>\s]+@[^<>\s]+)>\s*$/)
  if (m) {
    const name = m[1].replace(/^"(.*)"$/, '$1').trim()
    return { name: name || null, email: m[2].toLowerCase() }
  }
  return /^[^\s@]+@[^\s@]+$/.test(text) ? { name: null, email: text.toLowerCase() } : { name: text, email: null }
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, code: string) => {
    if (code[0] === '#') {
      const n = code[1] === 'x' || code[1] === 'X' ? Number.parseInt(code.slice(2), 16) : Number.parseInt(code.slice(1), 10)
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : all
    }
    return ENTITIES[code.toLowerCase()] ?? all
  })
}

/** HTML mail → readable plain text. The app shows text only, so no markup, script or tracking pixel survives. */
export function htmlToText(html: string): string {
  const text = html
    .replace(/<(script|style|head|title)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    // line breaks in the HTML source are just spaces; only the tags below break lines
    .replace(/\s+/g, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6]|table|blockquote)\s*>/gi, '\n')
    .replace(/<li\b[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
  return tidyText(decodeEntities(text))
}

export const MAX_BODY_CHARS = 20_000

/** Collapses runs of spaces and blank lines and caps the length. */
export function tidyText(text: string): string {
  const tidy = text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return tidy.length > MAX_BODY_CHARS ? `${tidy.slice(0, MAX_BODY_CHARS)}…` : tidy
}

/** Gmail's base64url body data → UTF-8 text. */
export function decodeBase64Url(data: string): string {
  const bin = atob(data.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (data.length % 4)) % 4))
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)))
}

/** Provider message ids are base64-ish; anything else is refused before it reaches a URL. */
export const isValidMessageId = (id: unknown): id is string =>
  typeof id === 'string' && id.length >= 6 && id.length <= 400 && /^[A-Za-z0-9_\-=+/]+$/.test(id)

// ───────────── Gmail ─────────────

export interface GmailPart {
  mimeType?: string
  headers?: Array<{ name: string; value: string }>
  body?: { data?: string; size?: number }
  parts?: GmailPart[]
}

export interface GmailMessage {
  id: string
  threadId: string
  labelIds?: string[]
  snippet?: string
  internalDate?: string
  payload?: GmailPart
}

const header = (part: GmailPart | undefined, name: string) =>
  part?.headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? null

export const gmailWebUrl = (email: string, threadId: string) =>
  `https://mail.google.com/mail/?authuser=${encodeURIComponent(email)}#all/${encodeURIComponent(threadId)}`

export function mapGmailMessage(m: GmailMessage, accountId: string, accountEmail: string): MailItem {
  const from = parseAddress(header(m.payload, 'From'))
  const labels = m.labelIds ?? []
  const ms = Number(m.internalDate)
  return {
    id: m.id,
    account_id: accountId,
    provider: 'google',
    from_name: from.name,
    from_email: from.email,
    subject: header(m.payload, 'Subject')?.trim() || '(sin asunto)',
    snippet: decodeEntities(m.snippet ?? '').trim(),
    received_at: new Date(Number.isFinite(ms) && ms > 0 ? ms : Date.now()).toISOString(),
    unread: labels.includes('UNREAD'),
    important: labels.includes('IMPORTANT'),
    web_url: gmailWebUrl(accountEmail, m.threadId),
  }
}

/** The readable body of a Gmail message: its text/plain part, else its HTML converted to text. */
export function gmailBodyText(payload: GmailPart | undefined): string {
  const plain = findPart(payload, 'text/plain')
  if (plain?.body?.data) return tidyText(decodeBase64Url(plain.body.data))
  const html = findPart(payload, 'text/html')
  if (html?.body?.data) return htmlToText(decodeBase64Url(html.body.data))
  return ''
}

function findPart(part: GmailPart | undefined, mime: string): GmailPart | undefined {
  if (!part) return undefined
  // attachments carry an attachmentId instead of inline data, so only parts with data count
  if (part.mimeType === mime && part.body?.data) return part
  for (const child of part.parts ?? []) {
    const found = findPart(child, mime)
    if (found) return found
  }
  return undefined
}

// ───────────── Microsoft Graph ─────────────

export interface GraphMessage {
  id: string
  subject?: string | null
  bodyPreview?: string | null
  receivedDateTime?: string | null
  isRead?: boolean
  inferenceClassification?: string | null
  webLink?: string | null
  from?: { emailAddress?: { name?: string | null; address?: string | null } } | null
  body?: { contentType?: string; content?: string } | null
}

export function mapGraphMessage(m: GraphMessage, accountId: string): MailItem {
  const address = m.from?.emailAddress?.address?.toLowerCase() || null
  const name = m.from?.emailAddress?.name?.trim() || null
  return {
    id: m.id,
    account_id: accountId,
    provider: 'microsoft',
    from_name: name && name.toLowerCase() !== address ? name : null,
    from_email: address,
    subject: m.subject?.trim() || '(sin asunto)',
    snippet: (m.bodyPreview ?? '').replace(/\s+/g, ' ').trim(),
    received_at: m.receivedDateTime ? new Date(m.receivedDateTime).toISOString() : new Date().toISOString(),
    unread: m.isRead === false,
    important: m.inferenceClassification === 'focused',
    web_url: m.webLink || 'https://outlook.live.com/mail/',
  }
}

export function graphBodyText(m: GraphMessage): string {
  const content = m.body?.content ?? ''
  return m.body?.contentType === 'html' ? htmlToText(content) : tidyText(content)
}

/** Newest first across accounts. */
export const byNewest = (a: MailItem, b: MailItem) => b.received_at.localeCompare(a.received_at)

// ───────────── signed `state` (HMAC, Web Crypto: works in Deno and Node) ─────────────
const enc = new TextEncoder()

function b64url(bytes: Uint8Array | string): string {
  const data = typeof bytes === 'string' ? enc.encode(bytes) : bytes
  let bin = ''
  for (const b of data) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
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

/** Redirect state binding the authorization to the user and provider that started it, valid 30 minutes. */
export async function signState(userId: string, provider: Provider, secret: string, now = Date.now()): Promise<string> {
  const nonce = b64url(crypto.getRandomValues(new Uint8Array(12)))
  const body = b64url(JSON.stringify({ u: userId, p: provider, n: nonce, e: now + STATE_TTL_MS }))
  return `${body}.${await hmac(secret, body)}`
}

export async function verifyState(
  state: string,
  secret: string,
  now = Date.now(),
): Promise<{ userId: string; provider: Provider } | null> {
  const [body, sig] = state.split('.')
  if (!body || !sig || !safeEqual(sig, await hmac(secret, body))) return null
  try {
    const json = atob(body.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (body.length % 4)) % 4))
    const { u, p, e } = JSON.parse(json) as { u?: string; p?: string; e?: number }
    if (typeof u !== 'string' || (p !== 'google' && p !== 'microsoft') || typeof e !== 'number' || e < now) return null
    return { userId: u, provider: p }
  } catch {
    return null
  }
}
