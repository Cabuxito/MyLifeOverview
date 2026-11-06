import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { noteSignedInWithCode, wasSignedInWithCode } from '../lock/lockStore'
import { authErrorMessage } from './authErrors'
import { LoginPage } from './LoginPage'

const { signInWithOtp, verifyOtp } = vi.hoisted(() => ({ signInWithOtp: vi.fn(), verifyOtp: vi.fn() }))
vi.mock('../../lib/supabase', () => ({ supabase: { auth: { signInWithOtp, verifyOtp } } }))

async function requestCode(email = 'brian@example.com') {
  const user = userEvent.setup()
  render(<LoginPage />)
  await user.type(screen.getByLabelText('Email'), email)
  await user.click(screen.getByRole('button', { name: 'Enviar código' }))
  return user
}

describe('LoginPage', () => {
  beforeEach(() => {
    signInWithOtp.mockReset().mockResolvedValue({ error: null })
    verifyOtp.mockReset().mockResolvedValue({ error: null })
  })

  it('rejects an invalid email without calling Supabase', async () => {
    await requestCode('not-an-email')
    expect(screen.getByRole('alert')).toHaveTextContent('email válido')
    expect(signInWithOtp).not.toHaveBeenCalled()
  })

  it('sends a code, then verifies a typed code when the user taps Entrar', async () => {
    const user = await requestCode('  Brian@Example.com ')

    expect(signInWithOtp).toHaveBeenCalledWith({ email: 'brian@example.com', options: { shouldCreateUser: true } })
    const codeInput = await screen.findByLabelText('Código de acceso')
    expect(screen.getByRole('button', { name: /Reenviar en \d+s/ })).toBeDisabled()

    await user.type(codeInput, '12a3 456')
    expect(verifyOtp).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    await waitFor(() =>
      expect(verifyOtp).toHaveBeenCalledWith({ email: 'brian@example.com', token: '123456', type: 'email' }),
    )
    expect(verifyOtp).toHaveBeenCalledTimes(1)
  })

  // Regression: with an 8-digit Supabase setting the app used to submit the first 6 digits on its own.
  it('accepts longer codes and never cuts them short while typing', async () => {
    const user = await requestCode()
    await user.type(await screen.findByLabelText('Código de acceso'), '12345678')
    expect(verifyOtp).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    await waitFor(() => expect(verifyOtp).toHaveBeenCalledWith(expect.objectContaining({ token: '12345678' })))
    expect(verifyOtp).toHaveBeenCalledTimes(1)
  })

  it('submits a pasted or autofilled code right away', async () => {
    const user = await requestCode()
    await user.click(await screen.findByLabelText('Código de acceso'))
    await user.paste('87654321')
    await waitFor(() => expect(verifyOtp).toHaveBeenCalledWith(expect.objectContaining({ token: '87654321' })))
    expect(verifyOtp).toHaveBeenCalledTimes(1)
  })

  it('asks for the whole code when it is too short', async () => {
    const user = await requestCode()
    await user.type(await screen.findByLabelText('Código de acceso'), '123')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(screen.getByRole('alert')).toHaveTextContent('código completo')
    expect(verifyOtp).not.toHaveBeenCalled()
  })

  it('shows a Spanish error when the code is wrong', async () => {
    verifyOtp.mockResolvedValue({ error: { message: 'Token has expired or is invalid', status: 403 } })
    const user = await requestCode()
    await user.type(await screen.findByLabelText('Código de acceso'), '000000')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Código incorrecto o caducado')
    expect(wasSignedInWithCode()).toBe(false) // a failed code must not open the app unlocked later
  })

  // The Face ID lock skips its prompt right after a code login, never after a restored session.
  it('notes a successful code login for the Face ID lock', async () => {
    noteSignedInWithCode(false)
    const user = await requestCode()
    await user.type(await screen.findByLabelText('Código de acceso'), '123456')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    await waitFor(() => expect(verifyOtp).toHaveBeenCalled())
    expect(wasSignedInWithCode()).toBe(true)
  })

  it('stays on the email step when Supabase refuses to send', async () => {
    signInWithOtp.mockResolvedValue({ error: { message: 'Email rate limit exceeded', status: 429 } })
    await requestCode()
    expect(await screen.findByRole('alert')).toHaveTextContent('demasiados códigos')
    expect(screen.queryByLabelText('Código de acceso')).not.toBeInTheDocument()
  })
})

describe('authErrorMessage', () => {
  it('maps network and unknown failures', () => {
    expect(authErrorMessage({ message: 'Failed to fetch' })).toMatch(/Sin conexión/)
    expect(authErrorMessage({ message: 'boom' })).toMatch(/Algo ha fallado/)
  })
})
