import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { authErrorMessage, OTP_LENGTH } from './authErrors'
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

  it('sends a code, then verifies it automatically once all digits are typed', async () => {
    const user = await requestCode('  Brian@Example.com ')

    expect(signInWithOtp).toHaveBeenCalledWith({ email: 'brian@example.com', options: { shouldCreateUser: true } })
    const codeInput = await screen.findByLabelText('Código de acceso')
    expect(screen.getByRole('button', { name: /Reenviar en \d+s/ })).toBeDisabled()

    await user.type(codeInput, '12a3 456')
    await waitFor(() =>
      expect(verifyOtp).toHaveBeenCalledWith({ email: 'brian@example.com', token: '123456', type: 'email' }),
    )
    expect(verifyOtp).toHaveBeenCalledTimes(1)
  })

  it('shows a Spanish error when the code is wrong', async () => {
    verifyOtp.mockResolvedValue({ error: { message: 'Token has expired or is invalid', status: 403 } })
    const user = await requestCode()
    await user.type(await screen.findByLabelText('Código de acceso'), '0'.repeat(OTP_LENGTH))
    expect(await screen.findByRole('alert')).toHaveTextContent('Código incorrecto o caducado')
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
