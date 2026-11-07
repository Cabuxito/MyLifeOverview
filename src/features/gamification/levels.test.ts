import { describe, expect, it } from 'vitest'
import { levelForXp, levelProgress, titleForLevel, xpForLevel } from './levels'

describe('levels', () => {
  it('uses the 50·(n-1)·n curve', () => {
    expect([1, 2, 3, 4, 5, 10].map(xpForLevel)).toEqual([0, 100, 300, 600, 1000, 4500])
  })

  it('matches the SQL thresholds checked in supabase/tests/db_logic.sql', () => {
    expect(levelForXp(0)).toBe(1)
    expect(levelForXp(99)).toBe(1)
    expect(levelForXp(100)).toBe(2)
    expect(levelForXp(299)).toBe(2)
    expect(levelForXp(300)).toBe(3)
    expect(levelForXp(1000)).toBe(5)
    expect(levelForXp(-5)).toBe(1)
  })

  it('is exact at every threshold up to level 200', () => {
    for (let n = 1; n <= 200; n++) {
      expect(levelForXp(xpForLevel(n))).toBe(n)
      if (n > 1) expect(levelForXp(xpForLevel(n) - 1)).toBe(n - 1)
    }
  })

  it('reports progress within the current level', () => {
    expect(levelProgress(150)).toEqual({ level: 2, current: 50, needed: 200, ratio: 0.25 })
    expect(levelProgress(0)).toEqual({ level: 1, current: 0, needed: 100, ratio: 0 })
  })

  it('names levels', () => {
    expect(titleForLevel(1)).toBe('Despertado')
    expect(titleForLevel(4)).toBe('Rastreador')
    expect(titleForLevel(30)).toBe('Leyenda')
  })
})
