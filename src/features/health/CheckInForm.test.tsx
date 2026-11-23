import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { HealthLog } from './api'
import { CheckInForm } from './CheckInForm'

const { save } = vi.hoisted(() => ({ save: vi.fn() }))
vi.mock('./api', () => ({ useSaveCheckIn: () => ({ mutate: save }) }))

const log: HealthLog = {
  id: 'x', date: '2026-11-02', weight_kg: null, sleep_hours: null, sleep_source: null, sleep_quality: null,
  water_glasses: null, steps: 3000, mood: null, energy: null, note: null, resting_hr: null, hrv_ms: null, active_kcal: null,
}

describe('CheckInForm', () => {
  beforeEach(() => {
    save.mockReset()
  })

  it('saves a complete check-in and says it is complete', async () => {
    render(<CheckInForm date="2026-11-02" log={undefined} />)
    await userEvent.click(screen.getByRole('button', { name: 'Bien' }))
    await userEvent.click(screen.getByRole('button', { name: 'Con energía' }))
    await userEvent.click(screen.getByRole('button', { name: 'Más sueño' })) // first tap = 7.5 h
    await userEvent.type(screen.getByPlaceholderText('–'), '82,4')
    await userEvent.click(screen.getByRole('button', { name: 'Guardar check-in' }))

    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ date: '2026-11-02', mood: 4, energy: 4, sleep_hours: 7.5, weight_kg: 82.4, note: null }),
    )
    expect(screen.getByText('Check-in completo.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Guardado ✓' })).toBeInTheDocument()
  })

  it('saves a partial check-in', async () => {
    render(<CheckInForm date="2026-11-02" log={undefined} />)
    await userEvent.click(screen.getByRole('button', { name: 'Más agua' }))
    await userEvent.click(screen.getByRole('button', { name: 'Guardar check-in' }))
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ water_glasses: 1, mood: null }))
    expect(screen.getByText('Ánimo, energía y sueño completan el check-in.')).toBeInTheDocument()
  })

  it('leaves steps alone unless edited, so a stale form never overwrites the synced count', async () => {
    const { rerender } = render(<CheckInForm date="2026-11-02" log={log} />)
    rerender(<CheckInForm date="2026-11-02" log={{ ...log, steps: 9000 }} />) // the Shortcut synced meanwhile
    await userEvent.click(screen.getByRole('button', { name: 'Bien' }))
    await userEvent.click(screen.getByRole('button', { name: 'Guardar check-in' }))
    expect(save.mock.calls[0][0]).not.toHaveProperty('steps')

    await userEvent.clear(screen.getByPlaceholderText('0'))
    await userEvent.type(screen.getByPlaceholderText('0'), '4500')
    await userEvent.click(screen.getByRole('button', { name: 'Guardar check-in' }))
    expect(save.mock.calls[1][0]).toMatchObject({ steps: 4500 })
  })

  it('shows the Apple Watch sleep, leaves it out of the save and lets a typed value win', async () => {
    const { rerender } = render(<CheckInForm date="2026-11-02" log={log} />)
    // the Shortcut sends last night's sleep while the form is open
    rerender(<CheckInForm date="2026-11-02" log={{ ...log, sleep_hours: 7.2, sleep_source: 'watch' }} />)
    expect(screen.getByText(/Del Apple Watch/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Bien' }))
    await userEvent.click(screen.getByRole('button', { name: 'Con energía' }))
    expect(screen.getByText('Check-in completo.')).toBeInTheDocument() // mood + energy + the watch's sleep
    await userEvent.click(screen.getByRole('button', { name: 'Guardar check-in' }))
    expect(save.mock.calls[0][0]).not.toHaveProperty('sleep_hours')

    await userEvent.click(screen.getByRole('button', { name: 'Más sueño' })) // 7.2 → 7.7, typed by hand
    expect(screen.queryByText(/Del Apple Watch/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Guardar check-in' }))
    expect(save.mock.calls[1][0]).toMatchObject({ sleep_hours: 7.7 })
  })

  it('blocks an impossible weight', async () => {
    render(<CheckInForm date="2026-11-02" log={undefined} />)
    await userEvent.type(screen.getByPlaceholderText('–'), '5')
    expect(screen.getByRole('button', { name: 'Guardar check-in' })).toBeDisabled()
  })
})
