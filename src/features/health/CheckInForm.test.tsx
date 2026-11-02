import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CheckInForm } from './CheckInForm'

const { save, celebrate } = vi.hoisted(() => ({ save: vi.fn(), celebrate: vi.fn() }))
vi.mock('./api', () => ({ useSaveCheckIn: () => ({ mutate: save }) }))
vi.mock('../gamification/XpProvider', () => ({ useXp: () => ({ celebrate }) }))

describe('CheckInForm', () => {
  beforeEach(() => {
    save.mockReset()
    celebrate.mockReset()
  })

  it('saves a complete check-in and celebrates the first completion', async () => {
    render(<CheckInForm date="2026-11-02" log={undefined} />)
    await userEvent.click(screen.getByRole('button', { name: 'Bien' }))
    await userEvent.click(screen.getByRole('button', { name: 'Con energía' }))
    await userEvent.click(screen.getByRole('button', { name: 'Más sueño' })) // first tap = 7.5 h
    await userEvent.type(screen.getByPlaceholderText('–'), '82,4')
    await userEvent.click(screen.getByRole('button', { name: 'Guardar check-in' }))

    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ date: '2026-11-02', mood: 4, energy: 4, sleep_hours: 7.5, weight_kg: 82.4, note: null }),
    )
    expect(celebrate).toHaveBeenCalledWith(10, 'Check-in completo')
    expect(screen.getByRole('button', { name: 'Guardado ✓' })).toBeInTheDocument()
  })

  it('saves a partial check-in without XP', async () => {
    render(<CheckInForm date="2026-11-02" log={undefined} />)
    await userEvent.click(screen.getByRole('button', { name: 'Más agua' }))
    await userEvent.click(screen.getByRole('button', { name: 'Guardar check-in' }))
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ water_glasses: 1, mood: null }))
    expect(celebrate).not.toHaveBeenCalled()
  })

  it('blocks an impossible weight', async () => {
    render(<CheckInForm date="2026-11-02" log={undefined} />)
    await userEvent.type(screen.getByPlaceholderText('–'), '5')
    expect(screen.getByRole('button', { name: 'Guardar check-in' })).toBeDisabled()
  })
})
