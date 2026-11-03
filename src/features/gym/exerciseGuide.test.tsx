import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { EXERCISE_GUIDE, findGuide } from './exerciseGuide'
import { GuidePage } from './GuidePage'
import { MUSCLE_GROUPS } from './gymLogic'
import seed from '../../../supabase/migrations/20261102142422_gym.sql?raw'

const catalog = new Set([...seed.matchAll(/\('([^']+)', '([a-z]+)'\)/g)].map((m) => m[1]))

describe('exercise guide data', () => {
  it('covers every trainable muscle group with complete entries', () => {
    const keys = EXERCISE_GUIDE.map((g) => g.key)
    expect(keys).toEqual(Object.keys(MUSCLE_GROUPS).filter((k) => k !== 'cardio' && k !== 'otros'))
    for (const group of EXERCISE_GUIDE) {
      expect(group.label).toBe(MUSCLE_GROUPS[group.key])
      expect(group.exercises.length).toBeGreaterThanOrEqual(4)
      for (const ex of group.exercises) {
        expect(ex.steps.length, ex.name).toBeGreaterThanOrEqual(3)
        expect(ex.tips.length, ex.name).toBeGreaterThanOrEqual(2)
        expect(ex.name.length, ex.name).toBeLessThanOrEqual(60)
      }
    }
  })

  it('uses the built-in catalog names so the workout screen can find them', () => {
    expect(catalog.size).toBeGreaterThan(40)
    for (const group of EXERCISE_GUIDE) for (const ex of group.exercises) expect(catalog, ex.name).toContain(ex.name)
  })

  it('finds entries ignoring case and accents', () => {
    expect(findGuide('sentadilla bulgara')?.name).toBe('Sentadilla búlgara')
    expect(findGuide('  PRESS BANCA ')?.name).toBe('Press banca')
    expect(findGuide('Cinta de correr')).toBeUndefined()
  })
})

describe('GuidePage', () => {
  const renderAt = (url: string) =>
    render(
      <MemoryRouter initialEntries={[url]}>
        <GuidePage />
      </MemoryRouter>,
    )

  it('shows the ranked exercises of the selected group and switches groups', async () => {
    renderAt('/gym/guia')
    const list = () => screen.getByRole('list', { name: /mejores ejercicios de/i })
    expect(list()).toHaveAccessibleName('Mejores ejercicios de pecho')
    expect(within(list()).getByText('Press banca')).toBeInTheDocument()
    expect(within(list()).getByText(/sácala con los brazos estirados/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Espalda' }))
    expect(screen.getByRole('button', { name: 'Espalda' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(list()).getByText('Dominadas')).toBeInTheDocument()
    expect(within(list()).queryByText('Press banca')).not.toBeInTheDocument()
  })

  it('opens the group from the URL', () => {
    renderAt('/gym/guia?grupo=gluteos')
    expect(screen.getByRole('list', { name: /mejores ejercicios de/i })).toHaveAccessibleName('Mejores ejercicios de glúteos')
    expect(screen.getByText('Hip thrust')).toBeInTheDocument()
  })
})
