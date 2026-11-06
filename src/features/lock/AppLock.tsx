import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AppLockContext, type AppLockApi } from './lockContext'
import { LockScreen } from './LockScreen'
import {
  clearLockConfig,
  DEFAULT_GRACE_SECONDS,
  mustRelock,
  readLockConfig,
  saveLockConfig,
  wasSignedInWithCode,
  type LockConfig,
} from './lockStore'
import { createLockCredential, forgetLockCredential, unlockWithPasskey } from './webauthn'

interface AppLockProps {
  userId: string
  email: string | null | undefined
  children: ReactNode
}

/**
 * Face ID lock for the signed-in app. On launch (a restored session) and after the app has been in the background
 * longer than the chosen grace time, a full-screen lock covers everything until a passkey check passes. The app stays
 * mounted underneath a relock, so a half-logged workout or an open sheet is still there afterwards.
 */
export function AppLock({ userId, email, children }: AppLockProps) {
  const [config, setConfig] = useState<LockConfig | null>(() => readLockConfig(userId))
  const [locked, setLocked] = useState(() => config !== null && !wasSignedInWithCode())
  // Nothing of the app (not even cached data) is rendered before the first unlock.
  const [everUnlocked, setEverUnlocked] = useState(() => !locked)
  const hiddenAt = useRef<number | null>(null)
  // While a Face ID prompt is up, iOS may report the page as hidden; that must not count as leaving the app.
  const ceremony = useRef(false)

  useEffect(() => {
    if (!config) return
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        if (ceremony.current) return
        hiddenAt.current = Date.now()
        // With no grace time, lock right away so the app switcher snapshot shows the lock screen.
        if (config.graceSeconds === 0) setLocked(true)
        return
      }
      if (mustRelock(hiddenAt.current, Date.now(), config.graceSeconds)) setLocked(true)
      hiddenAt.current = null
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [config])

  const withCeremony = useCallback(async <T,>(run: () => Promise<T>): Promise<T> => {
    ceremony.current = true
    try {
      return await run()
    } finally {
      ceremony.current = false
      hiddenAt.current = null
    }
  }, [])

  const markUnlocked = useCallback(() => {
    setLocked(false)
    setEverUnlocked(true)
  }, [])

  const unlock = useCallback(
    async (signal?: AbortSignal) => {
      if (config) await withCeremony(() => unlockWithPasskey(config, signal))
      markUnlocked()
    },
    [config, withCeremony, markUnlocked],
  )

  const api = useMemo<AppLockApi>(
    () => ({
      config,
      enable: async () => {
        const credential = await withCeremony(() => createLockCredential({ id: userId, email }))
        const next: LockConfig = { ...credential, graceSeconds: DEFAULT_GRACE_SECONDS, createdAt: new Date().toISOString() }
        saveLockConfig(userId, next)
        setConfig(next)
      },
      disable: () => {
        if (config) void forgetLockCredential(config)
        clearLockConfig(userId)
        setConfig(null)
        markUnlocked()
      },
      setGraceSeconds: (seconds) => {
        if (!config) return
        const next = { ...config, graceSeconds: seconds }
        saveLockConfig(userId, next)
        setConfig(next)
      },
      lockNow: () => {
        if (config) setLocked(true)
      },
    }),
    [config, userId, email, withCeremony, markUnlocked],
  )

  return (
    <AppLockContext.Provider value={api}>
      {everUnlocked && children}
      {locked && config && <LockScreen email={email} onUnlock={unlock} onUnlockedWithCode={markUnlocked} />}
    </AppLockContext.Provider>
  )
}
