import type { AuthChangeEvent, Session } from '@supabase/supabase-js'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider, useAuth } from './auth'

type Listener = (event: AuthChangeEvent, session: Session | null) => void

const mocks = vi.hoisted(() => ({
  listener: null as Listener | null,
  calls: [] as string[],
  getSession: vi.fn(),
  signOut: vi.fn(),
  disablePush: vi.fn(),
  forgetCachedData: vi.fn(),
}))

vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: mocks.getSession,
      signOut: mocks.signOut,
      onAuthStateChange: (fn: Listener) => {
        mocks.listener = fn
        return { data: { subscription: { unsubscribe: () => {} } } }
      },
    },
  },
}))
vi.mock('../lib/push', () => ({ disablePush: mocks.disablePush }))
vi.mock('../lib/queryClient', () => ({ forgetCachedData: mocks.forgetCachedData }))

const session = { user: { id: 'u1', email: 'brian@example.com' } } as Session

function Probe() {
  const { session, loading, signOut } = useAuth()
  if (loading) return <p>cargando</p>
  return (
    <button type="button" onClick={() => void signOut()}>
      {session ? `dentro ${session.user.id}` : 'fuera'}
    </button>
  )
}

describe('AuthProvider', () => {
  beforeEach(() => {
    mocks.listener = null
    mocks.calls = []
    mocks.getSession.mockReset().mockResolvedValue({ data: { session } })
    mocks.disablePush.mockReset().mockImplementation(async () => void mocks.calls.push('disablePush'))
    mocks.forgetCachedData.mockReset().mockResolvedValue(undefined)
    // like supabase-js: the local session goes and SIGNED_OUT is announced before signOut resolves
    mocks.signOut.mockReset().mockImplementation(async () => {
      mocks.calls.push('signOut')
      mocks.listener?.('SIGNED_OUT', null)
      return { error: null }
    })
  })

  it('wipes the cached data whenever the session ends, also when it was not this button', async () => {
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    )
    expect(await screen.findByRole('button', { name: 'dentro u1' })).toBeInTheDocument()

    act(() => mocks.listener?.('TOKEN_REFRESHED', session))
    expect(mocks.forgetCachedData).not.toHaveBeenCalled()

    // e.g. the refresh token was revoked from another device
    act(() => mocks.listener?.('SIGNED_OUT', null))
    expect(mocks.forgetCachedData).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'fuera' })).toBeInTheDocument()
  })

  it('signs out after turning push off for this device, and the cache goes with the session', async () => {
    const user = userEvent.setup()
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    )
    await user.click(await screen.findByRole('button', { name: 'dentro u1' }))

    await waitFor(() => expect(screen.getByRole('button', { name: 'fuera' })).toBeInTheDocument())
    expect(mocks.calls).toEqual(['disablePush', 'signOut'])
    expect(mocks.forgetCachedData).toHaveBeenCalledTimes(1)
  })

  it('still signs out when turning push off fails', async () => {
    mocks.disablePush.mockRejectedValue(new Error('offline'))
    const user = userEvent.setup()
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    )
    await user.click(await screen.findByRole('button', { name: 'dentro u1' }))

    await waitFor(() => expect(mocks.signOut).toHaveBeenCalled())
    expect(mocks.forgetCachedData).toHaveBeenCalledTimes(1)
  })
})
