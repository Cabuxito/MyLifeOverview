import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import type { TablesUpdate } from '../../lib/database.types'
import { toISODate } from '../../lib/dates'
import { queryKeys } from '../../lib/queryKeys'
import { supabase } from '../../lib/supabase'
import { unwrap } from '../../lib/supabaseResult'
import { useNow } from '../../lib/useNow'
import { peopleView, type Contact, type ContactKind, type Person } from './peopleLogic'

export function usePeople() {
  return useQuery({
    queryKey: queryKeys.people,
    queryFn: async () => unwrap(await supabase.from('people').select('*').order('name')) as Person[],
  })
}

export function usePeopleContacts() {
  return useQuery({
    queryKey: queryKeys.peopleContacts,
    queryFn: async () =>
      unwrap(
        await supabase.from('people_contacts').select('*').order('date', { ascending: false }).order('created_at', { ascending: false }),
      ) as Contact[],
  })
}

/** People with their next birthday and contact status, A–Z. */
export function usePeopleView() {
  const now = useNow()
  const people = usePeople()
  const contacts = usePeopleContacts()
  return {
    views: peopleView(people.data ?? [], contacts.data ?? [], toISODate(now)),
    contacts: contacts.data ?? [],
    isPending: people.isPending || contacts.isPending,
    isError: people.isError || contacts.isError,
    refetch: () => {
      void people.refetch()
      void contacts.refetch()
    },
  }
}

// Birthdays schedule push reminders and contacts give XP on the server: refresh those too.
const settle = (qc: QueryClient) => {
  for (const key of [queryKeys.people, queryKeys.peopleContacts, queryKeys.profile, queryKeys.reminders]) {
    void qc.invalidateQueries({ queryKey: key })
  }
}

export type PersonFields = Required<
  Pick<TablesUpdate<'people'>, 'name' | 'icon' | 'circle' | 'birth_month' | 'birth_day' | 'birth_year' | 'contact_every_days' | 'notes'>
>

export function useSavePerson() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, isNew, fields }: { id: string; isNew: boolean; fields: PersonFields }) =>
      unwrap(isNew ? await supabase.from('people').insert({ id, ...fields }) : await supabase.from('people').update(fields).eq('id', id)),
    onSettled: () => settle(qc),
  })
}

export function useDeletePerson() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.from('people').delete().eq('id', id)),
    onSettled: () => settle(qc),
  })
}

export function useLogContact() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (c: { person_id: string; kind: ContactKind; date: string; note: string | null }) =>
      unwrap(await supabase.from('people_contacts').insert(c)),
    onSettled: () => settle(qc),
  })
}

export function useDeleteContact() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.from('people_contacts').delete().eq('id', id)),
    onSettled: () => settle(qc),
  })
}
