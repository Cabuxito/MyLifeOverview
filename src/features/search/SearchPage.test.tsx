import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { SearchPage } from './SearchPage'

const ok = (data: unknown[]) => ({ data, isPending: false, isError: false })
vi.mock('../tasks/api', () => ({
  useTasks: () => ok([{ id: 't1', title: 'Llamar al banco', notes: null, due_date: null, done_at: null, created_at: '2026-11-01T10:00:00Z' }]),
}))
vi.mock('../habits/api', () => ({ useHabits: () => ok([]) }))
vi.mock('../people/api', () => ({
  usePeople: () =>
    ok([{ id: 'p1', name: 'Mamá', icon: '👵', notes: 'café', circle: 'family', birth_month: null, birth_day: null, birth_year: null, contact_every_days: null, created_at: '' }]),
}))
vi.mock('../documents/api', () => ({ useDocuments: () => ok([]) }))
vi.mock('../finance/savingsApi', () => ({ useSavingsGoals: () => ok([]) }))
vi.mock('../finance/api', () => ({
  useSubscriptions: () => ok([]),
  useTransactions: () =>
    ok([{ id: 'x1', account_id: 'a', booking_date: '2026-11-02', amount: -120, currency: 'DKK', description: 'Banco Netto', counterparty: null, status: 'booked', category_id: null, category_source: 'auto' }]),
}))
vi.mock('../gym/api', () => ({ useWorkouts: () => ok([]) }))
vi.mock('../reminders/api', () => ({ useReminders: () => ok([]) }))
vi.mock('../health/api', () => ({ useHealthLogs: () => ok([]) }))

function Where() {
  const loc = useLocation()
  return <p data-testid="where">{loc.pathname + loc.search}</p>
}

const renderPage = (path = '/buscar') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/buscar" element={<SearchPage />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  )

describe('SearchPage', () => {
  it('lists the screens before typing', () => {
    renderPage()
    const pages = screen.getByRole('region', { name: 'Ir a' })
    expect(within(pages).getByRole('link', { name: /Documentos/ })).toHaveAttribute('href', '/documentos')
  })

  it('groups results from every area', async () => {
    renderPage()
    await userEvent.type(screen.getByRole('searchbox', { name: 'Buscar en MyLife' }), 'banco')
    expect(within(screen.getByRole('region', { name: 'Tareas' })).getByText('Llamar al banco')).toBeInTheDocument()
    const money = screen.getByRole('region', { name: 'Movimientos' })
    expect(within(money).getByRole('link', { name: /Banco Netto/ })).toHaveAttribute(
      'href',
      '/dinero/movimientos?q=Banco%20Netto&mes=2026-11',
    )
    expect(screen.getByRole('region', { name: 'Ir a' })).toBeInTheDocument() // the Dinero screen ("banco" keyword)
  })

  it('keeps the query in the address and says when nothing matches', () => {
    renderPage('/buscar?q=zzz')
    expect(screen.getByRole('searchbox')).toHaveValue('zzz')
    expect(screen.getByText('Nada encontrado para «zzz».')).toBeInTheDocument()
  })

  it('opens the best match with Enter', async () => {
    renderPage()
    await userEvent.type(screen.getByRole('searchbox'), 'mama{enter}')
    expect(screen.getByTestId('where')).toHaveTextContent('/personas?p=p1')
  })
})
