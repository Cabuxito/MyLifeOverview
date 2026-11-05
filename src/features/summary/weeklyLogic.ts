import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { fromISODate, isoWeekday, shiftISODate } from '../../lib/dates'
import type { ReminderKind } from '../reminders/schedule'

/** Shape returned by public.weekly_summary (see supabase/migrations/*_weekly_summary.sql). */
export interface WeeklySummary {
  week_start: string
  week_end: string
  /** days of the week up to today (7 for past weeks) */
  days_counted: number
  habits: { scheduled: number; done: number }
  tasks: { done: number; overdue: number }
  gym: { workouts: number; minutes: number; sets: number; volume_kg: number; prs: number }
  health: {
    check_ins: number
    sleep_avg: number | null
    mood_avg: number | null
    energy_avg: number | null
    water_avg: number | null
    steps_avg: number | null
    steps_total: number | null
    weight: number | null
    weight_before: number | null
  }
  money: { connected: boolean; spent: number; income: number; top: Array<{ name: string; icon: string; spent: number }> }
  xp: number
}

/** A reminder that opens this screen is sent with the summary as its text (see public.claim_due_reminders). */
export const WEEKLY_SUMMARY_URL = '/resumen'

export const WEEKLY_SUMMARY_PRESET: { title: string; url: string; kind: ReminderKind; time: string; days: number[] } = {
  title: 'Tu semana en MyLife 📊',
  url: WEEKLY_SUMMARY_URL,
  kind: 'weekly',
  time: '19:00',
  days: [7],
}

/** Monday of the week that contains `iso`. */
export function mondayOf(iso: string): string {
  return shiftISODate(iso, -(isoWeekday(fromISODate(iso)) - 1))
}

/** "3 – 9 nov" or "27 oct – 2 nov". */
export function weekRangeLabel(startIso: string, endIso: string): string {
  const start = fromISODate(startIso)
  const end = fromISODate(endIso)
  const sameMonth = start.getMonth() === end.getMonth()
  return `${format(start, sameMonth ? 'd' : 'd MMM', { locale: es })} – ${format(end, 'd MMM', { locale: es })}`
}

/** "Esta semana", "La semana pasada" or the date range. */
export function weekTitle(weekStart: string, todayIso: string): string {
  const current = mondayOf(todayIso)
  if (weekStart === current) return 'Esta semana'
  if (weekStart === shiftISODate(current, -7)) return 'La semana pasada'
  return `Semana del ${weekRangeLabel(weekStart, shiftISODate(weekStart, 6))}`
}

/** Share of scheduled habit days completed, 0–100, or null when nothing was scheduled. */
export function habitRate(s: Pick<WeeklySummary, 'habits'>): number | null {
  return s.habits.scheduled > 0 ? Math.round((100 * s.habits.done) / s.habits.scheduled) : null
}

const ONE_DECIMAL = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 })
const WHOLE = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0, useGrouping: 'always' })

export const formatDecimal = (n: number) => ONE_DECIMAL.format(n)
export const formatWhole = (n: number) => WHOLE.format(n)

export type Trend = 'up' | 'down' | 'same'

export interface Delta {
  text: string
  trend: Trend
}

/**
 * Difference against the previous week, as shown under a figure ("+2", "−1,5 h", "+12 %").
 * `percent` compares relatively (money); otherwise the plain difference with `unit`.
 */
export function delta(
  current: number | null | undefined,
  previous: number | null | undefined,
  opts: { unit?: string; percent?: boolean; decimals?: boolean } = {},
): Delta | null {
  if (current == null || previous == null) return null
  let diff = current - previous
  if (opts.percent) {
    if (previous === 0) return null
    diff = Math.round((100 * diff) / Math.abs(previous))
  } else if (!opts.decimals) {
    diff = Math.round(diff)
  } else {
    diff = Math.round(diff * 10) / 10
  }
  if (diff === 0) return { text: 'igual', trend: 'same' }
  const unit = opts.percent ? ' %' : opts.unit ? ` ${opts.unit}` : ''
  const value = opts.decimals ? formatDecimal(Math.abs(diff)) : formatWhole(Math.abs(diff))
  return { text: `${diff > 0 ? '+' : '−'}${value}${unit}`, trend: diff > 0 ? 'up' : 'down' }
}
