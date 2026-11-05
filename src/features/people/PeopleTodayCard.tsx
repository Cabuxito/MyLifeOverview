import { Link } from 'react-router'
import { toISODate } from '../../lib/dates'
import { useNow } from '../../lib/useNow'
import { useLogContact, usePeopleView } from './api'
import { birthdayLine, contactLine, overdueContacts, upcomingBirthdays } from './peopleLogic'

/** «Hoy» card: birthdays this week and who is overdue for a chat. Hidden when there is nothing to show. */
export function PeopleTodayCard() {
  const now = useNow()
  const data = usePeopleView()
  const log = useLogContact()
  if (data.isPending || data.isError) return null
  const birthdays = upcomingBirthdays(data.views, 7)
  const overdue = overdueContacts(data.views).slice(0, Math.max(0, 3 - birthdays.length))
  if (birthdays.length === 0 && overdue.length === 0) return null

  return (
    <section aria-label="Personas" className="mx-5 rounded-3xl border border-line bg-surface p-4">
      <div className="mb-1 flex items-center justify-between">
        <h2 className="text-xs font-semibold tracking-wider text-muted uppercase">👥 Personas</h2>
        <Link to="/personas" className="text-xs font-semibold text-cyan">
          Ver
        </Link>
      </div>
      <ul className="divide-y divide-line">
        {birthdays.map((v) => (
          <li key={v.person.id}>
            <Link to={`/personas?p=${v.person.id}`} className="flex items-center gap-3 py-2">
              <span aria-hidden="true">{v.person.icon}</span>
              <span className="min-w-0 flex-1 truncate font-medium">{v.person.name}</span>
              <span className={`text-sm ${v.birthday!.daysUntil <= 1 ? 'font-semibold text-flame' : 'text-muted'}`}>
                {birthdayLine(v.birthday!)}
              </span>
            </Link>
          </li>
        ))}
        {overdue.map((v) => (
          <li key={v.person.id} className="flex items-center gap-3 py-2">
            <span aria-hidden="true">{v.person.icon}</span>
            <Link to={`/personas?p=${v.person.id}`} className="min-w-0 flex-1">
              <span className="block truncate font-medium">{v.person.name}</span>
              <span className="block text-xs text-pink">{contactLine(v.contact)}</span>
            </Link>
            <button
              type="button"
              onClick={() => log.mutate({ person_id: v.person.id, kind: 'other', date: toISODate(now), note: null })}
              className="rounded-full bg-surface-2 px-3 py-1.5 text-xs font-semibold text-cyan"
            >
              Hablamos hoy
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
