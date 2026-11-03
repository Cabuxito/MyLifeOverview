import { useMutation, useQuery, type QueryClient } from '@tanstack/react-query'
import { subDays } from 'date-fns'
import type { Tables, TablesUpdate } from '../../lib/database.types'
import { mutationKeys, queryKeys } from '../../lib/queryKeys'
import { supabase } from '../../lib/supabase'
import { unwrap } from '../../lib/supabaseResult'

export type Task = Tables<'tasks'>
export type TaskPriority = 1 | 2 | 3

/** XP the server awards for completing a task (see private.on_task_change). */
export const taskXp = (priority: number) => 5 * priority

const DONE_HISTORY_DAYS = 14

export function useTasks() {
  return useQuery({
    queryKey: queryKeys.tasks,
    queryFn: async () => {
      const since = subDays(new Date(), DONE_HISTORY_DAYS).toISOString()
      return unwrap(
        await supabase
          .from('tasks')
          .select('*')
          .or(`done_at.is.null,done_at.gte.${since}`)
          .order('due_date', { ascending: true, nullsFirst: false })
          .order('created_at'),
      )
    },
  })
}

export interface NewTask {
  id: string
  title: string
  priority: TaskPriority
  due_date: string | null
  notes?: string | null
}

export interface TaskPatch {
  id: string
  patch: Pick<TablesUpdate<'tasks'>, 'title' | 'notes' | 'due_date' | 'priority' | 'done_at'>
}

interface Snapshot {
  previous: Task[] | undefined
}

export function useAddTask() {
  return useMutation<unknown, Error, NewTask, Snapshot>({ mutationKey: mutationKeys.addTask })
}

export function useUpdateTask() {
  return useMutation<unknown, Error, TaskPatch, Snapshot>({ mutationKey: mutationKeys.updateTask })
}

export function useDeleteTask() {
  return useMutation<unknown, Error, { id: string }, Snapshot>({ mutationKey: mutationKeys.deleteTask })
}

export function registerTaskMutations(qc: QueryClient) {
  const optimistic = async (update: (old: Task[]) => Task[]): Promise<Snapshot> => {
    await qc.cancelQueries({ queryKey: queryKeys.tasks })
    const previous = qc.getQueryData<Task[]>(queryKeys.tasks)
    qc.setQueryData<Task[]>(queryKeys.tasks, (old = []) => update(old))
    return { previous }
  }
  const rollback = (_err: Error, _vars: unknown, ctx?: Snapshot) => {
    if (ctx?.previous) qc.setQueryData(queryKeys.tasks, ctx.previous)
  }
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: queryKeys.tasks })
    void qc.invalidateQueries({ queryKey: queryKeys.profile })
  }

  qc.setMutationDefaults(mutationKeys.addTask, {
    // upsert on the client-generated id makes a replayed offline insert idempotent
    mutationFn: async (task: NewTask) => unwrap(await supabase.from('tasks').upsert(task)),
    onMutate: (task: NewTask) =>
      optimistic((old) => [
        ...old,
        { ...task, notes: task.notes ?? null, done_at: null, created_at: new Date().toISOString(), user_id: '' },
      ]),
    onError: rollback,
    onSettled: refresh,
  })

  qc.setMutationDefaults(mutationKeys.updateTask, {
    mutationFn: async ({ id, patch }: TaskPatch) => unwrap(await supabase.from('tasks').update(patch).eq('id', id)),
    onMutate: ({ id, patch }: TaskPatch) => optimistic((old) => old.map((t) => (t.id === id ? { ...t, ...patch } : t))),
    onError: rollback,
    onSettled: refresh,
  })

  qc.setMutationDefaults(mutationKeys.deleteTask, {
    mutationFn: async ({ id }: { id: string }) => unwrap(await supabase.from('tasks').delete().eq('id', id)),
    onMutate: ({ id }: { id: string }) => optimistic((old) => old.filter((t) => t.id !== id)),
    onError: rollback,
    onSettled: refresh,
  })
}
