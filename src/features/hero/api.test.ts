import { dehydrate, hydrate, QueryClient } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'
import { queryKeys } from '../../lib/queryKeys'
import { shouldPersistQuery } from '../../lib/queryClient'
import { gameCatalogQuery } from './api'

// What a device saved under an older build: the catalog from before boss weaknesses existed.
const legacyCatalog = { stats: [], slots: [], classes: [], items: [], cosmetics: [], bosses: [{ code: 'sofa_sloth', tier: 1 }] }

describe('game catalog cache', () => {
  it('ignores a catalog persisted by an older build', () => {
    const old = new QueryClient()
    old.setQueryData(['game-catalog'], legacyCatalog)
    const saved = dehydrate(old)

    const fresh = new QueryClient()
    hydrate(fresh, saved)
    expect(fresh.getQueryData(gameCatalogQuery.queryKey)).toBeUndefined()
  })

  it('keeps the catalog in memory only, while hero data is still saved for offline use', async () => {
    const qc = new QueryClient()
    await qc.prefetchQuery({ ...gameCatalogQuery, queryFn: async () => ({ ...legacyCatalog, bosses: [] }) })
    await qc.prefetchQuery({ queryKey: queryKeys.heroBosses, queryFn: async () => ({ current: null }) })

    const saved = dehydrate(qc, { shouldDehydrateQuery: shouldPersistQuery })
    const keys = saved.queries.map((q) => q.queryKey)
    expect(keys).toContainEqual(queryKeys.heroBosses)
    expect(keys).not.toContainEqual(gameCatalogQuery.queryKey)
  })
})
