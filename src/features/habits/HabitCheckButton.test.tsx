import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { HabitCheckButton } from './HabitCheckButton'

const habit = (target: number) => ({ name: 'Agua', color: 'cyan', target_per_day: target })

describe('HabitCheckButton', () => {
  it('toggles a single-target habit on and off', async () => {
    const onChange = vi.fn()
    const { rerender } = render(<HabitCheckButton habit={habit(1)} count={0} onChange={onChange} />)
    await userEvent.click(screen.getByRole('button', { name: 'Marcar Agua como hecho' }))
    expect(onChange).toHaveBeenLastCalledWith(1)

    rerender(<HabitCheckButton habit={habit(1)} count={1} onChange={onChange} />)
    const done = screen.getByRole('button', { name: 'Desmarcar Agua' })
    expect(done).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(done)
    expect(onChange).toHaveBeenLastCalledWith(0)
  })

  it('counts up towards a multi-target habit and can step back', async () => {
    const onChange = vi.fn()
    render(<HabitCheckButton habit={habit(8)} count={3} onChange={onChange} />)
    await userEvent.click(screen.getByRole('button', { name: 'Sumar uno a Agua (3 de 8)' }))
    expect(onChange).toHaveBeenLastCalledWith(4)
    await userEvent.click(screen.getByRole('button', { name: 'Restar uno a Agua' }))
    expect(onChange).toHaveBeenLastCalledWith(2)
  })

  it('resets a completed multi-target habit', async () => {
    const onChange = vi.fn()
    render(<HabitCheckButton habit={habit(2)} count={2} onChange={onChange} />)
    await userEvent.click(screen.getByRole('button', { name: 'Reiniciar Agua' }))
    expect(onChange).toHaveBeenLastCalledWith(0)
  })
})
