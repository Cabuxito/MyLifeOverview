import { format, isSameDay, startOfWeek } from 'date-fns'
import { es } from 'date-fns/locale'
import { useCallback, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ListSkeleton, LoadError } from '../../components/LoadStates'
import { PageHeader } from '../../components/PageHeader'
import { isoWeekday } from '../../lib/dates'
import { useNow } from '../../lib/useNow'
import { describeDays } from '../habits/habitLogic'
import { useRoutines, useSaveWorkout, useWorkouts, useWorkoutSets, type Routine } from './api'
import { formatDuration, formatKg, summarize } from './gymLogic'
import { formatClock } from './restTimer'
import { RoutineSheet } from './RoutineSheet'

export function GymPage() {
  const navigate = useNavigate()
  const now = useNow(1000)
  const routines = useRoutines()
  const workouts = useWorkouts()
  const sets = useWorkoutSets()
  const { mutate: saveWorkout } = useSaveWorkout()
  const [sheet, setSheet] = useState<{ open: boolean; routine: Routine | null }>({ open: false, routine: null })

  const start = useCallback(
    (routine: Routine | null) => {
      const id = crypto.randomUUID()
      saveWorkout({
        id,
        name: routine?.name ?? 'Entreno libre',
        routine_id: routine?.id ?? null,
        exercise_ids: routine?.items.map((it) => it.exercise_id) ?? [],
        started_at: new Date().toISOString(),
      })
      navigate(`/gym/entreno/${id}`)
    },
    [saveWorkout, navigate],
  )

  const weekStartMs = startOfWeek(now, { weekStartsOn: 1 }).getTime()
  const stats = useMemo(() => {
    const finished = (workouts.data ?? []).filter((w) => w.ended_at)
    const thisWeek = finished.filter((w) => Date.parse(w.started_at) >= weekStartMs)
    const volume = thisWeek.reduce((v, w) => v + summarize(w, sets.data ?? []).volumeKg, 0)
    return { finished, thisWeek: thisWeek.length, volume }
  }, [workouts.data, sets.data, weekStartMs])

  if (routines.isPending || workouts.isPending || sets.isPending) {
    return (
      <>
        <PageHeader title="Gimnasio" />
        <ListSkeleton />
      </>
    )
  }
  if (routines.isError || workouts.isError || sets.isError) {
    return (
      <>
        <PageHeader title="Gimnasio" />
        <LoadError onRetry={() => void Promise.all([routines.refetch(), workouts.refetch(), sets.refetch()])} />
      </>
    )
  }

  const active = workouts.data.find((w) => w.ended_at === null)
  const today = isoWeekday(now)
  const todays = routines.data.filter((r) => r.days_of_week.includes(today))
  const others = routines.data.filter((r) => !r.days_of_week.includes(today))
  const trainedToday = stats.finished.some((w) => isSameDay(new Date(w.started_at), now))

  return (
    <>
      <PageHeader
        title="Gimnasio"
        action={
          <Link to="/gym/progreso" className="rounded-full border border-line px-4 py-2 text-sm font-semibold">
            Progreso
          </Link>
        }
      />

      <div className="space-y-4">
        <section className="mx-5 grid grid-cols-2 gap-3" aria-label="Esta semana">
          <div className="rounded-3xl border border-line bg-surface p-4">
            <p className="text-3xl font-black">{stats.thisWeek}</p>
            <p className="text-xs text-muted">entrenos esta semana</p>
          </div>
          <div className="rounded-3xl border border-line bg-surface p-4">
            <p className="text-3xl font-black">{formatKg(stats.volume).replace(' kg', '')}</p>
            <p className="text-xs text-muted">kg movidos esta semana</p>
          </div>
        </section>

        {active ? (
          <Link
            to={`/gym/entreno/${active.id}`}
            className="mx-5 flex items-center gap-4 rounded-3xl border border-lime/50 bg-lime/10 p-4 shadow-glow-lime"
          >
            <span className="relative flex h-3 w-3" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-lime opacity-75" />
              <span className="relative inline-flex h-3 w-3 rounded-full bg-lime" />
            </span>
            <span className="flex-1">
              <span className="block font-semibold">{active.name} en curso</span>
              <span className="font-mono text-sm text-muted tabular-nums">
                {formatClock(Math.max(0, Math.floor((now.getTime() - Date.parse(active.started_at)) / 1000)))}
              </span>
            </span>
            <span className="font-semibold text-lime">Continuar ›</span>
          </Link>
        ) : (
          <section className="mx-5 rounded-3xl border border-line bg-surface p-4">
            <h2 className="text-xs font-semibold tracking-wider text-muted uppercase">
              {trainedToday ? 'Hoy ya has entrenado 💪' : todays.length ? 'Hoy toca' : 'Empezar entreno'}
            </h2>
            <ul className="mt-2 space-y-2">
              {(todays.length ? todays : others).map((r) => (
                <RoutineRow key={r.id} routine={r} onStart={() => start(r)} onEdit={() => setSheet({ open: true, routine: r })} />
              ))}
            </ul>
            {todays.length > 0 && others.length > 0 && (
              <details className="mt-2">
                <summary className="cursor-pointer py-1 text-sm font-medium text-muted">Otras rutinas</summary>
                <ul className="mt-2 space-y-2">
                  {others.map((r) => (
                    <RoutineRow key={r.id} routine={r} onStart={() => start(r)} onEdit={() => setSheet({ open: true, routine: r })} />
                  ))}
                </ul>
              </details>
            )}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => start(null)} className="rounded-2xl bg-bg py-3 text-sm font-semibold">
                Entreno libre
              </button>
              <button
                type="button"
                onClick={() => setSheet({ open: true, routine: null })}
                className="rounded-2xl bg-bg py-3 text-sm font-semibold text-cyan"
              >
                + Nueva rutina
              </button>
            </div>
          </section>
        )}

        <Link to="/gym/guia" className="mx-5 flex items-center gap-4 rounded-3xl border border-line bg-surface p-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-cyan/15 text-xl" aria-hidden="true">
            📖
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">Guía de ejercicios</span>
            <span className="text-xs text-muted">Los mejores para cada músculo y cómo se hacen</span>
          </span>
          <span className="text-muted" aria-hidden="true">
            ›
          </span>
        </Link>

        <section className="mx-5 rounded-3xl border border-line bg-surface p-4">
          <h2 className="text-xs font-semibold tracking-wider text-muted uppercase">Historial</h2>
          {stats.finished.length === 0 ? (
            <p className="py-3 text-sm text-muted">Tu primer entreno aparecerá aquí.</p>
          ) : (
            <ul className="divide-y divide-line">
              {stats.finished.slice(0, 12).map((w) => {
                const s = summarize(w, sets.data)
                return (
                  <li key={w.id}>
                    <Link to={`/gym/entreno/${w.id}`} className="flex items-center gap-3 py-3">
                      <span className="w-12 shrink-0 text-center">
                        <span className="block text-lg leading-none font-bold">{format(new Date(w.started_at), 'd')}</span>
                        <span className="text-[11px] text-muted uppercase">{format(new Date(w.started_at), 'MMM', { locale: es })}</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{w.name}</span>
                        <span className="text-xs text-muted">
                          {s.durationMin !== null && formatDuration(s.durationMin)} · {s.sets} series · {formatKg(s.volumeKg)}
                        </span>
                      </span>
                      <span className="text-muted" aria-hidden="true">
                        ›
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>

      <RoutineSheet
        open={sheet.open}
        routine={sheet.routine}
        nextSortOrder={routines.data.length}
        onClose={() => setSheet((s) => ({ ...s, open: false }))}
      />
    </>
  )
}

function RoutineRow({ routine, onStart, onEdit }: { routine: Routine; onStart: () => void; onEdit: () => void }) {
  return (
    <li className="flex items-center gap-3 rounded-2xl bg-bg p-3">
      <button type="button" onClick={onEdit} className="min-w-0 flex-1 text-left" aria-label={`Editar ${routine.name}`}>
        <span className="block truncate font-semibold">{routine.name}</span>
        <span className="text-xs text-muted">
          {routine.items.length} ejercicios
          {routine.days_of_week.length > 0 && ` · ${describeDays(routine.days_of_week)}`}
        </span>
      </button>
      <button type="button" onClick={onStart} className="rounded-xl bg-lime px-4 py-2 text-sm font-semibold text-bg">
        Empezar
      </button>
    </li>
  )
}
