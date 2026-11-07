// Pure rules for the hero screen. The server is authoritative (supabase/migrations/20261107004610_hero.sql);
// these only shape what it returns for display.
import type { Database, Tables, Views } from '../../lib/database.types'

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

/** This week's hits dealt after `sinceIso` (the last visit), oldest first: what "Mientras no estabas" replays. */
export function hitsSince<T extends { created_at: string }>(hits: T[], sinceIso: string): T[] {
  const since = Date.parse(sinceIso)
  return hits.filter((h) => Date.parse(h.created_at) > since).sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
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

export type HeroChest = Database['public']['Functions']['hero_chest']['Returns'][number]
export type HeroTower = Database['public']['Functions']['hero_tower']['Returns'][number]

export interface ChestState {
  /** Shards ready to collect right now. */
  ready: number
  /** 0..1 of the chest's capacity (hours hunted / cap). */
  ratio: number
  full: boolean
  /** Hunting at this moment: has energy and the chest is not full. */
  hunting: boolean
  /** When hunting stops (full chest or no energy), or null when not hunting. */
  stopsAt: Date | null
  stopReason: 'full' | 'energy' | null
}

const HOUR = 60 * 60 * 1000

/**
 * The chest at `now`, from the server's reading (private.hero_chest): the hunter hunts from the last opening until
 * their energy runs out, at most cap_hours, at shards_per_hour. The server recomputes it when the chest is opened.
 */
export function chestState(chest: HeroChest, now: Date): ChestState {
  const opened = Date.parse(chest.opened_at)
  const capMs = chest.cap_hours * HOUR
  const energyEnd = chest.energy_until === null ? null : Date.parse(chest.energy_until)
  const huntedMs = energyEnd === null ? 0 : Math.min(capMs, Math.max(0, Math.min(now.getTime(), energyEnd) - opened))
  const full = huntedMs >= capMs
  const hunting = !full && energyEnd !== null && energyEnd > now.getTime()
  const fullAt = opened + capMs
  return {
    ready: Math.floor((chest.shards_per_hour * huntedMs) / HOUR),
    ratio: huntedMs / capMs,
    full,
    hunting,
    stopsAt: hunting ? new Date(Math.min(fullAt, energyEnd!)) : null,
    stopReason: hunting ? (fullAt <= energyEnd! ? 'full' : 'energy') : null,
  }
}

export type HeroDungeon = Database['public']['Functions']['hero_dungeon']['Returns'][number]

/** Every 10th dungeon stage is a guardian, with double health and double pay. */
export function isGuardian(stage: number): boolean {
  return stage % 10 === 0
}

/** Health of a dungeon stage (private.dungeon_stage_hp). */
export function stageHp(stage: number): number {
  return (isGuardian(stage) ? 100 : 50) * stage
}

/** Shards a cleared dungeon stage pays (private.dungeon_stage_reward). */
export function stageReward(stage: number): number {
  return (isGuardian(stage) ? 10 : 5) * stage
}

export interface DungeonProgress {
  cleared: number
  /** The stage being fought: cleared + 1. */
  stage: number
  stageHp: number
  stageDamage: number
}

/**
 * Stages cleared by a total damage, as private.hero_dungeon counts them. The app recomputes it so taps show at once,
 * before the server has them.
 */
export function dungeonProgress(damage: number): DungeonProgress {
  let rest = damage
  let cleared = 0
  while (rest >= stageHp(cleared + 1)) {
    rest -= stageHp(cleared + 1)
    cleared += 1
  }
  return { cleared, stage: cleared + 1, stageHp: stageHp(cleared + 1), stageDamage: rest }
}

/** Shards waiting for the stages cleared after `claimed` up to `cleared`. */
export function dungeonClaimable(claimed: number, cleared: number): number {
  let total = 0
  for (let stage = claimed + 1; stage <= cleared; stage++) total += stageReward(stage)
  return total
}

export interface DungeonEnemy {
  boss: GameBoss
  /** Zones of 10 stages, from 1. */
  zone: number
  /** Stage within the zone, 1..10 (10 is the guardian). */
  step: number
  guardian: boolean
}

/** Who guards a stage: each zone of 10 stages belongs to one portal boss, in tier order, round and round. */
export function dungeonEnemy(stage: number, bosses: GameBoss[]): DungeonEnemy {
  if (bosses.length === 0) throw new Error('The dungeon needs at least one boss in the catalog')
  const ordered = [...bosses].sort((a, b) => a.tier - b.tier || a.code.localeCompare(b.code))
  const zone = Math.floor((stage - 1) / 10)
  return { boss: ordered[zone % ordered.length]!, zone: zone + 1, step: ((stage - 1) % 10) + 1, guardian: isGuardian(stage) }
}

export type HeroTrophy = Database['public']['Functions']['hero_trophies']['Returns'][number]

/** Wins past this add no more stars nor bonus (private.hero_trophies: +5% per star). */
export const TROPHY_MAX_STARS = 3

/** Stars of a boss trophy: one per win, up to TROPHY_MAX_STARS. */
export function trophyStars(wins: number): number {
  return Math.min(wins, TROPHY_MAX_STARS)
}

export const MAX_UPGRADE = 5

/** An item's bonus with its upgrades: each level adds a fifth of the base, so +5 doubles it. */
export function itemBonus(item: GameItem, upgradeLevel: number): number {
  return (item.bonus_pct * (5 + upgradeLevel)) / 5
}

/** Shards to upgrade an item from `upgradeLevel` to the next one (public.upgrade_hero_item). */
export function upgradeCost(upgradeLevel: number): number {
  if (upgradeLevel >= MAX_UPGRADE) throw new Error(`Item already at +${MAX_UPGRADE}`)
  return 100 * (upgradeLevel + 1)
}

/** Ring colour of an aura (game_cosmetics.value). */
export function auraColor(value: string): string {
  if (value === 'line') return 'var(--color-line)'
  if (value === 'legend') return 'var(--color-flame)'
  if (['lime', 'cyan', 'pink', 'flame', 'violet'].includes(value)) return `var(--color-${value})`
  throw new Error(`Unknown aura: ${value}`)
}
