// Face ID lock: a device passkey (WebAuthn) whose assertion is checked here, in the browser, against the public key
// saved when the lock was switched on. The lock only guards this device's screen; data access is still the Supabase
// session, so nothing about it lives on the server.

/** COSE algorithm ids we ask for: ES256 (Apple passkeys) and RS256 (Windows Hello). */
export const ES256 = -7
export const RS256 = -257

/** What the device keeps to check an unlock: the passkey's id and its public key (SPKI). */
export interface LockCredential {
  credentialId: string // base64url
  publicKey: string // base64url SPKI
  alg: number
  transports: string[]
}

export class LockSetupError extends Error {
  readonly reason: 'unsupported'
  constructor(reason: 'unsupported') {
    super(reason)
    this.name = 'LockSetupError'
    this.reason = reason
  }
}

export class UnlockFailedError extends Error {
  constructor(message = 'Unlock assertion rejected') {
    super(message)
    this.name = 'UnlockFailedError'
  }
}

export function toBase64Url(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  let raw = ''
  for (const b of view) raw += String.fromCharCode(b)
  return btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4)
  const raw = atob(padded)
  const bytes = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return bytes
}

function copy(bytes: ArrayBuffer | Uint8Array): Uint8Array<ArrayBuffer> {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  const out = new Uint8Array(new ArrayBuffer(view.length))
  out.set(view)
  return out
}

function concat(a: Uint8Array, b: Uint8Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(a.length + b.length))
  out.set(a)
  out.set(b, a.length)
  return out
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i]
  return diff === 0
}

async function sha256(data: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', data))
}

/**
 * WebAuthn ECDSA signatures are ASN.1 DER (SEQUENCE of two INTEGERs); WebCrypto wants r‖s, each padded to the curve
 * size. Returns null for anything that is not a well-formed signature.
 */
export function derToRawSignature(der: Uint8Array, size = 32): Uint8Array<ArrayBuffer> | null {
  let pos = 0
  const readLength = (): number | null => {
    if (pos >= der.length) return null
    const first = der[pos++]
    if (first < 0x80) return first
    const count = first & 0x7f
    if (count === 0 || count > 2 || pos + count > der.length) return null
    let len = 0
    for (let i = 0; i < count; i++) len = (len << 8) | der[pos++]
    return len
  }
  const readInteger = (): Uint8Array | null => {
    if (der[pos++] !== 0x02) return null
    const len = readLength()
    if (len === null || len === 0 || pos + len > der.length) return null
    let value = der.subarray(pos, pos + len)
    pos += len
    while (value.length > 1 && value[0] === 0) value = value.subarray(1) // sign padding / leading zeros
    return value.length > size ? null : value
  }

  if (der[pos++] !== 0x30) return null
  const seqLen = readLength()
  if (seqLen === null || pos + seqLen !== der.length) return null
  const r = readInteger()
  const s = r && readInteger()
  if (!r || !s || pos !== der.length) return null
  const out = new Uint8Array(new ArrayBuffer(size * 2))
  out.set(r, size - r.length)
  out.set(s, size * 2 - s.length)
  return out
}

export interface AssertionCheck {
  credential: LockCredential
  rawId: ArrayBuffer | Uint8Array
  authenticatorData: ArrayBuffer | Uint8Array
  clientDataJSON: ArrayBuffer | Uint8Array
  signature: ArrayBuffer | Uint8Array
  challenge: Uint8Array
  origin: string
  rpId: string
}

/** Checks a passkey assertion the way a server would: same passkey, our challenge, our site, Face ID used, valid signature. */
export async function verifyAssertion(input: AssertionCheck): Promise<boolean> {
  const { credential } = input
  if (!sameBytes(copy(input.rawId), fromBase64Url(credential.credentialId))) return false

  const clientDataBytes = copy(input.clientDataJSON)
  let clientData: { type?: unknown; challenge?: unknown; origin?: unknown; crossOrigin?: unknown }
  try {
    clientData = JSON.parse(new TextDecoder().decode(clientDataBytes))
  } catch {
    return false
  }
  if (clientData.type !== 'webauthn.get') return false
  if (clientData.challenge !== toBase64Url(input.challenge)) return false
  if (clientData.origin !== input.origin) return false
  if (clientData.crossOrigin === true) return false

  const authData = copy(input.authenticatorData)
  if (authData.length < 37) return false
  if (!sameBytes(authData.subarray(0, 32), await sha256(new TextEncoder().encode(input.rpId)))) return false
  const flags = authData[32]
  const userPresent = (flags & 0x01) !== 0
  const userVerified = (flags & 0x04) !== 0
  if (!userPresent || !userVerified) return false

  const signedData = concat(authData, await sha256(clientDataBytes))
  const signature = copy(input.signature)
  const spki = fromBase64Url(credential.publicKey)
  try {
    if (credential.alg === ES256) {
      // Spec says DER; accept a bare r‖s too rather than lock someone out over an encoding quirk.
      const raw = derToRawSignature(signature) ?? (signature.length === 64 ? signature : null)
      if (!raw) return false
      const key = await crypto.subtle.importKey('spki', spki, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
      return await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, raw, signedData)
    }
    if (credential.alg === RS256) {
      const key = await crypto.subtle.importKey('spki', spki, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'])
      return await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, signature, signedData)
    }
  } catch {
    return false
  }
  return false
}

/** True when the device can do Face ID / Touch ID / Windows Hello for websites. */
export async function platformAuthenticatorAvailable(): Promise<boolean> {
  try {
    return (
      typeof window.PublicKeyCredential === 'function' &&
      (await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())
    )
  } catch {
    return false
  }
}

const randomChallenge = () => crypto.getRandomValues(new Uint8Array(new ArrayBuffer(32)))

/** Creates the device passkey (Face ID prompt). Must run from a tap. */
export async function createLockCredential(user: { id: string; email?: string | null }): Promise<LockCredential> {
  const created = (await navigator.credentials.create({
    publicKey: {
      rp: { name: 'MyLife' },
      // The account id as handle: switching the lock on again replaces this passkey instead of piling up copies.
      user: { id: new TextEncoder().encode(user.id), name: user.email || 'MyLife', displayName: 'MyLife' },
      challenge: randomChallenge(),
      pubKeyCredParams: [
        { type: 'public-key', alg: ES256 },
        { type: 'public-key', alg: RS256 },
      ],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
      attestation: 'none',
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null
  if (!created) throw new LockSetupError('unsupported')

  const response = created.response as AuthenticatorAttestationResponse
  const publicKey = typeof response.getPublicKey === 'function' ? response.getPublicKey() : null
  const alg = typeof response.getPublicKeyAlgorithm === 'function' ? response.getPublicKeyAlgorithm() : null
  if (!publicKey || (alg !== ES256 && alg !== RS256)) throw new LockSetupError('unsupported')
  const transports = typeof response.getTransports === 'function' ? response.getTransports() : []

  return { credentialId: toBase64Url(created.rawId), publicKey: toBase64Url(publicKey), alg, transports }
}

/** Asks for Face ID with the saved passkey and checks the answer. Throws when it is cancelled or does not verify. */
export async function unlockWithPasskey(credential: LockCredential, signal?: AbortSignal): Promise<void> {
  const challenge = randomChallenge()
  const assertion = (await navigator.credentials.get({
    publicKey: {
      challenge,
      allowCredentials: [
        {
          type: 'public-key',
          id: fromBase64Url(credential.credentialId),
          ...(credential.transports.length > 0 ? { transports: credential.transports as AuthenticatorTransport[] } : {}),
        },
      ],
      userVerification: 'required',
      timeout: 60_000,
    },
    signal,
  })) as PublicKeyCredential | null
  if (!assertion) throw new UnlockFailedError('No assertion')

  const response = assertion.response as AuthenticatorAssertionResponse
  const ok = await verifyAssertion({
    credential,
    rawId: assertion.rawId,
    authenticatorData: response.authenticatorData,
    clientDataJSON: response.clientDataJSON,
    signature: response.signature,
    challenge,
    origin: window.location.origin,
    rpId: window.location.hostname,
  })
  if (!ok) throw new UnlockFailedError()
}

/** Best effort: tell the passkey manager (iCloud Keychain…) the passkey is gone, so it can drop it. */
export async function forgetLockCredential(credential: LockCredential): Promise<void> {
  const api = window.PublicKeyCredential as
    | (typeof PublicKeyCredential & {
        signalUnknownCredential?: (options: { rpId: string; credentialId: string }) => Promise<void>
      })
    | undefined
  try {
    await api?.signalUnknownCredential?.({ rpId: window.location.hostname, credentialId: credential.credentialId })
  } catch {
    // not supported or refused: the passkey just stays in the keychain, unused
  }
}

/** A cancelled or timed-out Face ID prompt (or one aborted by us), as opposed to a real failure. */
export function isCancelled(error: unknown): boolean {
  const name = (error as { name?: string } | null)?.name
  return name === 'NotAllowedError' || name === 'AbortError'
}
