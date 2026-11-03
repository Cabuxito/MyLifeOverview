import type { PostgrestError } from '@supabase/supabase-js'

interface AnyResult {
  data: unknown
  error: PostgrestError | null
}

/** The `data` type of the success branch (the failure branch's `data: null` would otherwise win inference). */
type SuccessData<R extends AnyResult> = Extract<R, { error: null }>['data']

/** Turns a Supabase `{ data, error }` result into a value or a thrown error (what TanStack Query expects). */
export function unwrap<R extends AnyResult>(result: R): SuccessData<R> {
  if (result.error) throw result.error
  return result.data as SuccessData<R>
}

const PAGE = 1000

/** Fetches every row of a query in pages of 1000 (PostgREST's default max rows). */
export async function fetchAllPages<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: PostgrestError | null }>,
): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE) {
    const result = await page(from, from + PAGE - 1)
    if (result.error) throw result.error
    const batch = result.data ?? []
    rows.push(...batch)
    if (batch.length < PAGE) return rows
  }
}
