import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { ListSkeleton, LoadError } from '../../components/LoadStates'
import { PageHeader } from '../../components/PageHeader'
import { toISODate } from '../../lib/dates'
import { useNow } from '../../lib/useNow'
import { TasksView } from '../tasks/TasksView'
import { countsByHabit, useHabitLogs, useHabits, type Habit } from './api'
import { HabitCard } from './HabitCard'
import { isDoneOn, isScheduledOn } from './habitLogic'
import { HabitSheet } from './HabitSheet'

export function HabitsPage() {
  const [params, setParams] = useSearchParams()
  const view = params.get('vista') === 'tareas' ? 'tasks' : 'habits'
  const todayIso = toISODate(useNow())
  const [sheet, setSheet] = useState<{ open: boolean; habit: Habit | null }>({ open: false, habit: null })
  const habits = useHabits()

  const tab = (key: 'habits' | 'tasks', label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={view === key}
      onClick={() => setParams(key === 'tasks' ? { vista: 'tareas' } : {}, { replace: true })}
      className={`flex-1 rounded-xl py-2 text-sm font-semibold transition-colors ${
        view === key ? 'bg-surface-2 text-ink' : 'text-muted'
      }`}
    >
      {label}
    </button>
  )

  return (
    <>
      <PageHeader
        title={view === 'tasks' ? 'Encargos' : 'Misiones diarias'}
        action={
          view === 'habits' && (
            <button
              type="button"
              onClick={() => setSheet({ open: true, habit: null })}
              className="rounded-full bg-lime px-4 py-2 text-sm font-semibold text-bg shadow-glow-lime"
            >
              + Nuevo
            </button>
          )
        }
      />
      <div role="tablist" aria-label="Vista" className="mx-5 mb-4 flex gap-1 rounded-2xl bg-surface p-1">
        {tab('habits', 'Diarias')}
        {tab('tasks', 'Encargos')}
      </div>

      {view === 'tasks' ? (
        <TasksView todayIso={todayIso} />
      ) : (
        <HabitsList todayIso={todayIso} onEdit={(habit) => setSheet({ open: true, habit })} onCreate={() => setSheet({ open: true, habit: null })} />
      )}

      <HabitSheet
        open={sheet.open}
        habit={sheet.habit}
        nextSortOrder={habits.data?.length ?? 0}
        onClose={() => setSheet((s) => ({ ...s, open: false }))}
      />
    </>
  )
}

function HabitsList({ todayIso, onEdit, onCreate }: { todayIso: string; onEdit: (h: Habit) => void; onCreate: () => void }) {
  const habits = useHabits()
  const logs = useHabitLogs()

  if (habits.isPending || logs.isPending) return <ListSkeleton />
  if (habits.isError || logs.isError) {
    return (
      <LoadError
        onRetry={() => {
          void habits.refetch()
          void logs.refetch()
        }}
      />
    )
  }

  if (habits.data.length === 0) {
    return (
      <div className="mx-5 rounded-3xl border border-dashed border-line p-8 text-center">
        <p className="text-4xl" aria-hidden="true">🌱</p>
        <p className="mt-3 font-semibold">Empieza con un hábito pequeño</p>
        <p className="mt-1 text-sm text-muted">Cada vez que lo cumplas ganarás XP y alargarás tu racha.</p>
        <button type="button" onClick={onCreate} className="mt-5 rounded-2xl bg-lime px-5 py-3 font-semibold text-bg">
          Crear mi primer hábito
        </button>
      </div>
    )
  }

  const counts = countsByHabit(logs.data)
  const empty = new Map<string, number>()
  const scheduled = habits.data.filter((h) => isScheduledOn(h, todayIso))
  const done = scheduled.filter((h) => isDoneOn(h, counts.get(h.id) ?? empty, todayIso))

  return (
    <div className="px-5">
      <p className="mb-3 text-sm text-muted">
        Hoy: <b className="text-ink">{done.length}</b> de {scheduled.length} hechos
      </p>
      <ul className="space-y-3">
        {habits.data.map((h) => (
          <HabitCard key={h.id} habit={h} counts={counts.get(h.id) ?? empty} todayIso={todayIso} onEdit={onEdit} />
        ))}
      </ul>
    </div>
  )
}
