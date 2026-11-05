import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SavingsContribution, SavingsGoal } from './savingsLogic'
import { SavingsPage } from './SavingsPage'

const api = vi.hoisted(() => ({
  goals: [] as unknown[],
  contributions: [] as unknown[],
  accounts: [] as unknown[],
  saveGoal: vi.fn(),
  addContribution: vi.fn(),
  deleteContribution: vi.fn(),
  archive: vi.fn(),
  deleteGoal: vi.fn(),
}))
vi.mock('./savingsApi', async () => {
  const { goalsWithProgress } = await import('./savingsLogic')
  return {
    useGoalsWithProgress: () => ({
      items: goalsWithProgress(api.goals as SavingsGoal[], api.contributions as SavingsContribution[], api.accounts as never[], '2026-11-05'),
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    }),
    useSavingsContributions: () => ({ data: api.contributions, isPending: false, isError: false, refetch: vi.fn() }),
    useSaveGoal: () => ({ mutate: api.saveGoal }),
    useAddContribution: () => ({ mutate: api.addContribution }),
    useDeleteContribution: () => ({ mutate: api.deleteContribution }),
    useArchiveGoal: () => ({ mutate: api.archive }),
    useDeleteGoal: () => ({ mutate: api.deleteGoal }),
  }
})
vi.mock('./api', () => ({
  useBankAccounts: () => ({ data: api.accounts, isPending: false, isError: false }),
}))

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 5, 12))
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open')
  }
})
afterAll(() => vi.useRealTimers())

const goal = (over: Partial<SavingsGoal>): SavingsGoal => ({
  id: 'japan',
  user_id: 'u',
  name: 'Japón',
  icon: '✈️',
  target_amount: 15000,
  target_date: '2027-06-01',
  account_id: null,
  start_balance: 0,
  achieved_at: null,
  archived_at: null,
  created_at: '2026-11-01T10:00:00Z',
  ...over,
})
const contribution = (over: Partial<SavingsContribution>): SavingsContribution => ({
  id: 'c1',
  user_id: 'u',
  goal_id: 'japan',
  amount: 3000,
  date: '2026-11-02',
  note: null,
  created_at: '2026-11-02T10:00:00Z',
  ...over,
})

const renderPage = () =>
  render(
    <MemoryRouter>
      <SavingsPage />
    </MemoryRouter>,
  )

describe('SavingsPage', () => {
  beforeEach(() => {
    api.goals = []
    api.contributions = []
    api.accounts = [{ id: 'acc', name: 'Lønkonto', balance: 12000 }]
    for (const fn of [api.saveGoal, api.addContribution, api.deleteContribution, api.archive, api.deleteGoal]) fn.mockReset()
  })

  it('invites to create the first goal and creates one counting from today', async () => {
    renderPage()
    expect(screen.getByText('Aún no tienes metas')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Crear mi primera meta' }))
    const dialog = screen.getByRole('dialog')
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Nombre' }), 'Colchón')
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Objetivo (kr)' }), '20.000')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Saldo de una cuenta' }))
    expect(within(dialog).getByText(/por encima de su saldo de hoy \(12\.000 kr\)/)).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Crear meta' }))
    expect(api.saveGoal).toHaveBeenCalledWith(
      expect.objectContaining({
        isNew: true,
        fields: { name: 'Colchón', icon: '🎯', target_amount: 20000, target_date: null, account_id: 'acc', start_balance: 12000 },
      }),
      expect.anything(),
    )
  })

  it('refuses a goal without an amount', async () => {
    renderPage()
    await userEvent.click(screen.getByRole('button', { name: '+ Nueva' }))
    const dialog = screen.getByRole('dialog')
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Nombre' }), 'Japón')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Crear meta' }))
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Escribe cuánto quieres ahorrar')
    expect(api.saveGoal).not.toHaveBeenCalled()
  })

  it('lists open goals with what to save per month, and reached ones apart', () => {
    api.goals = [goal({}), goal({ id: 'phone', name: 'Móvil', icon: '📱', target_amount: 5000, target_date: null, achieved_at: '2026-10-01T00:00:00Z' })]
    api.contributions = [contribution({}), contribution({ id: 'c2', goal_id: 'phone', amount: 5000 })]
    renderPage()
    expect(screen.getByText('Japón')).toBeInTheDocument()
    expect(screen.getByText(/3\.000 kr de 15\.000 kr · 1\.715 kr\/mes hasta jun 2027/)).toBeInTheDocument()
    const reached = screen.getByRole('region', { name: 'Cumplidas' })
    expect(within(reached).getByText('Móvil')).toBeInTheDocument()
    expect(within(reached).getByText(/¡cumplida!/)).toBeInTheDocument()
  })

  it('adds and withdraws money from a goal', async () => {
    api.goals = [goal({})]
    api.contributions = [contribution({ note: 'paga extra' })]
    renderPage()
    await userEvent.click(screen.getByRole('button', { name: /Japón/ }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText(/unos 1\.715 kr al mes/)).toBeInTheDocument()
    expect(within(dialog).getByText('paga extra')).toBeInTheDocument()

    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Importe del aporte' }), '500')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Añadir aporte' }))
    expect(api.addContribution).toHaveBeenCalledWith({ goal_id: 'japan', amount: 500, date: '2026-11-05', note: null }, expect.anything())

    await userEvent.click(within(dialog).getByRole('button', { name: 'Saco dinero' }))
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Importe del aporte' }), '200')
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Nota del aporte' }), 'dentista')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Registrar retirada' }))
    expect(api.addContribution).toHaveBeenLastCalledWith(
      { goal_id: 'japan', amount: -200, date: '2026-11-05', note: 'dentista' },
      expect.anything(),
    )
  })

  it('asks twice before deleting a goal', async () => {
    api.goals = [goal({})]
    renderPage()
    await userEvent.click(screen.getByRole('button', { name: /Japón/ }))
    const dialog = screen.getByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Borrar meta' }))
    expect(api.deleteGoal).not.toHaveBeenCalled()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Pulsa otra vez para borrarla con sus aportes' }))
    expect(api.deleteGoal).toHaveBeenCalledWith('japan')
  })
})
