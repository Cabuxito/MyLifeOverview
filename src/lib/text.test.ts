import { describe, expect, it } from 'vitest'
import { fold, parseDecimal } from './text'

describe('fold', () => {
  it('ignores case, accents and extra spaces', () => {
    expect(fold('  Mañana  PASÓ ')).toBe('manana paso')
    expect(fold('Press de banca inclinado')).toBe(fold('press  de BANCA inclinado'))
    expect(fold(null)).toBe('')
  })
})

describe('parseDecimal', () => {
  it('accepts a decimal comma', () => {
    expect(parseDecimal('30,5')).toBe(30.5)
    expect(parseDecimal('81.4')).toBe(81.4)
    expect(parseDecimal(' 12 ')).toBe(12)
  })

  it('is null for empty or non-numeric text', () => {
    expect(parseDecimal('')).toBeNull()
    expect(parseDecimal('  ')).toBeNull()
    expect(parseDecimal('abc')).toBeNull()
  })
})
