import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppLock } from './AppLock'
import { LockSettingsCard } from './LockSettingsCard'
import { maskEmail } from './LockScreen'
import { noteSignedInWithCode, readLockConfig, saveLockConfig, type LockConfig } from './lockStore'

const mocks = vi.hoisted(() => ({
  unlockWithPasskey: vi.fn(),
  createLockCredential: vi.fn(),
  forgetLockCredential: vi.fn(),
  platformAuthenticatorAvailable: vi.fn(),
  signInWithOtp: vi.fn(),
  verifyOtp: vi.fn(),
}))
vi.mock('./webauthn', async (importOriginal) => {
  const real = await importOriginal<typeof import('./webauthn')>()
  return {
    ...real,
    unlockWithPasskey: mocks.unlockWithPasskey,
    createLockCredential: mocks.createLockCredential,
    forgetLockCredential: mocks.forgetLockCredential,
    platformAuthenticatorAvailable: mocks.platformAuthenticatorAvailable,
  }
})
vi.mock('../../lib/supabase', () => ({ supabase: { auth: { signInWithOtp: mocks.signInWithOtp, verifyOtp: mocks.verifyOtp } } }))

const USER = 'user-1'
const EMAIL = 'brian@hotmail.example'
const credential = { credentialId: 'AQID', publicKey: 'MFkw', alg: -7, transports: ['internal'] }
const config = (graceSeconds = 60): LockConfig => ({ ...credential, graceSeconds, createdAt: '2026-11-06T10:00:00Z' })

let visibility: DocumentVisibilityState = 'visible'
function setVisibility(next: DocumentVisibilityState) {
  visibility = next
  fireEvent(document, new Event('visibilitychange'))
}

function cancelled() {
  return Object.assign(new Error('cancelled'), { name: 'NotAllowedError' })
}

/** A bit of in-app state, to prove a relock does not throw away what was on screen. */
function Counter() {
  const [n, setN] = useState(0)
  return (
    <button type="button" onClick={() => setN(n + 1)}>
      Contador {n}
    </button>
  )
}

const renderApp = (extra?: React.ReactNode) =>
  render(
    <AppLock userId={USER} email={EMAIL}>
      <Counter />
      {extra}
    </AppLock>,
  )

const lockScreen = () => screen.queryByRole('dialog', { name: 'MyLife está bloqueada' })

beforeAll(() => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility })
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open')
  }
})

beforeEach(() => {
  localStorage.clear()
  visibility = 'visible'
  noteSignedInWithCode(false)
  // The automatic Face ID try on screen is refused (no tap), like iOS may do; taps succeed unless a test says otherwise.
  mocks.unlockWithPasskey.mockReset().mockRejectedValueOnce(cancelled()).mockResolvedValue(undefined)
  mocks.createLockCredential.mockReset().mockResolvedValue(credential)
  mocks.forgetLockCredential.mockReset().mockResolvedValue(undefined)
  mocks.platformAuthenticatorAvailable.mockReset().mockResolvedValue(true)
  mocks.signInWithOtp.mockReset().mockResolvedValue({ error: null })
  mocks.verifyOtp.mockReset().mockResolvedValue({ error: null })
})

afterEach(() => vi.restoreAllMocks())

describe('AppLock', () => {
  it('shows the app straight away while the lock is off', () => {
    renderApp()
    expect(screen.getByRole('button', { name: 'Contador 0' })).toBeInTheDocument()
    expect(lockScreen()).not.toBeInTheDocument()
  })

  it('asks for Face ID on launch and renders nothing of the app until it passes', async () => {
    saveLockConfig(USER, config())
    renderApp()
    expect(lockScreen()).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Contador/ })).not.toBeInTheDocument()
    // the automatic try was refused quietly
    await waitFor(() => expect(mocks.unlockWithPasskey).toHaveBeenCalledTimes(1))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Desbloquear con Face ID' }))
    expect(mocks.unlockWithPasskey).toHaveBeenLastCalledWith(expect.objectContaining({ credentialId: 'AQID' }), expect.any(AbortSignal))
    expect(await screen.findByRole('button', { name: 'Contador 0' })).toBeInTheDocument()
    expect(lockScreen()).not.toBeInTheDocument()
  })

  it('opens unlocked right after signing in with the email code', () => {
    saveLockConfig(USER, config())
    noteSignedInWithCode(true)
    renderApp()
    expect(screen.getByRole('button', { name: 'Contador 0' })).toBeInTheDocument()
    expect(lockScreen()).not.toBeInTheDocument()
  })

  it('tells you when Face ID fails after a tap, and points to the email code', async () => {
    saveLockConfig(USER, config())
    mocks.unlockWithPasskey.mockReset().mockRejectedValue(new Error('UnlockFailedError'))
    renderApp()
    await userEvent.click(screen.getByRole('button', { name: 'Desbloquear con Face ID' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('entra con un código del correo')
    expect(screen.queryByRole('button', { name: /Contador/ })).not.toBeInTheDocument()
  })

  it('locks again after the grace time in the background and keeps what was on screen', async () => {
    saveLockConfig(USER, config(60))
    noteSignedInWithCode(true)
    renderApp()
    await userEvent.click(screen.getByRole('button', { name: 'Contador 0' }))

    const now = vi.spyOn(Date, 'now')
    now.mockReturnValue(1_000_000)
    act(() => setVisibility('hidden'))
    now.mockReturnValue(1_000_000 + 30_000)
    act(() => setVisibility('visible'))
    expect(lockScreen()).not.toBeInTheDocument() // 30 s < 1 min

    now.mockReturnValue(2_000_000)
    act(() => setVisibility('hidden'))
    now.mockReturnValue(2_000_000 + 61_000)
    act(() => setVisibility('visible'))
    expect(lockScreen()).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Desbloquear con Face ID' }))
    await waitFor(() => expect(lockScreen()).not.toBeInTheDocument())
    expect(screen.getByRole('button', { name: 'Contador 1' })).toBeInTheDocument()
  })

  it('with «Al momento» locks as soon as the app goes to the background', () => {
    saveLockConfig(USER, config(0))
    noteSignedInWithCode(true)
    renderApp()
    act(() => setVisibility('hidden'))
    expect(lockScreen()).toBeInTheDocument()
  })

  it('unlocks with an email code without signing out', async () => {
    saveLockConfig(USER, config())
    mocks.unlockWithPasskey.mockReset().mockRejectedValue(cancelled())
    const user = userEvent.setup()
    renderApp()
    await user.click(screen.getByRole('button', { name: /Entra con un código del correo/ }))
    expect(screen.getByText('b•••@hotmail.example')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Enviar código' }))
    expect(mocks.signInWithOtp).toHaveBeenCalledWith({ email: EMAIL, options: { shouldCreateUser: false } })

    await user.type(await screen.findByLabelText('Código de acceso'), '123456')
    await user.click(screen.getByRole('button', { name: 'Desbloquear' }))
    expect(mocks.verifyOtp).toHaveBeenCalledWith({ email: EMAIL, token: '123456', type: 'email' })
    expect(await screen.findByRole('button', { name: 'Contador 0' })).toBeInTheDocument()
    expect(lockScreen()).not.toBeInTheDocument()
  })

  it('keeps the lock when the email code is wrong', async () => {
    saveLockConfig(USER, config())
    mocks.verifyOtp.mockResolvedValue({ error: { message: 'Token has expired or is invalid', status: 403 } })
    const user = userEvent.setup()
    renderApp()
    await user.click(screen.getByRole('button', { name: /Entra con un código del correo/ }))
    await user.click(screen.getByRole('button', { name: 'Enviar código' }))
    await user.type(await screen.findByLabelText('Código de acceso'), '123456')
    await user.click(screen.getByRole('button', { name: 'Desbloquear' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Código incorrecto o caducado')
    expect(lockScreen()).toBeInTheDocument()
  })

  it('a broken saved config counts as no lock', () => {
    localStorage.setItem(`mylife.lock.${USER}`, '{"credentialId":""}')
    renderApp()
    expect(screen.getByRole('button', { name: 'Contador 0' })).toBeInTheDocument()
  })
})

describe('LockSettingsCard', () => {
  it('switches the lock on with Face ID and saves it for this device', async () => {
    renderApp(<LockSettingsCard />)
    expect(screen.getByText('Desactivado')).toBeInTheDocument()
    const button = await screen.findByRole('button', { name: 'Activar Face ID' })
    await waitFor(() => expect(button).toBeEnabled())
    await userEvent.click(button)

    expect(mocks.createLockCredential).toHaveBeenCalledWith({ id: USER, email: EMAIL })
    expect(await screen.findByText('Activado en este dispositivo')).toBeInTheDocument()
    expect(readLockConfig(USER)).toMatchObject({ credentialId: 'AQID', graceSeconds: 60 })
    expect(lockScreen()).not.toBeInTheDocument() // switching it on does not lock you out there and then
  })

  it('stays off without a message when the Face ID prompt is cancelled', async () => {
    mocks.createLockCredential.mockRejectedValue(cancelled())
    renderApp(<LockSettingsCard />)
    const button = screen.getByRole('button', { name: 'Activar Face ID' })
    await waitFor(() => expect(button).toBeEnabled())
    await userEvent.click(button)
    await waitFor(() => expect(button).toHaveTextContent('Activar Face ID'))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(readLockConfig(USER)).toBeNull()
  })

  it('explains when the device has no Face ID for websites', async () => {
    mocks.platformAuthenticatorAvailable.mockResolvedValue(false)
    renderApp(<LockSettingsCard />)
    expect(await screen.findByText(/no ofrece Face ID ni Touch ID/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Activar Face ID' })).not.toBeInTheDocument()
  })

  it('changes the grace time, locks on demand and switches off', async () => {
    saveLockConfig(USER, config())
    noteSignedInWithCode(true)
    renderApp(<LockSettingsCard />)

    await userEvent.selectOptions(screen.getByLabelText('Pedir Face ID al volver a la app'), 'Al momento')
    expect(readLockConfig(USER)?.graceSeconds).toBe(0)

    await userEvent.click(screen.getByRole('button', { name: 'Bloquear ahora' }))
    expect(lockScreen()).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Desbloquear con Face ID' }))
    await waitFor(() => expect(lockScreen()).not.toBeInTheDocument())

    await userEvent.click(screen.getByRole('button', { name: 'Desactivar' }))
    expect(screen.getByText('Desactivado')).toBeInTheDocument()
    expect(readLockConfig(USER)).toBeNull()
    expect(mocks.forgetLockCredential).toHaveBeenCalledWith(expect.objectContaining({ credentialId: 'AQID' }))
  })
})

describe('maskEmail', () => {
  it('keeps the first letter and the domain', () => {
    expect(maskEmail('brian@hotmail.example')).toBe('b•••@hotmail.example')
    expect(maskEmail('weird')).toBe('weird')
  })
})
