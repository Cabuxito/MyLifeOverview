import { render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { BossHitWatcher } from './BossHitWatcher'

const announceHit = vi.fn()
let damage = 0
let encounterId = 'w1'

vi.mock('../gamification/XpProvider', () => ({ useXp: () => ({ announceHit }) }))
vi.mock('./api', () => ({
  useGameCatalog: () => ({
    data: {
      bosses: [
        { code: 'sofa_sloth', name: 'Perezoso del Sofá', icon: '🦥', tier: 1, min_level: 1, max_hp: 250, loot_rarity: 'common', xp_reward: 50, weak_stat: 'fuerza', weak_bonus_pct: 50 },
      ],
    },
  }),
  useHero: () => ({ data: { user_id: 'u' } }),
  // a new object per call, like a refetch
  useHeroBosses: () => ({
    data: {
      current: { id: encounterId, week_start: '2026-11-02', boss_code: 'sofa_sloth', max_hp: 250, damage, claimed_at: null, loot_item_code: null },
    },
  }),
}))

describe('BossHitWatcher', () => {
  beforeEach(() => {
    announceHit.mockClear()
    damage = 0
    encounterId = 'w1'
  })

  it('announces each new hit the server reports, and the defeat', () => {
    damage = 63
    const { rerender } = render(<BossHitWatcher />)
    expect(announceHit).not.toHaveBeenCalled() // first reading, e.g. opening the app

    damage = 79
    rerender(<BossHitWatcher />)
    expect(announceHit).toHaveBeenLastCalledWith(16, 'Perezoso del Sofá')

    damage = 262
    rerender(<BossHitWatcher />)
    expect(announceHit).toHaveBeenLastCalledWith(183, '¡Perezoso del Sofá derrotado! 🎁')
    expect(announceHit).toHaveBeenCalledTimes(2)
  })

  it('announces hits on a boss already down as tower climbs', () => {
    damage = 262
    const { rerender } = render(<BossHitWatcher />)
    damage = 290
    rerender(<BossHitWatcher />)
    expect(announceHit).toHaveBeenLastCalledWith(28, '🏰 Torre infinita')
  })

  it('stays quiet when an action is undone', () => {
    damage = 63
    const { rerender } = render(<BossHitWatcher />)
    damage = 53
    rerender(<BossHitWatcher />)
    expect(announceHit).not.toHaveBeenCalled()
  })
})
