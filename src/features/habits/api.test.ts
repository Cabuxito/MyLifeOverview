import { QueryClient } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mutationKeys, queryKeys } from '../../lib/queryKeys'
import { registerHabitMutations, type HabitLog, type SetHabitCountVars } from './api'

const { upsert } = vi.hoisted(() => ({ upsert: vi.fn() }))
vi.mock('../../lib/supabase', () => ({ supabase: { from: () => ({ upsert }) } }))

function setup(initial: HabitLog[]) {
  const qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  registerHabitMutations(qc)
  qc.setQueryData(queryKeys.habitLogs, initial)
  const run = (vars: SetHabitCountVars) =>
    qc.getMutationCache().build(qc, { mutationKey: mutationKeys.setHabitCount }).execute(vars)
  return { qc, run }
}

describe('setHabitCount mutation', () => {
  beforeEach(() => upsert.mockReset())

  it('upserts on (habit_id, date) and updates the cache optimistically', async () => {
    let resolve!: (v: unknown) => void
    upsert.mockReturnValue(new Promise((r) => (resolve = r)))
    const { qc, run } = setup([{ habit_id: 'h1', date: '2026-11-01', count: 1 }])

    const pending = run({ habitId: 'h1', date: '2026-11-02', count: 1 })
    await vi.waitFor(() => expect(upsert).toHaveBeenCalled())

    expect(upsert.mock.calls[0][0]).toMatchObject({ habit_id: 'h1', date: '2026-11-02', count: 1 })
    expect(upsert.mock.calls[0][1]).toEqual({ onConflict: 'habit_id,date' })
    expect(qc.getQueryData<HabitLog[]>(queryKeys.habitLogs)).toHaveLength(2)

    resolve({ data: null, error: null })
    await pending
  })

  it('replaces the existing log for the same day instead of duplicating it', async () => {
    upsert.mockResolvedValue({ data: null, error: null })
    const { qc, run } = setup([{ habit_id: 'h1', date: '2026-11-02', count: 1 }])
    await run({ habitId: 'h1', date: '2026-11-02', count: 0 })
    expect(qc.getQueryData<HabitLog[]>(queryKeys.habitLogs)).toEqual([{ habit_id: 'h1', date: '2026-11-02', count: 0 }])
  })

  it('rolls the cache back when the server rejects the write', async () => {
    upsert.mockResolvedValue({ data: null, error: { message: 'new row violates row-level security policy' } })
    const initial = [{ habit_id: 'h1', date: '2026-11-01', count: 1 }]
    const { qc, run } = setup(initial)
    await expect(run({ habitId: 'h1', date: '2026-11-02', count: 1 })).rejects.toBeTruthy()
    expect(qc.getQueryData(queryKeys.habitLogs)).toEqual(initial)
  })
})
