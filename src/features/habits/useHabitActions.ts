import { useCallback } from 'react'
import { useSetHabitCount, type Habit } from './api'

/** Sets a habit's count for a day, clamped to 0..target. */
export function useSetHabitDay() {
  const { mutate } = useSetHabitCount()

  return useCallback(
    (habit: Habit, date: string, next: number) => {
      const count = Math.max(0, Math.min(next, habit.target_per_day))
      mutate({ habitId: habit.id, date, count })
    },
    [mutate],
  )
}
