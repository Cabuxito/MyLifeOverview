import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ChatTurn } from './askApi'
import { AskPage } from './AskPage'
import { MAX_TURNS, SUGGESTIONS } from './askLogic'

const api = vi.hoisted(() => ({ ask: vi.fn<(messages: ChatTurn[]) => Promise<string>>() }))
vi.mock('./askApi', () => ({ askYourLife: api.ask }))

const renderPage = () =>
  render(
    <MemoryRouter>
      <AskPage />
    </MemoryRouter>,
  )

beforeEach(() => api.ask.mockReset())

describe('AskPage', () => {
  it('sends the whole conversation and shows each answer', async () => {
    api.ask.mockResolvedValueOnce('Dormiste 7,5 horas.').mockResolvedValueOnce('De media, 7,1 horas.')
    renderPage()
    const box = screen.getByRole('textbox', { name: 'Tu pregunta' })

    await userEvent.type(box, '¿Cuánto dormí ayer?')
    await userEvent.click(screen.getByRole('button', { name: 'Preguntar' }))
    expect(await screen.findByText('Dormiste 7,5 horas.')).toBeInTheDocument()
    expect(api.ask).toHaveBeenLastCalledWith([{ role: 'user', content: '¿Cuánto dormí ayer?' }])

    await userEvent.type(box, '¿Y la semana pasada?')
    await userEvent.click(screen.getByRole('button', { name: 'Preguntar' }))
    expect(await screen.findByText('De media, 7,1 horas.')).toBeInTheDocument()
    expect(api.ask).toHaveBeenLastCalledWith([
      { role: 'user', content: '¿Cuánto dormí ayer?' },
      { role: 'assistant', content: 'Dormiste 7,5 horas.' },
      { role: 'user', content: '¿Y la semana pasada?' },
    ])
    expect(within(screen.getByRole('list', { name: 'Conversación' })).getAllByRole('listitem')).toHaveLength(4)
  })

  it('asks a suggestion with one tap', async () => {
    api.ask.mockResolvedValueOnce('320 kr.')
    renderPage()
    await userEvent.click(screen.getByRole('button', { name: SUGGESTIONS[0] }))
    expect(await screen.findByText('320 kr.')).toBeInTheDocument()
    expect(api.ask).toHaveBeenCalledWith([{ role: 'user', content: SUGGESTIONS[0] }])
  })

  it('on an error, shows it and gives the question back to retry', async () => {
    api.ask.mockRejectedValueOnce(new Error('La IA aún no está activada: falta la clave de la API de Claude.'))
    renderPage()
    await userEvent.type(screen.getByRole('textbox', { name: 'Tu pregunta' }), '¿Qué tengo pendiente?')
    await userEvent.click(screen.getByRole('button', { name: 'Preguntar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('falta la clave')
    expect(screen.getByRole('textbox', { name: 'Tu pregunta' })).toHaveValue('¿Qué tengo pendiente?')
    expect(screen.queryByRole('list', { name: 'Conversación' })).not.toBeInTheDocument()
  })

  it('«Nueva» clears the conversation', async () => {
    api.ask.mockResolvedValueOnce('Nada pendiente.')
    renderPage()
    await userEvent.type(screen.getByRole('textbox', { name: 'Tu pregunta' }), '¿Qué tengo pendiente?')
    await userEvent.click(screen.getByRole('button', { name: 'Preguntar' }))
    await screen.findByText('Nada pendiente.')

    await userEvent.click(screen.getByRole('button', { name: 'Nueva' }))
    expect(screen.queryByRole('list', { name: 'Conversación' })).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Ideas' })).toBeInTheDocument()
  })

  it(`stops after ${MAX_TURNS / 2} questions, the cap of the Edge Function`, async () => {
    api.ask.mockResolvedValue('Respuesta.')
    renderPage()
    for (let i = 0; i < MAX_TURNS / 2; i++) {
      await userEvent.type(screen.getByRole('textbox', { name: 'Tu pregunta' }), `Pregunta ${i}`)
      await userEvent.click(screen.getByRole('button', { name: 'Preguntar' }))
      await screen.findAllByText('Respuesta.')
    }
    expect(api.ask.mock.calls.at(-1)![0]).toHaveLength(MAX_TURNS - 1)
    expect(screen.queryByRole('textbox', { name: 'Tu pregunta' })).not.toBeInTheDocument()
    expect(screen.getByText(/ya es larga/)).toBeInTheDocument()
  })
})
