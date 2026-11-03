import { addDays, format, parseISO } from 'date-fns'

/** Local calendar date as YYYY-MM-DD (the format Postgres `date` columns use). */
export function toISODate(date: Date): string {
  return format(date, 'yyyy-MM-dd')
}

/** Parses YYYY-MM-DD as local midnight (not UTC). */
export function fromISODate(iso: string): Date {
  return parseISO(iso)
}

/** ISO weekday: 1 = Monday … 7 = Sunday. */
export function isoWeekday(date: Date): number {
  const d = date.getDay()
  return d === 0 ? 7 : d
}

export function shiftISODate(iso: string, days: number): string {
  return toISODate(addDays(fromISODate(iso), days))
}

export const WEEKDAY_SHORT = ['L', 'M', 'X', 'J', 'V', 'S', 'D'] as const
