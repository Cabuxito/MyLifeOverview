import { describe, expect, it } from 'vitest'
import { toISODate } from '../../lib/dates'
import {
  birthdayIn,
  birthdayWhen,
  contactStatus,
  lastContacts,
  nextBirthday,
  overdueContacts,
  peopleView,
  sinceText,
  upcomingBirthdays,
  type Person,
} from './peopleLogic'

const person = (over: Partial<Person>): Person => ({
  id: 'p',
  user_id: 'u',
  name: 'Ana',
  icon: '🙂',
  circle: 'friends',
  birth_month: null,
  birth_day: null,
  birth_year: null,
  contact_every_days: null,
  notes: null,
  created_at: '2026-09-01T10:00:00Z',
  ...over,
})

describe('birthdays (mirrors private.birthday_in)', () => {
  it('moves 29 February to the 28th in normal years', () => {
    expect(toISODate(birthdayIn(2027, 2, 29))).toBe('2027-02-28')
    expect(toISODate(birthdayIn(2028, 2, 29))).toBe('2028-02-29')
  })

  it('finds the next one, with the age when the year is known', () => {
    expect(nextBirthday(person({ birth_month: 11, birth_day: 5, birth_year: 1996 }), '2026-11-05')).toEqual({
      iso: '2026-11-05',
      daysUntil: 0,
      turns: 30,
    })
    expect(nextBirthday(person({ birth_month: 11, birth_day: 4 }), '2026-11-05')).toEqual({ iso: '2027-11-04', daysUntil: 364, turns: null })
    expect(nextBirthday(person({}), '2026-11-05')).toBeNull()
  })

  it('says when in words', () => {
    const at = (daysUntil: number, iso = '2027-03-12') => birthdayWhen({ iso, daysUntil, turns: null })
    expect(at(0)).toBe('hoy')
    expect(at(1)).toBe('mañana')
    expect(at(5)).toBe('en 5 días')
    expect(at(127)).toBe('el 12 de marzo')
  })
})

describe('keeping in touch', () => {
  it('takes the latest contact per person', () => {
    expect(lastContacts([
      { person_id: 'a', date: '2026-10-01' },
      { person_id: 'a', date: '2026-10-20' },
      { person_id: 'b', date: '2026-09-01' },
    ])).toEqual(new Map([['a', '2026-10-20'], ['b', '2026-09-01']]))
  })

  it('is overdue past the cadence, counting from when the person was added if never contacted', () => {
    const p = person({ contact_every_days: 30 })
    expect(contactStatus(p, '2026-10-20', '2026-11-05')).toEqual({ daysSince: 16, overdue: false, overdueBy: -14 })
    expect(contactStatus(p, '2026-10-01', '2026-11-05')).toMatchObject({ daysSince: 35, overdue: true, overdueBy: 5 })
    expect(contactStatus(p, undefined, '2026-11-05')).toMatchObject({ daysSince: null, overdue: true }) // added 1 Sep
    expect(contactStatus(person({}), '2026-01-01', '2026-11-05').overdue).toBe(false) // no cadence, no nudge
  })

  it('writes the time since in words', () => {
    expect(sinceText(0)).toBe('hoy')
    expect(sinceText(1)).toBe('ayer')
    expect(sinceText(9)).toBe('hace 9 días')
    expect(sinceText(35)).toBe('hace 5 semanas')
    expect(sinceText(95)).toBe('hace 3 meses')
  })
})

describe('lists', () => {
  it('sorts upcoming birthdays and overdue contacts', () => {
    const views = peopleView(
      [
        person({ id: 'z', name: 'Zoe', birth_month: 11, birth_day: 20 }),
        person({ id: 'b', name: 'Bea', birth_month: 11, birth_day: 6, contact_every_days: 14 }),
        person({ id: 'c', name: 'Carlos', contact_every_days: 30 }),
      ],
      [{ person_id: 'b', date: '2026-10-01' }],
      '2026-11-05',
    )
    expect(views.map((v) => v.person.name)).toEqual(['Bea', 'Carlos', 'Zoe'])
    expect(upcomingBirthdays(views, 7).map((v) => v.person.name)).toEqual(['Bea'])
    expect(upcomingBirthdays(views, 30).map((v) => v.person.name)).toEqual(['Bea', 'Zoe'])
    // Bea: 35 days vs 14 → 21 over; Carlos: never, added 65 days ago vs 30 → 35 over
    expect(overdueContacts(views).map((v) => v.person.name)).toEqual(['Carlos', 'Bea'])
  })
})
