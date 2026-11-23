import { describe, expect, it } from 'vitest'
import { shiftISODate } from '../../lib/dates'
import { readiness, signalLine, type ReadinessDay } from './readinessLogic'

const TODAY = '2026-12-10'

/** `n` earlier days (yesterday backwards) with the same values. */
function history(n: number, values: Partial<ReadinessDay>, from = 1): ReadinessDay[] {
  return Array.from({ length: n }, (_, i) => ({
    date: shiftISODate(TODAY, -(i + from)),
    sleep_hours: null,
    resting_hr: null,
    hrv_ms: null,
    ...values,
  }))
}

const today = (values: Partial<ReadinessDay>): ReadinessDay => ({
  date: TODAY,
  sleep_hours: null,
  resting_hr: null,
  hrv_ms: null,
  ...values,
})

const usual = history(14, { sleep_hours: 7.4, resting_hr: 54, hrv_ms: 55 })

describe('readiness', () => {
  it('stays hidden without heart data from the watch today', () => {
    expect(readiness(usual, TODAY)).toEqual({ kind: 'none' })
    // sleep typed by hand alone is not enough
    expect(readiness([...usual, today({ sleep_hours: 8 })], TODAY)).toEqual({ kind: 'none' })
  })

  it('is learning your usual during the first week', () => {
    const days = [...history(3, { resting_hr: 55, hrv_ms: 50 }), today({ resting_hr: 54, hrv_ms: 52 })]
    expect(readiness(days, TODAY)).toEqual({ kind: 'learning', days: 3, needed: 7 })
  })

  it('says push when rested: good sleep, low pulse, high HRV', () => {
    const r = readiness([...usual, today({ sleep_hours: 8, resting_hr: 52, hrv_ms: 60 })], TODAY)
    expect(r).toMatchObject({ kind: 'ready', level: 'push' })
    if (r.kind !== 'ready') throw new Error('ready expected')
    expect(r.signals.map((s) => s.status)).toEqual(['good', 'good', 'good'])
  })

  it('says easy when two signs are off', () => {
    const r = readiness([...usual, today({ sleep_hours: 5.8, resting_hr: 60, hrv_ms: 50 })], TODAY)
    expect(r).toMatchObject({ kind: 'ready', level: 'easy' })
    if (r.kind !== 'ready') throw new Error('ready expected')
    expect(r.signals.map((s) => [s.metric, s.status])).toEqual([
      ['sleep', 'low'],
      ['resting_hr', 'low'],
      ['hrv', 'ok'],
    ])
  })

  it('says normal with one sign off or nothing special', () => {
    expect(readiness([...usual, today({ sleep_hours: 7.5, resting_hr: 59, hrv_ms: 56 })], TODAY)).toMatchObject({ level: 'normal' })
    expect(readiness([...usual, today({ sleep_hours: 7.2, resting_hr: 55, hrv_ms: 52 })], TODAY)).toMatchObject({ level: 'normal' })
  })

  it('says easy when the only compared sign is off', () => {
    const r = readiness([...history(10, { hrv_ms: 55 }), today({ hrv_ms: 40 })], TODAY)
    expect(r).toMatchObject({ kind: 'ready', level: 'easy', signals: [{ metric: 'hrv', today: 40, usual: 55, status: 'low' }] })
  })

  it('takes the usual from the 30 days before today only', () => {
    const days = [
      ...history(7, { resting_hr: 50 }),
      ...history(20, { resting_hr: 80 }, 31), // older than 30 days: ignored
      today({ resting_hr: 56 }),
    ]
    const r = readiness(days, TODAY)
    expect(r).toMatchObject({ kind: 'ready', signals: [{ metric: 'resting_hr', usual: 50, status: 'low' }] })
  })

  it('compares sleep typed by hand too, once the watch sends heart data', () => {
    const r = readiness([...usual, today({ sleep_hours: 6.2, resting_hr: 54 })], TODAY)
    if (r.kind !== 'ready') throw new Error('ready expected')
    expect(r.signals.map((s) => signalLine(s))).toEqual(['Sueño 6,2 h · sueles 7,4 h', 'Pulso en reposo 54 · sueles 54'])
  })

  it('writes HRV as VFC in ms', () => {
    expect(signalLine({ metric: 'hrv', today: 42, usual: 55, status: 'low' })).toBe('VFC 42 ms · sueles 55 ms')
  })
})
