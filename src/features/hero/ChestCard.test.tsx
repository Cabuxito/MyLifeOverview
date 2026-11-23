import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ChestCard } from './ChestCard'
import type { HeroChest } from './heroLogic'

const chest = (over: Partial<HeroChest> = {}): HeroChest => ({
  opened_at: '2026-11-07T08:00:00Z',
  energy_until: '2026-11-08T07:00:00Z',
  shards_per_hour: 10,
  cap_hours: 12,
  ready: 0,
  shards: 340,
  ...over,
})

const props = { avatarCode: 'avatar_mage', aura: 'lime', opening: false, collected: null, notify: false, onNotifyChange: vi.fn() }

describe('ChestCard', () => {
  it('fills while hunting and opens with what is ready', async () => {
    const onOpen = vi.fn()
    render(<ChestCard {...props} chest={chest()} now={new Date('2026-11-07T13:00:00Z')} onOpen={onOpen} />)
    expect(screen.getByText('Cazando · lleno en 7 h')).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'Cofre' })).toHaveAttribute('aria-valuenow', '5')
    expect(screen.getByLabelText('340 fragmentos')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Abrir cofre (+50 💠)' }))
    expect(onOpen).toHaveBeenCalledOnce()
  })

  it('asks to come back when full', () => {
    render(<ChestCard {...props} chest={chest()} now={new Date('2026-11-08T01:00:00Z')} onOpen={vi.fn()} />)
    expect(screen.getByText('¡Cofre lleno! Ábrelo para que siga cazando.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Abrir cofre (+120 💠)' })).toBeEnabled()
  })

  it('rests without energy and cannot open an empty chest', () => {
    render(<ChestCard {...props} chest={chest({ energy_until: null })} now={new Date('2026-11-07T13:00:00Z')} onOpen={vi.fn()} />)
    expect(screen.getByText(/Sin energía/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cofre vacío' })).toBeDisabled()
  })

  it('leaves the full-chest notice off until it is switched on', async () => {
    const onNotifyChange = vi.fn()
    const { rerender } = render(
      <ChestCard {...props} onNotifyChange={onNotifyChange} chest={chest()} now={new Date('2026-11-07T13:00:00Z')} onOpen={vi.fn()} />,
    )
    const toggle = screen.getByRole('switch', { name: 'Avisarme cuando el cofre se llene' })
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    await userEvent.click(toggle)
    expect(onNotifyChange).toHaveBeenCalledWith(true)
    rerender(<ChestCard {...props} notify onNotifyChange={onNotifyChange} chest={chest()} now={new Date('2026-11-07T13:00:00Z')} onOpen={vi.fn()} />)
    await userEvent.click(toggle)
    expect(onNotifyChange).toHaveBeenLastCalledWith(false)
  })

  it('shows what the last opening collected', () => {
    render(<ChestCard {...props} collected={42} chest={chest()} now={new Date('2026-11-07T08:01:00Z')} onOpen={vi.fn()} />)
    expect(screen.getByRole('status')).toHaveTextContent('+42 💠 al zurrón')
  })
})
