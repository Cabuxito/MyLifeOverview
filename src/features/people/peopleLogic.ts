import { differenceInCalendarDays, format } from 'date-fns'
import { es } from 'date-fns/locale'
import type { Tables } from '../../lib/database.types'
import { fromISODate, toISODate } from '../../lib/dates'

export type Person = Tables<'people'>
export type Contact = Tables<'people_contacts'>
export type Circle = 'partner' | 'family' | 'friends' | 'work' | 'other'
export type ContactKind = 'call' | 'message' | 'meet' | 'other'

/** XP for logging a contact (once per person and day, private.after_contact_write). */
export const CONTACT_XP = 10

export const CIRCLES: Array<{ value: Circle; label: string }> = [
  { value: 'partner', label: '💞 Pareja' },
  { value: 'family', label: '🏡 Familia' },
  { value: 'friends', label: '🫶 Amigos' },
  { value: 'work', label: '💼 Trabajo' },
  { value: 'other', label: '✨ Otros' },
]

export const CONTACT_EVERY: Array<{ value: number | null; label: string }> = [
  { value: null, label: 'Sin aviso' },
  { value: 14, label: 'Cada 2 semanas' },
  { value: 30, label: 'Cada mes' },
  { value: 60, label: 'Cada 2 meses' },
  { value: 90, label: 'Cada 3 meses' },
  { value: 180, label: 'Cada 6 meses' },
]

export const CONTACT_KINDS: Array<{ value: ContactKind; label: string; icon: string }> = [
  { value: 'call', label: 'Llamada', icon: '📞' },
  { value: 'message', label: 'Mensaje', icon: '💬' },
  { value: 'meet', label: 'En persona', icon: '☕' },
]

export const PERSON_ICONS = ['🙂', '👩', '👨', '👧', '👦', '👵', '👴', '💞', '🧑‍💻', '🐶', '⭐', '🎸'] as const

export const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** Days in each month, February with 29 (a birthday on the 29th is allowed). */
export const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

/** The birthday in a given year; 29 February falls on the 28th in other years. Mirrors private.birthday_in. */
export function birthdayIn(year: number, month: number, day: number): Date {
  const last = new Date(year, month, 0).getDate()
  return new Date(year, month - 1, Math.min(day, last))
}

export interface NextBirthday {
  iso: string
  daysUntil: number
  /** age reached that day, when the year of birth is known */
  turns: number | null
}

export function nextBirthday(person: Pick<Person, 'birth_month' | 'birth_day' | 'birth_year'>, todayIso: string): NextBirthday | null {
  if (!person.birth_month || !person.birth_day) return null
  const today = fromISODate(todayIso)
  let date = birthdayIn(today.getFullYear(), person.birth_month, person.birth_day)
  if (differenceInCalendarDays(date, today) < 0) date = birthdayIn(today.getFullYear() + 1, person.birth_month, person.birth_day)
  return {
    iso: toISODate(date),
    daysUntil: differenceInCalendarDays(date, today),
    turns: person.birth_year ? date.getFullYear() - person.birth_year : null,
  }
}

/** "hoy", "mañana", "en 5 días", "el 12 de marzo". */
export function birthdayWhen(next: NextBirthday): string {
  if (next.daysUntil === 0) return 'hoy'
  if (next.daysUntil === 1) return 'mañana'
  if (next.daysUntil <= 14) return `en ${next.daysUntil} días`
  return `el ${format(fromISODate(next.iso), "d 'de' MMMM", { locale: es })}`
}

/** person id → date of the latest contact. */
export function lastContacts(contacts: Pick<Contact, 'person_id' | 'date'>[]): Map<string, string> {
  const last = new Map<string, string>()
  for (const c of contacts) if (!last.has(c.person_id) || last.get(c.person_id)! < c.date) last.set(c.person_id, c.date)
  return last
}

/** "hoy", "ayer", "hace 5 días", "hace 3 semanas", "hace 2 meses". */
export function sinceText(days: number): string {
  if (days <= 0) return 'hoy'
  if (days === 1) return 'ayer'
  if (days < 14) return `hace ${days} días`
  if (days < 60) return `hace ${Math.round(days / 7)} semanas`
  return `hace ${Math.round(days / 30)} meses`
}

export interface ContactStatus {
  /** days since the last contact, null if none was ever logged */
  daysSince: number | null
  /** past the chosen cadence (counted from when the person was added if there is no contact yet) */
  overdue: boolean
  /** days past the cadence, for sorting */
  overdueBy: number
}

export function contactStatus(
  person: Pick<Person, 'contact_every_days' | 'created_at'>,
  lastIso: string | undefined,
  todayIso: string,
): ContactStatus {
  const today = fromISODate(todayIso)
  const daysSince = lastIso ? differenceInCalendarDays(today, fromISODate(lastIso)) : null
  const reference = daysSince ?? differenceInCalendarDays(today, new Date(person.created_at))
  const overdueBy = person.contact_every_days ? reference - person.contact_every_days : 0
  return { daysSince, overdue: person.contact_every_days != null && overdueBy >= 0, overdueBy }
}

export interface PersonView {
  person: Person
  birthday: NextBirthday | null
  contact: ContactStatus
  lastContact: string | undefined
}

export function peopleView(people: Person[], contacts: Pick<Contact, 'person_id' | 'date'>[], todayIso: string): PersonView[] {
  const last = lastContacts(contacts)
  return [...people]
    .sort((a, b) => a.name.localeCompare(b.name, 'es'))
    .map((person) => ({
      person,
      birthday: nextBirthday(person, todayIso),
      contact: contactStatus(person, last.get(person.id), todayIso),
      lastContact: last.get(person.id),
    }))
}

/** Birthdays within `days`, soonest first. */
export const upcomingBirthdays = (views: PersonView[], days: number) =>
  views.filter((v) => v.birthday && v.birthday.daysUntil <= days).sort((a, b) => a.birthday!.daysUntil - b.birthday!.daysUntil)

/** People past their cadence, longest overdue first. */
export const overdueContacts = (views: PersonView[]) =>
  views.filter((v) => v.contact.overdue).sort((a, b) => b.contact.overdueBy - a.contact.overdueBy)

/** "🎂 hoy · cumple 30" / "🎂 el 12 de marzo". */
export function birthdayLine(b: NextBirthday): string {
  return `🎂 ${birthdayWhen(b)}${b.turns != null ? ` · cumple ${b.turns}` : ''}`
}

/** "Hablasteis hace 3 semanas" / "Aún sin contacto". */
export function contactLine(c: ContactStatus): string {
  return c.daysSince == null ? 'Aún sin contacto apuntado' : `Último contacto ${sinceText(c.daysSince)}`
}
