import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ATTACK_BURST_MS, DungeonCard } from './DungeonCard'
import type { GameBoss, HeroDungeon } from './heroLogic'

const sloth: GameBoss = {
  code: 'sofa_sloth',
  name: 'Perezoso del Sofá',
  icon: '🦥',
  tier: 1,
  min_level: 1,
  max_hp: 250,
  loot_rarity: 'common',
  xp_reward: 50,
  weak_stat: 'fuerza',
  weak_bonus_pct: 50,
}

// stage 4 (200 HP) untouched, 3 stages cleared and paid, 20 blows of 10
const dungeon = (over: Partial<HeroDungeon> = {}): HeroDungeon => ({
  damage: 300,
  stages_cleared: 3,
  stage: 4,
  stage_hp: 200,
  stage_damage: 0,
  stage_reward: 20,
  stages_claimed: 3,
  claimable: 0,
  power: 10,
  idle_per_hour: 60,
  taps_left: 20,
  taps_used: 0,
  ...over,
})

const props = { bosses: [sloth], claiming: false, claimed: null, onClaim: vi.fn() }
const enemy = () => screen.getByRole('button', { name: 'Atacar a Perezoso del Sofá' })
const health = () => screen.getByRole('progressbar', { name: 'Etapa 4' })

describe('DungeonCard', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('hits at once and sends the taps together after a pause', async () => {
    const onAttack = vi.fn().mockResolvedValue(undefined)
    render(<DungeonCard {...props} dungeon={dungeon()} onAttack={onAttack} />)
    expect(screen.getByText('Zona 1 · 4/10')).toBeInTheDocument()

    fireEvent.click(enemy())
    fireEvent.click(enemy())
    fireEvent.click(enemy())
    expect(health()).toHaveAttribute('aria-valuenow', '170')
    expect(screen.getByLabelText('17 golpes')).toBeInTheDocument()
    expect(onAttack).not.toHaveBeenCalled()

    await act(() => vi.advanceTimersByTimeAsync(ATTACK_BURST_MS))
    expect(onAttack).toHaveBeenCalledExactlyOnceWith(3)
  })

  it('does not count the taps twice once the server has them', async () => {
    const onAttack = vi.fn().mockResolvedValue(undefined)
    const { rerender } = render(<DungeonCard {...props} dungeon={dungeon()} onAttack={onAttack} />)
    fireEvent.click(enemy())
    fireEvent.click(enemy())
    await act(() => vi.advanceTimersByTimeAsync(ATTACK_BURST_MS))

    rerender(<DungeonCard {...props} dungeon={dungeon({ damage: 320, stage_damage: 20, taps_left: 18, taps_used: 2 })} onAttack={onAttack} />)
    expect(health()).toHaveAttribute('aria-valuenow', '180')
    expect(screen.getByLabelText('18 golpes')).toBeInTheDocument()
  })

  it('clears stages as it hits and pays them once the server has the taps', async () => {
    const onAttack = vi.fn().mockResolvedValue(undefined)
    const onClaim = vi.fn()
    const { rerender } = render(
      <DungeonCard {...props} onClaim={onClaim} dungeon={dungeon({ damage: 490, stage_damage: 190 })} onAttack={onAttack} />,
    )
    fireEvent.click(enemy())
    expect(screen.getByRole('status')).toHaveTextContent('¡Etapa superada!')
    expect(screen.getByText('Etapa 5')).toBeInTheDocument()
    // stage 4 pays 20, but only after the server has counted the blow
    expect(screen.getByRole('button', { name: 'Reclamar 1 etapa (+20 💠)' })).toBeDisabled()

    await act(() => vi.advanceTimersByTimeAsync(ATTACK_BURST_MS))
    rerender(
      <DungeonCard
        {...props}
        onClaim={onClaim}
        dungeon={dungeon({ damage: 500, stages_cleared: 4, stage: 5, stage_hp: 250, claimable: 20, taps_left: 19, taps_used: 1 })}
        onAttack={onAttack}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Reclamar 1 etapa (+20 💠)' }))
    expect(onClaim).toHaveBeenCalledOnce()
  })

  it('takes the taps back when the server refuses them', async () => {
    const onAttack = vi.fn().mockRejectedValue(new Error('cannot deal 2 blows'))
    render(<DungeonCard {...props} dungeon={dungeon()} onAttack={onAttack} />)
    fireEvent.click(enemy())
    fireEvent.click(enemy())
    await act(() => vi.advanceTimersByTimeAsync(ATTACK_BURST_MS))
    expect(health()).toHaveAttribute('aria-valuenow', '200')
    expect(screen.getByLabelText('20 golpes')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudieron enviar los golpes')
  })

  it('cannot attack without blows and says how to earn them', () => {
    render(<DungeonCard {...props} dungeon={dungeon({ taps_left: 0 })} onAttack={vi.fn()} />)
    expect(enemy()).toBeDisabled()
    expect(screen.getByText(/Sin golpes/)).toBeInTheDocument()
  })

  it('shows a guardian every 10th stage', () => {
    render(<DungeonCard {...props} dungeon={dungeon({ damage: 2250 })} onAttack={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Atacar a Guardián: Perezoso del Sofá' })).toBeInTheDocument()
    expect(screen.getByText(/recompensa 100 💠/)).toBeInTheDocument()
  })

  it('sends the taps still waiting when leaving', () => {
    const onAttack = vi.fn().mockResolvedValue(undefined)
    const { unmount } = render(<DungeonCard {...props} dungeon={dungeon()} onAttack={onAttack} />)
    fireEvent.click(enemy())
    unmount()
    expect(onAttack).toHaveBeenCalledExactlyOnceWith(1)
  })
})
