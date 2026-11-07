import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CaptureResult } from './captureLogic'
import { QuickCaptureCard } from './QuickCaptureCard'

type Callbacks = { onSuccess?: (r: CaptureResult) => void; onError?: (e: Error) => void }
const api = vi.hoisted(() => ({
  mutate: vi.fn<(text: string, cb: Callbacks) => void>(),
}))
vi.mock('./api', () => ({
  useCapture: () => ({ mutate: api.mutate, isPending: false }),
}))

const renderCard = () =>
  render(
    <MemoryRouter>
      <QuickCaptureCard />
    </MemoryRouter>,
  )

describe('QuickCaptureCard', () => {
  beforeEach(() => api.mutate.mockReset())

  it('sends the text and shows what was saved', async () => {
    api.mutate.mockImplementation((_text, cb) =>
      cb?.onSuccess?.({ ok: true, kind: 'task', message: '📝 Tarea apuntada: Comprar pan · mañana' }),
    )
    renderCard()
    const input = screen.getByRole('textbox', { name: 'Qué quieres apuntar' })
    await userEvent.type(input, '  comprar pan mañana {enter}')
    expect(api.mutate).toHaveBeenCalledWith('comprar pan mañana', expect.anything())
    expect(screen.getByText('📝 Tarea apuntada: Comprar pan · mañana')).toHaveClass('text-lime')
    expect(input).toHaveValue('')
  })

  it('keeps the text when the server did not understand it', async () => {
    api.mutate.mockImplementation((_text, cb) =>
      cb?.onSuccess?.({ ok: false, kind: 'habit', message: 'No encuentro ningún hábito que se llame «yoga».' }),
    )
    renderCard()
    const input = screen.getByRole('textbox', { name: 'Qué quieres apuntar' })
    await userEvent.type(input, 'hecho yoga{enter}')
    expect(screen.getByText('No encuentro ningún hábito que se llame «yoga».')).toHaveClass('text-pink')
    expect(input).toHaveValue('hecho yoga')
  })

  it('explains that it needs a connection', async () => {
    api.mutate.mockImplementation((_text, cb) => cb?.onError?.(new Error('Failed to fetch')))
    renderCard()
    await userEvent.type(screen.getByRole('textbox', { name: 'Qué quieres apuntar' }), 'agua{enter}')
    expect(screen.getByText('No se pudo apuntar: necesitas conexión.')).toBeInTheDocument()
  })

  it('does not send an empty line and links to the Siri setup', async () => {
    renderCard()
    expect(screen.getByRole('button', { name: 'Apuntar' })).toBeDisabled()
    await userEvent.type(screen.getByRole('textbox', { name: 'Qué quieres apuntar' }), '   {enter}')
    expect(api.mutate).not.toHaveBeenCalled()
    expect(screen.getByRole('link', { name: '🎙️ Con Siri' })).toHaveAttribute('href', '/siri')
  })
})
