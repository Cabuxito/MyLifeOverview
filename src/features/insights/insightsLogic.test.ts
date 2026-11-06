import { describe, expect, it } from 'vitest'
import { fromISODate, isoWeekday, shiftISODate } from '../../lib/dates'
import { findInsights, windowOf, type InsightSources } from './insightsLogic'

const today = '2026-11-06' // Friday
const [from, to] = windowOf(today)
const everyDay = (fn: (iso: string, i: number) => void) => {
  let i = 0
  for (let d = from; d <= to; d = shiftISODate(d, 1)) fn(d, i++)
}

describe('windowOf', () => {
  it('covers the 12 weeks before today, today excluded', () => {
    expect(windowOf(today)).toEqual(['2026-08-14', '2026-11-05'])
  })
})

describe('findInsights', () => {
  it('says nothing without enough data', () => {
    expect(findInsights({ todayIso: today })).toEqual([])
    expect(findInsights({ todayIso: today, health: [{ date: to, sleep_hours: 8, mood: 5, energy: 5, steps: 9000 }] })).toEqual([])
  })

  it('finds better sleep after training and better mood on training days', () => {
    const s: InsightSources = { todayIso: today, health: [], workouts: [] }
    everyDay((d, i) => {
      const trainedYesterday = i % 3 === 1
      const trainsToday = i % 3 === 0
      if (trainsToday) s.workouts!.push({ started_at: `${d}T17:00:00`, ended_at: `${d}T18:00:00` })
      s.health!.push({ date: d, sleep_hours: trainedYesterday ? 7.8 : 7, mood: trainsToday ? 4.5 : 3.5, energy: null, steps: null })
    })
    const found = findInsights(s)
    const sleep = found.find((x) => x.id === 'sleep-after-training')!
    expect(sleep.title).toBe('La noche después de entrenar duermes 48 min más.')
    expect(sleep.detail).toMatch(/^7,8 h tras entrenar \(\d+ días\) frente a 7 h el resto/)
    expect(found.find((x) => x.id === 'mood-training')!.title).toBe('Los días que entrenas estás de mejor ánimo.')
  })

  it('ignores small differences', () => {
    const s: InsightSources = { todayIso: today, health: [], workouts: [] }
    everyDay((d, i) => {
      if (i % 2 === 0) s.workouts!.push({ started_at: `${d}T17:00:00`, ended_at: `${d}T18:00:00` })
      s.health!.push({ date: d, sleep_hours: 7 + (i % 2) * 0.1, mood: 4, energy: 4, steps: 7000 })
    })
    expect(findInsights(s)).toEqual([])
  })

  it('links energy to sleep and mood to steps', () => {
    const s: InsightSources = { todayIso: today, health: [] }
    everyDay((d, i) => {
      const good = i % 2 === 0
      s.health!.push({ date: d, sleep_hours: good ? 8 : 6, energy: good ? 4 : 2.5, mood: good ? 4 : 3, steps: good ? 10000 : 3000 })
    })
    const ids = findInsights(s).map((x) => x.id)
    expect(ids).toContain('energy-sleep')
    expect(ids).toContain('mood-steps')
    expect(findInsights(s).find((x) => x.id === 'energy-sleep')!.title).toBe('Con 7 h y media de sueño o más tienes 1,5 puntos más de energía.')
  })

  it('spots the expensive weekday, transfers and income left out', () => {
    const kinds = new Map([['food', 'expense'], ['move', 'transfer'], ['pay', 'income']])
    const s: InsightSources = { todayIso: today, transactions: [], categoryKinds: kinds }
    everyDay((d) => {
      const friday = isoWeekday(fromISODate(d)) === 5
      s.transactions!.push({ booking_date: d, amount: friday ? -500 : -100, status: 'booked', category_id: 'food' })
      s.transactions!.push({ booking_date: d, amount: -5000, status: 'booked', category_id: 'move' })
      s.transactions!.push({ booking_date: d, amount: 900, status: 'booked', category_id: 'pay' })
      s.transactions!.push({ booking_date: d, amount: -999, status: 'pending', category_id: 'food' })
    })
    const spend = findInsights(s).find((x) => x.id === 'spend-weekday')!
    // average day = (6×100 + 500)/7 ≈ 157 → Fridays ≈ 3,2 times more
    expect(spend.title).toBe('Los viernes gastas 3,2 veces más que un día normal.')
    expect(spend.detail).toBe('500 kr de media los viernes frente a 157 kr al día en las últimas 12 semanas, sin contar alquiler, facturas ni suscripciones.')
  })

  it('leaves fixed costs out of the spending pattern', () => {
    const kinds = new Map([['food', 'expense'], ['rent', 'expense']])
    const s: InsightSources = { todayIso: today, transactions: [], categoryKinds: kinds, fixedCategoryIds: new Set(['rent']) }
    everyDay((d) => {
      s.transactions!.push({ booking_date: d, amount: -100, status: 'booked', category_id: 'food' })
      // rent on the same weekday of the first week of each month would otherwise make that weekday "expensive"
      if (fromISODate(d).getDate() <= 7 && isoWeekday(fromISODate(d)) === 2) s.transactions!.push({ booking_date: d, amount: -9800, status: 'booked', category_id: 'rent' })
    })
    expect(findInsights(s).find((x) => x.id === 'spend-weekday')).toBeUndefined()
  })

  it('finds the weekday habits slip and the link with training', () => {
    const habit = { id: 'h', days_of_week: [1, 2, 3, 4, 5, 6, 7], target_per_day: 1, created_at: '2026-01-01T00:00:00Z', archived_at: null }
    const s: InsightSources = { todayIso: today, habits: [habit], habitLogs: [], workouts: [] }
    everyDay((d) => {
      const wd = isoWeekday(fromISODate(d))
      if (wd === 2 || wd === 4) s.workouts!.push({ started_at: `${d}T17:00:00`, ended_at: `${d}T18:00:00` })
      if (wd !== 7) s.habitLogs!.push({ habit_id: 'h', date: d, count: 1 })
    })
    const found = findInsights(s)
    const weekday = found.find((x) => x.id === 'habits-weekday')!
    expect(weekday.title).toBe('Los domingos es cuando más te cuestan los hábitos.')
    expect(weekday.detail).toBe('Cumples el 0 % los domingos frente al 100 % el resto de la semana.')
    expect(found.find((x) => x.id === 'habits-training')!.title).toBe('Los días que entrenas también cumples más hábitos.')
  })

  it('orders by how striking each pattern is', () => {
    const s: InsightSources = { todayIso: today, health: [] }
    everyDay((d, i) => {
      const good = i % 2 === 0
      s.health!.push({ date: d, sleep_hours: good ? 8 : 6, energy: good ? 5 : 2, mood: good ? 3.6 : 3.2, steps: good ? 10000 : 3000 })
    })
    expect(findInsights(s).map((x) => x.id)).toEqual(['energy-sleep', 'mood-steps'])
  })
})
