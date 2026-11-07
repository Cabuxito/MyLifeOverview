import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { GameBoss, GameCatalog, GameStat } from './heroLogic'
import { TrophiesCard } from './TrophiesCard'

const stat = (code: string, name: string, icon: string): GameStat => ({ code, name, icon, description: '', sources: [], sort_order: 1 })
const boss = (code: string, name: string, tier: number, weak_stat: string): GameBoss => ({
  code,
  name,
  icon: '',
  tier,
  min_level: 1,
  max_hp: 250,
  loot_rarity: 'common',
  xp_reward: 50,
  weak_stat,
  weak_bonus_pct: 50,
})

const catalog: GameCatalog = {
  stats: [stat('fuerza', 'Fuerza', '💪'), stat('enfoque', 'Enfoque', '🎯')],
  slots: [],
  classes: [],
  items: [],
  cosmetics: [],
  bosses: [
    boss('tomorrow_ghost', 'Fantasma del «Mañana»', 2, 'fuerza'),
    boss('sofa_sloth', 'Perezoso del Sofá', 1, 'fuerza'),
    boss('procrastination_snail', 'Caracol de la Procrastinación', 1, 'enfoque'),
  ],
}

describe('TrophiesCard', () => {
  it('shows every boss in rank order, beaten ones with stars and their bonus', () => {
    render(
      <TrophiesCard
        catalog={catalog}
        trophies={[
          { boss_code: 'sofa_sloth', wins: 4, stat: 'fuerza', bonus_pct: 15 },
          { boss_code: 'procrastination_snail', wins: 1, stat: 'enfoque', bonus_pct: 5 },
        ]}
      />,
    )
    expect(screen.getByText('2/3')).toBeInTheDocument()
    const tiles = screen.getAllByRole('listitem')
    expect(tiles.map((t) => t.getAttribute('aria-label'))).toEqual([
      'Caracol de la Procrastinación: 1 victoria, +5% Enfoque',
      'Perezoso del Sofá: 4 victorias, +15% Fuerza',
      'Fantasma del «Mañana»: sin vencer',
    ])
    // 4 wins still show 3 stars
    expect(within(tiles[1]!).getByText('+15% 💪')).toBeInTheDocument()
    expect(tiles[1]!.querySelectorAll('.text-system')).toHaveLength(3)
    expect(tiles[0]!.querySelectorAll('.text-system')).toHaveLength(1)
    expect(within(tiles[2]!).getByText('Rango D')).toBeInTheDocument()
    expect(screen.getByText(/Fuerza/, { selector: 'p > span' })).toHaveTextContent('+15% 💪 Fuerza')
  })

  it('starts empty', () => {
    render(<TrophiesCard catalog={catalog} trophies={[]} />)
    expect(screen.getByText('0/3')).toBeInTheDocument()
    expect(screen.getAllByRole('listitem').every((t) => t.getAttribute('aria-label')?.endsWith('sin vencer'))).toBe(true)
  })
})
