import { useCallback } from 'react'
import { useXp } from '../gamification/XpProvider'
import { useSetHabitCount, type Habit } from './api'
import { computeStreak, isScheduledOn, type LogCounts } from './habitLogic'

/** Sets a habit's count for a day and gives instant XP feedback that mirrors the server's trigger. */
export function useSetHabitDay() {
  const { mutate } = useSetHabitCount()
  const { celebrate } = useXp()

  return useCallback(
    (habit: Habit, counts: LogCounts, date: string, next: number) => {
      const count = Math.max(0, Math.min(next, habit.target_per_day))
      const before = counts.get(date) ?? 0
      mutate({ habitId: habit.id, date, count })

      if (before < habit.target_per_day && count >= habit.target_per_day) {
        const after = new Map(counts).set(date, count)
        const { current } = computeStreak(habit, after, date)
        const bonus = isScheduledOn(habit, date) && current > 0 && current % 7 === 0 ? 30 : 0
        celebrate(habit.xp_reward + bonus, bonus ? `¡Racha de ${current} días!` : habit.name)
      }
    },
    [mutate, celebrate],
  )
}
