import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { BossCard } from './BossCard'
import { EquipmentCard } from './EquipmentCard'
import { HeroForm } from './HeroForm'
import type { BossProgress, GameCatalog, Hero } from './heroLogic'

const catalog: GameCatalog = {
  stats: [
    { code: 'fuerza', name: 'Fuerza', icon: '💪', description: 'Entrenos', sources: ['workout'], sort_order: 1 },
    { code: 'disciplina', name: 'Disciplina', icon: '🔥', description: 'Hábitos', sources: ['habit'], sort_order: 2 },
  ],
  slots: [{ code: 'weapon', name: 'Arma', icon: '🗡️', min_level: 1 }],
  classes: [
    { code: 'monje', name: 'Monje', icon: '🧘', description: 'Hábitos pesan más.', stat: 'disciplina', bonus_pct: 25, min_level: 5 },
  ],
  items: [
    { code: 'wooden_sword', name: 'Espada de madera', icon: '🗡️', slot: 'weapon', stat: 'fuerza', rarity: 'common', bonus_pct: 5 },
  ],
  bosses: [
    { code: 'sofa_sloth', name: 'Perezoso del Sofá', icon: '🦥', tier: 1, min_level: 1, max_hp: 250, loot_rarity: 'common', xp_reward: 50, weak_stat: 'fuerza', weak_bonus_pct: 50 },
  ],
  cosmetics: [
    { code: 'avatar_mage', kind: 'avatar', name: 'Mago', value: '🧙', min_level: 1 },
    { code: 'avatar_robot', kind: 'avatar', name: 'Autómata', value: '🤖', min_level: 10 },
    { code: 'aura_lime', kind: 'aura', name: 'Lima', value: 'lime', min_level: 1 },
  ],
}

const encounter = (id: string, week_start: string, damage: number, claimed_at: string | null = null): BossProgress => ({
  id,
  week_start,
  boss_code: 'sofa_sloth',
  max_hp: 250,
  damage,
  claimed_at,
  loot_item_code: null,
})

describe('BossCard', () => {
  it('shows health, days left and damage per area while the boss stands', () => {
    render(
      <BossCard
        catalog={catalog}
        bosses={{
          current: encounter('now', '2026-11-02', 63),
          encounters: [encounter('now', '2026-11-02', 63)],
          hits: [
            { stat: 'fuerza', damage: 53 },
            { stat: 'disciplina', damage: 10 },
          ],
        }}
        todayIso="2026-11-07"
        claiming={false}
        onClaim={vi.fn()}
      />,
    )
    expect(screen.getByRole('progressbar', { name: 'Vida del jefe' })).toHaveAttribute('aria-valuenow', '187')
    expect(screen.getByText('Quedan 2 días')).toBeInTheDocument()
    expect(screen.getByText('Débil a 💪 Fuerza (+50%)')).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Daño por área' })).toHaveTextContent('Fuerza 53')
    expect(screen.queryByRole('button', { name: /Reclamar botín/ })).not.toBeInTheDocument()
  })

  it('animates a new hit with its damage, but not the first reading', () => {
    const props = { catalog, todayIso: '2026-11-07', claiming: false, onClaim: vi.fn() }
    const at = (damage: number) => ({ current: encounter('now', '2026-11-02', damage), encounters: [encounter('now', '2026-11-02', damage)], hits: [] })
    const { rerender } = render(<BossCard {...props} bosses={at(63)} />)
    expect(screen.queryByText('−63')).not.toBeInTheDocument()

    rerender(<BossCard {...props} bosses={at(79)} />)
    expect(screen.getByText('−16')).toBeInTheDocument()
  })

  it('offers the loot of this week and of a boss beaten last week', async () => {
    const onClaim = vi.fn()
    render(
      <BossCard
        catalog={catalog}
        bosses={{
          current: encounter('now', '2026-11-02', 260),
          encounters: [encounter('now', '2026-11-02', 260), encounter('last', '2026-10-26', 251)],
          hits: [{ stat: 'fuerza', damage: 260 }],
        }}
        todayIso="2026-11-07"
        claiming={false}
        onClaim={onClaim}
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: '🎁 Reclamar botín (+50 XP)' }))
    expect(onClaim).toHaveBeenLastCalledWith('now')
    await userEvent.click(screen.getByRole('button', { name: /Botín pendiente/ }))
    expect(onClaim).toHaveBeenLastCalledWith('last')
  })
})

describe('HeroForm', () => {
  it('creates a hero with unlocked options only', async () => {
    const onSubmit = vi.fn()
    render(<HeroForm catalog={catalog} level={1} hero={null} pending={false} error={false} onSubmit={onSubmit} />)
    expect(screen.getByRole('button', { name: 'Autómata, se desbloquea en el nivel 10' })).toBeDisabled()
    expect(screen.queryByRole('group', { name: 'Clase' })).not.toBeInTheDocument()

    await userEvent.type(screen.getByLabelText('Nombre de cazador'), '  Ana  ')
    await userEvent.click(screen.getByRole('button', { name: 'Aceptar y despertar' }))
    expect(onSubmit).toHaveBeenCalledWith({ name: 'Ana', avatar_code: 'avatar_mage', aura_code: 'aura_lime', class_code: null })
  })
})

describe('EquipmentCard', () => {
  beforeAll(() => {
    // jsdom has no <dialog> modal support
    HTMLDialogElement.prototype.showModal = function () {
      this.setAttribute('open', '')
    }
    HTMLDialogElement.prototype.close = function () {
      this.removeAttribute('open')
    }
  })

  const hero: Hero = {
    user_id: 'u',
    name: 'Ana',
    avatar_code: 'avatar_mage',
    aura_code: 'aura_lime',
    class_code: null,
    weapon_code: 'wooden_sword',
    armor_code: null,
    accessory_code: null,
    created_at: '2026-11-01T00:00:00Z',
    shards: 0,
    chest_opened_at: '2026-11-07T08:00:00Z',
    tower_claimed: 0,
  }
  const props = { catalog, hero, level: 1, saving: false, upgrading: false, upgradeError: false, onEquip: vi.fn() }

  it('shows the upgraded bonus and pays the next level with shards', async () => {
    const onUpgrade = vi.fn()
    render(<EquipmentCard {...props} owned={[{ item_code: 'wooden_sword', upgrade_level: 2 }]} shards={300} onUpgrade={onUpgrade} />)
    expect(screen.getByRole('button', { name: 'Arma: Espada de madera +2' })).toHaveTextContent('+7%')

    await userEvent.click(screen.getByRole('button', { name: 'Arma: Espada de madera +2' }))
    await userEvent.click(screen.getByRole('button', { name: 'Mejorar a +3 (+8%) · 💠 300' }))
    expect(onUpgrade).toHaveBeenCalledWith('wooden_sword')
  })

  it('blocks upgrades without enough shards and at the cap', async () => {
    const { unmount } = render(
      <EquipmentCard {...props} owned={[{ item_code: 'wooden_sword', upgrade_level: 2 }]} shards={299} onUpgrade={vi.fn()} />,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Arma: Espada de madera +2' }))
    expect(screen.getByRole('button', { name: /Mejorar a \+3/ })).toBeDisabled()
    unmount()

    render(<EquipmentCard {...props} owned={[{ item_code: 'wooden_sword', upgrade_level: 5 }]} shards={9999} onUpgrade={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Arma: Espada de madera +5' }))
    expect(screen.getByRole('button', { name: 'Mejora máxima (+5)' })).toBeDisabled()
  })
})
