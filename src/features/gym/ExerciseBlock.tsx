import { useState } from 'react'
import { BottomSheet } from '../../components/BottomSheet'
import { findGuide } from './exerciseGuide'
import { ExerciseHowTo } from './ExerciseHowTo'
import { useDeleteSet, useSaveSet, type Exercise, type RoutineItem, type Workout, type WorkoutSet } from './api'
import { formatKg, isPersonalRecord, lastSessionSets } from './gymLogic'

interface ExerciseBlockProps {
  workout: Workout
  exercise: Pick<Exercise, 'id' | 'name' | 'muscle_group'>
  target?: RoutineItem
  allSets: readonly WorkoutSet[]
  workoutsById: ReadonlyMap<string, Workout>
  onSetLogged: (restSeconds: number, isNewRecord: boolean) => void
  onRemove?: () => void
}

const parseNumber = (v: string) => {
  const n = Number(v.replace(',', '.'))
  return Number.isFinite(n) ? n : 0
}

export function ExerciseBlock({ workout, exercise, target, allSets, workoutsById, onSetLogged, onRemove }: ExerciseBlockProps) {
  const saveSet = useSaveSet()
  const cardio = exercise.muscle_group === 'cardio'
  const logged = allSets
    .filter((s) => s.workout_id === workout.id && s.exercise_id === exercise.id)
    .sort((a, b) => a.set_no - b.set_no)
  const previous = lastSessionSets(exercise.id, workout, allSets, workoutsById)
  const nextNo = (logged.at(-1)?.set_no ?? 0) + 1
  const record = isPersonalRecord(workout, exercise.id, allSets, workoutsById)
  const guide = findGuide(exercise.name)
  const [howToOpen, setHowToOpen] = useState(false)

  const defaultWeight = logged.at(-1)?.weight_kg ?? previous[nextNo - 1]?.weight_kg ?? previous.at(-1)?.weight_kg ?? 0
  const defaultReps = target?.reps ?? logged.at(-1)?.reps ?? previous[nextNo - 1]?.reps ?? previous.at(-1)?.reps ?? (cardio ? 20 : 10)

  const log = (weight: number, reps: number) => {
    const set: WorkoutSet = {
      id: crypto.randomUUID(),
      workout_id: workout.id,
      exercise_id: exercise.id,
      set_no: nextNo,
      reps,
      weight_kg: cardio ? 0 : weight,
    }
    const wasRecord = record
    const nowRecord = isPersonalRecord(workout, exercise.id, [...allSets, set], workoutsById)
    saveSet.mutate(set)
    onSetLogged(target?.rest_seconds ?? 90, nowRecord && !wasRecord)
  }

  const targetLabel = target ? `${target.sets} × ${target.reps}${cardio ? ' min' : ''}` : null
  const prevLabel = previous.length
    ? cardio
      ? `${previous.map((p) => p.reps).join(' + ')} min`
      : previous.map((p) => `${formatKg(p.weight_kg).replace(' kg', '')}×${p.reps}`).join(' · ') + ' kg'
    : null

  return (
    <section className="rounded-3xl border border-line bg-surface p-4" aria-label={exercise.name}>
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 font-semibold">
            <span className="truncate">{exercise.name}</span>
            {record && (
              <span className="shrink-0 rounded-full bg-flame/15 px-2 py-0.5 text-[11px] font-bold text-flame">🏆 Récord</span>
            )}
          </h2>
          <p className="text-xs text-muted">
            {targetLabel && <>Objetivo {targetLabel}</>}
            {targetLabel && prevLabel && ' · '}
            {prevLabel ? <>Última vez {prevLabel}</> : !targetLabel && 'Primera vez: marca tu referencia'}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {guide && (
            <button
              type="button"
              onClick={() => setHowToOpen(true)}
              className="text-xs font-medium text-cyan"
              aria-label={`Cómo se hace ${exercise.name}`}
            >
              Cómo se hace
            </button>
          )}
          {onRemove && logged.length === 0 && (
            <button type="button" onClick={onRemove} className="text-xs font-medium text-muted">
              Quitar
            </button>
          )}
        </div>
      </header>
      {guide && (
        <BottomSheet open={howToOpen} title={exercise.name} onClose={() => setHowToOpen(false)}>
          {howToOpen && <ExerciseHowTo exercise={guide} />}
        </BottomSheet>
      )}

      {logged.length > 0 && (
        <ol className="mt-3 space-y-1.5">
          {logged.map((s) => (
            <LoggedSet key={s.id} set={s} cardio={cardio} />
          ))}
        </ol>
      )}

      <NewSetRow
        key={`${nextNo}-${defaultWeight}-${defaultReps}`}
        setNo={nextNo}
        cardio={cardio}
        defaultWeight={defaultWeight}
        defaultReps={defaultReps}
        onLog={log}
      />
    </section>
  )
}

function Stepper(props: { label: string; value: string; onChange: (v: string) => void; step: number; decimal?: boolean }) {
  const { label, value, onChange, step, decimal } = props
  const bump = (dir: 1 | -1) => {
    const next = Math.max(0, Math.round((parseNumber(value) + dir * step) * 100) / 100)
    onChange(String(next).replace('.', ','))
  }
  return (
    <div className="flex items-center rounded-2xl bg-bg">
      <button type="button" onClick={() => bump(-1)} aria-label={`Menos ${label}`} className="h-11 w-9 text-lg text-muted">
        −
      </button>
      <label className="flex w-14 flex-col items-center">
        <input
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, ''))}
          inputMode={decimal ? 'decimal' : 'numeric'}
          aria-label={label}
          className="w-full bg-transparent text-center text-lg font-semibold tabular-nums focus:outline-none"
        />
        <span className="-mt-1 text-[10px] text-muted">{label}</span>
      </label>
      <button type="button" onClick={() => bump(1)} aria-label={`Más ${label}`} className="h-11 w-9 text-lg text-muted">
        +
      </button>
    </div>
  )
}

function NewSetRow(props: {
  setNo: number
  cardio: boolean
  defaultWeight: number
  defaultReps: number
  onLog: (weight: number, reps: number) => void
}) {
  const { setNo, cardio, defaultWeight, defaultReps, onLog } = props
  const [weight, setWeight] = useState(String(defaultWeight).replace('.', ','))
  const [reps, setReps] = useState(String(defaultReps))
  const repsValue = Math.round(parseNumber(reps))

  return (
    <div className="mt-3 flex items-center gap-2">
      <span className="w-6 text-center text-sm font-semibold text-muted">{setNo}</span>
      {!cardio && <Stepper label="kg" value={weight} onChange={setWeight} step={2.5} decimal />}
      <Stepper label={cardio ? 'min' : 'reps'} value={reps} onChange={setReps} step={1} />
      <button
        type="button"
        disabled={repsValue <= 0}
        onClick={() => onLog(Math.min(1000, parseNumber(weight)), Math.min(500, repsValue))}
        aria-label={`Registrar serie ${setNo}`}
        className="ml-auto flex h-11 w-11 items-center justify-center rounded-full bg-lime text-bg shadow-glow-lime active:scale-90 disabled:opacity-40"
      >
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={3} aria-hidden="true">
          <path d="m5 12.5 4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
  )
}

function LoggedSet({ set, cardio }: { set: WorkoutSet; cardio: boolean }) {
  const saveSet = useSaveSet()
  const deleteSet = useDeleteSet()
  const [editing, setEditing] = useState(false)
  const [weight, setWeight] = useState(String(set.weight_kg).replace('.', ','))
  const [reps, setReps] = useState(String(set.reps))

  if (editing) {
    return (
      <li className="flex flex-wrap items-center gap-2 rounded-2xl bg-surface-2 p-2">
        {!cardio && <Stepper label="kg" value={weight} onChange={setWeight} step={2.5} decimal />}
        <Stepper label={cardio ? 'min' : 'reps'} value={reps} onChange={setReps} step={1} />
        <div className="ml-auto flex gap-2">
          <button
            type="button"
            onClick={() => deleteSet.mutate({ id: set.id })}
            className="rounded-xl px-3 py-2 text-sm font-medium text-danger"
          >
            Borrar
          </button>
          <button
            type="button"
            onClick={() => {
              saveSet.mutate({ ...set, weight_kg: cardio ? 0 : parseNumber(weight), reps: Math.round(parseNumber(reps)) })
              setEditing(false)
            }}
            className="rounded-xl bg-cyan px-3 py-2 text-sm font-semibold text-bg"
          >
            Guardar
          </button>
        </div>
      </li>
    )
  }

  return (
    <li>
      <button
        type="button"
        onClick={() => setEditing(true)}
        aria-label={`Editar serie ${set.set_no}`}
        className="flex w-full items-center gap-3 rounded-2xl bg-lime/8 px-2 py-2 text-left"
      >
        <span className="w-6 text-center text-sm font-semibold text-lime">{set.set_no}</span>
        <span className="flex-1 font-semibold tabular-nums">
          {cardio ? `${set.reps} min` : `${formatKg(set.weight_kg)} × ${set.reps}`}
        </span>
        <span className="text-lime" aria-hidden="true">
          ✓
        </span>
      </button>
    </li>
  )
}
