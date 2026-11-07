import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { TablesInsert, TablesUpdate } from '../../lib/database.types'
import { queryKeys } from '../../lib/queryKeys'
import { supabase } from '../../lib/supabase'
import { unwrap } from '../../lib/supabaseResult'
import type { BossProgress, GameCatalog, HeroChest, HeroDungeon, HeroTower, HeroTrophy } from './heroLogic'

/**
 * Bosses, items, classes… The catalog is data that migrations change without an app deploy, and the hero data
 * references it by code, so it is never persisted: a copy saved by an older catalog would lack new codes or columns
 * and crash the screens that look them up (byCode fails fast).
 */
export const gameCatalogQuery = queryOptions({
  queryKey: queryKeys.gameCatalog,
  meta: { persist: false },
  queryFn: async (): Promise<GameCatalog> => {
    const [stats, slots, classes, items, bosses, cosmetics] = await Promise.all([
      supabase.from('game_stats').select('*').order('sort_order'),
      supabase.from('game_slots').select('*').order('min_level'),
      supabase.from('game_classes').select('*').order('code'),
      supabase.from('game_items').select('*').order('code'),
      supabase.from('game_bosses').select('*').order('tier'),
      supabase.from('game_cosmetics').select('*').order('min_level'),
    ])
    return {
      stats: unwrap(stats),
      slots: unwrap(slots),
      classes: unwrap(classes),
      items: unwrap(items),
      bosses: unwrap(bosses),
      cosmetics: unwrap(cosmetics),
    }
  },
})

export function useGameCatalog() {
  return useQuery(gameCatalogQuery)
}

/** The signed-in user's hero, or null before they create one (RLS returns only their row). */
export function useHero() {
  return useQuery({
    queryKey: queryKeys.heroRow,
    queryFn: async () => unwrap(await supabase.from('heroes').select('*').maybeSingle()),
  })
}

export function useHeroStats(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.heroStats,
    enabled,
    queryFn: async () => unwrap(await supabase.rpc('hero_stats')),
  })
}

export function useHeroItems(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.heroItems,
    enabled,
    queryFn: async () =>
      unwrap(
        await supabase.from('hero_items').select('item_code, upgrade_level, acquired_at').order('acquired_at', { ascending: false }),
      ),
  })
}

/** The idle chest as the server sees it now; HeroChest's fields let the screen keep filling it between readings. */
export function useHeroChest(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.heroChest,
    enabled,
    queryFn: async (): Promise<HeroChest> => {
      const rows = unwrap(await supabase.rpc('hero_chest'))
      const chest = rows[0]
      if (!chest) throw new Error('hero_chest returned no row for an existing hero')
      return chest
    },
  })
}

/** Collects the chest; resolves to the shards collected. */
export function useOpenChest() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => unwrap(await supabase.rpc('open_hero_chest')),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.heroChest }),
  })
}

/** The endless tower: the damage past every weekly boss, as floors (the server does the maths). */
export function useHeroTower(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.heroTower,
    enabled,
    queryFn: async (): Promise<HeroTower> => {
      const rows = unwrap(await supabase.rpc('hero_tower'))
      const tower = rows[0]
      if (!tower) throw new Error('hero_tower returned no row for an existing hero')
      return tower
    },
  })
}

/** Pays every cleared tower floor not paid yet; resolves to the shards collected. */
export function useClaimTower() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => unwrap(await supabase.rpc('claim_tower_rewards')),
    // shards live in the chest reading
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.hero }),
  })
}

/** The dungeon: stages, the power of a blow and the blows left to deal by hand (the server does the maths). */
export function useHeroDungeon(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.heroDungeon,
    enabled,
    queryFn: async (): Promise<HeroDungeon> => {
      const rows = unwrap(await supabase.rpc('hero_dungeon'))
      const dungeon = rows[0]
      if (!dungeon) throw new Error('hero_dungeon returned no row for an existing hero')
      return dungeon
    },
  })
}

/** Deals a burst of blows by hand; the dungeon it returns replaces the cached one. */
export function useDungeonAttack() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (taps: number): Promise<HeroDungeon> => {
      const rows = unwrap(await supabase.rpc('dungeon_attack', { p_taps: taps }))
      const dungeon = rows[0]
      if (!dungeon) throw new Error('dungeon_attack returned no row')
      return dungeon
    },
    onSuccess: (dungeon) => qc.setQueryData(queryKeys.heroDungeon, dungeon),
  })
}

/** Pays every cleared dungeon stage not paid yet; resolves to the shards collected. */
export function useClaimDungeon() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => unwrap(await supabase.rpc('claim_dungeon_rewards')),
    // shards live in the chest reading
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.hero }),
  })
}

/** Bosses beaten and claimed, with the bonus each adds to its weak stat. Claiming loot refreshes them (['hero']). */
export function useHeroTrophies(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.heroTrophies,
    enabled,
    queryFn: async (): Promise<HeroTrophy[]> => unwrap(await supabase.rpc('hero_trophies')),
  })
}

/** Spends shards on one level of an owned item; its bonus feeds the stats and the chest rate. */
export function useUpgradeItem() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (itemCode: string) => unwrap(await supabase.rpc('upgrade_hero_item', { p_item: itemCode })),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.hero }),
  })
}

export interface HeroBosses {
  current: BossProgress
  /** Recent encounters, newest first, the current one included. */
  encounters: BossProgress[]
  /** This week's hits, for the damage breakdown and the "Mientras no estabas" replay. */
  hits: Array<{ stat: string; damage: number; created_at: string }>
}

/** This week's boss (created on first visit of the week) and the recent ones. Needs a hero. */
export function useHeroBosses(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.heroBosses,
    enabled,
    queryFn: async (): Promise<HeroBosses> => {
      const currentId = unwrap(await supabase.rpc('ensure_week_boss'))
      const [encounters, hits] = await Promise.all([
        supabase.from('boss_progress').select('*').order('week_start', { ascending: false }).limit(12),
        supabase.from('boss_hits').select('stat, damage, created_at').eq('encounter_id', currentId),
      ])
      const list = unwrap(encounters)
      const current = list.find((e) => e.id === currentId)
      if (!current) throw new Error(`This week's encounter ${currentId} is missing from boss_progress`)
      return { current, encounters: list, hits: unwrap(hits) }
    },
  })
}

export function useCreateHero() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (hero: TablesInsert<'heroes'>) => unwrap(await supabase.from('heroes').insert(hero)),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.hero }),
  })
}

export function useUpdateHero() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ userId, changes }: { userId: string; changes: TablesUpdate<'heroes'> }) =>
      unwrap(await supabase.from('heroes').update(changes).eq('user_id', userId)),
    // gear and class change the damage bonuses
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.hero }),
  })
}

/** Claims a defeated boss; resolves to the looted item code (null when every item is already owned). */
export function useClaimLoot() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (encounterId: string) => unwrap(await supabase.rpc('claim_boss_loot', { p_encounter: encounterId })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.hero })
      void qc.invalidateQueries({ queryKey: queryKeys.profile })
    },
  })
}
