import { describe, expect, it } from 'vitest'
import { computeStreak, describeDays, heatmap, isScheduledOn, type HabitSchedule } from './habitLogic'

// 2026-11-02 is a Monday.
const TODAY = '2026-11-02'
const daily: HabitSchedule = { days_of_week: [1, 2, 3, 4, 5, 6, 7], target_per_day: 1, created_at: '2026-09-01T08:00:00' }
const weekdays: HabitSchedule = { ...daily, days_of_week: [1, 2, 3, 4, 5] }

const counts = (...isos: string[]) => new Map(isos.map((d) => [d, 1]))

describe('isScheduledOn', () => {
  it('uses ISO weekdays (Monday = 1, Sunday = 7)', () => {
    expect(isScheduledOn(weekdays, '2026-11-02')).toBe(true) // Monday
    expect(isScheduledOn(weekdays, '2026-11-01')).toBe(false) // Sunday
  })
})

describe('computeStreak', () => {
  it('counts consecutive completed days ending today', () => {
    expect(computeStreak(daily, counts('2026-11-02', '2026-11-01', '2026-10-31'), TODAY)).toEqual({ current: 3, best: 3 })
  })

  it('keeps the streak alive while today is still pending', () => {
    expect(computeStreak(daily, counts('2026-11-01', '2026-10-31'), TODAY).current).toBe(2)
  })

  it('breaks on a missed scheduled day', () => {
    const c = counts('2026-11-02', '2026-10-31', '2026-10-30', '2026-10-29')
    expect(computeStreak(daily, c, TODAY)).toEqual({ current: 1, best: 3 })
  })

  it('skips unscheduled weekend days without breaking', () => {
    // Fri 30 Oct + Mon 2 Nov done; Sat/Sun are not scheduled.
    expect(computeStreak(weekdays, counts('2026-11-02', '2026-10-30', '2026-10-29'), TODAY).current).toBe(3)
  })

  it('respects targets above one', () => {
    const habit = { ...daily, target_per_day: 2 }
    const c = new Map([
      ['2026-11-01', 2],
      ['2026-10-31', 1],
    ])
    expect(computeStreak(habit, c, TODAY)).toEqual({ current: 1, best: 1 })
  })

  it('is zero with no logs', () => {
    expect(computeStreak(daily, new Map(), TODAY)).toEqual({ current: 0, best: 0 })
  })
})

describe('heatmap', () => {
  it('returns Monday-first weeks ending with the current week', () => {
    const grid = heatmap(daily, counts('2026-11-02'), TODAY, 2)
    expect(grid).toHaveLength(2)
    expect(grid[0][0].iso).toBe('2026-10-26')
    expect(grid[1][0]).toMatchObject({ iso: '2026-11-02', ratio: 1, future: false })
    expect(grid[1][6]).toMatchObject({ iso: '2026-11-08', future: true })
  })
})

describe('describeDays', () => {
  it('names common schedules', () => {
    expect(describeDays([1, 2, 3, 4, 5, 6, 7])).toBe('Todos los días')
    expect(describeDays([5, 4, 3, 2, 1])).toBe('Entre semana')
    expect(describeDays([6, 7])).toBe('Fines de semana')
    expect(describeDays([1, 3, 5])).toBe('lun, mié, vie')
  })
})
