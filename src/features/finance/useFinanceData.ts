import { useMemo } from 'react'
import { useBankAccounts, useBankConnections, useBudgets, useCategories, useTransactions } from './api'

/** Everything the finance screens need, with lookups built once per data change. */
export function useFinanceData() {
  const connections = useBankConnections()
  const accounts = useBankAccounts()
  const transactions = useTransactions()
  const categories = useCategories()
  const budgets = useBudgets()

  const categoryById = useMemo(() => new Map((categories.data ?? []).map((c) => [c.id, c])), [categories.data])
  const accountById = useMemo(() => new Map((accounts.data ?? []).map((a) => [a.id, a])), [accounts.data])
  const expenseCategories = useMemo(() => (categories.data ?? []).filter((c) => c.kind === 'expense'), [categories.data])

  const queries = [connections, accounts, transactions, categories, budgets]
  return {
    connections: connections.data ?? [],
    accounts: accounts.data ?? [],
    transactions: transactions.data ?? [],
    categories: categories.data ?? [],
    budgets: budgets.data ?? [],
    categoryById,
    accountById,
    expenseCategories,
    isPending: queries.some((q) => q.isPending),
    isError: queries.some((q) => q.isError),
    refetch: () => queries.forEach((q) => void q.refetch()),
  }
}
