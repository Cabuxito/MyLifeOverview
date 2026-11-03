import { ProgressRing } from '../../components/ProgressRing'
import type { Habit } from './api'
import { habitColor } from './colors'

interface HabitCheckButtonProps {
  habit: Pick<Habit, 'name' | 'color' | 'target_per_day'>
  count: number
  onChange: (next: number) => void
  size?: number
}

export function HabitCheckButton({ habit, count, onChange, size = 44 }: HabitCheckButtonProps) {
  const color = habitColor(habit.color)
  const done = count >= habit.target_per_day

  if (habit.target_per_day === 1) {
    return (
      <button
        type="button"
        onClick={() => onChange(done ? 0 : 1)}
        aria-pressed={done}
        aria-label={done ? `Desmarcar ${habit.name}` : `Marcar ${habit.name} como hecho`}
        className="flex shrink-0 items-center justify-center rounded-full border-2 transition-all active:scale-90"
        style={{
          width: size,
          height: size,
          borderColor: color,
          background: done ? color : 'transparent',
          boxShadow: done ? `0 0 16px -2px ${color}` : undefined,
        }}
      >
        {done && (
          <svg viewBox="0 0 24 24" className="h-6 w-6 text-bg" fill="none" stroke="currentColor" strokeWidth={3} aria-hidden="true">
            <path d="m5 12.5 4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </button>
    )
  }

  return (
    <div className="flex shrink-0 items-center gap-1.5">
      {count > 0 && (
        <button
          type="button"
          onClick={() => onChange(count - 1)}
          aria-label={`Restar uno a ${habit.name}`}
          className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-2 text-lg text-muted active:scale-90"
        >
          −
        </button>
      )}
      <button
        type="button"
        onClick={() => onChange(done ? 0 : count + 1)}
        aria-label={done ? `Reiniciar ${habit.name}` : `Sumar uno a ${habit.name} (${count} de ${habit.target_per_day})`}
        className="rounded-full transition-transform active:scale-90"
      >
        <ProgressRing value={count / habit.target_per_day} size={size} stroke={4} color={color} label={habit.name}>
          <span className="text-xs font-bold" style={{ color: done ? color : undefined }}>
            {count}/{habit.target_per_day}
          </span>
        </ProgressRing>
      </button>
    </div>
  )
}
