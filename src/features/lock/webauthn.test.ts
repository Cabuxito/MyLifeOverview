import { describe, expect, it } from 'vitest'
import { derToRawSignature, ES256, fromBase64Url, RS256, toBase64Url, verifyAssertion, type AssertionCheck } from './webauthn'

const ORIGIN = 'https://mylife.example'
const RP_ID = 'mylife.example'

const bytes = (length: number) => new Uint8Array(new ArrayBuffer(length))
const sha = async (data: Uint8Array<ArrayBuffer>) => new Uint8Array(await crypto.subtle.digest('SHA-256', data))

/** r‖s → ASN.1 DER, the way Face ID hands out ECDSA signatures. Written separately from the parser under test. */
function rawToDer(raw: Uint8Array): Uint8Array {
  const integer = (part: Uint8Array) => {
    let start = 0
    while (start < part.length - 1 && part[start] === 0) start++
    const body = Array.from(part.subarray(start))
    if (body[0] & 0x80) body.unshift(0) // keep it positive
    return [0x02, body.length, ...body]
  }
  const r = integer(raw.subarray(0, 32))
  const s = integer(raw.subarray(32))
  return new Uint8Array([0x30, r.length + s.length, ...r, ...s])
}

type Auth = Awaited<ReturnType<typeof fakeAuthenticator>>

/** A passkey in miniature: WebCrypto key pair, signs like an authenticator (DER for ES256). */
async function fakeAuthenticator(kind: 'ec' | 'rsa') {
  const algorithm =
    kind === 'ec'
      ? { name: 'ECDSA', namedCurve: 'P-256' }
      : { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }
  const pair = (await crypto.subtle.generateKey(algorithm, true, ['sign', 'verify'])) as CryptoKeyPair
  const credentialId = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8])
  const credential = {
    credentialId: toBase64Url(credentialId),
    publicKey: toBase64Url(await crypto.subtle.exportKey('spki', pair.publicKey)),
    alg: kind === 'ec' ? ES256 : RS256,
    transports: ['internal'],
  }
  const sign = async (data: Uint8Array<ArrayBuffer>) => {
    if (kind === 'rsa') return new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, data))
    return rawToDer(new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, pair.privateKey, data)))
  }
  return { credential, credentialId, sign }
}

async function assertion(
  auth: Auth,
  overrides: { flags?: number; rpId?: string; origin?: string; type?: string; challenge?: Uint8Array; tamper?: boolean } = {},
): Promise<AssertionCheck> {
  const challenge = new Uint8Array(32).fill(7)
  const clientDataJSON = new TextEncoder().encode(
    JSON.stringify({
      type: overrides.type ?? 'webauthn.get',
      challenge: toBase64Url(overrides.challenge ?? challenge),
      origin: overrides.origin ?? ORIGIN,
      crossOrigin: false,
    }),
  )
  const authenticatorData = bytes(37)
  authenticatorData.set(await sha(new TextEncoder().encode(overrides.rpId ?? RP_ID)), 0)
  authenticatorData[32] = overrides.flags ?? 0x05 // user present + user verified
  const signed = bytes(37 + 32)
  signed.set(authenticatorData)
  signed.set(await sha(clientDataJSON), 37)
  const signature = await auth.sign(signed)
  if (overrides.tamper) signature[signature.length - 1] ^= 0xff
  return {
    credential: auth.credential,
    rawId: auth.credentialId,
    authenticatorData,
    clientDataJSON,
    signature,
    challenge,
    origin: ORIGIN,
    rpId: RP_ID,
  }
}

describe('verifyAssertion', () => {
  const ecPromise = fakeAuthenticator('ec')

  it('accepts a Face ID assertion signed by the saved passkey (ES256, DER signature)', async () => {
    const ec = await ecPromise
    // Many runs: DER integers vary in length (leading zero when the high bit is set), so cover both shapes.
    for (let i = 0; i < 20; i++) expect(await verifyAssertion(await assertion(ec))).toBe(true)
  })

  it('accepts an RS256 passkey (Windows Hello)', async () => {
    expect(await verifyAssertion(await assertion(await fakeAuthenticator('rsa')))).toBe(true)
  })

  it('rejects a tampered signature', async () => {
    expect(await verifyAssertion(await assertion(await ecPromise, { tamper: true }))).toBe(false)
  })

  it('rejects another passkey', async () => {
    const ec = await ecPromise
    const other = await fakeAuthenticator('ec')
    expect(await verifyAssertion({ ...(await assertion(other)), credential: ec.credential })).toBe(false)
    expect(await verifyAssertion({ ...(await assertion(ec)), rawId: new Uint8Array([9, 9, 9]) })).toBe(false)
  })

  it('rejects an answer to a different challenge, from another site or of the wrong type', async () => {
    const ec = await ecPromise
    expect(await verifyAssertion(await assertion(ec, { challenge: new Uint8Array(32).fill(8) }))).toBe(false)
    expect(await verifyAssertion(await assertion(ec, { origin: 'https://evil.example' }))).toBe(false)
    expect(await verifyAssertion(await assertion(ec, { rpId: 'evil.example' }))).toBe(false)
    expect(await verifyAssertion(await assertion(ec, { type: 'webauthn.create' }))).toBe(false)
  })

  it('rejects an assertion without Face ID (user not verified)', async () => {
    const ec = await ecPromise
    expect(await verifyAssertion(await assertion(ec, { flags: 0x01 }))).toBe(false)
    expect(await verifyAssertion(await assertion(ec, { flags: 0x04 }))).toBe(false)
  })

  it('rejects garbage instead of throwing', async () => {
    const ec = await ecPromise
    const good = await assertion(ec)
    expect(await verifyAssertion({ ...good, clientDataJSON: new TextEncoder().encode('{nope') })).toBe(false)
    expect(await verifyAssertion({ ...good, authenticatorData: new Uint8Array(10) })).toBe(false)
    expect(await verifyAssertion({ ...good, signature: new Uint8Array([0x30, 0x02, 0x02, 0x00]) })).toBe(false)
    expect(await verifyAssertion({ ...good, credential: { ...ec.credential, publicKey: 'AAAA' } })).toBe(false)
  })
})

describe('derToRawSignature', () => {
  it('strips the sign byte and left-pads short integers', () => {
    const r = [0x00, 0x80, ...new Array(31).fill(1)] // 33 bytes: sign padding before a high bit
    const s = [0x05] // a very short integer
    const der = new Uint8Array([0x30, 4 + r.length + s.length, 0x02, r.length, ...r, 0x02, s.length, ...s])
    const raw = derToRawSignature(der)!
    expect(raw).toHaveLength(64)
    expect(Array.from(raw.subarray(0, 32))).toEqual([0x80, ...new Array(31).fill(1)])
    expect(Array.from(raw.subarray(32))).toEqual([...new Array(31).fill(0), 0x05])
  })

  it('refuses malformed input', () => {
    expect(derToRawSignature(new Uint8Array([]))).toBeNull()
    expect(derToRawSignature(new Uint8Array([0x31, 0x06, 0x02, 0x01, 0x01, 0x02, 0x01, 0x01]))).toBeNull()
    expect(derToRawSignature(new Uint8Array([0x30, 0x07, 0x02, 0x01, 0x01, 0x02, 0x01, 0x01]))).toBeNull() // bad length
    expect(derToRawSignature(new Uint8Array([0x30, 0x23, 0x02, 0x21, ...new Array(33).fill(0x7f)]))).toBeNull() // > 32 bytes
  })
})

describe('base64url', () => {
  it('round-trips bytes', () => {
    const bytes = new Uint8Array([0, 251, 255, 62, 63, 1])
    expect(toBase64Url(bytes)).toBe('APv_Pj8B')
    expect(Array.from(fromBase64Url('APv_Pj8B'))).toEqual(Array.from(bytes))
  })
})
