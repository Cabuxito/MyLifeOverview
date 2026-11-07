import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { useState } from 'react'
import { BottomSheet } from '../../components/BottomSheet'
import { fromISODate, toISODate } from '../../lib/dates'
import { useNow } from '../../lib/useNow'
import { useDeleteContact, useDeletePerson, useLogContact, useSavePerson } from './api'
import {
  birthdayLine,
  CIRCLES,
  CONTACT_EVERY,
  CONTACT_KINDS,
  CONTACT_XP,
  contactLine,
  MONTH_DAYS,
  MONTHS,
  PERSON_ICONS,
  type Circle,
  type Contact,
  type ContactKind,
  type PersonView,
} from './peopleLogic'

interface PersonSheetProps {
  /** the person to show, 'new' for an empty form, null when closed */
  view: PersonView | 'new' | null
  contacts: Contact[]
  onClose: () => void
}

export function PersonSheet({ view, contacts, onClose }: PersonSheetProps) {
  return (
    <BottomSheet open={view !== null} title={view === 'new' ? 'Nueva persona' : (view?.person.name ?? '')} onClose={onClose}>
      {view === 'new' && <PersonForm view={null} onDone={onClose} />}
      {view && view !== 'new' && (
        <PersonDetail key={view.person.id} view={view} contacts={contacts.filter((c) => c.person_id === view.person.id)} onClose={onClose} />
      )}
    </BottomSheet>
  )
}

const chip = (on: boolean) =>
  `rounded-full border px-3 py-1.5 text-sm ${on ? 'border-lime bg-lime/10 text-ink' : 'border-line bg-surface-2 text-muted'}`

const KIND_ICON: Record<string, string> = { call: '📞', message: '💬', meet: '☕', other: '👋' }

function PersonDetail({ view, contacts, onClose }: { view: PersonView; contacts: Contact[]; onClose: () => void }) {
  const now = useNow()
  const log = useLogContact()
  const removeContact = useDeleteContact()
  const remove = useDeletePerson()
  const [editing, setEditing] = useState(false)
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const { person, birthday, contact } = view

  if (editing) return <PersonForm view={view} onDone={() => setEditing(false)} />

  const logContact = (kind: ContactKind) => {
    setError(null)
    log.mutate(
      { person_id: person.id, kind, date: toISODate(now), note: note.trim().slice(0, 200) || null },
      { onError: () => setError('No se pudo guardar. Comprueba tu conexión.') },
    )
    setNote('')
  }

  return (
    <div className="space-y-4 text-sm">
      <section aria-label="Resumen" className="space-y-1">
        <p className="text-muted">{CIRCLES.find((c) => c.value === person.circle)?.label}</p>
        {birthday && (
          <p className={birthday.daysUntil <= 1 ? 'font-semibold text-flame' : ''}>
            {birthdayLine(birthday)}
            {birthday.daysUntil > 14 && ` (${person.birth_day} de ${MONTHS[person.birth_month! - 1]})`}
          </p>
        )}
        <p className={contact.overdue ? 'font-semibold text-pink' : 'text-muted'}>
          {contactLine(contact)}
          {contact.overdue && ' · ¡toca hablar!'}
        </p>
        {person.notes && <p className="rounded-2xl bg-bg p-3 whitespace-pre-line">{person.notes}</p>}
      </section>

      <section aria-label="Apuntar contacto" className="space-y-2 rounded-2xl bg-bg p-3">
        <p className="font-semibold">¿Habéis hablado hoy? <span className="font-normal text-muted">+{CONTACT_XP} XP</span></p>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={200}
          aria-label="Nota del contacto"
          placeholder="Nota (opcional): de qué hablasteis…"
          className="w-full rounded-2xl border border-line bg-surface-2 px-3 py-2.5 text-base"
        />
        <div className="grid grid-cols-3 gap-2">
          {CONTACT_KINDS.map((k) => (
            <button key={k.value} type="button" onClick={() => logContact(k.value)} className="rounded-2xl bg-surface-2 py-2.5 font-semibold">
              <span aria-hidden="true">{k.icon}</span> {k.label}
            </button>
          ))}
        </div>
        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
      </section>

      {contacts.length > 0 && (
        <section aria-label="Historial">
          <h3 className="mb-1 text-xs font-semibold tracking-wider text-muted uppercase">Historial</h3>
          <ul className="divide-y divide-line">
            {contacts.slice(0, 15).map((c) => (
              <li key={c.id} className="flex items-center gap-3 py-2">
                <span aria-hidden="true">{KIND_ICON[c.kind] ?? '👋'}</span>
                <span className="w-14 shrink-0 text-xs text-muted">{format(fromISODate(c.date), 'd MMM', { locale: es })}</span>
                <span className="min-w-0 flex-1 truncate text-muted">{c.note}</span>
                <button
                  type="button"
                  onClick={() => removeContact.mutate(c.id)}
                  aria-label={`Borrar contacto del ${format(fromISODate(c.date), "d 'de' MMMM", { locale: es })}`}
                  className="px-1 text-muted"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setEditing(true)} className="rounded-2xl border border-line py-3 font-semibold">
          Editar
        </button>
        <button
          type="button"
          onClick={() => {
            if (!confirmDelete) return setConfirmDelete(true)
            remove.mutate(person.id)
            onClose()
          }}
          className="rounded-2xl border border-line py-3 font-semibold text-danger"
        >
          {confirmDelete ? '¿Seguro? Pulsa otra vez' : 'Borrar'}
        </button>
      </div>
    </div>
  )
}

function PersonForm({ view, onDone }: { view: PersonView | null; onDone: () => void }) {
  const save = useSavePerson()
  const p = view?.person
  const [icon, setIcon] = useState(p?.icon ?? PERSON_ICONS[0])
  const [name, setName] = useState(p?.name ?? '')
  const [circle, setCircle] = useState<Circle>((p?.circle as Circle) ?? 'friends')
  const [month, setMonth] = useState(p?.birth_month ? String(p.birth_month) : '')
  const [day, setDay] = useState(p?.birth_day ? String(p.birth_day) : '')
  const [year, setYear] = useState(p?.birth_year ? String(p.birth_year) : '')
  const [every, setEvery] = useState<number | null>(p ? p.contact_every_days : 30)
  const [notes, setNotes] = useState(p?.notes ?? '')
  const [error, setError] = useState<string | null>(null)
  const maxDay = month ? MONTH_DAYS[Number(month) - 1] : 31

  const submit = () => {
    const trimmed = name.trim()
    if (!trimmed) return setError('Escribe su nombre.')
    if (Boolean(month) !== Boolean(day)) return setError('Para el cumpleaños elige el día y el mes (o ninguno).')
    if (day && Number(day) > maxDay) return setError(`${MONTHS[Number(month) - 1]} no tiene ${day} días.`)
    const birthYear = year.trim() ? Number(year) : null
    const thisYear = new Date().getFullYear()
    if (birthYear !== null && (!Number.isInteger(birthYear) || birthYear < 1900 || birthYear > thisYear)) {
      return setError('El año de nacimiento no parece correcto (o déjalo vacío).')
    }
    if (birthYear !== null && !month) return setError('Para poner el año, elige también el día y el mes.')
    setError(null)
    save.mutate(
      {
        id: p?.id ?? crypto.randomUUID(),
        isNew: !p,
        fields: {
          name: trimmed.slice(0, 60),
          icon,
          circle,
          birth_month: month ? Number(month) : null,
          birth_day: day ? Number(day) : null,
          birth_year: birthYear,
          contact_every_days: every,
          notes: notes.trim().slice(0, 1000) || null,
        },
      },
      { onError: () => setError('No se pudo guardar. Comprueba tu conexión.') },
    )
    onDone()
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      className="space-y-4"
      noValidate
    >
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-muted">Icono</legend>
        <div className="flex flex-wrap gap-1.5">
          {PERSON_ICONS.map((i) => (
            <button
              key={i}
              type="button"
              aria-pressed={icon === i}
              aria-label={`Icono ${i}`}
              onClick={() => setIcon(i)}
              className={`h-10 w-10 rounded-xl border text-lg ${icon === i ? 'border-lime bg-lime/10' : 'border-line bg-surface-2'}`}
            >
              {i}
            </button>
          ))}
        </div>
      </fieldset>

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-muted">Nombre</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={60}
          autoComplete="off"
          className="w-full rounded-2xl border border-line bg-surface-2 px-4 py-3 text-base"
        />
      </label>

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-muted">Quién es</legend>
        <div className="flex flex-wrap gap-2">
          {CIRCLES.map((c) => (
            <button key={c.value} type="button" aria-pressed={circle === c.value} onClick={() => setCircle(c.value)} className={chip(circle === c.value)}>
              {c.label}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-muted">Cumpleaños (opcional)</legend>
        <div className="grid grid-cols-[4.5rem_1fr_5.5rem] gap-2">
          <select
            value={day}
            onChange={(e) => setDay(e.target.value)}
            aria-label="Día del cumpleaños"
            className="rounded-2xl border border-line bg-surface-2 px-2 py-3 text-base"
          >
            <option value="">Día</option>
            {Array.from({ length: maxDay }, (_, i) => i + 1).map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <select
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            aria-label="Mes del cumpleaños"
            className="rounded-2xl border border-line bg-surface-2 px-2 py-3 text-base"
          >
            <option value="">Mes</option>
            {MONTHS.map((m, i) => (
              <option key={m} value={i + 1}>
                {m}
              </option>
            ))}
          </select>
          <input
            value={year}
            onChange={(e) => setYear(e.target.value.replace(/\D/g, '').slice(0, 4))}
            inputMode="numeric"
            aria-label="Año de nacimiento"
            placeholder="Año"
            className="rounded-2xl border border-line bg-surface-2 px-3 py-3 text-base tabular-nums"
          />
        </div>
        <p className="mt-1 text-xs text-muted">Te avisamos el día antes a las 19:00 y el mismo día a las 9:00. El año sirve para saber cuántos cumple.</p>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-muted">Avísame si no hablamos…</legend>
        <div className="flex flex-wrap gap-2">
          {CONTACT_EVERY.map((o) => (
            <button key={o.label} type="button" aria-pressed={every === o.value} onClick={() => setEvery(o.value)} className={chip(every === o.value)}>
              {o.label}
            </button>
          ))}
        </div>
      </fieldset>

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-muted">Notas (ideas de regalo, gustos…)</span>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          maxLength={1000}
          rows={3}
          className="w-full rounded-2xl border border-line bg-surface-2 px-4 py-3 text-base"
        />
      </label>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      <button type="submit" className="w-full rounded-2xl bg-lime py-3.5 font-semibold text-bg">
        {p ? 'Guardar cambios' : 'Añadir'}
      </button>
    </form>
  )
}
