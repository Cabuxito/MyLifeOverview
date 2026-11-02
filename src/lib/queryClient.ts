import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister'
import { QueryClient } from '@tanstack/react-query'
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
