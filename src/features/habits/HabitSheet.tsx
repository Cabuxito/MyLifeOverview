import { useState, type FormEvent } from 'react'
import { BottomSheet } from '../../components/BottomSheet'
import { WEEKDAY_SHORT } from '../../lib/dates'
import { useSaveHabit, type Habit } from './api'
import { HABIT_COLORS, HABIT_ICONS, type HabitColor } from './colors'

interface HabitSheetProps {
  open: boolean
  habit: Habit | null
  nextSortOrder: number
  onClose: () => void
}

export function HabitSheet({ open, habit, nextSortOrder, onClose }: HabitSheetProps) {
  return (
    <BottomSheet open={open} title={habit ? 'Editar hábito' : 'Nuevo hábito'} onClose={onClose}>
      {/* Remount per habit so the form starts from that habit's values. */}
      {open && <HabitForm key={habit?.id ?? 'new'} habit={habit} nextSortOrder={nextSortOrder} onDone={onClose} />}
    </BottomSheet>
  )
}

function HabitForm({ habit, nextSortOrder, onDone }: { habit: Habit | null; nextSortOrder: number; onDone: () => void }) {
  const save = useSaveHabit()
  const [name, setName] = useState(habit?.name ?? '')
  const [icon, setIcon] = useState(habit?.icon ?? HABIT_ICONS[0])
  const [color, setColor] = useState<HabitColor>((habit?.color as HabitColor) ?? 'lime')
  const [days, setDays] = useState<number[]>(habit?.days_of_week ?? [1, 2, 3, 4, 5, 6, 7])
  const [target, setTarget] = useState(habit?.target_per_day ?? 1)
  const [confirmArchive, setConfirmArchive] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const toggleDay = (d: number) =>
    setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d].sort((a, b) => a - b)))

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return setError('Ponle un nombre.')
    if (days.length === 0) return setError('Elige al menos un día.')
    save.mutate({
      id: habit?.id ?? crypto.randomUUID(),
      name: trimmed.slice(0, 60),
      icon,
      color,
      days_of_week: days,
      target_per_day: target,
      ...(habit ? {} : { sort_order: nextSortOrder }),
    })
    onDone()
  }

  const archive = () => {
    if (!habit) return
    if (!confirmArchive) return setConfirmArchive(true)
    save.mutate({ ...habit, archived_at: new Date().toISOString() })
    onDone()
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <label className="block">
        <span className="text-sm font-medium text-muted">Nombre</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={60}
          placeholder="Leer 20 minutos"
          autoFocus={!habit}
          className="mt-1.5 w-full rounded-2xl border border-line bg-bg px-4 py-3 focus:border-cyan focus:outline-none"
        />
      </label>

      <fieldset>
        <legend className="text-sm font-medium text-muted">Icono</legend>
        <div className="mt-2 grid grid-cols-10 gap-1.5">
          {HABIT_ICONS.map((i) => (
            <button
              key={i}
              type="button"
              onClick={() => setIcon(i)}
              aria-label={`Icono ${i}`}
              aria-pressed={icon === i}
              className={`aspect-square rounded-xl text-lg ${icon === i ? 'bg-surface-2 ring-2 ring-cyan' : 'bg-bg'}`}
            >
              {i}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-sm font-medium text-muted">Color</legend>
        <div className="mt-2 flex gap-3">
          {(Object.keys(HABIT_COLORS) as HabitColor[]).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColor(c)}
              aria-label={`Color ${c}`}
              aria-pressed={color === c}
              className={`h-9 w-9 rounded-full ${color === c ? 'ring-2 ring-ink ring-offset-2 ring-offset-surface' : ''}`}
              style={{ background: HABIT_COLORS[c] }}
            />
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-sm font-medium text-muted">Días</legend>
        <div className="mt-2 grid grid-cols-7 gap-1.5">
          {WEEKDAY_SHORT.map((label, i) => {
            const d = i + 1
            const on = days.includes(d)
            return (
              <button
                key={d}
                type="button"
                onClick={() => toggleDay(d)}
                aria-pressed={on}
                className={`rounded-xl py-2.5 text-sm font-semibold ${on ? 'bg-lime text-bg' : 'bg-bg text-muted'}`}
              >
                {label}
              </button>
            )
          })}
        </div>
      </fieldset>

      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-muted">Veces al día</span>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setTarget((t) => Math.max(1, t - 1))}
            aria-label="Menos veces"
            className="h-9 w-9 rounded-full bg-bg text-lg"
          >
            −
          </button>
          <span className="w-6 text-center text-lg font-semibold" aria-live="polite">
            {target}
          </span>
          <button
            type="button"
            onClick={() => setTarget((t) => Math.min(20, t + 1))}
            aria-label="Más veces"
            className="h-9 w-9 rounded-full bg-bg text-lg"
          >
            +
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}

      <button type="submit" className="w-full rounded-2xl bg-lime py-3.5 font-semibold text-bg shadow-glow-lime">
        {habit ? 'Guardar cambios' : 'Crear hábito'}
      </button>

      {habit && (
        <button type="button" onClick={archive} className="w-full py-2 text-sm font-medium text-danger">
          {confirmArchive ? 'Toca otra vez para archivarlo' : 'Archivar hábito'}
        </button>
      )}
    </form>
  )
}
