import { describe, expect, it } from 'vitest'
import {
  chargeNotSeen,
  chargeWhen,
  daysUntilCharge,
  monthlyCost,
  subscriptionTotals,
  upcomingCharges,
  type Subscription,
} from './subscriptionLogic'

const sub = (over: Partial<Subscription>): Subscription => ({
  id: over.name ?? 'x',
  name: 'Apple',
  merchant_key: 'apple com bill',
  amount: 179,
  currency: 'DKK',
  cycle: 'monthly',
  next_charge_date: '2026-11-26',
  last_charge_date: '2026-10-26',
  status: 'active',
  remind_days_before: 2,
  ...over,
})

const now = new Date(2026, 10, 3, 18, 30) // 3 Nov 2026, evening

describe('subscription totals', () => {
  it('spreads yearly subscriptions over twelve months', () => {
    expect(monthlyCost(sub({ cycle: 'yearly', amount: 600 }))).toBe(50)
    expect(monthlyCost(sub({ amount: 179 }))).toBe(179)
  })

  it('counts only active subscriptions', () => {
    const totals = subscriptionTotals([
      sub({ name: 'Apple', amount: 179 }),
      sub({ name: 'Netflix', amount: 114.99 }),
      sub({ name: 'Domain', cycle: 'yearly', amount: 120 }),
      sub({ name: 'Rent?', amount: 3460, status: 'suggested' }),
      sub({ name: 'Old', amount: 49, status: 'dismissed' }),
    ])
    expect(totals).toEqual({ monthly: 303.99, yearly: 3647.88, count: 3 })
  })

  it('is zero without subscriptions', () => {
    expect(subscriptionTotals([])).toEqual({ monthly: 0, yearly: 0, count: 0 })
  })
})

describe('upcoming charges', () => {
  it('orders active subscriptions by next charge, then name', () => {
    const list = upcomingCharges([
      sub({ name: 'Spotify', next_charge_date: '2026-11-05' }),
      sub({ name: 'Apple', next_charge_date: '2026-11-26' }),
      sub({ name: 'Netflix', next_charge_date: '2026-11-05' }),
      sub({ name: 'Hidden', next_charge_date: '2026-11-04', status: 'suggested' }),
    ])
    expect(list.map((s) => s.name)).toEqual(['Netflix', 'Spotify', 'Apple'])
  })
})

describe('charge dates', () => {
  it('counts calendar days, not 24-hour periods', () => {
    expect(daysUntilCharge(sub({ next_charge_date: '2026-11-04' }), now)).toBe(1)
    expect(daysUntilCharge(sub({ next_charge_date: '2026-11-03' }), now)).toBe(0)
    expect(daysUntilCharge(sub({ next_charge_date: '2026-10-30' }), now)).toBe(-4)
  })

  it('labels the distance in Spanish', () => {
    expect([0, 1, -1, 5, -3].map(chargeWhen)).toEqual(['Hoy', 'Mañana', 'Ayer', 'En 5 días', 'Hace 3 días'])
  })

  it('flags a bank-linked charge only after the grace period', () => {
    expect(chargeNotSeen(sub({ next_charge_date: '2026-10-29' }), now)).toBe(false) // 5 days late: banks book late
    expect(chargeNotSeen(sub({ next_charge_date: '2026-10-28' }), now)).toBe(true)
    // manual subscriptions roll forward on their own, so they are never "not seen"
    expect(chargeNotSeen(sub({ next_charge_date: '2026-10-01', merchant_key: null }), now)).toBe(false)
  })
})
