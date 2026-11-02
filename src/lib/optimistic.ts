import type { QueryClient, QueryKey } from '@tanstack/react-query'

export interface ListSnapshot<T> {
  key: QueryKey
  previous: T[] | undefined
}

/** Applies `update` to a cached list right away and returns what's needed to roll it back. */
export async function updateList<T>(qc: QueryClient, key: QueryKey, update: (old: T[]) => T[]): Promise<ListSnapshot<T>> {
  await qc.cancelQueries({ queryKey: key })
  const previous = qc.getQueryData<T[]>(key)
  qc.setQueryData<T[]>(key, (old = []) => update(old))
  return { key, previous }
}

export function rollbackList<T>(qc: QueryClient, snapshot: ListSnapshot<T> | undefined) {
  if (snapshot?.previous) qc.setQueryData(snapshot.key, snapshot.previous)
}

/** Insert or replace by id. */
export function upsertById<T extends { id: string }>(list: T[], item: T): T[] {
  return list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item]
}
