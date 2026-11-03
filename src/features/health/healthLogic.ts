import { shiftISODate } from '../../lib/dates'

export interface CheckInLike {
  date: string
  weight_kg: number | null
  sleep_hours: number | null
  sleep_quality: number | null
  water_glasses: number | null
  steps: number | null
  mood: number | null
  energy: number | null
}

/** Same rule as private.on_health_log_change: sleep, mood and energy make a check-in complete (+10 XP). */
export function isCompleteCheckIn(log: Pick<CheckInLike, 'sleep_hours' | 'mood' | 'energy'> | undefined | null): boolean {
  return !!log && log.sleep_hours !== null && log.mood !== null && log.energy !== null
}

export const WATER_TARGET = 8

export const MOOD_FACES = ['😞', '😕', '😐', '🙂', '😄'] as const
export const MOOD_LABELS = ['Fatal', 'Regular', 'Normal', 'Bien', 'Genial'] as const
export const ENERGY_FACES = ['🪫', '😴', '🔋', '⚡', '🚀'] as const
export const ENERGY_LABELS = ['Agotado', 'Cansado', 'Normal', 'Con energía', 'A tope'] as const

/** Every day of the range (oldest first), with the day's log or null. */
export function daysInRange<T extends { date: string }>(logs: readonly T[], todayIso: string, days: number): Array<{ date: string; log: T | null }> {
  const byDate = new Map(logs.map((l) => [l.date, l]))
  return Array.from({ length: days }, (_, i) => {
    const date = shiftISODate(todayIso, i - days + 1)
    return { date, log: byDate.get(date) ?? null }
  })
}

/** Trailing moving average that skips missing days; null until there is at least one value in the window. */
export function movingAverage(values: ReadonlyArray<number | null>, window: number): Array<number | null> {
  return values.map((_, i) => {
    const slice = values.slice(Math.max(0, i - window + 1), i + 1).filter((v): v is number => v !== null)
    return slice.length ? Math.round((slice.reduce((a, b) => a + b, 0) / slice.length) * 10) / 10 : null
  })
}

export function average(values: ReadonlyArray<number | null>): number | null {
  const present = values.filter((v): v is number => v !== null)
  return present.length ? Math.round((present.reduce((a, b) => a + b, 0) / present.length) * 10) / 10 : null
}

/** Weight change between the first and last weigh-in of the range. */
export function weightChange(values: ReadonlyArray<number | null>): number | null {
  const present = values.filter((v): v is number => v !== null)
  if (present.length < 2) return null
  return Math.round((present[present.length - 1] - present[0]) * 10) / 10
}

/** Consecutive complete check-ins ending today (or yesterday if today isn't done yet). */
export function checkInStreak(logs: readonly CheckInLike[], todayIso: string): number {
  const complete = new Set(logs.filter(isCompleteCheckIn).map((l) => l.date))
  let day = complete.has(todayIso) ? todayIso : shiftISODate(todayIso, -1)
  let streak = 0
  while (complete.has(day)) {
    streak++
    day = shiftISODate(day, -1)
  }
  return streak
}
