import { describe, expect, it } from 'vitest'
import { PHRASE_COUNT, phraseOfTheDay } from './motivation'

describe('phraseOfTheDay', () => {
  it('is stable during a day and changes the next day', () => {
    const morning = new Date(2026, 10, 2, 7)
    const night = new Date(2026, 10, 2, 23, 59)
    const tomorrow = new Date(2026, 10, 3, 7)
    expect(phraseOfTheDay(morning)).toBe(phraseOfTheDay(night))
    expect(phraseOfTheDay(tomorrow)).not.toBe(phraseOfTheDay(morning))
  })

  it('cycles through every phrase', () => {
    const seen = new Set(Array.from({ length: PHRASE_COUNT }, (_, i) => phraseOfTheDay(new Date(2026, 0, 1 + i, 12))))
    expect(seen.size).toBe(PHRASE_COUNT)
  })
})
