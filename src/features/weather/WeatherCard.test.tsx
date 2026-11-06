import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { HourPoint } from './weatherLogic'
import { WeatherCard } from './WeatherCard'

const state = vi.hoisted(() => ({
  data: undefined as HourPoint[] | undefined,
  isPending: false,
  refetch: vi.fn(),
  cities: [] as string[],
}))
vi.mock('./api', async () => {
  const { useState } = await import('react')
  const { cityById } = await import('./weatherLogic')
  return {
    useWeather: (city: { id: string }) => {
      state.cities.push(city.id)
      return { data: state.data, isPending: state.isPending, refetch: state.refetch }
    },
    useWeatherCity: () => {
      const [id, setId] = useState('kobenhavn')
      return [cityById(id), setId]
    },
  }
})

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-06T09:10:00'))
})
afterAll(() => vi.useRealTimers())

const at = (iso: string, tempC: number, rainMm = 0, cloud = 0.9): HourPoint => ({
  time: new Date(iso).toISOString(),
  tempC,
  rainMm,
  windMs: 4,
  cloud,
})

describe('WeatherCard', () => {
  beforeEach(() => {
    state.data = undefined
    state.isPending = false
    state.cities = []
    state.refetch.mockReset()
  })

  it('shows now, today and tomorrow with a tip', () => {
    state.data = [
      at('2026-11-06T09:00:00', 8.4),
      at('2026-11-06T12:00:00', 10.2),
      at('2026-11-06T15:00:00', 9, 0.6),
      at('2026-11-07T12:00:00', 5, 0, 0.1),
    ]
    render(<WeatherCard />)
    const card = screen.getByRole('region', { name: 'El tiempo' })
    expect(within(card).getByText('8°')).toBeInTheDocument()
    expect(within(card).getByText(/Nublado · 4 m\/s/)).toBeInTheDocument()
    expect(within(card).getByText('Resto de hoy').parentElement).toHaveTextContent('8°–10°')
    expect(within(card).getByText('Mañana').parentElement).toHaveTextContent('sin lluvia')
    expect(within(card).getByText('🌂 Coge paraguas: lluvia desde las 14:00.')).toBeInTheDocument()
    expect(within(card).getByText(/Datos de DMI/)).toBeInTheDocument()
  })

  it('lets you pick another city', async () => {
    render(<WeatherCard />)
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Ciudad del tiempo' }), 'Aarhus')
    expect(state.cities.at(-1)).toBe('aarhus')
  })

  it('offers a retry when the forecast cannot load', async () => {
    state.data = []
    render(<WeatherCard />)
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(state.refetch).toHaveBeenCalled()
  })
})
