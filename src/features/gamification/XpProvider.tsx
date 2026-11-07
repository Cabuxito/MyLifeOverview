import { useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { queryKeys } from '../../lib/queryKeys'
import { ACHIEVEMENT_XP, achievementByCode, checkAchievements } from './achievements'
import { titleForLevel } from './levels'
import { useProfile } from './useProfile'

interface Toast {
  id: number
  kind: 'xp' | 'hit'
  amount: number
  label?: string
}

interface XpContextValue {
  /** Instant "+N XP" feedback; the authoritative total still comes from the server. */
  celebrate: (amount: number, label?: string) => void
  /** "⚔️ −N" when the server reports new damage on this week's boss. */
  announceHit: (damage: number, label: string) => void
}

const XpContext = createContext<XpContextValue>({ celebrate: () => {}, announceHit: () => {} })

const TOAST_MS = 1800

export function XpProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const [levelUp, setLevelUp] = useState<number | null>(null)
  const nextId = useRef(0)
  const { data: profile } = useProfile()
  const lastLevel = useRef<number | null>(null)

  useEffect(() => {
    if (!profile) return
    // Only celebrate increases observed while the app is open, not the first load.
    if (lastLevel.current !== null && profile.level > lastLevel.current) setLevelUp(profile.level)
    lastLevel.current = profile.level
  }, [profile])

  const show = useCallback((toast: Omit<Toast, 'id'>) => {
    const id = nextId.current++
    setToasts((t) => [...t, { ...toast, id }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), TOAST_MS)
  }, [])

  const celebrate = useCallback(
    (amount: number, label?: string) => {
      if (amount > 0) show({ kind: 'xp', amount, label })
    },
    [show],
  )

  const announceHit = useCallback((damage: number, label: string) => show({ kind: 'hit', amount: damage, label }), [show])

  // Whenever the XP total changes (and once on start), let the server unlock any achievements it now qualifies for.
  const qc = useQueryClient()
  const checking = useRef(false)
  const xpTotal = profile?.xp_total
  useEffect(() => {
    if (xpTotal === undefined || checking.current || !navigator.onLine) return
    checking.current = true
    checkAchievements()
      .then((codes) => {
        for (const code of codes) {
          const def = achievementByCode.get(code)
          celebrate(ACHIEVEMENT_XP, def ? `${def.icon} ${def.title}` : 'Logro desbloqueado')
        }
        if (codes.length) {
          void qc.invalidateQueries({ queryKey: queryKeys.achievements })
          void qc.invalidateQueries({ queryKey: queryKeys.profile })
        }
      })
      .catch(() => {
        // Not critical: the next XP change will check again.
      })
      .finally(() => {
        checking.current = false
      })
  }, [xpTotal, celebrate, qc])

  // Every XP event hits this week's boss (or climbs the tower past it), trains a stat and recharges the hunter's
  // energy on the server: refresh what the hero screens show.
  useEffect(() => {
    if (xpTotal === undefined) return
    void qc.invalidateQueries({ queryKey: queryKeys.heroStats })
    void qc.invalidateQueries({ queryKey: queryKeys.heroBosses })
    void qc.invalidateQueries({ queryKey: queryKeys.heroChest })
    void qc.invalidateQueries({ queryKey: queryKeys.heroTower })
  }, [xpTotal, qc])

  const value = useMemo(() => ({ celebrate, announceHit }), [celebrate, announceHit])

  return (
    <XpContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+0.75rem)] z-50 flex flex-col items-center gap-2"
      >
        {toasts.map((t) =>
          t.kind === 'xp' ? (
            <div
              key={t.id}
              className="animate-xp-float rounded-full border border-lime/40 bg-bg/90 px-4 py-1.5 text-sm font-bold text-lime shadow-glow-lime backdrop-blur"
            >
              +{t.amount} XP{t.label ? <span className="ml-1.5 font-medium text-ink">{t.label}</span> : null}
            </div>
          ) : (
            <div
              key={t.id}
              className="animate-xp-float rounded-full border border-system/60 bg-bg/90 px-4 py-1.5 text-sm font-bold text-system shadow-glow-system backdrop-blur"
            >
              ⚔️ −{t.amount}
              <span className="ml-1.5 font-medium text-ink">{t.label}</span>
            </div>
          ),
        )}
      </div>
      {levelUp !== null && <LevelUpOverlay level={levelUp} onClose={() => setLevelUp(null)} />}
    </XpContext.Provider>
  )
}

function LevelUpOverlay({ level, onClose }: { level: number; onClose: () => void }) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="levelup-title"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-bg/80 px-8 backdrop-blur-md"
      onClick={onClose}
    >
      <div className="system-window animate-system-open w-full max-w-xs rounded-2xl p-7 text-center">
        <p className="text-xs font-bold tracking-[0.25em] text-system uppercase">[ Sistema ]</p>
        <p className="mt-1 text-sm font-semibold tracking-widest text-muted uppercase">¡Has subido de nivel!</p>
        <p id="levelup-title" className="text-gradient font-display my-2 text-7xl font-black">
          {level}
        </p>
        <p className="text-lg font-semibold">{titleForLevel(level)}</p>
        <p className="mt-2 text-sm text-muted">Tu poder crece. El próximo portal te espera.</p>
        <button
          type="button"
          autoFocus
          onClick={onClose}
          className="mt-6 w-full rounded-xl bg-system py-3 font-semibold text-bg"
        >
          ¡Vamos!
        </button>
      </div>
    </div>
  )
}

// oxlint-disable-next-line react/only-export-components -- hook lives next to its provider
export function useXp(): XpContextValue {
  return useContext(XpContext)
}
