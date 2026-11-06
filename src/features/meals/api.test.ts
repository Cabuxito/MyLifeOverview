import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'
import { mutationKeys, queryKeys } from '../../lib/queryKeys'
import { registerMealMutations, type NewMeal } from './api'
import type { Meal } from './mealsLogic'

const db = vi.hoisted(() => ({ upsert: vi.fn(), del: vi.fn(), eq: vi.fn() }))
vi.mock('../../lib/supabase', () => ({
  supabase: {
    from: (table: string) => {
      if (table !== 'meals') throw new Error(table)
      return { upsert: db.upsert, delete: () => ({ eq: db.eq }) }
    },
  },
}))

const row: NewMeal = {
  id: '11111111-1111-4111-8111-111111111111',
  date: '2026-11-06',
  slot: 'comida',
  name: 'Skyr',
  brand: null,
  barcode: null,
  amount_g: 200,
  kcal: 126,
  protein_g: 22,
  carbs_g: null,
  fat_g: null,
  kcal_100g: 63,
  protein_100g: 11,
  carbs_100g: null,
  fat_100g: null,
}

describe('meal mutations', () => {
  it('shows a new meal at once and upserts it by id (safe to replay after being offline)', async () => {
    const qc = new QueryClient()
    registerMealMutations(qc)
    qc.setQueryData<Meal[]>(queryKeys.meals, [])
    let resolve!: (v: unknown) => void
    db.upsert.mockReturnValue(new Promise((r) => (resolve = r)))

    const mutation = qc.getMutationCache().build(qc, { mutationKey: mutationKeys.addMeal })
    const done = mutation.execute(row)
    await vi.waitFor(() => expect(qc.getQueryData<Meal[]>(queryKeys.meals)).toHaveLength(1))
    expect(db.upsert).toHaveBeenCalledWith(row)
    resolve({ data: null, error: null })
    await done
  })

  it('puts a deleted meal back when the server refuses', async () => {
    const qc = new QueryClient()
    registerMealMutations(qc)
    const existing = { ...row, created_at: '2026-11-06T12:00:00Z' }
    qc.setQueryData<Meal[]>(queryKeys.meals, [existing])
    db.eq.mockResolvedValue({ data: null, error: { message: 'nope', code: '42501' } })

    const mutation = qc.getMutationCache().build(qc, { mutationKey: mutationKeys.deleteMeal })
    await expect(mutation.execute({ id: row.id })).rejects.toBeTruthy()
    expect(qc.getQueryData<Meal[]>(queryKeys.meals)).toEqual([existing])
  })
})
