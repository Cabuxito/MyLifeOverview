import { useMutation, useQuery, type QueryClient } from '@tanstack/react-query'
import { subDays } from 'date-fns'
import type { Json, Tables, TablesUpdate } from '../../lib/database.types'
import { rollbackList, updateList, upsertById, type ListSnapshot } from '../../lib/optimistic'
import { mutationKeys, queryKeys } from '../../lib/queryKeys'
import { supabase } from '../../lib/supabase'
import { fetchAllPages, unwrap } from '../../lib/supabaseResult'

export type Exercise = Tables<'exercises'>
export type Workout = Tables<'workouts'>
export type WorkoutSet = Pick<Tables<'workout_sets'>, 'id' | 'workout_id' | 'exercise_id' | 'set_no' | 'reps' | 'weight_kg'>
export type RoutineRow = Tables<'routines'>

export interface RoutineItem {
  exercise_id: string
  sets: number
  reps: number
  rest_seconds: number
}

export interface Routine extends Omit<RoutineRow, 'items'> {
  items: RoutineItem[]
}

export const DEFAULT_REST_SECONDS = 90
const HISTORY_DAYS = 365
// All gym writes run one after another, so offline sets reach the server before "finish workout".
const GYM_SCOPE = { id: 'gym' }

function parseItems(items: Json): RoutineItem[] {
  if (!Array.isArray(items)) return []
  return items.flatMap((raw) => {
    const it = raw as Partial<RoutineItem> | null
    if (!it || typeof it.exercise_id !== 'string') return []
    return [
      {
        exercise_id: it.exercise_id,
        sets: Number(it.sets) || 3,
        reps: Number(it.reps) || 10,
        rest_seconds: Number(it.rest_seconds) || DEFAULT_REST_SECONDS,
      },
    ]
  })
}

// ───────────── queries ─────────────

export function useExercises() {
  return useQuery({
    queryKey: queryKeys.exercises,
    queryFn: async () => unwrap(await supabase.from('exercises').select('*').order('name')),
    staleTime: 1000 * 60 * 60,
  })
}

export function useRoutines() {
  return useQuery({
    queryKey: queryKeys.routines,
    queryFn: async () => {
      const rows = unwrap(
        await supabase.from('routines').select('*').is('archived_at', null).order('sort_order').order('created_at'),
      )
      return rows.map((r): Routine => ({ ...r, items: parseItems(r.items) }))
    },
  })
}

export function useWorkouts() {
  return useQuery({
    queryKey: queryKeys.workouts,
    queryFn: () => {
      const since = subDays(new Date(), HISTORY_DAYS).toISOString()
      return fetchAllPages<Workout>((from, to) =>
        supabase.from('workouts').select('*').gte('started_at', since).order('started_at', { ascending: false }).range(from, to),
      )
    },
  })
}

export function useWorkoutSets() {
  return useQuery({
    queryKey: queryKeys.workoutSets,
    queryFn: () => {
      const since = subDays(new Date(), HISTORY_DAYS + 1).toISOString()
      return fetchAllPages<WorkoutSet>((from, to) =>
        supabase
          .from('workout_sets')
          .select('id, workout_id, exercise_id, set_no, reps, weight_kg')
          .gte('created_at', since)
          .order('created_at')
          .range(from, to),
      )
    },
  })
}

// ───────────── mutations ─────────────

export interface NewExercise {
  id: string
  name: string
  muscle_group: string
}

export type RoutineDraft = Pick<Routine, 'id' | 'name' | 'days_of_week' | 'items'> & {
  sort_order?: number
  archived_at?: string | null
}

export type WorkoutDraft = Pick<Workout, 'id'> &
  Partial<Pick<Workout, 'name' | 'routine_id' | 'exercise_ids' | 'started_at' | 'ended_at' | 'notes'>>

type WorkoutPatch = Pick<TablesUpdate<'workouts'>, 'name' | 'routine_id' | 'exercise_ids' | 'started_at' | 'ended_at' | 'notes'>

export const useAddExercise = () =>
  useMutation<unknown, Error, NewExercise, ListSnapshot<Exercise>>({ mutationKey: mutationKeys.addExercise })
export const useSaveRoutine = () =>
  useMutation<unknown, Error, RoutineDraft, ListSnapshot<Routine>>({ mutationKey: mutationKeys.saveRoutine })
export const useSaveWorkout = () =>
  useMutation<unknown, Error, WorkoutDraft, ListSnapshot<Workout>>({ mutationKey: mutationKeys.saveWorkout })
export const useDeleteWorkout = () =>
  useMutation<unknown, Error, { id: string }, ListSnapshot<Workout>>({ mutationKey: mutationKeys.deleteWorkout })
export const useSaveSet = () =>
  useMutation<unknown, Error, WorkoutSet, ListSnapshot<WorkoutSet>>({ mutationKey: mutationKeys.saveSet })
export const useDeleteSet = () =>
  useMutation<unknown, Error, { id: string }, ListSnapshot<WorkoutSet>>({ mutationKey: mutationKeys.deleteSet })

export function registerGymMutations(qc: QueryClient) {
  const refreshXp = () => void qc.invalidateQueries({ queryKey: queryKeys.profile })

  qc.setMutationDefaults(mutationKeys.addExercise, {
    scope: GYM_SCOPE,
    mutationFn: async (ex: NewExercise) => {
      const { data } = await supabase.auth.getSession()
      const userId = data.session?.user.id
      if (!userId) throw new Error('Not signed in')
      return unwrap(await supabase.from('exercises').upsert({ ...ex, user_id: userId }))
    },
    onMutate: (ex: NewExercise) =>
      updateList<Exercise>(qc, queryKeys.exercises, (old) =>
        upsertById(old, { ...ex, user_id: 'me', created_at: new Date().toISOString() }).sort((a, b) =>
          a.name.localeCompare(b.name, 'es'),
        ),
      ),
    onError: (_e: Error, _v: NewExercise, ctx?: ListSnapshot<Exercise>) => rollbackList(qc, ctx),
    onSettled: () => void qc.invalidateQueries({ queryKey: queryKeys.exercises }),
  })

  qc.setMutationDefaults(mutationKeys.saveRoutine, {
    scope: GYM_SCOPE,
    mutationFn: async (r: RoutineDraft) => unwrap(await supabase.from('routines').upsert({ ...r, items: r.items as unknown as Json })),
    onMutate: (r: RoutineDraft) =>
      updateList<Routine>(qc, queryKeys.routines, (old) => {
        if (r.archived_at) return old.filter((x) => x.id !== r.id)
        const existing = old.find((x) => x.id === r.id)
        const merged: Routine = {
          user_id: '',
          created_at: new Date().toISOString(),
          sort_order: old.length,
          archived_at: null,
          ...existing,
          ...r,
        }
        return upsertById(old, merged)
      }),
    onError: (_e: Error, _v: RoutineDraft, ctx?: ListSnapshot<Routine>) => rollbackList(qc, ctx),
    onSettled: () => void qc.invalidateQueries({ queryKey: queryKeys.routines }),
  })

  qc.setMutationDefaults(mutationKeys.saveWorkout, {
    scope: GYM_SCOPE,
    mutationFn: async ({ id, ...patch }: WorkoutDraft) => {
      // Creating always carries started_at: upsert keeps offline replays idempotent. Later patches must be plain
      // UPDATEs: an upsert proposes a full INSERT row first, and Postgres checks CHECK constraints on it before
      // resolving the conflict, so {id, ended_at} failed "ended_at >= started_at" against the default now().
      // The gym scope serializes mutations, so the create always lands before its patches.
      if (patch.started_at) return unwrap(await supabase.from('workouts').upsert({ id, ...(patch as WorkoutPatch) }))
      return unwrap(await supabase.from('workouts').update(patch as WorkoutPatch).eq('id', id))
    },
    onMutate: (draft: WorkoutDraft) =>
      updateList<Workout>(qc, queryKeys.workouts, (old) => {
        const existing = old.find((x) => x.id === draft.id)
        const merged: Workout = {
          user_id: '',
          name: 'Entreno',
          routine_id: null,
          exercise_ids: [],
          started_at: new Date().toISOString(),
          ended_at: null,
          notes: null,
          created_at: new Date().toISOString(),
          ...existing,
          ...draft,
        }
        return existing ? old.map((x) => (x.id === draft.id ? merged : x)) : [merged, ...old]
      }),
    onError: (_e: Error, _v: WorkoutDraft, ctx?: ListSnapshot<Workout>) => rollbackList(qc, ctx),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.workouts })
      refreshXp()
    },
  })

  qc.setMutationDefaults(mutationKeys.deleteWorkout, {
    scope: GYM_SCOPE,
    mutationFn: async ({ id }: { id: string }) => unwrap(await supabase.from('workouts').delete().eq('id', id)),
    onMutate: ({ id }: { id: string }) => {
      qc.setQueryData<WorkoutSet[]>(queryKeys.workoutSets, (old = []) => old.filter((s) => s.workout_id !== id))
      return updateList<Workout>(qc, queryKeys.workouts, (old) => old.filter((x) => x.id !== id))
    },
    onError: (_e: Error, _v: { id: string }, ctx?: ListSnapshot<Workout>) => rollbackList(qc, ctx),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.workouts })
      void qc.invalidateQueries({ queryKey: queryKeys.workoutSets })
      refreshXp()
    },
  })

  qc.setMutationDefaults(mutationKeys.saveSet, {
    scope: GYM_SCOPE,
    mutationFn: async (set: WorkoutSet) => unwrap(await supabase.from('workout_sets').upsert(set)),
    onMutate: (set: WorkoutSet) => updateList<WorkoutSet>(qc, queryKeys.workoutSets, (old) => upsertById(old, set)),
    onError: (_e: Error, _v: WorkoutSet, ctx?: ListSnapshot<WorkoutSet>) => rollbackList(qc, ctx),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.workoutSets })
      refreshXp()
    },
  })

  qc.setMutationDefaults(mutationKeys.deleteSet, {
    scope: GYM_SCOPE,
    mutationFn: async ({ id }: { id: string }) => unwrap(await supabase.from('workout_sets').delete().eq('id', id)),
    onMutate: ({ id }: { id: string }) => updateList<WorkoutSet>(qc, queryKeys.workoutSets, (old) => old.filter((s) => s.id !== id)),
    onError: (_e: Error, _v: { id: string }, ctx?: ListSnapshot<WorkoutSet>) => rollbackList(qc, ctx),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.workoutSets })
      refreshXp()
    },
  })
}
