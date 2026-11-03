import { differenceInCalendarDays } from 'date-fns'
import { fromISODate } from '../../lib/dates'

export type SubscriptionCycle = 'monthly' | 'yearly'
export type SubscriptionStatus = 'suggested' | 'active' | 'dismissed'

export interface Subscription {
  id: string
  name: string
  /** null = added by hand, not linked to bank charges */
  merchant_key: string | null
  amount: number
  currency: string
  cycle: SubscriptionCycle
  next_charge_date: string
  last_charge_date: string | null
  status: SubscriptionStatus
  remind_days_before: number | null
}

/** Days after the expected date before a linked subscription counts as "charge not seen" (banks book late). */
export const OVERDUE_GRACE_DAYS = 5

export const REMIND_OPTIONS: Array<{ value: number | null; label: string }> = [
  { value: null, label: 'Sin aviso' },
  { value: 1, label: '1 día antes' },
  { value: 2, label: '2 días antes' },
  { value: 3, label: '3 días antes' },
  { value: 7, label: '1 semana antes' },
]

/** What one subscription costs per month (yearly ones spread over 12). */
export const monthlyCost = (sub: Pick<Subscription, 'amount' | 'cycle'>) =>
  sub.cycle === 'yearly' ? sub.amount / 12 : sub.amount

export interface SubscriptionTotals {
  monthly: number
  yearly: number
  count: number
}

/** Totals of the active subscriptions. */
export function subscriptionTotals(subs: Subscription[]): SubscriptionTotals {
  const active = subs.filter((s) => s.status === 'active')
  const monthly = active.reduce((sum, s) => sum + monthlyCost(s), 0)
  return { monthly: round2(monthly), yearly: round2(monthly * 12), count: active.length }
}

/** Active subscriptions, next charge first. */
export function upcomingCharges(subs: Subscription[]): Subscription[] {
  return subs
    .filter((s) => s.status === 'active')
    .sort((a, b) => a.next_charge_date.localeCompare(b.next_charge_date) || a.name.localeCompare(b.name))
}

/** Calendar days from today to the next charge (negative once it has passed). */
export const daysUntilCharge = (sub: Pick<Subscription, 'next_charge_date'>, now: Date) =>
  differenceInCalendarDays(fromISODate(sub.next_charge_date), now)

/** A bank-linked subscription whose expected charge has not shown up — maybe it was cancelled. */
export const chargeNotSeen = (sub: Pick<Subscription, 'merchant_key' | 'next_charge_date'>, now: Date) =>
  sub.merchant_key !== null && daysUntilCharge(sub, now) < -OVERDUE_GRACE_DAYS

/** "Hoy", "Mañana", "En 5 días", "Hace 3 días". */
export function chargeWhen(days: number): string {
  if (days === 0) return 'Hoy'
  if (days === 1) return 'Mañana'
  if (days === -1) return 'Ayer'
  return days > 0 ? `En ${days} días` : `Hace ${-days} días`
}

export const cycleLabel = (cycle: SubscriptionCycle) => (cycle === 'yearly' ? 'al año' : 'al mes')

const round2 = (n: number) => Math.round(n * 100) / 100
