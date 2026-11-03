import { useMemo, useState } from 'react'
import { BottomSheet } from '../../components/BottomSheet'
import { useAddExercise, useExercises, type Exercise } from './api'
import { MUSCLE_GROUPS } from './gymLogic'

interface ExercisePickerProps {
  open: boolean
  onClose: () => void
  onPick: (exercise: Pick<Exercise, 'id' | 'name' | 'muscle_group'>) => void
  exclude?: readonly string[]
}

const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')

export function ExercisePicker({ open, onClose, onPick, exclude = [] }: ExercisePickerProps) {
  return (
    <BottomSheet open={open} title="Añadir ejercicio" onClose={onClose}>
      {open && <PickerBody onPick={onPick} exclude={exclude} />}
    </BottomSheet>
  )
}

function PickerBody({ onPick, exclude }: Pick<ExercisePickerProps, 'onPick' | 'exclude'>) {
  const { data: exercises = [], isPending } = useExercises()
  const addExercise = useAddExercise()
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState<string | null>(null)
  const [newGroup, setNewGroup] = useState('otros')

  const results = useMemo(() => {
    const q = normalize(query.trim())
    return exercises.filter(
      (e) => !exclude?.includes(e.id) && (!group || e.muscle_group === group) && (!q || normalize(e.name).includes(q)),
    )
  }, [exercises, query, group, exclude])

  const exactMatch = exercises.some((e) => normalize(e.name) === normalize(query.trim()))

  const create = () => {
    const name = query.trim().slice(0, 60)
    if (!name) return
    const ex = { id: crypto.randomUUID(), name, muscle_group: newGroup }
    addExercise.mutate(ex)
    onPick(ex)
  }

  return (
    <div className="space-y-3">
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Buscar ejercicio…"
        aria-label="Buscar ejercicio"
        autoFocus
        className="w-full rounded-2xl border border-line bg-bg px-4 py-3 focus:border-cyan focus:outline-none"
      />
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {[null, ...Object.keys(MUSCLE_GROUPS)].map((g) => (
          <button
            key={g ?? 'all'}
            type="button"
            onClick={() => setGroup(g)}
            aria-pressed={group === g}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${group === g ? 'bg-ink text-bg' : 'bg-bg text-muted'}`}
          >
            {g ? MUSCLE_GROUPS[g] : 'Todos'}
          </button>
        ))}
      </div>

      {query.trim() && !exactMatch && (
        <div className="flex items-center gap-2 rounded-2xl border border-dashed border-cyan/50 p-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm">
              Crear «<b>{query.trim()}</b>»
            </p>
            <select
              value={newGroup}
              onChange={(e) => setNewGroup(e.target.value)}
              aria-label="Grupo muscular"
              className="mt-1 rounded-lg bg-bg px-2 py-1 text-xs text-muted"
            >
              {Object.entries(MUSCLE_GROUPS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <button type="button" onClick={create} className="rounded-xl bg-cyan px-3 py-2 text-sm font-semibold text-bg">
            Crear
          </button>
        </div>
      )}

      {isPending ? (
        <p className="py-4 text-center text-sm text-muted">Cargando ejercicios…</p>
      ) : (
        <ul className="max-h-[50dvh] divide-y divide-line overflow-y-auto">
          {results.map((e) => (
            <li key={e.id}>
              <button
                type="button"
                onClick={() => onPick(e)}
                className="flex w-full items-center justify-between py-3 text-left active:bg-surface-2"
              >
                <span>{e.name}</span>
                <span className="text-xs text-muted">{MUSCLE_GROUPS[e.muscle_group] ?? e.muscle_group}</span>
              </button>
            </li>
          ))}
          {results.length === 0 && !query.trim() && <li className="py-4 text-center text-sm text-muted">Sin ejercicios</li>}
        </ul>
      )}
    </div>
  )
}
