import { describe, expect, it } from 'vitest'
import heroSql from '../../../supabase/migrations/20261107004610_hero.sql?raw'
import {
  auraColor,
  avatarImage,
  bossImage,
  bossState,
  byCode,
  chestState,
  classImage,
  damageByStat,
  daysLeftInWeek,
  dungeonClaimable,
  dungeonEnemy,
  dungeonProgress,
  hitsSince,
  hunterRank,
  itemBonus,
  itemImage,
  newHit,
  rankForTier,
  stageHp,
  stageReward,
  trophyStars,
  upcomingUnlocks,
  upgradeCost,
  type BossProgress,
  type GameCatalog,
  type GameItem,
  type HeroChest,
} from './heroLogic'

const artFiles = Object.keys(import.meta.glob('/public/hero/**/*.webp')).map((path) => path.replace('/public', ''))

/** Codes of the rows the hero migration seeds into a catalog table, up to the `until` statement. */
function seededCodes(table: string, until: string): string[] {
  const start = heroSql.indexOf(`insert into public.${table}`)
  const end = heroSql.indexOf(until, start)
  if (start === -1 || end === -1) throw new Error(`No seed block for ${table}`)
  const block = heroSql.slice(start, end)
  return [...block.matchAll(/\(\s*'([a-z_]+)'/g)].map((m) => m[1])
}

const progress = (damage: number, claimed_at: string | null = null): BossProgress => ({
  id: 'e1',
  week_start: '2026-11-02',
  boss_code: 'sofa_sloth',
  max_hp: 250,
  damage,
  claimed_at,
  loot_item_code: null,
})

const catalog: GameCatalog = {
  stats: [],
  slots: [
    { code: 'weapon', name: 'Arma', icon: '🗡️', min_level: 1 },
    { code: 'armor', name: 'Armadura', icon: '🛡️', min_level: 3 },
  ],
  classes: [
    { code: 'monje', name: 'Monje', icon: '🧘', description: '', stat: 'disciplina', bonus_pct: 25, min_level: 5 },
    { code: 'sabio', name: 'Arcanista', icon: '📜', description: '', stat: 'enfoque', bonus_pct: 25, min_level: 5 },
  ],
  items: [],
  bosses: [
    { code: 'a', name: 'A', icon: '🦥', tier: 1, min_level: 1, max_hp: 250, loot_rarity: 'common', xp_reward: 50, weak_stat: 'fuerza', weak_bonus_pct: 50 },
    { code: 'b', name: 'B', icon: '🐌', tier: 1, min_level: 1, max_hp: 250, loot_rarity: 'common', xp_reward: 50, weak_stat: 'fuerza', weak_bonus_pct: 50 },
    { code: 'c', name: 'C', icon: '🧟', tier: 3, min_level: 6, max_hp: 600, loot_rarity: 'rare', xp_reward: 150, weak_stat: 'fuerza', weak_bonus_pct: 50 },
  ],
  cosmetics: [
    { code: 'avatar_mage', kind: 'avatar', name: 'Mago', value: '🧙', min_level: 1 },
    { code: 'avatar_elf', kind: 'avatar', name: 'Elfo', value: '🧝', min_level: 3 },
    { code: 'aura_pink', kind: 'aura', name: 'Rosa', value: 'pink', min_level: 5 },
  ],
}

describe('bossState', () => {
  it('reports remaining health', () => {
    expect(bossState(progress(50))).toEqual({ hpLeft: 200, hpRatio: 0.8, defeated: false, claimable: false })
  })

  it('is claimable once defeated, until claimed; overkill stays at 0', () => {
    expect(bossState(progress(300))).toEqual({ hpLeft: 0, hpRatio: 0, defeated: true, claimable: true })
    expect(bossState(progress(250, '2026-11-05T10:00:00Z')).claimable).toBe(false)
  })
})

describe('newHit', () => {
  const snap = (id: string, damage: number) => ({ id, damage, max_hp: 250 })

  it('reports the new damage between two readings of the same boss', () => {
    expect(newHit(snap('w1', 63), snap('w1', 79))).toEqual({ damage: 16, defeated: false })
  })

  it('flags the hit that brings the boss down, only once', () => {
    expect(newHit(snap('w1', 240), snap('w1', 262))).toEqual({ damage: 22, defeated: true })
    expect(newHit(snap('w1', 262), snap('w1', 280))).toEqual({ damage: 18, defeated: false })
  })

  it('stays quiet on the first reading, a new week and undone actions', () => {
    expect(newHit(null, snap('w1', 63))).toBeNull()
    expect(newHit(snap('w1', 200), snap('w2', 10))).toBeNull()
    expect(newHit(snap('w1', 63), snap('w1', 53))).toBeNull()
  })
})

describe('daysLeftInWeek', () => {
  it('counts today through Sunday', () => {
    expect(daysLeftInWeek('2026-11-02', '2026-11-02')).toBe(7)
    expect(daysLeftInWeek('2026-11-02', '2026-11-07')).toBe(2)
    expect(daysLeftInWeek('2026-11-02', '2026-11-08')).toBe(1)
    expect(daysLeftInWeek('2026-11-02', '2026-11-10')).toBe(0)
  })
})

describe('damageByStat', () => {
  it('sums hits per stat, highest first', () => {
    expect(
      damageByStat([
        { stat: 'disciplina', damage: 10 },
        { stat: 'fuerza', damage: 53 },
        { stat: 'disciplina', damage: 10 },
      ]),
    ).toEqual([
      { stat: 'fuerza', damage: 53 },
      { stat: 'disciplina', damage: 20 },
    ])
  })
})

describe('upcomingUnlocks', () => {
  it('lists only what lies above the current level, nearest first, one entry per class and boss tier', () => {
    expect(upcomingUnlocks(1, catalog)).toEqual([
      { level: 3, icon: '🛡️', label: 'Ranura de armadura' },
      { level: 3, icon: '🧝', label: 'Aspecto: Elfo' },
      { level: 5, icon: '🎭', label: 'Elige tu clase' },
      { level: 5, icon: '✨', label: 'Aura rosa' },
      { level: 6, icon: '⚔️', label: 'Portales de rango C: botín raro' },
    ])
  })

  it('is empty once everything is unlocked', () => {
    expect(upcomingUnlocks(6, catalog)).toEqual([])
  })
})

describe('ranks', () => {
  it('maps boss tiers to portal ranks E…S and fails past S', () => {
    expect([1, 2, 3, 4, 5, 6].map(rankForTier)).toEqual(['E', 'D', 'C', 'B', 'A', 'S'])
    expect(() => rankForTier(7)).toThrow('No rank for boss tier 7')
  })

  it('ranks the hunter by the hardest portal their level opens', () => {
    expect(hunterRank(1, catalog.bosses)).toBe('E')
    expect(hunterRank(5, catalog.bosses)).toBe('E')
    expect(hunterRank(6, catalog.bosses)).toBe('C')
  })
})

describe('game art', () => {
  it.each([
    ['boss', seededCodes('game_bosses', 'insert into public.game_cosmetics'), bossImage, 12],
    ['class', seededCodes('game_classes', 'insert into public.game_items'), classImage, 5],
    ['item', seededCodes('game_items', 'insert into public.game_bosses'), itemImage, 22],
    ['avatar', seededCodes('game_cosmetics', 'create table public.heroes').filter((c) => c.startsWith('avatar_')), avatarImage, 10],
  ])('ships one %s image per row of the catalog migration', (_, codes, image, count) => {
    expect(codes).toHaveLength(count)
    for (const code of codes) expect(artFiles, code).toContain(image(code))
  })
})

describe('catalog helpers', () => {
  it('fails fast on unknown codes', () => {
    expect(byCode(catalog.bosses, 'c').name).toBe('C')
    expect(() => byCode(catalog.bosses, 'nope')).toThrow('Unknown game code: nope')
    expect(() => auraColor('gold')).toThrow('Unknown aura: gold')
    expect(auraColor('pink')).toBe('var(--color-pink)')
  })
})

describe('chestState', () => {
  const at = (iso: string) => new Date(iso)
  const chest = (over: Partial<HeroChest>): HeroChest => ({
    opened_at: '2026-11-07T08:00:00Z',
    energy_until: '2026-11-08T07:00:00Z',
    shards_per_hour: 10,
    cap_hours: 12,
    ready: 0,
    shards: 0,
    ...over,
  })

  it('fills at the hourly rate while the hunter has energy', () => {
    const s = chestState(chest({}), at('2026-11-07T13:30:00Z'))
    expect(s).toMatchObject({ ready: 55, full: false, hunting: true, stopReason: 'full' })
    expect(s.ratio).toBeCloseTo(5.5 / 12)
    expect(s.stopsAt).toEqual(at('2026-11-07T20:00:00Z'))
  })

  it('stops at the cap', () => {
    expect(chestState(chest({}), at('2026-11-08T03:00:00Z'))).toMatchObject({ ready: 120, ratio: 1, full: true, hunting: false, stopsAt: null })
  })

  it('stops when the energy runs out before the cap', () => {
    const c = chest({ energy_until: '2026-11-07T12:00:00Z' })
    expect(chestState(c, at('2026-11-07T10:00:00Z'))).toMatchObject({ ready: 20, hunting: true, stopReason: 'energy' })
    expect(chestState(c, at('2026-11-07T10:00:00Z')).stopsAt).toEqual(at('2026-11-07T12:00:00Z'))
    expect(chestState(c, at('2026-11-07T18:00:00Z'))).toMatchObject({ ready: 40, full: false, hunting: false, stopReason: null })
  })

  it('does not hunt without any action, nor with energy that ran out before the last opening', () => {
    expect(chestState(chest({ energy_until: null }), at('2026-11-07T18:00:00Z'))).toMatchObject({ ready: 0, ratio: 0, hunting: false })
    expect(chestState(chest({ energy_until: '2026-11-07T06:00:00Z' }), at('2026-11-07T18:00:00Z'))).toMatchObject({ ready: 0, hunting: false })
  })
})

describe('gear upgrades', () => {
  const item = (bonus_pct: number): GameItem => ({
    code: 'x', name: 'X', icon: 'x', slot: 'weapon', stat: 'fuerza', rarity: 'common', bonus_pct,
  })

  it('adds a fifth of the base bonus per level, doubling it at +5', () => {
    expect(itemBonus(item(5), 0)).toBe(5)
    expect(itemBonus(item(5), 1)).toBe(6)
    expect(itemBonus(item(35), 5)).toBe(70)
  })

  it('costs 100 × the next level and stops at +5', () => {
    expect(upgradeCost(0)).toBe(100)
    expect(upgradeCost(4)).toBe(500)
    expect(() => upgradeCost(5)).toThrow('+5')
  })
})

describe('hitsSince', () => {
  it('keeps the hits after the last visit, oldest first', () => {
    const hits = [
      { stat: 'fuerza', damage: 50, created_at: '2026-11-07T18:00:00Z' },
      { stat: 'enfoque', damage: 15, created_at: '2026-11-07T09:00:00Z' },
      { stat: 'disciplina', damage: 10, created_at: '2026-11-07T12:00:00Z' },
    ]
    expect(hitsSince(hits, '2026-11-07T10:00:00Z').map((h) => h.stat)).toEqual(['disciplina', 'fuerza'])
    expect(hitsSince(hits, '2026-11-07T18:00:00Z')).toEqual([])
  })
})

// Same numbers as supabase/tests/hero_dungeon_logic.sql, so the app and the server count stages alike.
describe('dungeon', () => {
  it('stages grow by 50 HP and pay 5 💠 each; every 10th is a guardian at double', () => {
    expect([1, 2, 9, 10, 11, 20].map(stageHp)).toEqual([50, 100, 450, 1000, 550, 2000])
    expect([1, 2, 9, 10, 11, 20].map(stageReward)).toEqual([5, 10, 45, 100, 55, 200])
  })

  it('counts the stages a total damage clears', () => {
    expect(dungeonProgress(0)).toEqual({ cleared: 0, stage: 1, stageHp: 50, stageDamage: 0 })
    expect(dungeonProgress(300)).toEqual({ cleared: 3, stage: 4, stageHp: 200, stageDamage: 0 })
    expect(dungeonProgress(349)).toEqual({ cleared: 3, stage: 4, stageHp: 200, stageDamage: 49 })
    expect(dungeonProgress(2250)).toEqual({ cleared: 9, stage: 10, stageHp: 1000, stageDamage: 0 })
    expect(dungeonProgress(3250)).toEqual({ cleared: 10, stage: 11, stageHp: 550, stageDamage: 0 })
  })

  it('pays only the stages cleared since the last claim', () => {
    expect(dungeonClaimable(0, 3)).toBe(30)
    expect(dungeonClaimable(4, 10)).toBe(275)
    expect(dungeonClaimable(10, 10)).toBe(0)
  })

  it('gives each zone of 10 stages to one boss, by tier, and wraps around', () => {
    const boss = (code: string, tier: number) => ({ ...catalog.bosses[0]!, code, tier })
    const bosses = [boss('b2', 2), boss('a1', 1), boss('c1', 1)]
    expect(dungeonEnemy(1, bosses)).toMatchObject({ boss: { code: 'a1' }, zone: 1, step: 1, guardian: false })
    expect(dungeonEnemy(10, bosses)).toMatchObject({ boss: { code: 'a1' }, zone: 1, step: 10, guardian: true })
    expect(dungeonEnemy(11, bosses)).toMatchObject({ boss: { code: 'c1' }, zone: 2, step: 1 })
    expect(dungeonEnemy(25, bosses)).toMatchObject({ boss: { code: 'b2' }, zone: 3, step: 5 })
    expect(dungeonEnemy(31, bosses)).toMatchObject({ boss: { code: 'a1' }, zone: 4 })
    expect(() => dungeonEnemy(1, [])).toThrow()
  })
})

describe('trophyStars', () => {
  it('gives a star per win, up to 3', () => {
    expect([1, 2, 3, 4, 9].map(trophyStars)).toEqual([1, 2, 3, 3, 3])
  })
})
