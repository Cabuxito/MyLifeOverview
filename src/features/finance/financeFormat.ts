import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { fromISODate } from '../../lib/dates'

export type BudgetTone = 'ok' | 'near' | 'over'

/** Over budget, within 10 % of it, or comfortably below. */
export function budgetTone(spent: number, budget: number): BudgetTone {
  if (spent > budget) return 'over'
  return spent >= budget * 0.9 ? 'near' : 'ok'
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** "Noviembre 2026" for a month key ("2026-11"). */
export const monthLabel = (key: string) => capitalize(format(fromISODate(`${key}-01`), 'MMMM yyyy', { locale: es }))

/** "Martes 3 nov" for an ISO day. */
export const dayLabel = (iso: string) => capitalize(format(fromISODate(iso), 'EEEE d MMM', { locale: es }))
