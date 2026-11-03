import { useState, type FormEvent } from 'react'
import { ListSkeleton, LoadError } from '../../components/LoadStates'
import { shiftISODate } from '../../lib/dates'
import { useAddTask, useTasks, type Task, type TaskPriority } from './api'
import { PRIORITY_COLOR, PRIORITY_LABEL } from './priority'
import { groupTasks } from './taskLogic'
import { TaskRow } from './TaskRow'

type DueChoice = 'today' | 'tomorrow' | 'none' | 'custom'

export function TasksView({ todayIso }: { todayIso: string }) {
  const { data: tasks, isPending, isError, refetch } = useTasks()
  const [showDone, setShowDone] = useState(false)

  if (isPending) return <ListSkeleton />
  if (isError) return <LoadError onRetry={() => void refetch()} />

  const groups = groupTasks(tasks, todayIso)
  const sections: Array<[string, Task[], string?]> = [
    ['Vencidas', groups.overdue, 'text-danger'],
    ['Hoy', groups.today],
    ['Próximas', groups.upcoming],
    ['Sin fecha', groups.someday],
  ]
  const openCount = tasks.length - groups.done.length

  return (
    <div className="space-y-4 px-5">
      <QuickAdd todayIso={todayIso} />

      {openCount === 0 && (
        <p className="py-6 text-center text-sm text-muted">Nada pendiente. Disfruta o apunta lo siguiente 👆</p>
      )}

      {sections.map(([title, list, tone]) =>
        list.length === 0 ? null : (
          <section key={title} className="rounded-3xl border border-line bg-surface px-4 py-2">
            <h2 className={`pt-2 text-xs font-semibold tracking-wider uppercase ${tone ?? 'text-muted'}`}>
              {title} · {list.length}
            </h2>
            <ul className="divide-y divide-line">
              {list.map((t) => (
                <TaskRow key={t.id} task={t} todayIso={todayIso} />
              ))}
            </ul>
          </section>
        ),
      )}

      {groups.done.length > 0 && (
        <section className="px-1">
          <button
            type="button"
            onClick={() => setShowDone((s) => !s)}
            aria-expanded={showDone}
            className="text-sm font-medium text-muted"
          >
            {showDone ? 'Ocultar' : 'Ver'} completadas ({groups.done.length})
          </button>
          {showDone && (
            <ul className="mt-1 divide-y divide-line">
              {groups.done.map((t) => (
                <TaskRow key={t.id} task={t} todayIso={todayIso} />
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}

function QuickAdd({ todayIso }: { todayIso: string }) {
  const add = useAddTask()
  const [title, setTitle] = useState('')
  const [due, setDue] = useState<DueChoice>('today')
  const [customDate, setCustomDate] = useState(shiftISODate(todayIso, 2))
  const [priority, setPriority] = useState<TaskPriority>(2)

  const dueDate = (): string | null => {
    if (due === 'today') return todayIso
    if (due === 'tomorrow') return shiftISODate(todayIso, 1)
    if (due === 'custom') return customDate || null
    return null
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const trimmed = title.trim()
    if (!trimmed) return
    add.mutate({ id: crypto.randomUUID(), title: trimmed.slice(0, 200), priority, due_date: dueDate() })
    setTitle('')
  }

  const chip = (active: boolean) =>
    `shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${active ? 'bg-ink text-bg' : 'bg-bg text-muted'}`

  return (
    <form onSubmit={submit} className="rounded-3xl border border-line bg-surface p-3">
      <div className="flex gap-2">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={200}
          placeholder="Nueva tarea…"
          aria-label="Nueva tarea"
          enterKeyHint="done"
          className="min-w-0 flex-1 rounded-2xl bg-bg px-4 py-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan"
        />
        <button
          type="submit"
          disabled={!title.trim()}
          aria-label="Añadir tarea"
          className="rounded-2xl bg-lime px-4 text-xl font-bold text-bg disabled:opacity-40"
        >
          +
        </button>
      </div>
      <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-0.5">
        <button type="button" className={chip(due === 'today')} onClick={() => setDue('today')} aria-pressed={due === 'today'}>
          Hoy
        </button>
        <button type="button" className={chip(due === 'tomorrow')} onClick={() => setDue('tomorrow')} aria-pressed={due === 'tomorrow'}>
          Mañana
        </button>
        <button type="button" className={chip(due === 'none')} onClick={() => setDue('none')} aria-pressed={due === 'none'}>
          Sin fecha
        </button>
        {due === 'custom' ? (
          <input
            type="date"
            value={customDate}
            min={todayIso}
            onChange={(e) => setCustomDate(e.target.value)}
            aria-label="Fecha límite"
            className="rounded-full bg-ink px-3 py-1 text-xs font-semibold text-bg"
          />
        ) : (
          <button type="button" className={chip(false)} onClick={() => setDue('custom')}>
            Otra fecha
          </button>
        )}
        <span className="mx-1 h-5 w-px shrink-0 bg-line" aria-hidden="true" />
        {([1, 2, 3] as TaskPriority[]).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPriority(p)}
            aria-pressed={priority === p}
            aria-label={`Prioridad ${PRIORITY_LABEL[p].toLowerCase()}`}
            className="shrink-0 rounded-full px-2.5 py-1.5 text-xs font-semibold"
            style={{
              color: priority === p ? 'var(--color-bg)' : PRIORITY_COLOR[p],
              background: priority === p ? PRIORITY_COLOR[p] : 'var(--color-bg)',
            }}
          >
            {PRIORITY_LABEL[p]}
          </button>
        ))}
      </div>
    </form>
  )
}
