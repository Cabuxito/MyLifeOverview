import { useMutation, useQuery, type QueryClient } from '@tanstack/react-query'
import type { Tables } from '../../lib/database.types'
import { shiftISODate, toISODate } from '../../lib/dates'
import { rollbackList, updateList, type ListSnapshot } from '../../lib/optimistic'
import { mutationKeys, queryKeys } from '../../lib/queryKeys'
import { supabase } from '../../lib/supabase'
import { fetchAllPages, unwrap } from '../../lib/supabaseResult'

export type HealthLog = Omit<Tables<'health_logs'>, 'user_id' | 'updated_at'>
export type CheckInFields = Omit<HealthLog, 'id' | 'date'>
export interface CheckInDraft extends Partial<CheckInFields> {
  date: string
}

const HISTORY_DAYS = 400

export function useHealthLogs() {
  return useQuery({
    queryKey: queryKeys.healthLogs,
    queryFn: () => {
      const since = shiftISODate(toISODate(new Date()), -HISTORY_DAYS)
      return fetchAllPages<HealthLog>((from, to) =>
        supabase
          .from('health_logs')
          .select('id, date, weight_kg, sleep_hours, sleep_quality, water_glasses, steps, mood, energy, note')
          .gte('date', since)
          .order('date')
          .range(from, to),
      )
    },
  })
}

export const useSaveCheckIn = () =>
  useMutation<unknown, Error, CheckInDraft, ListSnapshot<HealthLog>>({ mutationKey: mutationKeys.saveCheckIn })

const EMPTY: CheckInFields = {
  weight_kg: null,
  sleep_hours: null,
  sleep_quality: null,
  water_glasses: null,
  steps: null,
  mood: null,
  energy: null,
  note: null,
}

export function registerHealthMutations(qc: QueryClient) {
  qc.setMutationDefaults(mutationKeys.saveCheckIn, {
    // One row per user and day; upsert only overwrites the fields sent.
    mutationFn: async (draft: CheckInDraft) =>
      unwrap(
        await supabase
          .from('health_logs')
          .upsert({ ...draft, updated_at: new Date().toISOString() }, { onConflict: 'user_id,date' }),
      ),
    onMutate: (draft: CheckInDraft) =>
      updateList<HealthLog>(qc, queryKeys.healthLogs, (old) => {
        const existing = old.find((l) => l.date === draft.date)
        if (existing) return old.map((l) => (l.date === draft.date ? { ...l, ...draft } : l))
        return [...old, { id: crypto.randomUUID(), ...EMPTY, ...draft }].sort((a, b) => a.date.localeCompare(b.date))
      }),
    onError: (_e: Error, _v: CheckInDraft, ctx?: ListSnapshot<HealthLog>) => rollbackList(qc, ctx),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.healthLogs })
      void qc.invalidateQueries({ queryKey: queryKeys.profile })
    },
  })
}
