import { ES256, RS256, type LockCredential } from './webauthn'

/**
 * The lock lives in localStorage next to the Supabase session on purpose: whoever wipes the site's data to get rid
 * of the lock also wipes the session and has to sign in again with an email code.
 */
export interface LockConfig extends LockCredential {
  /** Seconds the app may stay in the background before it asks for Face ID again. */
  graceSeconds: number
  createdAt: string
}

export const GRACE_OPTIONS = [
  { seconds: 0, label: 'Al momento' },
  { seconds: 60, label: 'Tras 1 minuto' },
  { seconds: 300, label: 'Tras 5 minutos' },
] as const

export const DEFAULT_GRACE_SECONDS = 60

const storageKey = (userId: string) => `mylife.lock.${userId}`

function isLockConfig(value: unknown): value is LockConfig {
  const v = value as Partial<LockConfig> | null
  return (
    !!v &&
    typeof v.credentialId === 'string' &&
    v.credentialId.length > 0 &&
    typeof v.publicKey === 'string' &&
    v.publicKey.length > 0 &&
    (v.alg === ES256 || v.alg === RS256) &&
    Array.isArray(v.transports) &&
    typeof v.graceSeconds === 'number' &&
    v.graceSeconds >= 0
  )
}

export function readLockConfig(userId: string): LockConfig | null {
  try {
    const raw = localStorage.getItem(storageKey(userId))
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return isLockConfig(parsed) ? parsed : null
  } catch {
    return null
  }
}

export function saveLockConfig(userId: string, config: LockConfig): void {
  localStorage.setItem(storageKey(userId), JSON.stringify(config))
}

export function clearLockConfig(userId: string): void {
  try {
    localStorage.removeItem(storageKey(userId))
  } catch {
    // storage unavailable: nothing to clear
  }
}

/** After being hidden since `hiddenAt`, does the app have to ask for Face ID again? */
export function mustRelock(hiddenAt: number | null, now: number, graceSeconds: number): boolean {
  return hiddenAt !== null && now - hiddenAt >= graceSeconds * 1000
}

// Typing the email code on the login screen already proves who you are, so the app opens unlocked right after it.
// Kept in memory only: a restored session (app relaunch) always asks for Face ID.
let signedInWithCode = false

export function noteSignedInWithCode(value: boolean): void {
  signedInWithCode = value
}

export function wasSignedInWithCode(): boolean {
  return signedInWithCode
}
