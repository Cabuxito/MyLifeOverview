import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { HeroTower } from './heroLogic'
import { TowerCard } from './TowerCard'

const tower = (over: Partial<HeroTower> = {}): HeroTower => ({
  damage: 450,
  floors_cleared: 2,
  floor_hp: 300,
  floor_damage: 150,
  floor_reward: 150,
  floors_claimed: 0,
  claimable: 150,
  ...over,
})

const props = { bossName: 'Perezoso del Sofá', claiming: false, claimed: null }

describe('TowerCard', () => {
  it('shows the current floor and pays the cleared ones', async () => {
    const onClaim = vi.fn()
    render(<TowerCard {...props} tower={tower()} climbing onClaim={onClaim} />)
    expect(screen.getByText('Piso 3')).toBeInTheDocument()
    expect(screen.getByText('2 pisos superados')).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'Piso 3' })).toHaveAttribute('aria-valuenow', '150')
    expect(screen.getByText(/recompensa 150 💠/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '🏰 Reclamar 2 pisos (+150 💠)' }))
    expect(onClaim).toHaveBeenCalledOnce()
  })

  it('waits for the boss while it stands, with nothing to claim', () => {
    render(
      <TowerCard {...props} tower={tower({ floors_claimed: 2, claimable: 0 })} climbing={false} onClaim={vi.fn()} />,
    )
    expect(screen.getByText('Vence a Perezoso del Sofá y tus golpes seguirán subiendo desde aquí.')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('shows what the last claim paid', () => {
    render(<TowerCard {...props} claimed={150} tower={tower({ floors_claimed: 2, claimable: 0 })} climbing onClaim={vi.fn()} />)
    expect(screen.getByRole('status')).toHaveTextContent('+150 💠 de la torre')
  })
})
