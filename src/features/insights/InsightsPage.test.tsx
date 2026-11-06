import { render, screen, within } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Insight } from './insightsLogic'
import { InsightsCard, InsightsPage } from './InsightsPage'

const state = vi.hoisted(() => ({ insights: [] as Insight[], isPending: false }))
vi.mock('./useInsights', () => ({ useInsights: () => state }))

const insight = (n: number): Insight => ({ id: `i${n}`, icon: '💡', title: `Patrón ${n}`, detail: `Detalle ${n}`, strength: 1 - n / 10 })
const renderIt = (ui: ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>)

describe('InsightsCard', () => {
  beforeEach(() => {
    state.insights = []
    state.isPending = false
  })

  it('explains what it needs while there are no patterns', () => {
    renderIt(<InsightsCard />)
    const card = screen.getByRole('region', { name: 'Lo que dicen tus datos' })
    expect(within(card).getByText(/Aún no hay patrones claros/)).toBeInTheDocument()
    expect(within(card).queryByRole('link')).not.toBeInTheDocument()
  })

  it('shows the three strongest, titles only, with a link to all', () => {
    state.insights = [1, 2, 3, 4].map(insight)
    renderIt(<InsightsCard />)
    const card = screen.getByRole('region', { name: 'Lo que dicen tus datos' })
    expect(within(card).getAllByRole('listitem')).toHaveLength(3)
    expect(within(card).queryByText('Detalle 1')).not.toBeInTheDocument()
    expect(within(card).getByRole('link', { name: 'Ver todo' })).toHaveAttribute('href', '/descubrimientos')
  })
})

describe('InsightsPage', () => {
  it('lists every pattern with its numbers and the caveat', () => {
    state.insights = [1, 2, 3, 4].map(insight)
    renderIt(<InsightsPage />)
    const list = screen.getByRole('list', { name: 'Patrones' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(4)
    expect(within(list).getByText('Detalle 4')).toBeInTheDocument()
    expect(screen.getByText(/no causas demostradas/)).toBeInTheDocument()
  })

  it('says when there is nothing yet', () => {
    state.insights = []
    renderIt(<InsightsPage />)
    expect(screen.getByText('Todavía no hay patrones claros')).toBeInTheDocument()
  })
})
