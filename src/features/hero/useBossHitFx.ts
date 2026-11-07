import { useEffect, useRef, useState } from 'react'
import { newHit, type BossSnapshot } from './heroLogic'

export interface HitFx {
  /** Changes on every new hit so the animations restart. */
  key: number
  damage: number
}

/** The last hit seen on this boss while the component is mounted (server readings, see newHit). */
export function useBossHitFx(current: BossSnapshot): HitFx | null {
  const last = useRef<BossSnapshot | null>(null)
  const [fx, setFx] = useState<HitFx | null>(null)
  const { id, damage, max_hp } = current

  useEffect(() => {
    const hit = newHit(last.current, { id, damage, max_hp })
    last.current = { id, damage, max_hp }
    if (hit) setFx((prev) => ({ key: (prev?.key ?? 0) + 1, damage: hit.damage }))
  }, [id, damage, max_hp])

  return fx
}
