import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { shiftISODate, toISODate } from '../../lib/dates'
import type { HealthLog } from './api'
import { ReadinessCard } from './ReadinessCard'

const logs = vi.hoisted(() => ({ data: undefined as HealthLog[] | undefined }))
vi.mock('./api', () => ({ useHealthLogs: () => ({ data: logs.data }) }))

const day = (date: string, values: Partial<HealthLog>): HealthLog => ({
  id: date, date, weight_kg: null, sleep_hours: null, sleep_source: null, sleep_quality: null, water_glasses: null,
  steps: null, mood: null, energy: null, note: null, resting_hr: null, hrv_ms: null, active_kcal: null, ...values,
})

const today = toISODate(new Date())
const earlier = (n: number, values: Partial<HealthLog>) => Array.from({ length: n }, (_, i) => day(shiftISODate(today, -(i + 1)), values))

const renderCard = () =>
  render(
    <MemoryRouter>
      <ReadinessCard />
    </MemoryRouter>,
  )

describe('ReadinessCard', () => {
  it('shows nothing without data from the watch', () => {
    logs.data = [...earlier(10, { sleep_hours: 7 }), day(today, { sleep_hours: 7, sleep_source: 'manual' })]
    const { container } = renderCard()
    expect(container).toBeEmptyDOMElement()
  })

  it('says it is still learning during the first days', () => {
    logs.data = [...earlier(2, { resting_hr: 55 }), day(today, { resting_hr: 54 })]
    renderCard()
    expect(screen.getByText(/aprendiendo cuál es tu normal/)).toHaveTextContent('llevo 2 de 7 días')
  })

  it('suggests an easy day when sleep and pulse are off, with the reasons', () => {
    logs.data = [
      ...earlier(14, { sleep_hours: 7.4, resting_hr: 54, hrv_ms: 55, sleep_source: 'watch' }),
      day(today, { sleep_hours: 5.5, sleep_source: 'watch', resting_hr: 61, hrv_ms: 54 }),
    ]
    renderCard()
    expect(screen.getByRole('link', { name: 'Cómo estás hoy: Día suave' })).toHaveAttribute('href', '/salud')
    expect(screen.getByText('Sueño 5,5 h · sueles 7,4 h')).toBeInTheDocument()
    expect(screen.getByText('Pulso en reposo 61 · sueles 54')).toBeInTheDocument()
    expect(screen.getByText('VFC 54 ms · sueles 55 ms')).toBeInTheDocument()
  })
})
