import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Reminder } from '../reminders/api'
import type { WeeklySummary } from './weeklyLogic'
import { WeeklySummaryPage } from './WeeklySummaryPage'

const api = vi.hoisted(() => ({
  weeks: {} as Record<string, unknown>,
  requested: [] as string[],
  reminders: [] as unknown[],
  save: vi.fn(),
}))
vi.mock('./api', () => ({
  useWeeklySummary: (start: string, days = 7) => {
    api.requested.push(start, `${start}:${days}`)
    return { data: api.weeks[start], isPending: false, isError: false, refetch: vi.fn() }
  },
}))
vi.mock('../reminders/api', () => ({
  deviceTimezone: () => 'Europe/Copenhagen',
  useReminders: () => ({ data: api.reminders, isPending: false, isError: false }),
  useSaveReminder: () => ({ mutate: api.save }),
}))
// the insights card has its own test (InsightsPage.test.tsx)
vi.mock('../insights/useInsights', () => ({ useInsights: () => ({ insights: [], isPending: false }) }))

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 5, 12)) // Thursday 5 Nov 2026
})
afterAll(() => vi.useRealTimers())

const week = (start: string, over: Partial<WeeklySummary> = {}): WeeklySummary => ({
  week_start: start,
  week_end: start,
  days_counted: 7,
  habits: { scheduled: 10, done: 8 },
  tasks: { done: 3, overdue: 0 },
  gym: { workouts: 2, minutes: 95, sets: 30, volume_kg: 12000, prs: 1 },
  health: {
    check_ins: 5,
    sleep_avg: 7.5,
    mood_avg: 4,
    energy_avg: 3.5,
    water_avg: 6,
    steps_avg: 9000,
    steps_total: 63000,
    weight: 80,
    weight_before: 80.5,
  },
  money: { connected: true, spent: 2340, income: 0, top: [{ name: 'Supermercado', icon: '🛒', spent: 1200 }] },
  xp: 320,
  ...over,
})

const renderPage = (path = '/resumen') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <WeeklySummaryPage />
    </MemoryRouter>,
  )

describe('WeeklySummaryPage', () => {
  beforeEach(() => {
    api.requested = []
    api.reminders = []
    api.save.mockReset()
    api.weeks = {
      '2026-11-02': week('2026-11-02', { days_counted: 4, gym: { workouts: 3, minutes: 140, sets: 40, volume_kg: 15000, prs: 2 } }),
      '2026-10-26': week('2026-10-26', { money: { connected: true, spent: 2000, income: 0, top: [] } }),
    }
  })

  it('shows this week compared with the previous one', () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: 'Esta semana' })).toBeInTheDocument()
    expect(api.requested).toContain('2026-11-02')
    expect(api.requested).toContain('2026-10-26')
    expect(screen.queryByText(/XP/)).not.toBeInTheDocument() // the game lives on its own screen
    expect(screen.getByText(/Llevas 4 de 7 días/)).toBeInTheDocument()
    expect(api.requested).toContain('2026-10-26:4') // same four days of last week
    expect(screen.getByText('80 %')).toBeInTheDocument()
    expect(screen.getByText('140 min')).toBeInTheDocument()
    expect(screen.getByText('+1')).toBeInTheDocument() // one more workout
    expect(screen.getByText('2.340 kr')).toBeInTheDocument()
    expect(screen.getByText('+17 %')).toHaveClass('text-pink') // spending up is bad
    expect(screen.getByText('Supermercado')).toBeInTheDocument()
    expect(screen.getByText('−0,5 kg')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Semana siguiente' })).toBeDisabled()
  })

  it('goes back a week and hides money without a bank', async () => {
    api.weeks['2026-10-19'] = week('2026-10-19', { money: { connected: false, spent: 0, income: 0, top: [] } })
    api.weeks['2026-10-26'] = week('2026-10-26', { money: { connected: false, spent: 0, income: 0, top: [] } })
    renderPage()
    await userEvent.click(screen.getByRole('button', { name: 'Semana anterior' }))
    expect(screen.getByRole('heading', { level: 1, name: 'La semana pasada' })).toBeInTheDocument()
    expect(screen.queryByText('Gastado')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Semana siguiente' })).toBeEnabled()
  })

  it('ignores a future week in the URL', () => {
    renderPage('/resumen?semana=2026-12-07')
    expect(screen.getByRole('heading', { level: 1, name: 'Esta semana' })).toBeInTheDocument()
  })

  it('creates the Sunday reminder that carries the summary', async () => {
    renderPage()
    await userEvent.click(screen.getByRole('button', { name: 'Avisarme los domingos' }))
    expect(api.save).toHaveBeenCalledWith(
      expect.objectContaining({ isNew: true, url: '/resumen', kind: 'weekly', time_of_day: '19:00', days_of_week: [7] }),
    )
  })

  it('links to the reminder when it already exists', () => {
    api.reminders = [{ id: 'r', url: '/resumen', active: true } as Partial<Reminder>]
    renderPage()
    expect(screen.queryByRole('button', { name: 'Avisarme los domingos' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Cambiar día u hora' })).toHaveAttribute('href', '/recordatorios')
  })
})
