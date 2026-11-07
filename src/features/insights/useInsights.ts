import { useMemo } from 'react'
import { toISODate } from '../../lib/dates'
import { useNow } from '../../lib/useNow'
import { useCategories, useTransactions } from '../finance/api'
import { useWorkouts } from '../gym/api'
import { useHabitLogs, useHabits } from '../habits/api'
import { useHealthLogs } from '../health/api'
import { findInsights, FIXED_COST_CODES } from './insightsLogic'

/** Patterns in the last weeks of data, from what the app already has in its cache. */
export function useInsights() {
  const todayIso = toISODate(useNow())
  const health = useHealthLogs()
  const workouts = useWorkouts()
  const habits = useHabits()
  const habitLogs = useHabitLogs()
  const transactions = useTransactions()
  const categories = useCategories()

  const insights = useMemo(
    () =>
      findInsights({
        todayIso,
        health: health.data,
        workouts: workouts.data,
        habits: habits.data,
        habitLogs: habitLogs.data,
        transactions: transactions.data,
        categoryKinds: new Map((categories.data ?? []).map((c) => [c.id, c.kind])),
        fixedCategoryIds: new Set((categories.data ?? []).filter((c) => c.code && FIXED_COST_CODES.includes(c.code)).map((c) => c.id)),
      }),
    [todayIso, health.data, workouts.data, habits.data, habitLogs.data, transactions.data, categories.data],
  )
  return { insights, isPending: [health, workouts, habits, habitLogs].some((q) => q.isPending) }
}
