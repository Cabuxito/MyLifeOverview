// Mirrors public.estimated_1rm in SQL (Epley; a single rep is the weight itself).
export function estimated1RM(weightKg: number, reps: number): number {
  if (reps <= 0 || weightKg <= 0) return 0
  if (reps === 1) return weightKg
  return Math.round(weightKg * (1 + reps / 30) * 100) / 100
}

export interface SetLike {
  workout_id: string
  exercise_id: string
  set_no: number
  reps: number
  weight_kg: number
}

export interface WorkoutLike {
  id: string
  started_at: string
  ended_at: string | null
}

export const bestE1RM = (sets: readonly SetLike[]) => sets.reduce((m, s) => Math.max(m, estimated1RM(s.weight_kg, s.reps)), 0)

/** Sets of an exercise from workouts that started before `before` (ISO timestamp). */
function earlierSets(exerciseId: string, before: string, sets: readonly SetLike[], workouts: ReadonlyMap<string, WorkoutLike>) {
  return sets.filter((s) => {
    if (s.exercise_id !== exerciseId) return false
    const w = workouts.get(s.workout_id)
    return w !== undefined && w.started_at < before
  })
}

/**
 * Same rule as private.sync_pr_xp: a record when this workout's best e1RM for the exercise beats every earlier
 * workout. The first time an exercise is logged is a baseline, not a record.
 */
export function isPersonalRecord(
  workout: WorkoutLike,
  exerciseId: string,
  sets: readonly SetLike[],
  workouts: ReadonlyMap<string, WorkoutLike>,
): boolean {
  const now = bestE1RM(sets.filter((s) => s.workout_id === workout.id && s.exercise_id === exerciseId))
  const before = bestE1RM(earlierSets(exerciseId, workout.started_at, sets, workouts))
  return now > 0 && before > 0 && now > before
}

/** The sets of this exercise from the most recent earlier workout, ordered by set number (for pre-filling). */
export function lastSessionSets<S extends SetLike>(
  exerciseId: string,
  current: WorkoutLike,
  sets: readonly S[],
  workouts: ReadonlyMap<string, WorkoutLike>,
): S[] {
  let latest: WorkoutLike | undefined
  for (const s of sets) {
    if (s.exercise_id !== exerciseId || s.workout_id === current.id) continue
    const w = workouts.get(s.workout_id)
    if (w && w.started_at < current.started_at && (!latest || w.started_at > latest.started_at)) latest = w
  }
  if (!latest) return []
  const id = latest.id
  return sets.filter((s) => s.workout_id === id && s.exercise_id === exerciseId).sort((a, b) => a.set_no - b.set_no)
}

export interface WorkoutSummary {
  sets: number
  volumeKg: number
  exercises: number
  durationMin: number | null
}

export function summarize(workout: WorkoutLike, sets: readonly SetLike[]): WorkoutSummary {
  const own = sets.filter((s) => s.workout_id === workout.id)
  const durationMin = workout.ended_at
    ? Math.max(0, Math.round((Date.parse(workout.ended_at) - Date.parse(workout.started_at)) / 60000))
    : null
  return {
    sets: own.length,
    volumeKg: Math.round(own.reduce((v, s) => v + s.reps * s.weight_kg, 0)),
    exercises: new Set(own.map((s) => s.exercise_id)).size,
    durationMin,
  }
}

export interface ProgressPoint {
  date: string
  e1rm: number
  maxWeight: number
}

/** One point per finished workout: best e1RM and heaviest weight for the exercise. */
export function progressSeries(exerciseId: string, sets: readonly SetLike[], workouts: readonly WorkoutLike[]): ProgressPoint[] {
  const byWorkout = new Map<string, SetLike[]>()
  for (const s of sets) {
    if (s.exercise_id !== exerciseId) continue
    const list = byWorkout.get(s.workout_id) ?? []
    list.push(s)
    byWorkout.set(s.workout_id, list)
  }
  return workouts
    .filter((w) => w.ended_at && byWorkout.has(w.id))
    .sort((a, b) => a.started_at.localeCompare(b.started_at))
    .map((w) => {
      const list = byWorkout.get(w.id)!
      return {
        date: w.started_at,
        e1rm: bestE1RM(list),
        maxWeight: list.reduce((m, s) => Math.max(m, s.weight_kg), 0),
      }
    })
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m ? `${h} h ${m} min` : `${h} h`
}

export function formatKg(kg: number): string {
  return `${Number.isInteger(kg) ? kg : kg.toFixed(1).replace('.', ',')} kg`
}

export const MUSCLE_GROUPS: Record<string, string> = {
  pecho: 'Pecho',
  espalda: 'Espalda',
  piernas: 'Piernas',
  gluteos: 'Glúteos',
  hombros: 'Hombros',
  biceps: 'Bíceps',
  triceps: 'Tríceps',
  core: 'Core',
  cardio: 'Cardio',
  otros: 'Otros',
}
