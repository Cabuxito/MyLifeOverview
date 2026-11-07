import { createContext, useContext } from 'react'
import type { LockConfig } from './lockStore'

export interface AppLockApi {
  /** null while the lock is off on this device. */
  config: LockConfig | null
  /** Creates the passkey (Face ID prompt) and switches the lock on. Must run from a tap. */
  enable: () => Promise<void>
  disable: () => void
  setGraceSeconds: (seconds: number) => void
  lockNow: () => void
}

export const AppLockContext = createContext<AppLockApi | null>(null)

export function useAppLock(): AppLockApi {
  const ctx = useContext(AppLockContext)
  if (!ctx) throw new Error('useAppLock must be used inside <AppLock>')
  return ctx
}
