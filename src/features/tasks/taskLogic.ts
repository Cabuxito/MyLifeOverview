import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { fromISODate, shiftISODate } from '../../lib/dates'

export interface TaskLike {
  id: string
  due_date: string | null
  priority: number
  done_at: string | null
  created_at: string
}

export interface TaskGroups<T> {
  overdue: T[]
  today: T[]
  upcoming: T[]
  someday: T[]
  done: T[]
}

const byUrgency = <T extends TaskLike>(a: T, b: T) =>
  (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999') ||
  b.priority - a.priority ||
  a.created_at.localeCompare(b.created_at)

export function groupTasks<T extends TaskLike>(tasks: readonly T[], todayIso: string): TaskGroups<T> {
  const groups: TaskGroups<T> = { overdue: [], today: [], upcoming: [], someday: [], done: [] }
  for (const t of tasks) {
    if (t.done_at) groups.done.push(t)
    else if (!t.due_date) groups.someday.push(t)
    else if (t.due_date < todayIso) groups.overdue.push(t)
    else if (t.due_date === todayIso) groups.today.push(t)
    else groups.upcoming.push(t)
  }
  groups.overdue.sort(byUrgency)
  groups.today.sort(byUrgency)
  groups.upcoming.sort(byUrgency)
  groups.someday.sort(byUrgency)
  groups.done.sort((a, b) => (b.done_at ?? '').localeCompare(a.done_at ?? ''))
  return groups
}

/** Tasks that belong to "today": overdue + due today, plus the ones finished today. */
export function todaysTasks<T extends TaskLike>(tasks: readonly T[], todayIso: string) {
  const groups = groupTasks(tasks, todayIso)
  const doneToday = groups.done.filter((t) => t.done_at !== null && localDay(t.done_at) === todayIso)
  return { open: [...groups.overdue, ...groups.today], doneToday }
}

function localDay(timestamp: string): string {
  return format(new Date(timestamp), 'yyyy-MM-dd')
}

export function formatDue(dueIso: string, todayIso: string): string {
  if (dueIso === todayIso) return 'Hoy'
  if (dueIso === shiftISODate(todayIso, 1)) return 'Mañana'
  if (dueIso === shiftISODate(todayIso, -1)) return 'Ayer'
  const sameYear = dueIso.slice(0, 4) === todayIso.slice(0, 4)
  return format(fromISODate(dueIso), sameYear ? 'EEE d MMM' : 'd MMM yyyy', { locale: es })
}
