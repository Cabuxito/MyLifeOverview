// Web Crypto helpers shared by the Edge Functions: base64url, a constant-time compare and the signed `state` of
// the bank and mail authorization redirects. No Deno APIs here, so the app's Vitest suite can test them
// (crypto.test.ts).

const enc = new TextEncoder()

/** Bytes, or text as UTF-8, → base64url without padding. */
export function b64url(bytes: Uint8Array | string): string {
  const data = typeof bytes === 'string' ? enc.encode(bytes) : bytes
  let bin = ''
  for (const b of data) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** base64url, with or without padding, → bytes (backed by a plain ArrayBuffer, as Web Crypto wants). */
export function fromB64url(text: string) {
  const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4))
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}

/** Compares a secret without revealing, through timing, where the first difference is. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

async function hmac(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return b64url(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(data))))
}

const STATE_TTL_MS = 30 * 60 * 1000

/**
 * A redirect `state` carrying `claims` (who started the authorization), signed with HMAC-SHA256 and valid
 * 30 minutes. A random nonce makes every state different.
 */
export async function signClaims(claims: Record<string, string>, secret: string, now = Date.now()): Promise<string> {
  const nonce = b64url(crypto.getRandomValues(new Uint8Array(12)))
  const body = b64url(JSON.stringify({ ...claims, n: nonce, e: now + STATE_TTL_MS }))
  return `${body}.${await hmac(secret, body)}`
}

/** The claims of a state signed with `secret` that has not expired; null for anything else. */
export async function verifyClaims(state: string, secret: string, now = Date.now()): Promise<Record<string, unknown> | null> {
  const [body, sig] = state.split('.')
  if (!body || !sig || !safeEqual(sig, await hmac(secret, body))) return null
  try {
    const claims = JSON.parse(new TextDecoder().decode(fromB64url(body))) as Record<string, unknown>
    return typeof claims.e === 'number' && claims.e >= now ? claims : null
  } catch {
    return null
  }
}
