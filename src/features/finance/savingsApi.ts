import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import type { TablesUpdate } from '../../lib/database.types'
import { queryKeys } from '../../lib/queryKeys'
import { supabase } from '../../lib/supabase'
import { unwrap } from '../../lib/supabaseResult'
import { toISODate } from '../../lib/dates'
import { useNow } from '../../lib/useNow'
import { useBankAccounts } from './api'
import { goalsWithProgress, type SavingsContribution, type SavingsGoal } from './savingsLogic'

export function useSavingsGoals() {
  return useQuery({
    queryKey: queryKeys.savingsGoals,
    queryFn: async () =>
      unwrap(await supabase.from('savings_goals').select('*').is('archived_at', null).order('created_at')) as SavingsGoal[],
  })
}

export function useSavingsContributions() {
  return useQuery({
    queryKey: queryKeys.savingsContributions,
    queryFn: async () =>
      unwrap(
        await supabase.from('savings_contributions').select('*').order('date', { ascending: false }).order('created_at', { ascending: false }),
      ) as SavingsContribution[],
  })
}

// Reaching a goal is decided by the server (achieved_at, +XP), so refresh goals and the XP shown everywhere.
const settle = (qc: QueryClient) => {
  for (const key of [queryKeys.savingsGoals, queryKeys.savingsContributions, queryKeys.profile]) {
    void qc.invalidateQueries({ queryKey: key })
  }
}

export type GoalFields = Required<Pick<TablesUpdate<'savings_goals'>, 'name' | 'icon' | 'target_amount' | 'target_date' | 'account_id' | 'start_balance'>>

export function useSaveGoal() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, isNew, fields }: { id: string; isNew: boolean; fields: GoalFields }) =>
      unwrap(
        isNew
          ? await supabase.from('savings_goals').insert({ id, ...fields })
          : await supabase.from('savings_goals').update(fields).eq('id', id),
      ),
    onSettled: () => settle(qc),
  })
}

/** Archived goals leave the list but keep their history (and the XP earned). */
export function useArchiveGoal() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) =>
      unwrap(await supabase.from('savings_goals').update({ archived_at: new Date().toISOString() }).eq('id', id)),
    onSettled: () => settle(qc),
  })
}

export function useDeleteGoal() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.from('savings_goals').delete().eq('id', id)),
    onSettled: () => settle(qc),
  })
}

export function useAddContribution() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (c: { goal_id: string; amount: number; date: string; note: string | null }) =>
      unwrap(await supabase.from('savings_contributions').insert(c)),
    onSettled: () => settle(qc),
  })
}

export function useDeleteContribution() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.from('savings_contributions').delete().eq('id', id)),
    onSettled: () => settle(qc),
  })
}

/** Goals with their progress, computed the same way as the server (savingsLogic mirrors SQL). */
export function useGoalsWithProgress() {
  const now = useNow()
  const todayIso = toISODate(now)
  const goals = useSavingsGoals()
  const contributions = useSavingsContributions()
  const accounts = useBankAccounts()
  const items = goalsWithProgress(goals.data ?? [], contributions.data ?? [], accounts.data ?? [], todayIso)
  return {
    items,
    isPending: goals.isPending || contributions.isPending,
    isError: goals.isError || contributions.isError,
    refetch: () => {
      void goals.refetch()
      void contributions.refetch()
    },
  }
}
