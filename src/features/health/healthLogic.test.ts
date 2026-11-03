import { describe, expect, it } from 'vitest'
import { average, checkInStreak, daysInRange, isCompleteCheckIn, movingAverage, weightChange, type CheckInLike } from './healthLogic'

const TODAY = '2026-11-02'
const log = (date: string, extra: Partial<CheckInLike> = {}): CheckInLike => ({
  date,
  weight_kg: null,
  sleep_hours: 7,
  sleep_quality: null,
  water_glasses: null,
  steps: null,
  mood: 4,
  energy: 3,
  ...extra,
})

describe('isCompleteCheckIn', () => {
  it('needs sleep, mood and energy', () => {
    expect(isCompleteCheckIn(log(TODAY))).toBe(true)
    expect(isCompleteCheckIn(log(TODAY, { energy: null }))).toBe(false)
    expect(isCompleteCheckIn(log(TODAY, { sleep_hours: 0 }))).toBe(true)
    expect(isCompleteCheckIn(undefined)).toBe(false)
  })
})

describe('daysInRange', () => {
  it('covers every day oldest-first, filling gaps with null', () => {
    const days = daysInRange([log('2026-11-01'), log('2026-10-25')], TODAY, 3)
    expect(days.map((d) => [d.date, d.log?.date ?? null])).toEqual([
      ['2026-10-31', null],
      ['2026-11-01', '2026-11-01'],
      ['2026-11-02', null],
    ])
  })
})

describe('movingAverage', () => {
  it('averages the trailing window and skips gaps', () => {
    expect(movingAverage([80, null, 82, 84], 3)).toEqual([80, 80, 81, 83])
    expect(movingAverage([null, null], 7)).toEqual([null, null])
  })
})

describe('summaries', () => {
  it('averages present values and measures weight change', () => {
    expect(average([7, null, 8])).toBe(7.5)
    expect(average([null])).toBeNull()
    expect(weightChange([82.4, null, 81.1, 80.9])).toBe(-1.5)
    expect(weightChange([82])).toBeNull()
  })
})

describe('checkInStreak', () => {
  it('counts consecutive complete days, allowing today to be pending', () => {
    const logs = [log('2026-11-01'), log('2026-10-31'), log('2026-10-29')]
    expect(checkInStreak(logs, TODAY)).toBe(2)
    expect(checkInStreak([...logs, log(TODAY)], TODAY)).toBe(3)
    expect(checkInStreak([log('2026-11-01', { mood: null })], TODAY)).toBe(0)
  })
})
