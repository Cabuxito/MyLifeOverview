import type { ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ListSkeleton, LoadError } from '../../components/LoadStates'
import { usePeopleView } from './api'
import { birthdayLine, CIRCLES, CONTACT_XP, contactLine, overdueContacts, upcomingBirthdays, type PersonView } from './peopleLogic'
import { PersonSheet } from './PersonSheet'

export function PersonRow({ view, detail, onSelect }: { view: PersonView; detail: string; onSelect: () => void }) {
  return (
    <button type="button" onClick={onSelect} className="flex w-full items-center gap-3 py-2.5 text-left">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-xl" aria-hidden="true">
        {view.person.icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{view.person.name}</span>
        <span className="block truncate text-xs text-muted">{detail}</span>
      </span>
      <span className="text-muted" aria-hidden="true">
        ›
      </span>
    </button>
  )
}

export function PeoplePage() {
  const data = usePeopleView()
  // ?p=<id> opens that person (birthday notifications link here); ?p=nueva opens the empty form
  const [params, setParams] = useSearchParams()
  const selected = params.get('p')
  const open = (id: string | null) => setParams(id ? { p: id } : {}, { replace: true })
  const view = selected === 'nueva' ? 'new' : (data.views.find((v) => v.person.id === selected) ?? null)

  const birthdays = upcomingBirthdays(data.views, 30)
  const overdue = overdueContacts(data.views)

  return (
    <>
      <header className="flex items-end justify-between gap-4 px-5 pt-6 pb-4">
        <div>
          <Link to="/perfil" className="text-xs font-semibold tracking-wider text-muted uppercase">
            ‹ Estado
          </Link>
          <h1 className="font-display text-3xl font-bold tracking-tight">Personas</h1>
        </div>
        <button type="button" onClick={() => open('nueva')} className="rounded-full bg-lime px-4 py-2 text-sm font-semibold text-bg">
          + Añadir
        </button>
      </header>

      <div className="space-y-4 pb-4">
        {data.isPending ? (
          <ListSkeleton />
        ) : data.isError ? (
          <LoadError onRetry={data.refetch} />
        ) : data.views.length === 0 ? (
          <section className="mx-5 rounded-3xl border border-line bg-surface p-5 text-center">
            <p className="text-3xl" aria-hidden="true">
              👥
            </p>
            <p className="mt-2 font-semibold">Las personas que te importan</p>
            <p className="mt-1 text-sm text-muted">
              Apunta sus cumpleaños para que te avisemos a tiempo, y cada cuánto quieres hablar con ellas. Cada contacto apuntado da +{CONTACT_XP} XP.
            </p>
            <button type="button" onClick={() => open('nueva')} className="mt-4 w-full rounded-2xl bg-lime py-3 font-semibold text-bg">
              Añadir a alguien
            </button>
          </section>
        ) : (
          <>
            {birthdays.length > 0 && (
              <Section title="🎂 Próximos cumpleaños">
                {birthdays.map((v) => (
                  <li key={v.person.id}>
                    <PersonRow view={v} detail={birthdayLine(v.birthday!)} onSelect={() => open(v.person.id)} />
                  </li>
                ))}
              </Section>
            )}
            {overdue.length > 0 && (
              <Section title="💬 Toca hablar">
                {overdue.map((v) => (
                  <li key={v.person.id}>
                    <PersonRow view={v} detail={contactLine(v.contact)} onSelect={() => open(v.person.id)} />
                  </li>
                ))}
              </Section>
            )}
            {CIRCLES.map((c) => {
              const members = data.views.filter((v) => v.person.circle === c.value)
              if (members.length === 0) return null
              return (
                <Section key={c.value} title={c.label}>
                  {members.map((v) => (
                    <li key={v.person.id}>
                      <PersonRow
                        view={v}
                        detail={[v.birthday ? birthdayLine(v.birthday) : null, contactLine(v.contact)].filter(Boolean).join(' · ')}
                        onSelect={() => open(v.person.id)}
                      />
                    </li>
                  ))}
                </Section>
              )
            })}
          </>
        )}
      </div>

      <PersonSheet view={view} contacts={data.contacts} onClose={() => open(null)} />
    </>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="mx-5">
      <h2 className="mb-1 text-xs font-semibold tracking-wider text-muted uppercase">{title}</h2>
      <ul className="divide-y divide-line rounded-3xl border border-line bg-surface px-4">{children}</ul>
    </section>
  )
}
