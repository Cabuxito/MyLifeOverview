import { QueryClient } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mutationKeys } from '../../lib/queryKeys'
import { registerGymMutations, type WorkoutDraft } from './api'

const { upsert, update, eq } = vi.hoisted(() => ({ upsert: vi.fn(), update: vi.fn(), eq: vi.fn() }))
vi.mock('../../lib/supabase', () => ({ supabase: { from: () => ({ upsert, update }) } }))

function setup() {
  const qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  registerGymMutations(qc)
  return (vars: WorkoutDraft) => qc.getMutationCache().build(qc, { mutationKey: mutationKeys.saveWorkout }).execute(vars)
}

describe('saveWorkout mutation', () => {
  beforeEach(() => {
    upsert.mockReset().mockResolvedValue({ data: null, error: null })
    eq.mockReset().mockResolvedValue({ data: null, error: null })
    update.mockReset().mockReturnValue({ eq })
  })

  it('creates the workout with an idempotent upsert', async () => {
    const run = setup()
    await run({ id: 'w1', name: 'Entreno libre', started_at: '2026-11-03T18:00:00.000Z' })
    expect(upsert).toHaveBeenCalledWith({ id: 'w1', name: 'Entreno libre', started_at: '2026-11-03T18:00:00.000Z' })
    expect(update).not.toHaveBeenCalled()
  })

  // Regression: an upsert of {id, ended_at} proposes an INSERT row whose started_at defaults to now(), and
  // Postgres rejects it on "ended_at >= started_at" before resolving the conflict, so finishing never saved.
  it('finishes the workout with a plain update so the insert defaults never apply', async () => {
    const run = setup()
    await run({ id: 'w1', ended_at: '2026-11-03T19:00:00.000Z' })
    expect(upsert).not.toHaveBeenCalled()
    expect(update).toHaveBeenCalledWith({ ended_at: '2026-11-03T19:00:00.000Z' })
    expect(eq).toHaveBeenCalledWith('id', 'w1')
  })
})
