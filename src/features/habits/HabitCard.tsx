import { useState } from 'react'
import { FlameIcon } from '../../components/icons'
import type { Habit } from './api'
import { habitColor } from './colors'
import { HabitCheckButton } from './HabitCheckButton'
import { computeStreak, describeDays, heatmap, isScheduledOn, type LogCounts } from './habitLogic'
import { Heatmap } from './Heatmap'
import { useSetHabitDay } from './useHabitActions'

interface HabitCardProps {
  habit: Habit
  counts: LogCounts
  todayIso: string
  onEdit: (habit: Habit) => void
}

export function HabitCard({ habit, counts, todayIso, onEdit }: HabitCardProps) {
  const [expanded, setExpanded] = useState(false)
  const setDay = useSetHabitDay()
  const color = habitColor(habit.color)
  const count = counts.get(todayIso) ?? 0
  const scheduled = isScheduledOn(habit, todayIso)
  const streak = computeStreak(habit, counts, todayIso)
  const detailsId = `habit-details-${habit.id}`

  return (
    <li className="rounded-3xl border border-line bg-surface">
      <div className="flex items-center gap-3 p-3 pl-4">
        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          aria-expanded={expanded}
          aria-controls={detailsId}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          <span
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-xl"
            style={{ background: `color-mix(in srgb, ${color} 16%, transparent)` }}
            aria-hidden="true"
          >
            {habit.icon}
          </span>
          <span className="min-w-0">
            <span className="block truncate font-semibold">{habit.name}</span>
            <span className="flex items-center gap-2 text-xs text-muted">
              {streak.current > 0 && (
                <span className="flex items-center gap-0.5 font-semibold text-flame">
                  <FlameIcon className="h-3.5 w-3.5" />
                  {streak.current}
                </span>
              )}
              <span className="truncate">{scheduled ? describeDays(habit.days_of_week) : 'Hoy descansas'}</span>
            </span>
          </span>
        </button>
        <div className={scheduled ? '' : 'opacity-50'}>
          <HabitCheckButton habit={habit} count={count} onChange={(next) => setDay(habit, counts, todayIso, next)} />
        </div>
      </div>

      {expanded && (
        <div id={detailsId} className="border-t border-line px-4 pt-3 pb-4">
          <Heatmap columns={heatmap(habit, counts, todayIso)} color={color} />
          <div className="mt-3 flex items-center justify-between text-sm">
            <p className="text-muted">
              Racha actual <b className="text-ink">{streak.current}</b> · mejor <b className="text-ink">{streak.best}</b>
            </p>
            <button type="button" onClick={() => onEdit(habit)} className="font-medium text-cyan">
              Editar
            </button>
          </div>
        </div>
      )}
    </li>
  )
}
