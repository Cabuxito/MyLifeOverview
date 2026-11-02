import { useMutation, useQuery, type QueryClient } from '@tanstack/react-query'
import type { Tables, TablesInsert } from '../../lib/database.types'
import { shiftISODate, toISODate } from '../../lib/dates'
import { mutationKeys, queryKeys } from '../../lib/queryKeys'
import { supabase } from '../../lib/supabase'
import { fetchAllPages, unwrap } from '../../lib/supabaseResult'

export type Habit = Tables<'habits'>
export type HabitLog = Pick<Tables<'habit_logs'>, 'habit_id' | 'date' | 'count'>

/** Enough history for streaks and the heatmap without unbounded growth. */
export const LOG_WINDOW_DAYS = 400

export function useHabits() {
  return useQuery({
    queryKey: queryKeys.habits,
    queryFn: async () =>
      unwrap(
        await supabase
          .from('habits')
          .select('*')
          .is('archived_at', null)
          .order('sort_order')
          .order('created_at'),
      ),
  })
}

export function useHabitLogs() {
  return useQuery({
    queryKey: queryKeys.habitLogs,
    queryFn: () => {
      const since = shiftISODate(toISODate(new Date()), -LOG_WINDOW_DAYS)
      return fetchAllPages<HabitLog>((from, to) =>
        supabase.from('habit_logs').select('habit_id, date, count').gte('date', since).order('date').range(from, to),
      )
    },
  })
}

export function countsByHabit(logs: readonly HabitLog[] | undefined): Map<string, Map<string, number>> {
  const byHabit = new Map<string, Map<string, number>>()
  for (const log of logs ?? []) {
    let counts = byHabit.get(log.habit_id)
    if (!counts) byHabit.set(log.habit_id, (counts = new Map()))
    counts.set(log.date, log.count)
  }
  return byHabit
}

export interface SetHabitCountVars {
  habitId: string
  date: string
  count: number
}

export type HabitDraft = Pick<TablesInsert<'habits'>, 'name' | 'icon' | 'color' | 'days_of_week' | 'target_per_day'> & {
  id: string
  sort_order?: number
  archived_at?: string | null
}

interface Snapshot<T> {
  previous: T | undefined
}

export function useSetHabitCount() {
  return useMutation<unknown, Error, SetHabitCountVars, Snapshot<HabitLog[]>>({ mutationKey: mutationKeys.setHabitCount })
}

export function useSaveHabit() {
  return useMutation<unknown, Error, HabitDraft, Snapshot<Habit[]>>({ mutationKey: mutationKeys.saveHabit })
}

// Defaults (not inline options) so mutations queued offline can be resumed after the app restarts.
export function registerHabitMutations(qc: QueryClient) {
  qc.setMutationDefaults(mutationKeys.setHabitCount, {
    mutationFn: async ({ habitId, date, count }: SetHabitCountVars) =>
      unwrap(
        await supabase
          .from('habit_logs')
          .upsert(
            { habit_id: habitId, date, count, updated_at: new Date().toISOString() },
            { onConflict: 'habit_id,date' },
          ),
      ),
    onMutate: async ({ habitId, date, count }: SetHabitCountVars) => {
      await qc.cancelQueries({ queryKey: queryKeys.habitLogs })
      const previous = qc.getQueryData<HabitLog[]>(queryKeys.habitLogs)
      qc.setQueryData<HabitLog[]>(queryKeys.habitLogs, (old = []) => {
        const rest = old.filter((l) => !(l.habit_id === habitId && l.date === date))
        return [...rest, { habit_id: habitId, date, count }]
      })
      return { previous }
    },
    onError: (_err: Error, _vars: SetHabitCountVars, ctx?: Snapshot<HabitLog[]>) => {
      if (ctx?.previous) qc.setQueryData(queryKeys.habitLogs, ctx.previous)
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.habitLogs })
      void qc.invalidateQueries({ queryKey: queryKeys.profile })
    },
  })

  qc.setMutationDefaults(mutationKeys.saveHabit, {
    mutationFn: async (draft: HabitDraft) => unwrap(await supabase.from('habits').upsert(draft)),
    onMutate: async (draft: HabitDraft) => {
      await qc.cancelQueries({ queryKey: queryKeys.habits })
      const previous = qc.getQueryData<Habit[]>(queryKeys.habits)
      qc.setQueryData<Habit[]>(queryKeys.habits, (old = []) => {
        const existing = old.find((h) => h.id === draft.id)
        if (draft.archived_at) return old.filter((h) => h.id !== draft.id)
        const merged: Habit = {
          xp_reward: 10,
          sort_order: old.length,
          created_at: new Date().toISOString(),
          user_id: '',
          archived_at: null,
          color: 'lime',
          icon: '✅',
          days_of_week: [1, 2, 3, 4, 5, 6, 7],
          target_per_day: 1,
          ...existing,
          ...draft,
        } as Habit
        return existing ? old.map((h) => (h.id === draft.id ? merged : h)) : [...old, merged]
      })
      return { previous }
    },
    onError: (_err: Error, _vars: HabitDraft, ctx?: Snapshot<Habit[]>) => {
      if (ctx?.previous) qc.setQueryData(queryKeys.habits, ctx.previous)
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: queryKeys.habits }),
  })
}
