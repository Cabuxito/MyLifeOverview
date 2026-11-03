import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { CategorySheet } from './CategorySheet'
import type { FinanceCategory, FinanceTransaction } from './financeLogic'

const { setCategory, subscribe } = vi.hoisted(() => ({ setCategory: vi.fn(), subscribe: vi.fn() }))
vi.mock('./api', () => ({
  useSetTransactionCategory: () => ({ mutate: setCategory }),
  useSubscribeTransaction: () => ({ mutate: subscribe }),
}))

beforeAll(() => {
  // jsdom has no <dialog> modal support
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open')
  }
})

const categories: FinanceCategory[] = [
  { id: 'groceries', code: 'groceries', name: 'Supermercado', icon: '🛒', kind: 'expense', sort_order: 1 },
  { id: 'shopping', code: 'shopping', name: 'Compras', icon: '🛍️', kind: 'expense', sort_order: 9 },
]
const tx: FinanceTransaction = {
  id: 't1',
  account_id: 'a',
  booking_date: '2026-11-02',
  amount: -312.5,
  currency: 'DKK',
  description: 'Dankort-nota NETTO 4521 København',
  counterparty: null,
  status: 'booked',
  category_id: 'groceries',
  category_source: 'auto',
}

describe('CategorySheet', () => {
  beforeEach(() => setCategory.mockReset())

  it('shows the transaction and recategorizes it, remembering the merchant by default', async () => {
    const onClose = vi.fn()
    render(<CategorySheet tx={tx} categories={categories} onClose={onClose} />)
    expect(screen.getByText('Dankort-nota NETTO 4521 København', { selector: 'p' })).toBeInTheDocument()
    expect(screen.getByText(/−312,50 kr/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Supermercado/ })).toHaveAttribute('aria-pressed', 'true')

    await userEvent.click(screen.getByRole('button', { name: /Compras/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))

    expect(setCategory).toHaveBeenCalledWith({ transactionId: 't1', categoryId: 'shopping', applyToMerchant: true })
    expect(onClose).toHaveBeenCalled()
  })

  it('can change only this one transaction', async () => {
    render(<CategorySheet tx={tx} categories={categories} onClose={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: /Compras/ }))
    await userEvent.click(screen.getByRole('checkbox'))
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(setCategory).toHaveBeenCalledWith({ transactionId: 't1', categoryId: 'shopping', applyToMerchant: false })
  })

  it('does nothing when the category is unchanged and nothing should be remembered', async () => {
    render(<CategorySheet tx={tx} categories={categories} onClose={() => {}} />)
    await userEvent.click(screen.getByRole('checkbox'))
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(setCategory).not.toHaveBeenCalled()
  })

  it('turns a charge into a monthly subscription', async () => {
    subscribe.mockReset()
    const onClose = vi.fn()
    render(<CategorySheet tx={tx} categories={categories} onClose={onClose} />)
    await userEvent.click(screen.getByRole('button', { name: /Es una suscripción/ }))
    expect(subscribe).toHaveBeenCalledWith({ transactionId: 't1', cycle: 'monthly' })
    expect(setCategory).not.toHaveBeenCalled()
    expect(onClose).toHaveBeenCalled()
  })

  it('does not offer it for money coming in', () => {
    render(<CategorySheet tx={{ ...tx, amount: 25000 }} categories={categories} onClose={() => {}} />)
    expect(screen.queryByRole('button', { name: /Es una suscripción/ })).not.toBeInTheDocument()
  })
})
