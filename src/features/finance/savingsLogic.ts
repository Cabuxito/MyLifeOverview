import { differenceInCalendarDays } from 'date-fns'
import type { Tables } from '../../lib/database.types'
import { fromISODate } from '../../lib/dates'

export type SavingsGoal = Tables<'savings_goals'>
export type SavingsContribution = Tables<'savings_contributions'>

/** XP for reaching a goal (private.check_savings_goal). */
export const GOAL_XP = 150

export const GOAL_ICONS = ['🎯', '✈️', '🏠', '🚗', '💻', '🎁', '🛟', '🎓', '💍', '🏖️', '📱', '🚲'] as const

/** goal id → sum of its contributions (withdrawals are negative). */
export function contributionTotals(contributions: Pick<SavingsContribution, 'goal_id' | 'amount'>[]): Map<string, number> {
  const totals = new Map<string, number>()
  for (const c of contributions) totals.set(c.goal_id, (totals.get(c.goal_id) ?? 0) + Number(c.amount))
  return totals
}

/**
 * Money saved towards a goal: its contributions plus, for a goal linked to an account, what that account holds
 * above the starting balance (never negative). Mirrors private.savings_goal_saved.
 */
export function goalSaved(
  goal: Pick<SavingsGoal, 'account_id' | 'start_balance'>,
  contributed: number,
  accountBalance: number | null | undefined,
): number {
  const fromAccount = goal.account_id && accountBalance != null ? Math.max(0, accountBalance - Number(goal.start_balance)) : 0
  return Math.round((contributed + fromAccount) * 100) / 100
}

export interface GoalProgress {
  saved: number
  target: number
  /** 0..1 */
  ratio: number
  remaining: number
  reached: boolean
  /** what to put aside each month to arrive on time; null without a date, when reached or when the date passed */
  perMonth: number | null
  /** the date passed without reaching it */
  late: boolean
}

export function goalProgress(goal: Pick<SavingsGoal, 'target_amount' | 'target_date' | 'achieved_at'>, saved: number, todayIso: string): GoalProgress {
  const target = Number(goal.target_amount)
  const reached = goal.achieved_at != null || saved >= target
  const remaining = reached ? 0 : Math.max(0, target - saved)
  let perMonth: number | null = null
  let late = false
  if (!reached && goal.target_date) {
    const days = differenceInCalendarDays(fromISODate(goal.target_date), fromISODate(todayIso))
    if (days < 0) late = true
    else perMonth = Math.ceil(remaining / Math.max(1, Math.ceil(days / 30.4375)))
  }
  return { saved, target, ratio: target > 0 ? Math.min(1, Math.max(0, saved / target)) : 0, remaining, reached, perMonth, late }
}

export interface GoalWithProgress {
  goal: SavingsGoal
  progress: GoalProgress
}

/** Every goal, sorted, with its progress from the contributions and the linked account balances. */
export function goalsWithProgress(
  goals: SavingsGoal[],
  contributions: Pick<SavingsContribution, 'goal_id' | 'amount'>[],
  accounts: Array<{ id: string; balance: number | null }>,
  todayIso: string,
): GoalWithProgress[] {
  const totals = contributionTotals(contributions)
  const balance = new Map(accounts.map((a) => [a.id, a.balance]))
  return sortGoals(goals).map((goal) => ({
    goal,
    progress: goalProgress(goal, goalSaved(goal, totals.get(goal.id) ?? 0, goal.account_id ? balance.get(goal.account_id) : null), todayIso),
  }))
}

/** Open goals first (soonest date first, undated last), reached ones at the end. */
export function sortGoals<T extends Pick<SavingsGoal, 'achieved_at' | 'target_date' | 'created_at'>>(goals: T[]): T[] {
  return [...goals].sort((a, b) => {
    if ((a.achieved_at == null) !== (b.achieved_at == null)) return a.achieved_at == null ? -1 : 1
    if (a.target_date !== b.target_date) {
      if (!a.target_date) return 1
      if (!b.target_date) return -1
      return a.target_date < b.target_date ? -1 : 1
    }
    return a.created_at < b.created_at ? -1 : 1
  })
}
