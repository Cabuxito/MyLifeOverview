import { useEffect, useRef, useState } from 'react'
import type { HitFx } from './useBossHitFx'

export interface ReplayHit {
  stat: string
  damage: number
}

export interface HitReplay {
  /** The hit being shown right now, for BossArt. */
  fx: HitFx | null
  /** Damage of the hits not replayed yet: the boss is drawn with this much more health. */
  pending: number
  /** True once every hit has been shown. */
  done: boolean
}

const START_DELAY_MS = 500
/** A long absence still replays in about this long. */
const TOTAL_MS = 4000
const MAX_STEP_MS = 700

/**
 * Replays `hits` one by one, oldest first, once: starts the first time `hits` is not null and ignores later changes,
 * so a refetch never restarts it. Null means "not ready yet".
 */
export function useHitReplay(hits: ReplayHit[] | null): HitReplay {
  const [queue, setQueue] = useState<ReplayHit[] | null>(null)
  const [shown, setShown] = useState(0)
  const started = useRef(false)

  useEffect(() => {
    if (hits === null || started.current) return
    started.current = true
    setQueue(hits)
  }, [hits])

  useEffect(() => {
    if (!queue || shown >= queue.length) return
    const step = Math.min(MAX_STEP_MS, TOTAL_MS / queue.length)
    const id = setTimeout(() => setShown((n) => n + 1), shown === 0 ? START_DELAY_MS : step)
    return () => clearTimeout(id)
  }, [queue, shown])

  if (!queue) return { fx: null, pending: 0, done: false }
  const pending = queue.slice(shown).reduce((sum, h) => sum + h.damage, 0)
  return {
    // negative keys never collide with the live hits' keys (useBossHitFx counts up from 1)
    fx: shown > 0 ? { key: -shown, damage: queue[shown - 1]!.damage } : null,
    pending,
    done: shown >= queue.length,
  }
}
