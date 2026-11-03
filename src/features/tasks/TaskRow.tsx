import { useXp } from '../gamification/XpProvider'
import { taskXp, useDeleteTask, useUpdateTask, type Task } from './api'
import { PRIORITY_COLOR } from './priority'
import { formatDue } from './taskLogic'

interface TaskRowProps {
  task: Task
  todayIso: string
  showDelete?: boolean
}

export function TaskRow({ task, todayIso, showDelete = true }: TaskRowProps) {
  const update = useUpdateTask()
  const remove = useDeleteTask()
  const { celebrate } = useXp()
  const done = task.done_at !== null
  const overdue = !done && task.due_date !== null && task.due_date < todayIso

  const toggle = () => {
    update.mutate({ id: task.id, patch: { done_at: done ? null : new Date().toISOString() } })
    if (!done) celebrate(taskXp(task.priority), task.title)
  }

  return (
    <li className="flex items-center gap-3 py-2.5">
      <button
        type="button"
        onClick={toggle}
        aria-pressed={done}
        aria-label={done ? `Reabrir «${task.title}»` : `Completar «${task.title}»`}
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition-all active:scale-90"
        style={{
          borderColor: PRIORITY_COLOR[task.priority],
          background: done ? PRIORITY_COLOR[task.priority] : 'transparent',
        }}
      >
        {done && (
          <svg viewBox="0 0 24 24" className="h-4 w-4 text-bg" fill="none" stroke="currentColor" strokeWidth={3.5} aria-hidden="true">
            <path d="m5 12.5 4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </button>
      <div className="min-w-0 flex-1">
        <p className={`truncate ${done ? 'text-muted line-through' : ''}`}>{task.title}</p>
        {(task.due_date || task.priority === 3) && (
          <p className="flex gap-2 text-xs">
            {task.due_date && (
              <span className={overdue ? 'font-semibold text-danger' : 'text-muted'}>{formatDue(task.due_date, todayIso)}</span>
            )}
            {task.priority === 3 && <span className="text-pink">Prioridad alta</span>}
          </p>
        )}
      </div>
      {showDelete && (
        <button
          type="button"
          onClick={() => remove.mutate({ id: task.id })}
          aria-label={`Borrar «${task.title}»`}
          className="rounded-full p-2 text-muted/70 active:text-danger"
        >
          <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
            <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}
    </li>
  )
}

