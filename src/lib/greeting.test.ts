import { describe, expect, it } from 'vitest'
import { greetingFor, nameFromEmail } from './greeting'

const at = (h: number) => new Date(2026, 10, 2, h, 30)

describe('greetingFor', () => {
  it.each([
    [4, 'Buenas noches'],
    [5, 'Buenos días'],
    [11, 'Buenos días'],
    [12, 'Buenas tardes'],
    [19, 'Buenas tardes'],
    [20, 'Buenas noches'],
    [23, 'Buenas noches'],
  ])('at %i:30 says %s', (hour, expected) => {
    expect(greetingFor(at(hour))).toBe(expected)
  })
})

describe('nameFromEmail', () => {
  it('capitalises the first token of the local part', () => {
    expect(nameFromEmail('brian.dev@example.com')).toBe('Brian')
    expect(nameFromEmail('ana_maria+gym@example.com')).toBe('Ana')
  })

  it('returns an empty string without an email', () => {
    expect(nameFromEmail(undefined)).toBe('')
  })
})
