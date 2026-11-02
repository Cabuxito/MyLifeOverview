import { useState, type FormEvent } from 'react'
import { BottomSheet } from '../../components/BottomSheet'
import { WEEKDAY_SHORT } from '../../lib/dates'
import { DEFAULT_REST_SECONDS, useExercises, useSaveRoutine, type Routine, type RoutineItem } from './api'
import { ExercisePicker } from './ExercisePicker'

interface RoutineSheetProps {
  open: boolean
  routine: Routine | null
  nextSortOrder: number
  onClose: () => void
}

export function RoutineSheet({ open, routine, nextSortOrder, onClose }: RoutineSheetProps) {
  return (
    <BottomSheet open={open} title={routine ? 'Editar rutina' : 'Nueva rutina'} onClose={onClose}>
      {open && <RoutineForm key={routine?.id ?? 'new'} routine={routine} nextSortOrder={nextSortOrder} onDone={onClose} />}
    </BottomSheet>
  )
}

function NumberField({ label, value, onChange, min, max }: { label: string; value: number; onChange: (n: number) => void; min: number; max: number }) {
  return (
    <label className="flex flex-col items-center">
      <input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Math.max(min, Math.min(max, Number(e.target.value) || min)))}
        className="w-12 rounded-lg bg-bg py-1 text-center font-semibold"
        aria-label={label}
      />
      <span className="text-[10px] text-muted">{label}</span>
    </label>
  )
}

function RoutineForm({ routine, nextSortOrder, onDone }: { routine: Routine | null; nextSortOrder: number; onDone: () => void }) {
  const save = useSaveRoutine()
  const { data: exercises = [] } = useExercises()
  const names = new Map(exercises.map((e) => [e.id, e.name]))
  const [name, setName] = useState(routine?.name ?? '')
  const [days, setDays] = useState<number[]>(routine?.days_of_week ?? [])
  const [items, setItems] = useState<RoutineItem[]>(routine?.items ?? [])
  const [picking, setPicking] = useState(false)
  const [confirmArchive, setConfirmArchive] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const patch = (i: number, p: Partial<RoutineItem>) => setItems((cur) => cur.map((it, j) => (j === i ? { ...it, ...p } : it)))
  const move = (i: number, dir: -1 | 1) =>
    setItems((cur) => {
      const j = i + dir
      if (j < 0 || j >= cur.length) return cur
      const next = [...cur]
      ;[next[i], next[j]] = [next[j], next[i]]
      return next
    })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setError('Ponle un nombre a la rutina.')
    if (items.length === 0) return setError('Añade al menos un ejercicio.')
    save.mutate({
      id: routine?.id ?? crypto.randomUUID(),
      name: name.trim().slice(0, 60),
      days_of_week: days,
      items,
      ...(routine ? {} : { sort_order: nextSortOrder }),
    })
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
          placeholder="Pecho y tríceps"
          className="mt-1.5 w-full rounded-2xl border border-line bg-bg px-4 py-3 focus:border-cyan focus:outline-none"
        />
      </label>

      <fieldset>
        <legend className="text-sm font-medium text-muted">Qué días toca (opcional)</legend>
        <div className="mt-2 grid grid-cols-7 gap-1.5">
          {WEEKDAY_SHORT.map((label, i) => {
            const d = i + 1
            const on = days.includes(d)
            return (
              <button
                key={d}
                type="button"
                aria-pressed={on}
                onClick={() => setDays((cur) => (on ? cur.filter((x) => x !== d) : [...cur, d].sort((a, b) => a - b)))}
                className={`rounded-xl py-2.5 text-sm font-semibold ${on ? 'bg-lime text-bg' : 'bg-bg text-muted'}`}
              >
                {label}
              </button>
            )
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-sm font-medium text-muted">Ejercicios</legend>
        <ol className="mt-2 space-y-2">
          {items.map((it, i) => (
            <li key={`${it.exercise_id}-${i}`} className="rounded-2xl bg-bg p-3">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate font-medium">{names.get(it.exercise_id) ?? 'Ejercicio'}</span>
                <button type="button" onClick={() => move(i, -1)} aria-label="Subir" className="px-1.5 text-muted">
                  ↑
                </button>
                <button type="button" onClick={() => move(i, 1)} aria-label="Bajar" className="px-1.5 text-muted">
                  ↓
                </button>
                <button
                  type="button"
                  onClick={() => setItems((cur) => cur.filter((_, j) => j !== i))}
                  aria-label="Quitar ejercicio"
                  className="px-1.5 text-danger"
                >
                  ✕
                </button>
              </div>
              <div className="mt-2 flex justify-around">
                <NumberField label="series" value={it.sets} min={1} max={20} onChange={(n) => patch(i, { sets: n })} />
                <NumberField label="reps" value={it.reps} min={1} max={100} onChange={(n) => patch(i, { reps: n })} />
                <NumberField
                  label="descanso (s)"
                  value={it.rest_seconds}
                  min={15}
                  max={600}
                  onChange={(n) => patch(i, { rest_seconds: n })}
                />
              </div>
            </li>
          ))}
        </ol>
        <button
          type="button"
          onClick={() => setPicking(true)}
          className="mt-2 w-full rounded-2xl border border-dashed border-cyan/50 py-3 text-sm font-semibold text-cyan"
        >
          + Añadir ejercicio
        </button>
      </fieldset>

      {error && (
        <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}

      <button type="submit" className="w-full rounded-2xl bg-lime py-3.5 font-semibold text-bg shadow-glow-lime">
        {routine ? 'Guardar rutina' : 'Crear rutina'}
      </button>
      {routine && (
        <button
          type="button"
          onClick={() => {
            if (!confirmArchive) return setConfirmArchive(true)
            save.mutate({ ...routine, archived_at: new Date().toISOString() })
            onDone()
          }}
          className="w-full py-2 text-sm font-medium text-danger"
        >
          {confirmArchive ? 'Toca otra vez para archivarla' : 'Archivar rutina'}
        </button>
      )}

      <ExercisePicker
        open={picking}
        onClose={() => setPicking(false)}
        exclude={items.map((it) => it.exercise_id)}
        onPick={(ex) => {
          setItems((cur) => [...cur, { exercise_id: ex.id, sets: 3, reps: 10, rest_seconds: DEFAULT_REST_SECONDS }])
          setPicking(false)
        }}
      />
    </form>
  )
}
