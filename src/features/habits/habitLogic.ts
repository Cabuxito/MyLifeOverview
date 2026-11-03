import { fromISODate, isoWeekday, shiftISODate, toISODate } from '../../lib/dates'

export interface HabitSchedule {
  days_of_week: number[]
  target_per_day: number
  created_at: string
}

/** Completion count per ISO date for one habit. */
export type LogCounts = ReadonlyMap<string, number>

export function isScheduledOn(habit: Pick<HabitSchedule, 'days_of_week'>, iso: string): boolean {
  return habit.days_of_week.includes(isoWeekday(fromISODate(iso)))
}

export function isDoneOn(habit: Pick<HabitSchedule, 'target_per_day'>, counts: LogCounts, iso: string): boolean {
  return (counts.get(iso) ?? 0) >= habit.target_per_day
}

export interface Streak {
  current: number
  best: number
}

const MAX_LOOKBACK_DAYS = 800

/**
 * Same rule as private.habit_streak in SQL: consecutive scheduled days completed; unscheduled days are skipped.
 * Today still counts as "in progress": an unfinished today does not break the current streak.
 */
export function computeStreak(habit: HabitSchedule, counts: LogCounts, todayIso: string): Streak {
  const start = toISODate(new Date(habit.created_at))
  const earliestLog = [...counts.keys()].sort()[0]
  const firstDay = earliestLog && earliestLog < start ? earliestLog : start

  let current = 0
  let currentOpen = true
  let run = 0
  let best = 0

  // Walk backwards from today.
  let day = todayIso
  for (let i = 0; i < MAX_LOOKBACK_DAYS && day >= firstDay; i++, day = shiftISODate(day, -1)) {
    if (!isScheduledOn(habit, day)) continue
    const done = isDoneOn(habit, counts, day)
    if (done) {
      run++
      if (currentOpen) current = run
    } else if (!(day === todayIso && i === 0)) {
      currentOpen = false
      best = Math.max(best, run)
      run = 0
    }
  }
  best = Math.max(best, run, current)
  return { current, best }
}

export interface HeatCell {
  iso: string
  scheduled: boolean
  /** 0..1 completion ratio for the day */
  ratio: number
  future: boolean
}

/** Columns of 7 days (Mon→Sun) covering the last `weeks` weeks up to the week containing today. */
export function heatmap(habit: HabitSchedule, counts: LogCounts, todayIso: string, weeks = 12): HeatCell[][] {
  const today = fromISODate(todayIso)
  const mondayThisWeek = shiftISODate(todayIso, -(isoWeekday(today) - 1))
  const firstMonday = shiftISODate(mondayThisWeek, -7 * (weeks - 1))
  const columns: HeatCell[][] = []
  for (let w = 0; w < weeks; w++) {
    const col: HeatCell[] = []
    for (let d = 0; d < 7; d++) {
      const iso = shiftISODate(firstMonday, w * 7 + d)
      col.push({
        iso,
        scheduled: isScheduledOn(habit, iso),
        ratio: Math.min(1, (counts.get(iso) ?? 0) / habit.target_per_day),
        future: iso > todayIso,
      })
    }
    columns.push(col)
  }
  return columns
}

export function describeDays(days: number[]): string {
  const sorted = [...days].sort()
  if (sorted.length === 7) return 'Todos los días'
  if (sorted.join() === '1,2,3,4,5') return 'Entre semana'
  if (sorted.join() === '6,7') return 'Fines de semana'
  const names = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom']
  return sorted.map((d) => names[d - 1]).join(', ')
}
