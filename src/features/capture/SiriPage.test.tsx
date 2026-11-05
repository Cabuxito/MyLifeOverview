import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SiriPage } from './SiriPage'

const api = vi.hoisted(() => ({
  status: { connected: false, last_used_at: null as string | null },
  token: undefined as string | undefined,
  rotate: vi.fn(),
}))
vi.mock('./api', () => ({
  useCaptureTokenStatus: () => ({ data: api.status, isPending: false }),
  useRotateCaptureToken: () => ({ mutate: api.rotate, data: api.token, isPending: false, isError: false }),
}))
vi.mock('../../lib/supabase', () => ({
  supabaseUrl: 'https://example.supabase.co/',
  supabasePublishableKey: 'sb_publishable_test',
}))

const renderPage = () =>
  render(
    <MemoryRouter>
      <SiriPage />
    </MemoryRouter>,
  )

describe('SiriPage', () => {
  beforeEach(() => {
    api.status = { connected: false, last_used_at: null }
    api.token = undefined
    api.rotate.mockReset()
  })

  it('explains what can be said and how to build the Shortcut', async () => {
    renderPage()
    expect(screen.getByText('«Comprar pan mañana»')).toBeInTheDocument()
    expect(screen.getByText('https://example.supabase.co/rest/v1/rpc/quick_capture')).toBeInTheDocument()
    expect(screen.getByText('sb_publishable_test')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Probar el Atajo' })).toHaveAttribute(
      'href',
      'shortcuts://run-shortcut?name=Apunta%20en%20MyLife',
    )
    await userEvent.click(screen.getByRole('button', { name: 'Generar clave' }))
    expect(api.rotate).toHaveBeenCalled()
  })

  it('shows a new token once', () => {
    api.status = { connected: true, last_used_at: null }
    api.token = 'a'.repeat(64)
    renderPage()
    expect(screen.getByText('Cópiala ahora: solo se muestra una vez.')).toBeInTheDocument()
    expect(screen.getByText('a'.repeat(64))).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Generar/ })).not.toBeInTheDocument()
  })

  it('warns that a new token replaces the old one', () => {
    api.status = { connected: true, last_used_at: null }
    renderPage()
    expect(screen.getByText(/Ya tienes una clave, aún sin usar/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Generar clave nueva' })).toBeInTheDocument()
  })
})
