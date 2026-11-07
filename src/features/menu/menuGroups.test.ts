import { describe, expect, it } from 'vitest'
import { PAGES } from '../search/searchLogic'
import { MENU_GROUPS, NOT_IN_MENU } from './menuGroups'

describe('MENU_GROUPS', () => {
  it('lists every screen exactly once, so a new screen cannot be left unreachable', () => {
    const listed = MENU_GROUPS.flatMap((g) => g.pages.map((p) => p.id))
    expect(new Set(listed).size).toBe(listed.length)
    expect([...listed, ...NOT_IN_MENU].sort()).toEqual(PAGES.map((p) => p.id).sort())
  })
})
