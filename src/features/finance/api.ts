import { useMutation, useQuery, type QueryClient } from '@tanstack/react-query'
import { subDays } from 'date-fns'
import type { Tables } from '../../lib/database.types'
import { toISODate } from '../../lib/dates'
import { rollbackList, updateList, upsertById, type ListSnapshot } from '../../lib/optimistic'
import { mutationKeys, queryKeys } from '../../lib/queryKeys'
import { supabase } from '../../lib/supabase'
import { fetchAllPages, unwrap } from '../../lib/supabaseResult'
import type { Budget, FinanceCategory, FinanceTransaction } from './financeLogic'

export type BankConnection = Omit<Tables<'bank_connections'>, 'user_id' | 'created_at'>
export type BankAccount = Omit<Tables<'bank_accounts'>, 'user_id' | 'created_at' | 'external_uid'>
export type { Budget, FinanceCategory, FinanceTransaction }

/** Enough history for "last month", budget hints (3 months back) and the year view. */
const HISTORY_DAYS = 400

export function useBankConnections() {
  return useQuery({
    queryKey: queryKeys.bankConnections,
    queryFn: async () =>
      unwrap(
        await supabase
          .from('bank_connections')
          .select('id, aspsp_name, aspsp_country, status, valid_until, connected_at, last_synced_at, last_error')
          .order('connected_at'),
      ) as BankConnection[],
  })
}

export function useBankAccounts() {
  return useQuery({
    queryKey: queryKeys.bankAccounts,
    queryFn: async () =>
      unwrap(
        await supabase
          .from('bank_accounts')
          .select('id, connection_id, name, iban_last4, currency, balance, balance_at')
          .order('created_at'),
      ) as BankAccount[],
  })
}

export function useTransactions() {
  return useQuery({
    queryKey: queryKeys.transactions,
    queryFn: () => {
      const since = toISODate(subDays(new Date(), HISTORY_DAYS))
      return fetchAllPages<FinanceTransaction>((from, to) =>
        supabase
          .from('transactions')
          .select('id, account_id, booking_date, amount, currency, description, counterparty, status, category_id, category_source')
          .gte('booking_date', since)
          .order('booking_date', { ascending: false })
          .order('id')
          .range(from, to),
      )
    },
  })
}

export function useCategories() {
  return useQuery({
    queryKey: queryKeys.categories,
    queryFn: async () =>
      unwrap(await supabase.from('categories').select('id, code, name, icon, kind, sort_order').order('sort_order')) as FinanceCategory[],
    staleTime: 60 * 60 * 1000,
  })
}

export function useBudgets() {
  return useQuery({
    queryKey: queryKeys.budgets,
    queryFn: async () => unwrap(await supabase.from('budgets').select('id, category_id, monthly_amount')) as Budget[],
  })
}

export interface SetCategoryVars {
  transactionId: string
  categoryId: string
  applyToMerchant: boolean
}
export interface SaveBudgetVars {
  id: string
  categoryId: string
  monthlyAmount: number
}

export const useSetTransactionCategory = () =>
  useMutation<number, Error, SetCategoryVars, ListSnapshot<FinanceTransaction>>({
    mutationKey: mutationKeys.setTransactionCategory,
  })
export const useSaveBudget = () =>
  useMutation<unknown, Error, SaveBudgetVars, ListSnapshot<Budget>>({ mutationKey: mutationKeys.saveBudget })
export const useDeleteBudget = () =>
  useMutation<unknown, Error, { id: string }, ListSnapshot<Budget>>({ mutationKey: mutationKeys.deleteBudget })

export function registerFinanceMutations(qc: QueryClient) {
  qc.setMutationDefaults(mutationKeys.setTransactionCategory, {
    mutationFn: async ({ transactionId, categoryId, applyToMerchant }: SetCategoryVars) => {
      const { data, error } = await supabase.rpc('set_transaction_category', {
        p_transaction: transactionId,
        p_category: categoryId,
        p_apply_to_merchant: applyToMerchant,
      })
      if (error) throw error
      return data ?? 0
    },
    // Only the tapped row changes instantly; rows of the same merchant follow when the server answers.
    onMutate: ({ transactionId, categoryId }: SetCategoryVars) =>
      updateList<FinanceTransaction>(qc, queryKeys.transactions, (old) =>
        old.map((t) => (t.id === transactionId ? { ...t, category_id: categoryId, category_source: 'user' } : t)),
      ),
    onError: (_e: Error, _v: SetCategoryVars, ctx?: ListSnapshot<FinanceTransaction>) => rollbackList(qc, ctx),
    onSettled: () => void qc.invalidateQueries({ queryKey: queryKeys.transactions }),
  })

  qc.setMutationDefaults(mutationKeys.saveBudget, {
    // One budget per category: a full row (valid on its own) upserted on (user_id, category_id).
    mutationFn: async ({ id, categoryId, monthlyAmount }: SaveBudgetVars) =>
      unwrap(
        await supabase
          .from('budgets')
          .upsert({ id, category_id: categoryId, monthly_amount: monthlyAmount }, { onConflict: 'user_id,category_id' }),
      ),
    onMutate: ({ id, categoryId, monthlyAmount }: SaveBudgetVars) =>
      updateList<Budget>(qc, queryKeys.budgets, (old) => {
        const existing = old.find((b) => b.category_id === categoryId)
        return upsertById(old, { id: existing?.id ?? id, category_id: categoryId, monthly_amount: monthlyAmount })
      }),
    onError: (_e: Error, _v: SaveBudgetVars, ctx?: ListSnapshot<Budget>) => rollbackList(qc, ctx),
    onSettled: () => void qc.invalidateQueries({ queryKey: queryKeys.budgets }),
  })

  qc.setMutationDefaults(mutationKeys.deleteBudget, {
    mutationFn: async ({ id }: { id: string }) => unwrap(await supabase.from('budgets').delete().eq('id', id)),
    onMutate: ({ id }: { id: string }) => updateList<Budget>(qc, queryKeys.budgets, (old) => old.filter((b) => b.id !== id)),
    onError: (_e: Error, _v: { id: string }, ctx?: ListSnapshot<Budget>) => rollbackList(qc, ctx),
    onSettled: () => void qc.invalidateQueries({ queryKey: queryKeys.budgets }),
  })
}
