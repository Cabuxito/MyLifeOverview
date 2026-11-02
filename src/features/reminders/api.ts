import { useMutation, useQuery, type QueryClient } from '@tanstack/react-query'
import type { Tables } from '../../lib/database.types'
import { rollbackList, updateList, upsertById, type ListSnapshot } from '../../lib/optimistic'
import { mutationKeys, queryKeys } from '../../lib/queryKeys'
import { supabase } from '../../lib/supabase'
import { unwrap } from '../../lib/supabaseResult'
import { nextFireAt, type ReminderKind } from './schedule'

export type Reminder = Omit<Tables<'reminders'>, 'kind'> & { kind: ReminderKind }

/** The fields the app may write; next_fire_at / last_fired_at are maintained by the server. */
export type ReminderFields = Pick<
  Reminder,
  'title' | 'body' | 'url' | 'kind' | 'time_of_day' | 'days_of_week' | 'day_of_month' | 'fire_at' | 'timezone' | 'active'
>

export interface ReminderDraft extends ReminderFields {
  id: string
  isNew: boolean
}

export function useReminders() {
  return useQuery({
    queryKey: queryKeys.reminders,
    queryFn: async () =>
      unwrap(await supabase.from('reminders').select('*').order('created_at')) as Reminder[],
  })
}

export const useSaveReminder = () =>
  useMutation<unknown, Error, ReminderDraft, ListSnapshot<Reminder>>({ mutationKey: mutationKeys.saveReminder })
export const useDeleteReminder = () =>
  useMutation<unknown, Error, { id: string }, ListSnapshot<Reminder>>({ mutationKey: mutationKeys.deleteReminder })

const UNIQUE_VIOLATION = '23505'

export function registerReminderMutations(qc: QueryClient) {
  qc.setMutationDefaults(mutationKeys.saveReminder, {
    // Insert vs update (not upsert): the app has UPDATE rights only on the editable columns.
    mutationFn: async ({ id, isNew, ...fields }: ReminderDraft) => {
      if (isNew) {
        const { error } = await supabase.from('reminders').insert({ id, ...fields })
        // A replayed offline insert that already reached the server is fine.
        if (error && error.code !== UNIQUE_VIOLATION) throw error
        return null
      }
      return unwrap(await supabase.from('reminders').update(fields).eq('id', id))
    },
    onMutate: ({ id, isNew: _isNew, ...fields }: ReminderDraft) =>
      updateList<Reminder>(qc, queryKeys.reminders, (old) => {
        const existing = old.find((r) => r.id === id)
        const next = fields.active ? nextFireAt(fields, new Date()) : null
        const merged: Reminder = {
          user_id: '',
          created_at: new Date().toISOString(),
          last_fired_at: null,
          ...existing,
          ...fields,
          id,
          next_fire_at: next ? next.toISOString() : null,
        }
        return upsertById(old, merged)
      }),
    onError: (_e: Error, _v: ReminderDraft, ctx?: ListSnapshot<Reminder>) => rollbackList(qc, ctx),
    onSettled: () => void qc.invalidateQueries({ queryKey: queryKeys.reminders }),
  })

  qc.setMutationDefaults(mutationKeys.deleteReminder, {
    mutationFn: async ({ id }: { id: string }) => unwrap(await supabase.from('reminders').delete().eq('id', id)),
    onMutate: ({ id }: { id: string }) => updateList<Reminder>(qc, queryKeys.reminders, (old) => old.filter((r) => r.id !== id)),
    onError: (_e: Error, _v: { id: string }, ctx?: ListSnapshot<Reminder>) => rollbackList(qc, ctx),
    onSettled: () => void qc.invalidateQueries({ queryKey: queryKeys.reminders }),
  })
}

export function deviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Copenhagen'
  } catch {
    return 'Europe/Copenhagen'
  }
}
