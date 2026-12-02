import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { b64url, fromB64url, safeEqual, signClaims, verifyClaims } from './crypto'

describe('base64url', () => {
  it('matches Node and round-trips bytes and UTF-8 text', () => {
    for (const text of ['', 'a', 'ab', 'abc', 'Beløb: 323,60 kr — ¿sí? 😀', 'ÿþ>>>???']) {
      expect(b64url(text)).toBe(Buffer.from(text, 'utf8').toString('base64url'))
      expect(new TextDecoder().decode(fromB64url(b64url(text)))).toBe(text)
    }
    const bytes = Uint8Array.from({ length: 256 }, (_, i) => i)
    expect(fromB64url(b64url(bytes))).toEqual(bytes)
    expect(new TextDecoder().decode(fromB64url('YWI='))).toBe('ab') // padding is accepted too
  })
})

describe('safeEqual', () => {
  it('is true only for the same string', () => {
    expect(safeEqual('s3cret', 's3cret')).toBe(true)
    expect(safeEqual('s3cret', 's3creT')).toBe(false)
    expect(safeEqual('s3cret', 's3cre')).toBe(false)
    expect(safeEqual('', '')).toBe(true)
  })
})

describe('signed claims', () => {
  const now = Date.UTC(2026, 11, 2, 12)

  it('round-trips the claims for 30 minutes, with a fresh nonce every time', async () => {
    const state = await signClaims({ u: 'user-1', p: 'google' }, 'secret', now)
    expect(await verifyClaims(state, 'secret', now + 30 * 60_000)).toMatchObject({ u: 'user-1', p: 'google' })
    expect(await verifyClaims(state, 'secret', now + 30 * 60_000 + 1)).toBeNull()
    expect(await signClaims({ u: 'user-1' }, 'secret', now)).not.toBe(await signClaims({ u: 'user-1' }, 'secret', now))
  })

  it('refuses another secret, a changed body or signature and garbage', async () => {
    const state = await signClaims({ u: 'user-1' }, 'secret', now)
    const [body, sig] = state.split('.')
    expect(await verifyClaims(state, 'other', now)).toBeNull()
    expect(await verifyClaims(`${b64url(JSON.stringify({ u: 'user-2', e: now + 60_000 }))}.${sig}`, 'secret', now)).toBeNull()
    expect(await verifyClaims(`${body}.${sig.slice(0, -1)}${sig.endsWith('A') ? 'B' : 'A'}`, 'secret', now)).toBeNull()
    for (const bad of ['', 'garbage', '.', `${body}.`, `.${sig}`]) expect(await verifyClaims(bad, 'secret', now)).toBeNull()
  })

  it('never lets a claim replace the expiry', async () => {
    const state = await signClaims({ e: 'forever' }, 'secret', now)
    expect(await verifyClaims(state, 'secret', now + 31 * 60_000)).toBeNull()
  })

  it('is a plain HMAC-SHA256 over the body, so states signed before this module still verify', async () => {
    const body = Buffer.from(JSON.stringify({ u: 'user-1', n: 'abc', e: now + 60_000 })).toString('base64url')
    const sig = createHmac('sha256', 'secret').update(body).digest('base64url')
    expect(await verifyClaims(`${body}.${sig}`, 'secret', now)).toEqual({ u: 'user-1', n: 'abc', e: now + 60_000 })
  })
})
