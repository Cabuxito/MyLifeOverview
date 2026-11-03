import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ConnectBankCard } from './ConnectBankCard'

// A plain function rather than vi.fn(): Vitest reports a rejection returned from a vi.fn() as a test error,
// even when the component handles it.
const bank = vi.hoisted(() => ({ start: (): Promise<string> => Promise.resolve('') }))
vi.mock('./bankApi', () => ({
  startBankConnection: () => bank.start(),
  BankError: class BankError extends Error {},
}))

describe('ConnectBankCard', () => {
  it('fetches the bank URL first, then offers a real link that opens it in a new window', async () => {
    bank.start = () => Promise.resolve('https://tilisy.enablebanking.com/auth?x=1')
    render(<ConnectBankCard />)
    await userEvent.click(screen.getByRole('button', { name: 'Conectar Nordea' }))
    const link = await screen.findByRole('link', { name: /Abrir Nordea/ })
    expect(link).toHaveAttribute('href', 'https://tilisy.enablebanking.com/auth?x=1')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'))
  })

  it('shows the server message when the connection cannot start', async () => {
    const { BankError } = await import('./bankApi')
    bank.start = () => Promise.reject(new BankError('La conexión con el banco aún no está activada.'))
    render(<ConnectBankCard renew />)
    await userEvent.click(screen.getByRole('button', { name: 'Renovar con MitID' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('La conexión con el banco aún no está activada.')
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })
})
