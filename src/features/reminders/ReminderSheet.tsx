import { format } from 'date-fns'
import { useState, type FormEvent } from 'react'
import { BottomSheet } from '../../components/BottomSheet'
import { WEEKDAY_SHORT } from '../../lib/dates'
import { WEEKLY_SUMMARY_PRESET, WEEKLY_SUMMARY_URL } from '../summary/weeklyLogic'
import { deviceTimezone, useSaveReminder, type Reminder } from './api'
import type { ReminderKind } from './schedule'

interface ReminderSheetProps {
  open: boolean
  reminder: Reminder | null
  onClose: () => void
}

const KINDS: Array<[ReminderKind, string]> = [
  ['daily', 'Cada día'],
  ['weekly', 'Días concretos'],
  ['monthly', 'Cada mes'],
  ['once', 'Una vez'],
]

const DESTINATIONS: Array<[string, string]> = [
  ['/', 'Base'],
  ['/gym', 'Forja'],
  ['/habitos', 'Misiones diarias'],
  ['/habitos?vista=tareas', 'Encargos'],
  ['/salud', 'Vitalidad'],
  [WEEKLY_SUMMARY_URL, 'Resumen semanal'],
]

const PRESETS: Array<{ label: string; title: string; url: string; kind: ReminderKind; time: string; days?: number[] }> = [
  { label: '🏋️ Gimnasio', title: 'Hora de entrenar 💪', url: '/gym', kind: 'weekly', time: '18:00', days: [1, 3, 5] },
  { label: '🩺 Check-in', title: 'Haz tu check-in de salud', url: '/salud', kind: 'daily', time: '21:30' },
  { label: '✅ Hábitos', title: 'Revisa tus hábitos de hoy', url: '/habitos', kind: 'daily', time: '20:00' },
  { label: '💧 Agua', title: 'Bebe un vaso de agua', url: '/salud', kind: 'daily', time: '11:00' },
  { ...WEEKLY_SUMMARY_PRESET, label: '📊 Resumen semanal' },
]

export function ReminderSheet({ open, reminder, onClose }: ReminderSheetProps) {
  return (
    <BottomSheet open={open} title={reminder ? 'Editar recordatorio' : 'Nuevo recordatorio'} onClose={onClose}>
      {open && <ReminderForm key={reminder?.id ?? 'new'} reminder={reminder} onDone={onClose} />}
    </BottomSheet>
  )
}

function ReminderForm({ reminder, onDone }: { reminder: Reminder | null; onDone: () => void }) {
  const save = useSaveReminder()
  const [title, setTitle] = useState(reminder?.title ?? '')
  const [body, setBody] = useState(reminder?.body ?? '')
  const [url, setUrl] = useState(reminder?.url ?? '/')
  const [kind, setKind] = useState<ReminderKind>(reminder?.kind ?? 'daily')
  const [time, setTime] = useState(reminder?.time_of_day?.slice(0, 5) ?? '09:00')
  const [days, setDays] = useState<number[]>(reminder?.days_of_week ?? [1, 2, 3, 4, 5])
  const [dayOfMonth, setDayOfMonth] = useState(reminder?.day_of_month ?? 1)
  const [onceAt, setOnceAt] = useState(() =>
    reminder?.fire_at ? format(new Date(reminder.fire_at), "yyyy-MM-dd'T'HH:mm") : format(Date.now() + 3600_000, "yyyy-MM-dd'T'HH:00"),
  )
  const [error, setError] = useState<string | null>(null)

  const applyPreset = (p: (typeof PRESETS)[number]) => {
    setTitle(p.title)
    setUrl(p.url)
    setKind(p.kind)
    setTime(p.time)
    if (p.days) setDays(p.days)
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const trimmed = title.trim()
    if (!trimmed) return setError('Escribe qué quieres que te recuerde.')
    if (kind === 'weekly' && days.length === 0) return setError('Elige al menos un día.')
    const fireAt = kind === 'once' ? new Date(onceAt) : null
    if (kind === 'once' && (!fireAt || Number.isNaN(fireAt.getTime()) || fireAt.getTime() <= Date.now())) {
      return setError('Elige una fecha y hora en el futuro.')
    }
    save.mutate({
      id: reminder?.id ?? crypto.randomUUID(),
      isNew: !reminder,
      title: trimmed.slice(0, 80),
      body: body.trim().slice(0, 200) || null,
      url,
      kind,
      time_of_day: kind === 'once' ? null : time,
      days_of_week: kind === 'weekly' ? days : [],
      day_of_month: kind === 'monthly' ? dayOfMonth : null,
      fire_at: fireAt ? fireAt.toISOString() : null,
      timezone: deviceTimezone(),
      active: true,
    })
    onDone()
  }

  const chip = (on: boolean) => `shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${on ? 'bg-ink text-bg' : 'bg-bg text-muted'}`

  return (
    <form onSubmit={submit} className="space-y-5">
      {!reminder && (
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" aria-label="Plantillas">
          {PRESETS.map((p) => (
            <button key={p.label} type="button" onClick={() => applyPreset(p)} className={chip(false)}>
              {p.label}
            </button>
          ))}
        </div>
      )}

      <label className="block">
        <span className="text-sm font-medium text-muted">Recordatorio</span>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={80}
          placeholder="Pagar el alquiler"
          className="mt-1.5 w-full rounded-2xl border border-line bg-bg px-4 py-3 focus:border-cyan focus:outline-none"
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium text-muted">Detalle (opcional)</span>
        <input
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={200}
          placeholder="Transferencia antes del día 5"
          className="mt-1.5 w-full rounded-2xl border border-line bg-bg px-4 py-3 focus:border-cyan focus:outline-none"
        />
      </label>

      <fieldset>
        <legend className="text-sm font-medium text-muted">Cuándo</legend>
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          {KINDS.map(([k, label]) => (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              onClick={() => setKind(k)}
              className={`rounded-xl py-2.5 text-sm font-semibold ${kind === k ? 'bg-lime text-bg' : 'bg-bg text-muted'}`}
            >
              {label}
            </button>
          ))}
        </div>

        {kind === 'weekly' && (
          <div className="mt-3 grid grid-cols-7 gap-1.5">
            {WEEKDAY_SHORT.map((label, i) => {
              const d = i + 1
              const on = days.includes(d)
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setDays((cur) => (on ? cur.filter((x) => x !== d) : [...cur, d].sort((a, b) => a - b)))}
                  className={`rounded-xl py-2.5 text-sm font-semibold ${on ? 'bg-cyan text-bg' : 'bg-bg text-muted'}`}
                >
                  {label}
                </button>
              )
            })}
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-3">
          {kind === 'once' ? (
            <input
              type="datetime-local"
              value={onceAt}
              onChange={(e) => setOnceAt(e.target.value)}
              aria-label="Fecha y hora"
              className="rounded-xl bg-bg px-3 py-2.5 font-semibold"
            />
          ) : (
            <>
              {kind === 'monthly' && (
                <label className="flex items-center gap-2 text-sm text-muted">
                  Día
                  <select
                    value={dayOfMonth}
                    onChange={(e) => setDayOfMonth(Number(e.target.value))}
                    className="rounded-xl bg-bg px-3 py-2.5 font-semibold text-ink"
                  >
                    {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="flex items-center gap-2 text-sm text-muted">
                a las
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="rounded-xl bg-bg px-3 py-2.5 font-semibold text-ink"
                />
              </label>
            </>
          )}
        </div>
        {kind === 'monthly' && dayOfMonth > 28 && (
          <p className="mt-2 text-xs text-muted">En los meses más cortos sonará el último día del mes.</p>
        )}
      </fieldset>

      <label className="block">
        <span className="text-sm font-medium text-muted">Al tocarlo, abrir</span>
        <select value={url} onChange={(e) => setUrl(e.target.value)} className="mt-1.5 w-full rounded-2xl border border-line bg-bg px-4 py-3">
          {DESTINATIONS.map(([path, label]) => (
            <option key={path} value={path}>
              {label}
            </option>
          ))}
        </select>
      </label>

      {error && (
        <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
      <button type="submit" className="w-full rounded-2xl bg-lime py-3.5 font-semibold text-bg shadow-glow-lime">
        {reminder ? 'Guardar cambios' : 'Crear recordatorio'}
      </button>
    </form>
  )
}
