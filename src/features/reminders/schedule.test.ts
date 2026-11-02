import { describe, expect, it } from 'vitest'
import { describeNext, describeSchedule, nextFireAt, type ReminderSchedule } from './schedule'

// Local-time dates, so the tests hold in any timezone (none of these cross a DST change).
const local = (y: number, mo: number, d: number, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi)
const base: ReminderSchedule = { kind: 'daily', time_of_day: '18:00', days_of_week: [], day_of_month: null, fire_at: null }

describe('nextFireAt', () => {
  it('daily: later today, otherwise tomorrow', () => {
    expect(nextFireAt(base, local(2026, 11, 2, 9))).toEqual(local(2026, 11, 2, 18))
    expect(nextFireAt(base, local(2026, 11, 2, 18))).toEqual(local(2026, 11, 3, 18))
  })

  it('weekly: next selected weekday (Monday = 1)', () => {
    const r = { ...base, kind: 'weekly' as const, days_of_week: [1, 3] }
    // Monday 2 Nov 2026 at 18:00 exactly -> Wednesday
    expect(nextFireAt(r, local(2026, 11, 2, 18))).toEqual(local(2026, 11, 4, 18))
    // Saturday -> Monday
    expect(nextFireAt(r, local(2026, 11, 7, 12))).toEqual(local(2026, 11, 9, 18))
  })

  it('monthly: clamps the 31st to short months', () => {
    const r = { ...base, kind: 'monthly' as const, day_of_month: 31, time_of_day: '09:00' }
    expect(nextFireAt(r, local(2026, 11, 2))).toEqual(local(2026, 11, 30, 9))
    expect(nextFireAt(r, local(2027, 2, 1))).toEqual(local(2027, 2, 28, 9))
    expect(nextFireAt(r, local(2026, 12, 31, 10))).toEqual(local(2027, 1, 31, 9))
  })

  it('once: only in the future', () => {
    const at = local(2026, 11, 5, 10).toISOString()
    expect(nextFireAt({ ...base, kind: 'once', fire_at: at }, local(2026, 11, 2))).toEqual(new Date(at))
    expect(nextFireAt({ ...base, kind: 'once', fire_at: at }, local(2026, 11, 6))).toBeNull()
  })
})

describe('descriptions', () => {
  it('describes schedules in Spanish', () => {
    expect(describeSchedule(base)).toBe('Cada día a las 18:00')
    expect(describeSchedule({ ...base, kind: 'weekly', days_of_week: [5, 1, 3] })).toBe('lun, mié, vie a las 18:00')
    expect(describeSchedule({ ...base, kind: 'weekly', days_of_week: [1, 2, 3, 4, 5] })).toBe('Entre semana a las 18:00')
    expect(describeSchedule({ ...base, kind: 'monthly', day_of_month: 1, time_of_day: '09:00:00' })).toBe(
      'El día 1 de cada mes a las 09:00',
    )
  })

  it('describes the next fire relative to now', () => {
    const now = local(2026, 11, 2, 9)
    expect(describeNext(local(2026, 11, 2, 18), now)).toBe('Hoy a las 18:00')
    expect(describeNext(local(2026, 11, 3, 7, 30), now)).toBe('Mañana a las 07:30')
    expect(describeNext(local(2026, 11, 6, 10), now)).toBe('vie 6 nov, 10:00')
    expect(describeNext(null, now)).toBe('Sin próximos avisos')
  })
})
