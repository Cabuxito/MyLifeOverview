import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { ReminderSheet } from './ReminderSheet'

const { save } = vi.hoisted(() => ({ save: vi.fn() }))
vi.mock('./api', () => ({
  useSaveReminder: () => ({ mutate: save }),
  deviceTimezone: () => 'Europe/Copenhagen',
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

describe('ReminderSheet', () => {
  beforeEach(() => save.mockReset())

  it('creates a weekly gym reminder from the preset', async () => {
    const onClose = vi.fn()
    render(<ReminderSheet open reminder={null} onClose={onClose} />)
    await userEvent.click(screen.getByRole('button', { name: '🏋️ Gimnasio' }))
    await userEvent.click(screen.getByRole('button', { name: 'Crear recordatorio' }))

    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        isNew: true,
        title: 'Hora de entrenar 💪',
        url: '/gym',
        kind: 'weekly',
        time_of_day: '18:00',
        days_of_week: [1, 3, 5],
        day_of_month: null,
        fire_at: null,
        timezone: 'Europe/Copenhagen',
        active: true,
      }),
    )
    expect(onClose).toHaveBeenCalled()
  })

  it('refuses a one-off reminder in the past', async () => {
    render(<ReminderSheet open reminder={null} onClose={() => {}} />)
    await userEvent.type(screen.getByPlaceholderText('Pagar el alquiler'), 'Llamar al banco')
    await userEvent.click(screen.getByRole('button', { name: 'Una vez' }))
    const when = screen.getByLabelText('Fecha y hora')
    await userEvent.clear(when)
    await userEvent.type(when, '2020-01-01T10:00')
    await userEvent.click(screen.getByRole('button', { name: 'Crear recordatorio' }))
    expect(screen.getByRole('alert')).toHaveTextContent('en el futuro')
    expect(save).not.toHaveBeenCalled()
  })

  it('requires a title', async () => {
    render(<ReminderSheet open reminder={null} onClose={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: 'Crear recordatorio' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Escribe qué quieres')
  })
})
