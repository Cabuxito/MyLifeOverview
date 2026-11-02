import { describe, expect, it } from 'vitest'
import {
  estimated1RM,
  formatDuration,
  formatKg,
  isPersonalRecord,
  lastSessionSets,
  progressSeries,
  summarize,
  type SetLike,
  type WorkoutLike,
} from './gymLogic'

const w = (id: string, day: number, ended = true): WorkoutLike => ({
  id,
  started_at: `2026-10-${String(day).padStart(2, '0')}T18:00:00.000Z`,
  ended_at: ended ? `2026-10-${String(day).padStart(2, '0')}T19:05:00.000Z` : null,
})
const s = (workout_id: string, set_no: number, reps: number, weight_kg: number, exercise_id = 'bench'): SetLike => ({
  workout_id,
  exercise_id,
  set_no,
  reps,
  weight_kg,
})
const index = (...list: WorkoutLike[]) => new Map(list.map((x) => [x.id, x]))

describe('estimated1RM', () => {
  it('matches the SQL function', () => {
    expect(estimated1RM(100, 1)).toBe(100)
    expect(estimated1RM(100, 10)).toBe(133.33)
    expect(estimated1RM(0, 10)).toBe(0)
    expect(estimated1RM(80, 0)).toBe(0)
  })
})

describe('isPersonalRecord', () => {
  const w1 = w('w1', 1)
  const w2 = w('w2', 3)
  const workouts = index(w1, w2)

  it('is not a record the first time an exercise is logged', () => {
    expect(isPersonalRecord(w1, 'bench', [s('w1', 1, 8, 80)], workouts)).toBe(false)
  })

  it('is a record when the best e1RM beats every earlier workout', () => {
    expect(isPersonalRecord(w2, 'bench', [s('w1', 1, 8, 80), s('w2', 1, 8, 85)], workouts)).toBe(true)
  })

  it('is not a record when matching or below the previous best', () => {
    expect(isPersonalRecord(w2, 'bench', [s('w1', 1, 8, 80), s('w2', 1, 8, 80)], workouts)).toBe(false)
  })

  it('compares estimated 1RM, so more reps at the same weight can be a record', () => {
    expect(isPersonalRecord(w2, 'bench', [s('w1', 1, 5, 80), s('w2', 1, 8, 80)], workouts)).toBe(true)
  })

  it('ignores later workouts and other exercises', () => {
    const later = w('w3', 5)
    const all = index(w1, w2, later)
    const sets = [s('w1', 1, 8, 60), s('w2', 1, 8, 70), s('w3', 1, 8, 100), s('w1', 1, 8, 200, 'squat')]
    expect(isPersonalRecord(w2, 'bench', sets, all)).toBe(true)
  })
})

describe('lastSessionSets', () => {
  it('returns the most recent earlier session for that exercise, ordered', () => {
    const current = w('now', 10, false)
    const sets = [s('w1', 1, 8, 70), s('w2', 2, 6, 82.5), s('w2', 1, 8, 80), s('w2', 1, 10, 20, 'curl')]
    const prev = lastSessionSets('bench', current, sets, index(w('w1', 1), w('w2', 3), current))
    expect(prev.map((x) => [x.set_no, x.weight_kg])).toEqual([
      [1, 80],
      [2, 82.5],
    ])
  })

  it('is empty when the exercise was never done before', () => {
    const current = w('now', 10, false)
    expect(lastSessionSets('bench', current, [], index(current))).toEqual([])
  })
})

describe('summarize', () => {
  it('counts sets, volume, exercises and duration', () => {
    const sets = [s('w1', 1, 10, 50), s('w1', 2, 8, 55), s('w1', 1, 12, 20, 'curl'), s('other', 1, 5, 100)]
    expect(summarize(w('w1', 1), sets)).toEqual({ sets: 3, volumeKg: 1180, exercises: 2, durationMin: 65 })
    expect(summarize(w('w1', 1, false), sets).durationMin).toBeNull()
  })
})

describe('progressSeries', () => {
  it('gives one chronological point per finished workout', () => {
    const sets = [s('w2', 1, 5, 90), s('w1', 1, 8, 80), s('w1', 2, 10, 70), s('open', 1, 1, 200)]
    const series = progressSeries('bench', sets, [w('w2', 3), w('w1', 1), w('open', 4, false)])
    expect(series).toEqual([
      { date: '2026-10-01T18:00:00.000Z', e1rm: 101.33, maxWeight: 80 },
      { date: '2026-10-03T18:00:00.000Z', e1rm: 105, maxWeight: 90 },
    ])
  })
})

describe('formatting', () => {
  it('formats durations and weights the Spanish way', () => {
    expect(formatDuration(45)).toBe('45 min')
    expect(formatDuration(65)).toBe('1 h 5 min')
    expect(formatDuration(120)).toBe('2 h')
    expect(formatKg(80)).toBe('80 kg')
    expect(formatKg(82.5)).toBe('82,5 kg')
  })
})
