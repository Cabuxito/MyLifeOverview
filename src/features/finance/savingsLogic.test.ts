import { describe, expect, it } from 'vitest'
import { contributionTotals, goalProgress, goalSaved, sortGoals } from './savingsLogic'

describe('goalSaved (mirrors private.savings_goal_saved)', () => {
  it('adds contributions, withdrawals included', () => {
    expect(contributionTotals([
      { goal_id: 'a', amount: 400 },
      { goal_id: 'a', amount: -150 },
      { goal_id: 'b', amount: 20 },
    ])).toEqual(new Map([['a', 250], ['b', 20]]))
    expect(goalSaved({ account_id: null, start_balance: 0 }, 250, null)).toBe(250)
  })

  it('counts a linked account above its starting balance, never below zero', () => {
    expect(goalSaved({ account_id: 'acc', start_balance: 0 }, 0, 12800)).toBe(12800)
    expect(goalSaved({ account_id: 'acc', start_balance: 10000 }, 200, 12800)).toBe(3000)
    expect(goalSaved({ account_id: 'acc', start_balance: 10000 }, 200, 100)).toBe(200)
    expect(goalSaved({ account_id: 'acc', start_balance: 0 }, 50, null)).toBe(50) // balance not synced yet
  })
})

describe('goalProgress', () => {
  const goal = { target_amount: 15000, target_date: '2027-06-01', achieved_at: null }

  it('works out what to put aside each month', () => {
    const p = goalProgress(goal, 3000, '2026-11-05')
    expect(p.ratio).toBeCloseTo(0.2)
    expect(p.remaining).toBe(12000)
    expect(p.perMonth).toBe(1715) // 12000 over 7 months, rounded up
    expect(p.reached).toBe(false)
    expect(p.late).toBe(false)
  })

  it('knows when it is reached or late', () => {
    expect(goalProgress(goal, 15000, '2026-11-05')).toMatchObject({ reached: true, remaining: 0, perMonth: null, ratio: 1 })
    // reached stays reached even if the money went down afterwards
    expect(goalProgress({ ...goal, achieved_at: '2026-10-01T10:00:00Z' }, 9000, '2026-11-05').reached).toBe(true)
    expect(goalProgress(goal, 3000, '2027-07-01')).toMatchObject({ late: true, perMonth: null })
    expect(goalProgress({ ...goal, target_date: null }, 3000, '2026-11-05').perMonth).toBeNull()
  })

  it('asks for the whole rest in the final month', () => {
    expect(goalProgress({ ...goal, target_date: '2026-11-20' }, 14000, '2026-11-05').perMonth).toBe(1000)
  })
})

describe('sortGoals', () => {
  it('puts open goals first by date, undated after, reached last', () => {
    const g = (id: string, target_date: string | null, achieved_at: string | null = null) => ({
      id,
      target_date,
      achieved_at,
      created_at: `2026-11-0${id.length}T00:00:00Z`,
    })
    const sorted = sortGoals([g('done', '2026-12-01', '2026-11-01T00:00:00Z'), g('none', null), g('late', '2027-08-01'), g('soon', '2027-01-01')])
    expect(sorted.map((x) => x.id)).toEqual(['soon', 'late', 'none', 'done'])
  })
})
