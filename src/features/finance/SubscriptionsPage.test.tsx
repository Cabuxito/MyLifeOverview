import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Subscription } from './subscriptionLogic'
import { SubscriptionsPage } from './SubscriptionsPage'

const api = vi.hoisted(() => ({
  data: [] as Subscription[],
  save: vi.fn(),
  remove: vi.fn(),
}))
vi.mock('./api', () => ({
  useSubscriptions: () => ({ data: api.data, isPending: false, isError: false, refetch: vi.fn() }),
  useSaveSubscription: () => ({ mutate: api.save }),
  useDeleteSubscription: () => ({ mutate: api.remove }),
}))

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 3, 12))
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open')
  }
})
afterAll(() => vi.useRealTimers())

const sub = (over: Partial<Subscription>): Subscription => ({
  id: 'apple',
  name: 'APPLE.COM/BILL',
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

const renderPage = () =>
  render(
    <MemoryRouter>
      <SubscriptionsPage />
    </MemoryRouter>,
  )

describe('SubscriptionsPage', () => {
  beforeEach(() => {
    api.save.mockReset()
    api.remove.mockReset()
  })

  it('shows monthly and yearly totals of the active ones and lists them by next charge', () => {
    api.data = [
      sub({}),
      sub({ id: 'domain', name: 'Dominio', merchant_key: null, cycle: 'yearly', amount: 120, next_charge_date: '2026-11-10' }),
      sub({ id: 'bo', name: 'Bo', amount: 3460, status: 'suggested' }),
    ]
    renderPage()
    const totals = screen.getByRole('region', { name: 'Total' })
    expect(totals).toHaveTextContent('189 kr') // 179 + 120/12
    expect(totals).toHaveTextContent('2.268 kr')
    const upcoming = screen.getByRole('heading', { name: 'Próximos cobros' }).parentElement!
    const rows = within(upcoming).getAllByRole('button')
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringContaining('Dominio'),
      expect.stringContaining('APPLE.COM/BILL'),
    ])
    expect(rows[0]).toHaveTextContent('En 7 días')
  })

  it('confirms or dismisses a suggestion', async () => {
    api.data = [sub({ id: 'bo', name: 'Bo', amount: 3460, status: 'suggested' })]
    renderPage()
    await userEvent.click(screen.getByRole('button', { name: 'Sí, Bo es una suscripción' }))
    expect(api.save).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'bo', isNew: false, status: 'active' }))
    await userEvent.click(screen.getByRole('button', { name: 'No, Bo no es una suscripción' }))
    expect(api.save).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'bo', status: 'dismissed' }))
  })

  it('flags a bank-linked charge that did not show up', () => {
    api.data = [sub({ next_charge_date: '2026-10-26' })]
    renderPage()
    expect(screen.getByText('Cobro no visto')).toBeInTheDocument()
  })

  it('adds a manual subscription with a reminder two days before by default', async () => {
    api.data = []
    renderPage()
    await userEvent.click(screen.getByRole('button', { name: '+ Añadir suscripción' }))
    const dialog = screen.getByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar' }))
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Ponle un nombre')
    expect(api.save).not.toHaveBeenCalled()

    await userEvent.type(within(dialog).getByLabelText('Nombre'), 'Gimnasio')
    await userEvent.type(within(dialog).getByLabelText('Importe (kr)'), '299,5')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cada año' }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar' }))
    expect(api.save).toHaveBeenCalledWith(
      expect.objectContaining({
        isNew: true,
        name: 'Gimnasio',
        amount: 299.5,
        cycle: 'yearly',
        nextChargeDate: '2026-11-03',
        remindDaysBefore: 2,
        status: 'active',
      }),
    )
  })

  it('"Ya no la tengo" dismisses a bank-linked one and deletes a manual one', async () => {
    api.data = [sub({}), sub({ id: 'gym', name: 'Gimnasio', merchant_key: null, next_charge_date: '2026-11-20' })]
    renderPage()
    await userEvent.click(screen.getByRole('button', { name: /APPLE\.COM\/BILL/ }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Ya no la tengo' }))
    expect(api.save).toHaveBeenCalledWith(expect.objectContaining({ id: 'apple', status: 'dismissed' }))

    await userEvent.click(screen.getByRole('button', { name: /Gimnasio/ }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Ya no la tengo' }))
    expect(api.remove).toHaveBeenCalledWith({ id: 'gym' })
  })
})
