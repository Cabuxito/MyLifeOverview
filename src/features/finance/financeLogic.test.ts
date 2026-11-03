import { describe, expect, it } from 'vitest'
import {
  averageMonthlySpend,
  budgetProgress,
  consentDaysLeft,
  formatMoney,
  groupByDay,
  matchesSearch,
  merchantLabel,
  monthKey,
  monthSummary,
  normalizeText,
  parseAmount,
  shiftMonth,
  type FinanceCategory,
  type FinanceTransaction,
} from './financeLogic'

const cat = (id: string, kind = 'expense'): FinanceCategory => ({ id, code: id, name: id, icon: '•', kind, sort_order: 0 })
const categories = new Map(
  [cat('groceries'), cat('shopping'), cat('income', 'income'), cat('transfers', 'transfer')].map((c) => [c.id, c]),
)
let n = 0
const tx = (date: string, amount: number, category: string | null, extra: Partial<FinanceTransaction> = {}): FinanceTransaction => ({
  id: `t${n++}`,
  account_id: 'a',
  booking_date: date,
  amount,
  currency: 'DKK',
  description: null,
  counterparty: null,
  status: 'booked',
  category_id: category,
  category_source: 'auto',
  ...extra,
})

describe('monthSummary', () => {
  const list = [
    tx('2026-10-01', 25000, 'income'),
    tx('2026-10-02', -300, 'groceries'),
    tx('2026-10-09', -200, 'groceries'),
    tx('2026-10-10', 50, 'groceries'), // refund
    tx('2026-10-12', -3000, 'transfers'),
    tx('2026-10-20', -1000, null),
    tx('2026-10-21', -999, 'shopping', { status: 'pending' }),
    tx('2026-11-01', -77, 'groceries'),
  ]

  it('splits spending, income and net for booked rows of the month, skipping transfers', () => {
    const s = monthSummary(list, categories, '2026-10')
    expect(s.spent).toBe(1450)
    expect(s.income).toBe(25000)
    expect(s.net).toBe(23550)
    expect(s.byCategory.get('groceries')).toBe(450)
    expect(s.byCategory.get('none')).toBe(1000)
    expect(s.byCategory.has('shopping')).toBe(false)
  })

  it('is empty for a month without data', () => {
    expect(monthSummary(list, categories, '2026-09')).toMatchObject({ spent: 0, income: 0, net: 0 })
  })
})

describe('budgetProgress', () => {
  const byCategory = new Map([
    ['groceries', 450],
    ['shopping', 900],
  ])

  it('compares spending in budgeted categories with the budgets (the +100 XP rule)', () => {
    const p = budgetProgress(
      [
        { id: 'b1', category_id: 'groceries', monthly_amount: 600 },
        { id: 'b2', category_id: 'shopping', monthly_amount: 800 },
      ],
      byCategory,
    )
    expect(p.totalBudget).toBe(1400)
    expect(p.totalSpent).toBe(1350)
    expect(p.within).toBe(true)
    expect(p.lines[1].ratio).toBeCloseTo(1.125)
  })

  it('is not within budget once the total is exceeded, even if one category is fine', () => {
    const p = budgetProgress([{ id: 'b2', category_id: 'shopping', monthly_amount: 800 }], byCategory)
    expect(p.within).toBe(false)
  })
})

describe('averageMonthlySpend', () => {
  it('averages the three full months before the given one', () => {
    const list = [tx('2026-08-03', -300, 'groceries'), tx('2026-09-03', -600, 'groceries'), tx('2026-11-03', -999, 'groceries')]
    expect(averageMonthlySpend(list, categories, '2026-11').get('groceries')).toBe(300)
  })
})

describe('months', () => {
  it('builds and shifts month keys across years', () => {
    expect(monthKey(new Date(2026, 0, 15))).toBe('2026-01')
    expect(monthKey('2026-11-03')).toBe('2026-11')
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
  })
})

describe('text', () => {
  it('normalizes like the database (case, punctuation, Danish letters)', () => {
    expect(normalizeText('Dankort-nota FØTEX, Århus')).toBe('dankort nota føtex århus')
  })

  it('searches counterparty and description', () => {
    const t = tx('2026-10-01', -10, null, { description: 'Dankort-nota NETTO 4521' })
    expect(matchesSearch(t, 'netto')).toBe(true)
    expect(matchesSearch(t, 'rema')).toBe(false)
    expect(matchesSearch(t, '  ')).toBe(true)
  })

  it('labels a transaction by counterparty, then description', () => {
    expect(merchantLabel({ counterparty: 'Spotify AB', description: 'x' })).toBe('Spotify AB')
    expect(merchantLabel({ counterparty: ' ', description: 'Netto' })).toBe('Netto')
    expect(merchantLabel({ counterparty: null, description: null })).toBe('Movimiento')
  })
})

describe('groupByDay', () => {
  it('groups newest day first', () => {
    const groups = groupByDay([tx('2026-10-01', -1, null), tx('2026-10-03', -2, null), tx('2026-10-01', -3, null)])
    expect(groups.map((g) => [g.date, g.items.length])).toEqual([
      ['2026-10-03', 1],
      ['2026-10-01', 2],
    ])
  })
})

describe('consentDaysLeft', () => {
  it('counts calendar days and never goes negative', () => {
    const now = new Date(2026, 10, 3, 12)
    expect(consentDaysLeft(new Date(2026, 10, 10, 9).toISOString(), now)).toBe(7)
    expect(consentDaysLeft(new Date(2026, 10, 1).toISOString(), now)).toBe(0)
    expect(consentDaysLeft(null, now)).toBeNull()
  })
})

describe('money', () => {
  it('formats kroner the Spanish way', () => {
    // grouped even for four digits (es-ES alone would print "1234,50")
    expect(formatMoney(-1234.5)).toBe('−1.234,50 kr')
    expect(formatMoney(-41250)).toBe('−41.250,00 kr')
    expect(formatMoney(28650, { whole: true, signed: true })).toBe('+28.650 kr')
    expect(formatMoney(10, { currency: 'EUR' })).toBe('10,00 EUR')
  })

  it('parses typed amounts', () => {
    expect(parseAmount('1.500')).toBe(1500)
    expect(parseAmount('2.5')).toBe(2.5)
    expect(parseAmount('1.234,5')).toBe(1234.5)
    expect(parseAmount('2500 kr')).toBe(2500)
    expect(parseAmount('0')).toBeNull()
    expect(parseAmount('abc')).toBeNull()
    expect(parseAmount('')).toBeNull()
  })
})
