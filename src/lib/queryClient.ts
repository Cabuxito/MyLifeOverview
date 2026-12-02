import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister'
import { defaultShouldDehydrateQuery, QueryClient, type Query } from '@tanstack/react-query'
import { del, get, set } from 'idb-keyval'

const WEEK = 1000 * 60 * 60 * 24 * 7

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: WEEK,
      // Serve cached data immediately (gym with no signal) and refetch when possible.
      networkMode: 'offlineFirst',
      retry: 2,
    },
  },
})

export const queryPersister = createAsyncStoragePersister({
  key: 'mylife-query-cache',
  storage: {
    getItem: (k) => get<string>(k).then((v) => v ?? null),
    setItem: (k, v: string) => set(k, v),
    removeItem: (k) => del(k),
  },
})

export const PERSIST_MAX_AGE = WEEK

/** What is saved to IndexedDB: queries marked `meta: { persist: false }` (mail bodies, the game catalog) stay in memory. */
export function shouldPersistQuery(query: Query): boolean {
  return defaultShouldDehydrateQuery(query) && query.meta?.persist !== false
}

/** Drops every cached query and queued write, from memory and from IndexedDB. */
export async function forgetCachedData(): Promise<void> {
  queryClient.clear()
  await queryPersister.removeClient()
}
