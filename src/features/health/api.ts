import { useMutation, useQuery, type QueryClient } from '@tanstack/react-query'
import type { Tables } from '../../lib/database.types'
import { shiftISODate, toISODate } from '../../lib/dates'
import { rollbackList, updateList, type ListSnapshot } from '../../lib/optimistic'
import { mutationKeys, queryKeys } from '../../lib/queryKeys'
import { supabase } from '../../lib/supabase'
import { fetchAllPages, unwrap } from '../../lib/supabaseResult'

export type HealthLog = Omit<Tables<'health_logs'>, 'user_id' | 'updated_at'>
/** Written only by the iOS Shortcut (public.ingest_health) and the server; the app never sends them. */
export type WatchField = 'resting_hr' | 'hrv_ms' | 'active_kcal' | 'sleep_source'
export type CheckInFields = Omit<HealthLog, 'id' | 'date' | WatchField>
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
          .select('id, date, weight_kg, sleep_hours, sleep_source, sleep_quality, water_glasses, steps, mood, energy, note, resting_hr, hrv_ms, active_kcal')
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

const NO_WATCH: Pick<HealthLog, WatchField> = { resting_hr: null, hrv_ms: null, active_kcal: null, sleep_source: null }

/** What the server will set as sleep_source when the app writes this sleep (private.health_log_sleep_source). */
const sleepSourceAfter = (log: Pick<HealthLog, 'sleep_hours' | 'sleep_source'>, draft: CheckInDraft) =>
  !('sleep_hours' in draft) || draft.sleep_hours === log.sleep_hours
    ? log.sleep_source
    : draft.sleep_hours === null || draft.sleep_hours === undefined
      ? null
      : 'manual'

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
        if (existing)
          return old.map((l) => (l.date === draft.date ? { ...l, ...draft, sleep_source: sleepSourceAfter(l, draft) } : l))
        const created = { id: crypto.randomUUID(), ...EMPTY, ...NO_WATCH, ...draft }
        return [...old, { ...created, sleep_source: created.sleep_hours === null ? null : ('manual' as const) }].sort((a, b) =>
          a.date.localeCompare(b.date),
        )
      }),
    onError: (_e: Error, _v: CheckInDraft, ctx?: ListSnapshot<HealthLog>) => rollbackList(qc, ctx),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.healthLogs })
      void qc.invalidateQueries({ queryKey: queryKeys.profile })
    },
  })
}
