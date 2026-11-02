import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ListSkeleton, LoadError } from '../../components/LoadStates'
import { useNow } from '../../lib/useNow'
import { useXp } from '../gamification/XpProvider'
import {
  useDeleteWorkout,
  useExercises,
  useRoutines,
  useSaveWorkout,
  useWorkouts,
  useWorkoutSets,
  type Workout,
  type WorkoutSet,
} from './api'
import { ExerciseBlock } from './ExerciseBlock'
import { ExercisePicker } from './ExercisePicker'
import { formatDuration, formatKg, isPersonalRecord, summarize } from './gymLogic'
import { formatClock, useRestTimer } from './restTimer'
import { RestTimerBar } from './RestTimerBar'

export function WorkoutPage() {
  const { id } = useParams()
  const workouts = useWorkouts()
  const sets = useWorkoutSets()
  const exercises = useExercises()
  const routines = useRoutines()

  if (workouts.isPending || sets.isPending || exercises.isPending) return <ListSkeleton />
  if (workouts.isError || sets.isError || exercises.isError) {
    return <LoadError onRetry={() => void Promise.all([workouts.refetch(), sets.refetch(), exercises.refetch()])} />
  }

  const workout = workouts.data.find((w) => w.id === id)
  if (!workout) {
    return (
      <div className="mx-5 mt-10 text-center">
        <p className="font-semibold">Este entreno no existe o se borró.</p>
        <Link to="/gym" className="mt-3 inline-block font-semibold text-cyan">
          Volver al gimnasio
        </Link>
      </div>
    )
  }

  return (
    <WorkoutView
      workout={workout}
      workouts={workouts.data}
      sets={sets.data}
      exercises={exercises.data}
      routine={routines.data?.find((r) => r.id === workout.routine_id)}
    />
  )
}

interface WorkoutViewProps {
  workout: Workout
  workouts: Workout[]
  sets: WorkoutSet[]
  exercises: NonNullable<ReturnType<typeof useExercises>['data']>
  routine: NonNullable<ReturnType<typeof useRoutines>['data']>[number] | undefined
}

function WorkoutView({ workout, workouts, sets, exercises, routine }: WorkoutViewProps) {
  const navigate = useNavigate()
  const saveWorkout = useSaveWorkout()
  const deleteWorkout = useDeleteWorkout()
  const { celebrate } = useXp()
  const timer = useRestTimer()
  const now = useNow(1000)
  const [picking, setPicking] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const active = workout.ended_at === null
  const byId = useMemo(() => new Map(workouts.map((w) => [w.id, w])), [workouts])
  const exerciseById = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises])
  const summary = summarize(workout, sets)
  const records = workout.exercise_ids.filter((exId) => isPersonalRecord(workout, exId, sets, byId))
  const elapsedSec = Math.max(0, Math.floor((now.getTime() - Date.parse(workout.started_at)) / 1000))

  const finish = () => {
    if (summary.sets === 0) return
    saveWorkout.mutate({ id: workout.id, ended_at: new Date().toISOString() })
    timer.stop()
    // Record XP was already shown when each record set was logged.
    celebrate(50, '¡Entreno completado!')
  }

  const remove = () => {
    if (!confirmDelete) return setConfirmDelete(true)
    deleteWorkout.mutate({ id: workout.id })
    timer.stop()
    navigate('/gym', { replace: true })
  }

  const setExercises = (ids: string[]) => saveWorkout.mutate({ id: workout.id, exercise_ids: ids })

  return (
    <div className="pb-24">
      <header className="flex items-end justify-between gap-3 px-5 pt-6 pb-4">
        <div className="min-w-0">
          <Link to="/gym" className="text-xs font-semibold tracking-wider text-muted uppercase">
            ‹ Gimnasio
          </Link>
          <h1 className="font-display truncate text-3xl font-bold tracking-tight">{workout.name}</h1>
          <p className="text-sm text-muted">
            {active ? (
              <>
                En curso · <span className="font-mono tabular-nums">{formatClock(elapsedSec)}</span>
              </>
            ) : (
              format(new Date(workout.started_at), "EEEE d 'de' MMMM", { locale: es })
            )}
          </p>
        </div>
        {active && (
          <button
            type="button"
            onClick={finish}
            disabled={summary.sets === 0}
            className="shrink-0 rounded-full bg-lime px-4 py-2 text-sm font-semibold text-bg shadow-glow-lime disabled:opacity-40"
          >
            Terminar
          </button>
        )}
      </header>

      {!active && (
        <section className="mx-5 mb-4 grid grid-cols-3 gap-2 rounded-3xl border border-lime/30 bg-surface p-4 text-center">
          <Stat label="Duración" value={summary.durationMin !== null ? formatDuration(summary.durationMin) : '–'} />
          <Stat label="Series" value={String(summary.sets)} />
          <Stat label="Volumen" value={formatKg(summary.volumeKg)} />
          {records.length > 0 && (
            <p className="col-span-3 mt-2 text-sm font-semibold text-flame">
              🏆 Récord en {records.map((r) => exerciseById.get(r)?.name).join(', ')}
            </p>
          )}
        </section>
      )}

      <div className="space-y-3 px-5">
        {workout.exercise_ids.map((exId, i) => {
          const exercise = exerciseById.get(exId)
          if (!exercise) return null
          return (
            <ExerciseBlock
              key={exId}
              workout={workout}
              exercise={exercise}
              target={routine?.items.find((it) => it.exercise_id === exId)}
              allSets={sets}
              workoutsById={byId}
              onSetLogged={(rest, newRecord) => {
                if (active) timer.start(rest)
                if (newRecord) celebrate(25, `Récord en ${exercise.name} 🏆`)
              }}
              onRemove={() => setExercises(workout.exercise_ids.filter((_, j) => j !== i))}
            />
          )
        })}

        {workout.exercise_ids.length === 0 && (
          <p className="rounded-3xl border border-dashed border-line p-6 text-center text-sm text-muted">
            Añade el primer ejercicio para empezar a apuntar series.
          </p>
        )}

        <button
          type="button"
          onClick={() => setPicking(true)}
          className="w-full rounded-3xl border border-dashed border-cyan/50 py-4 font-semibold text-cyan"
        >
          + Añadir ejercicio
        </button>

        {active && summary.sets === 0 && (
          <p className="text-center text-xs text-muted">Registra al menos una serie para poder terminar y ganar XP.</p>
        )}

        <button type="button" onClick={remove} className="w-full py-3 text-sm font-medium text-danger">
          {confirmDelete ? 'Toca otra vez para borrar el entreno' : active && summary.sets === 0 ? 'Descartar entreno' : 'Borrar entreno'}
        </button>
      </div>

      <ExercisePicker
        open={picking}
        onClose={() => setPicking(false)}
        exclude={workout.exercise_ids}
        onPick={(ex) => {
          setExercises([...workout.exercise_ids, ex.id])
          setPicking(false)
        }}
      />
      <RestTimerBar timer={timer} />
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-lg font-bold">{value}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  )
}
