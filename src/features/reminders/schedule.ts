import { addDays, addMonths, format, getDaysInMonth, isSameDay, set, startOfMonth } from 'date-fns'
import { es } from 'date-fns/locale'
import { isoWeekday } from '../../lib/dates'

export type ReminderKind = 'once' | 'daily' | 'weekly' | 'monthly'

export interface ReminderSchedule {
  kind: ReminderKind
  /** 'HH:MM' or 'HH:MM:SS' */
  time_of_day: string | null
  days_of_week: number[]
  day_of_month: number | null
  fire_at: string | null
}

function atTime(day: Date, time: string): Date {
  const [h, m] = time.split(':').map(Number)
  return set(day, { hours: h, minutes: m, seconds: 0, milliseconds: 0 })
}

/**
 * Next moment strictly after `after`, in the device's local time — the same rule as public.reminder_next_fire
 * (which the server applies with the reminder's stored timezone). Used for instant display before the server answers.
 */
export function nextFireAt(r: ReminderSchedule, after: Date): Date | null {
  if (r.kind === 'once') {
    const at = r.fire_at ? new Date(r.fire_at) : null
    return at && at > after ? at : null
  }
  if (!r.time_of_day) return null

  if (r.kind === 'daily' || r.kind === 'weekly') {
    for (let i = 0; i <= 8; i++) {
      const day = addDays(after, i)
      if (r.kind === 'weekly' && !r.days_of_week.includes(isoWeekday(day))) continue
      const candidate = atTime(day, r.time_of_day)
      if (candidate > after) return candidate
    }
    return null
  }

  if (!r.day_of_month) return null
  for (let i = 0; i <= 13; i++) {
    const month = addMonths(startOfMonth(after), i)
    const day = set(month, { date: Math.min(r.day_of_month, getDaysInMonth(month)) })
    const candidate = atTime(day, r.time_of_day)
    if (candidate > after) return candidate
  }
  return null
}

const hhmm = (time: string) => time.slice(0, 5)
const DAY_NAMES = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom']

export function describeSchedule(r: ReminderSchedule): string {
  switch (r.kind) {
    case 'once':
      return r.fire_at ? `Una vez · ${format(new Date(r.fire_at), "d MMM, HH:mm", { locale: es })}` : 'Una vez'
    case 'daily':
      return `Cada día a las ${hhmm(r.time_of_day ?? '')}`
    case 'weekly': {
      const days = [...r.days_of_week].sort((a, b) => a - b)
      const label =
        days.join() === '1,2,3,4,5' ? 'Entre semana' : days.join() === '6,7' ? 'Fines de semana' : days.map((d) => DAY_NAMES[d - 1]).join(', ')
      return `${label} a las ${hhmm(r.time_of_day ?? '')}`
    }
    case 'monthly':
      return `El día ${r.day_of_month} de cada mes a las ${hhmm(r.time_of_day ?? '')}`
  }
}

export function describeNext(next: Date | null, now: Date): string {
  if (!next) return 'Sin próximos avisos'
  const time = format(next, 'HH:mm')
  if (isSameDay(next, now)) return `Hoy a las ${time}`
  if (isSameDay(next, addDays(now, 1))) return `Mañana a las ${time}`
  return format(next, "EEE d MMM, HH:mm", { locale: es })
}
