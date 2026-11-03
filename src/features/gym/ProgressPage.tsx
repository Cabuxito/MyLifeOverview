import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { ChartCard } from '../../components/charts/ChartCard'
import { ListSkeleton, LoadError } from '../../components/LoadStates'
import { useExercises, useWorkouts, useWorkoutSets } from './api'
import { estimated1RM, formatKg, isPersonalRecord, MUSCLE_GROUPS, progressSeries } from './gymLogic'

const fmtDate = (iso: string) => format(new Date(iso), 'd MMM', { locale: es })

export function ProgressPage() {
  const exercises = useExercises()
  const workouts = useWorkouts()
  const sets = useWorkoutSets()
  const [picked, setPicked] = useState<string | null>(null)

  const used = useMemo(() => {
    if (!exercises.data || !workouts.data || !sets.data) return []
    const finished = new Map(workouts.data.filter((w) => w.ended_at).map((w) => [w.id, w]))
    const lastUse = new Map<string, string>()
    for (const s of sets.data) {
      const w = finished.get(s.workout_id)
      if (!w || (s.weight_kg <= 0 && s.reps <= 0)) continue
      if ((lastUse.get(s.exercise_id) ?? '') < w.started_at) lastUse.set(s.exercise_id, w.started_at)
    }
    return exercises.data
      .filter((e) => lastUse.has(e.id) && e.muscle_group !== 'cardio')
      .sort((a, b) => (lastUse.get(b.id) ?? '').localeCompare(lastUse.get(a.id) ?? ''))
  }, [exercises.data, workouts.data, sets.data])

  const header = (
    <header className="px-5 pt-6 pb-4">
      <Link to="/gym" className="text-xs font-semibold tracking-wider text-muted uppercase">
        ‹ Gimnasio
      </Link>
      <h1 className="font-display text-3xl font-bold tracking-tight">Progreso</h1>
    </header>
  )

  if (exercises.isPending || workouts.isPending || sets.isPending) return <>{header}<ListSkeleton /></>
  if (exercises.isError || workouts.isError || sets.isError) {
    return (
      <>
        {header}
        <LoadError onRetry={() => void Promise.all([exercises.refetch(), workouts.refetch(), sets.refetch()])} />
      </>
    )
  }

  if (used.length === 0) {
    return (
      <>
        {header}
        <p className="mx-5 rounded-3xl border border-dashed border-line p-8 text-center text-sm text-muted">
          Termina tu primer entreno con pesos y aquí verás cómo progresas en cada ejercicio.
        </p>
      </>
    )
  }

  const exercise = used.find((e) => e.id === picked) ?? used[0]
  const series = progressSeries(exercise.id, sets.data, workouts.data)
  const byId = new Map(workouts.data.map((w) => [w.id, w]))
  const own = sets.data.filter((s) => s.exercise_id === exercise.id && byId.get(s.workout_id)?.ended_at)
  const bestSet = own.reduce<(typeof own)[number] | null>(
    (best, s) => (!best || estimated1RM(s.weight_kg, s.reps) > estimated1RM(best.weight_kg, best.reps) ? s : best),
    null,
  )
  const records = workouts.data
    .filter((w) => w.ended_at && isPersonalRecord(w, exercise.id, sets.data, byId))
    .sort((a, b) => b.started_at.localeCompare(a.started_at))

  return (
    <>
      {header}
      <div className="space-y-4">
        <label className="mx-5 block">
          <span className="sr-only">Ejercicio</span>
          <select
            value={exercise.id}
            onChange={(e) => setPicked(e.target.value)}
            className="w-full rounded-2xl border border-line bg-surface px-4 py-3 font-semibold"
          >
            {used.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name} · {MUSCLE_GROUPS[e.muscle_group]}
              </option>
            ))}
          </select>
        </label>

        <section className="mx-5 grid grid-cols-3 gap-2">
          <Tile label="1RM estimado" value={series.length ? formatKg(Math.max(...series.map((p) => p.e1rm))) : '–'} />
          <Tile label="Mejor serie" value={bestSet ? `${formatKg(bestSet.weight_kg)} × ${bestSet.reps}` : '–'} />
          <Tile label="Sesiones" value={String(series.length)} />
        </section>

        <ChartCard
          title={exercise.name}
          unit="kg"
          formatX={fmtDate}
          data={series.map((p) => ({ label: p.date, e1rm: p.e1rm, max: p.maxWeight }))}
          series={[
            { key: 'e1rm', label: '1RM estimado', color: 'var(--color-chart-1)' },
            { key: 'max', label: 'Peso máximo', color: 'var(--color-chart-2)' },
          ]}
        />

        <section className="mx-5 rounded-3xl border border-line bg-surface p-4">
          <h2 className="text-xs font-semibold tracking-wider text-muted uppercase">Récords</h2>
          {records.length === 0 ? (
            <p className="py-2 text-sm text-muted">Supera tu mejor marca para conseguir tu primer récord (+25 XP).</p>
          ) : (
            <ul className="mt-1 divide-y divide-line">
              {records.map((w) => (
                <li key={w.id} className="flex justify-between py-2 text-sm">
                  <span>🏆 {format(new Date(w.started_at), "d 'de' MMMM yyyy", { locale: es })}</span>
                  <Link to={`/gym/entreno/${w.id}`} className="font-semibold text-cyan">
                    Ver
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  )
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-3">
      <p className="truncate text-base font-bold">{value}</p>
      <p className="text-[11px] text-muted">{label}</p>
    </div>
  )
}
