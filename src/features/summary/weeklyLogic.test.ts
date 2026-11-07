import { describe, expect, it } from 'vitest'
import { delta, habitRate, mondayOf, weekRangeLabel, weekTitle } from './weeklyLogic'

describe('weeks', () => {
  it('snaps any day to its Monday', () => {
    expect(mondayOf('2026-11-05')).toBe('2026-11-02') // Thursday
    expect(mondayOf('2026-11-02')).toBe('2026-11-02') // Monday
    expect(mondayOf('2026-11-08')).toBe('2026-11-02') // Sunday
    expect(mondayOf('2027-01-01')).toBe('2026-12-28') // across the year
  })

  it('labels the range compactly', () => {
    expect(weekRangeLabel('2026-11-02', '2026-11-08')).toBe('2 – 8 nov')
    expect(weekRangeLabel('2026-10-26', '2026-11-01')).toBe('26 oct – 1 nov')
  })

  it('names this week and last week', () => {
    expect(weekTitle('2026-11-02', '2026-11-05')).toBe('Esta semana')
    expect(weekTitle('2026-10-26', '2026-11-05')).toBe('La semana pasada')
    expect(weekTitle('2026-10-19', '2026-11-05')).toBe('Semana del 19 – 25 oct')
  })
})

describe('figures', () => {
  it('habit rate is null when nothing was scheduled', () => {
    expect(habitRate({ habits: { scheduled: 0, done: 0 } })).toBeNull()
    expect(habitRate({ habits: { scheduled: 9, done: 6 } })).toBe(67)
  })

  it('formats differences against the previous week', () => {
    expect(delta(4, 2)).toEqual({ text: '+2', trend: 'up' })
    expect(delta(7.2, 7.5, { unit: 'h', decimals: true })).toEqual({ text: '−0,3 h', trend: 'down' })
    expect(delta(1150, 1000, { percent: true })).toEqual({ text: '+15 %', trend: 'up' })
    expect(delta(5, 5)).toEqual({ text: 'igual', trend: 'same' })
    expect(delta(12000, 10000)).toEqual({ text: '+2.000', trend: 'up' })
  })

  it('has no difference without both values or against zero in percent', () => {
    expect(delta(3, null)).toBeNull()
    expect(delta(null, 3)).toBeNull()
    expect(delta(500, 0, { percent: true })).toBeNull()
  })
})
