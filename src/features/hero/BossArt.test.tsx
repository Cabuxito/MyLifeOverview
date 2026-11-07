import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { BossArt } from './BossArt'

describe('BossArt', () => {
  it('keeps one boss image across a series of hits', () => {
    const { container, rerender } = render(<BossArt code="sofa_sloth" name="Perezoso" size={112} defeated={false} />)
    for (const key of [1, 2, 3, -1, -2]) {
      rerender(<BossArt code="sofa_sloth" name="Perezoso" size={112} defeated={false} hit={{ key, damage: 10 }} />)
    }
    expect(container.querySelectorAll('img')).toHaveLength(1)
    expect(container.textContent).toBe('−10')
  })
})
