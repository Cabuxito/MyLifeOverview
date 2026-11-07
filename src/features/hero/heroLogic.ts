// Pure rules for the hero screen. The server is authoritative (supabase/migrations/20261107004610_hero.sql);
// these only shape what it returns for display.
import type { Tables, Views } from '../../lib/database.types'

export type GameStat = Tables<'game_stats'>
export type GameSlot = Tables<'game_slots'>
export type GameClass = Tables<'game_classes'>
export type GameItem = Tables<'game_items'>
export type GameBoss = Tables<'game_bosses'>
export type GameCosmetic = Tables<'game_cosmetics'>
export type Hero = Tables<'heroes'>
export type BossProgress = Views<'boss_progress'>
export type Rarity = GameItem['rarity']

export interface GameCatalog {
  stats: GameStat[]
  slots: GameSlot[]
  classes: GameClass[]
  items: GameItem[]
  bosses: GameBoss[]
  cosmetics: GameCosmetic[]
}

export const RARITY_LABEL: Record<Rarity, string> = {
  common: 'Común',
  rare: 'Raro',
  epic: 'Épico',
  legendary: 'Legendario',
}

export const RARITY_COLOR: Record<Rarity, string> = {
  common: 'var(--color-muted)',
  rare: 'var(--color-cyan)',
  epic: 'var(--color-violet)',
  legendary: 'var(--color-flame)',
}

export type SlotCode = 'weapon' | 'armor' | 'accessory'
export const SLOT_COLUMN: Record<SlotCode, 'weapon_code' | 'armor_code' | 'accessory_code'> = {
  weapon: 'weapon_code',
  armor: 'armor_code',
  accessory: 'accessory_code',
}

/** Portal and hunter ranks, one per boss tier (tier 1 = E … tier 6 = S). */
export const RANKS = ['E', 'D', 'C', 'B', 'A', 'S'] as const
export type Rank = (typeof RANKS)[number]

export function rankForTier(tier: number): Rank {
  const rank = RANKS[tier - 1]
  if (!rank) throw new Error(`No rank for boss tier ${tier}`)
  return rank
}

/** A hunter's rank is the rank of the hardest portal their level opens. */
export function hunterRank(level: number, bosses: GameBoss[]): Rank {
  const tiers = bosses.filter((b) => b.min_level <= level).map((b) => b.tier)
  if (tiers.length === 0) throw new Error(`No portal opens at level ${level}`)
  return rankForTier(Math.max(...tiers))
}

/** Artwork in public/hero/bosses, one per boss code. */
export function bossImage(code: string): string {
  return `/hero/bosses/${code}.webp`
}

/** Hunter portrait in public/hero/avatars, one per avatar cosmetic code. */
export function avatarImage(code: string): string {
  return `/hero/avatars/${code}.webp`
}

/** Item artwork in public/hero/items, one per item code. */
export function itemImage(code: string): string {
  return `/hero/items/${code}.webp`
}

/** Class emblem in public/hero/classes, one per class code. */
export function classImage(code: string): string {
  return `/hero/classes/${code}.webp`
}

/** Looks a code up in a catalog list; a missing code means app and database are out of sync. */
export function byCode<T extends { code: string }>(list: T[], code: string): T {
  const found = list.find((x) => x.code === code)
  if (!found) throw new Error(`Unknown game code: ${code}`)
  return found
}

export interface BossState {
  hpLeft: number
  /** 0..1 of the boss's health remaining */
  hpRatio: number
  defeated: boolean
  claimable: boolean
}

export function bossState(progress: BossProgress): BossState {
  const hpLeft = Math.max(0, progress.max_hp - progress.damage)
  const defeated = hpLeft === 0
  return { hpLeft, hpRatio: hpLeft / progress.max_hp, defeated, claimable: defeated && progress.claimed_at === null }
}

export interface BossSnapshot {
  id: string
  damage: number
  max_hp: number
}

/**
 * New damage on this week's boss between two server readings, or null when there is nothing to announce:
 * first reading, a new week's boss, or damage that went down (an action was undone).
 */
export function newHit(prev: BossSnapshot | null, current: BossSnapshot): { damage: number; defeated: boolean } | null {
  if (!prev || prev.id !== current.id || current.damage <= prev.damage) return null
  return { damage: current.damage - prev.damage, defeated: prev.damage < prev.max_hp && current.damage >= current.max_hp }
}

/** Days left to fight, counting today; the week runs Monday (week_start) to Sunday. */
export function daysLeftInWeek(weekStartIso: string, todayIso: string): number {
  const day = 24 * 60 * 60 * 1000
  const elapsed = Math.round((Date.parse(todayIso) - Date.parse(weekStartIso)) / day)
  return Math.max(0, 7 - elapsed)
}

/** Damage per stat code, highest first. */
export function damageByStat(hits: Array<{ stat: string; damage: number }>): Array<{ stat: string; damage: number }> {
  const totals = new Map<string, number>()
  for (const h of hits) totals.set(h.stat, (totals.get(h.stat) ?? 0) + h.damage)
  return [...totals].map(([stat, damage]) => ({ stat, damage })).sort((a, b) => b.damage - a.damage)
}

export interface Unlock {
  level: number
  icon: string
  label: string
}

/** Everything the next levels unlock, nearest first. */
export function upcomingUnlocks(level: number, catalog: GameCatalog): Unlock[] {
  const unlocks: Unlock[] = []
  for (const s of catalog.slots) {
    unlocks.push({ level: s.min_level, icon: s.icon, label: `Ranura de ${s.name.toLowerCase()}` })
  }
  const classLevel = Math.min(...catalog.classes.map((c) => c.min_level))
  unlocks.push({ level: classLevel, icon: '🎭', label: 'Elige tu clase' })
  for (const tier of new Set(catalog.bosses.map((b) => b.tier))) {
    const boss = catalog.bosses.find((b) => b.tier === tier)!
    unlocks.push({
      level: boss.min_level,
      icon: '⚔️',
      label: `Portales de rango ${rankForTier(tier)}: botín ${RARITY_LABEL[boss.loot_rarity].toLowerCase()}`,
    })
  }
  for (const c of catalog.cosmetics) {
    unlocks.push({
      level: c.min_level,
      icon: c.kind === 'avatar' ? c.value : '✨',
      label: c.kind === 'avatar' ? `Aspecto: ${c.name}` : `Aura ${c.name.toLowerCase()}`,
    })
  }
  return unlocks.filter((u) => u.level > level).sort((a, b) => a.level - b.level)
}

/** Ring colour of an aura (game_cosmetics.value). */
export function auraColor(value: string): string {
  if (value === 'line') return 'var(--color-line)'
  if (value === 'legend') return 'var(--color-flame)'
  if (['lime', 'cyan', 'pink', 'flame', 'violet'].includes(value)) return `var(--color-${value})`
  throw new Error(`Unknown aura: ${value}`)
}
