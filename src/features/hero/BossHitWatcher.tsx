import { useEffect, useRef } from 'react'
import { useXp } from '../gamification/XpProvider'
import { useGameCatalog, useHero, useHeroBosses } from './api'
import { byCode, newHit, type BossSnapshot } from './heroLogic'

/**
 * Announces "⚔️ −N" whenever the server reports new damage on this week's boss. The boss query refreshes on
 * every XP change (XpProvider), so the number shown is the server's, bonuses and weaknesses included. Damage on a
 * boss already down climbs the endless tower, so it is announced as such.
 */
export function BossHitWatcher() {
  const { announceHit } = useXp()
  const catalog = useGameCatalog()
  const hero = useHero()
  const bosses = useHeroBosses(Boolean(hero.data))
  const last = useRef<BossSnapshot | null>(null)

  const current = bosses.data?.current
  const game = catalog.data
  useEffect(() => {
    if (!current || !game) return
    const hit = newHit(last.current, current)
    last.current = { id: current.id, damage: current.damage, max_hp: current.max_hp }
    if (!hit) return
    const boss = byCode(game.bosses, current.boss_code)
    const alreadyDown = current.damage - hit.damage >= current.max_hp
    announceHit(hit.damage, hit.defeated ? `¡${boss.name} derrotado! 🎁` : alreadyDown ? '🏰 Torre infinita' : boss.name)
  }, [current, game, announceHit])

  return null
}
