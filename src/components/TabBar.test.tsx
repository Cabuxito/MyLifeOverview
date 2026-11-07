import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { TabBar } from './TabBar'
import { TABS } from './tabs'

describe('TabBar', () => {
  it('renders one link per section', () => {
    render(
      <MemoryRouter>
        <TabBar center={<span>Centro</span>} />
      </MemoryRouter>,
    )
    const links = screen.getAllByRole('link')
    expect(links.map((l) => l.textContent)).toEqual(TABS.map((t) => t.label))
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['/', '/gym', '/habitos', '/salud', '/dinero', '/perfil'])
    // the centre action sits in the middle of the bar
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Base', 'Forja', 'Misiones', 'Centro', 'Vitalidad', 'Tesoro', 'Estado',
    ])
  })

  it('marks only the current section as active', () => {
    render(
      <MemoryRouter initialEntries={['/gym']}>
        <TabBar center={null} />
      </MemoryRouter>,
    )
    expect(screen.getByRole('link', { name: 'Forja' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Base' })).not.toHaveAttribute('aria-current')
  })
})
