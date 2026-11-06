import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import type { TablesUpdate } from '../../lib/database.types'
import { shiftISODate, toISODate } from '../../lib/dates'
import { rollbackList, updateList, upsertById, type ListSnapshot } from '../../lib/optimistic'
import { mutationKeys, queryKeys } from '../../lib/queryKeys'
import { supabase } from '../../lib/supabase'
import { fetchAllPages, unwrap } from '../../lib/supabaseResult'
import type { Meal } from './mealsLogic'

/** Enough history for the day arrows and for "Recientes". */
const HISTORY_DAYS = 90

const COLUMNS =
  'id, date, slot, name, brand, barcode, amount_g, kcal, protein_g, carbs_g, fat_g, kcal_100g, protein_100g, carbs_100g, fat_100g, created_at'

export function useMeals() {
  return useQuery({
    queryKey: queryKeys.meals,
    queryFn: () => {
      const since = shiftISODate(toISODate(new Date()), -HISTORY_DAYS)
      return fetchAllPages<Meal>((from, to) =>
        supabase.from('meals').select(COLUMNS).gte('date', since).order('date').order('created_at').range(from, to),
      )
    },
  })
}

export type NewMeal = Omit<Meal, 'created_at'>
export interface MealPatch {
  id: string
  patch: Pick<TablesUpdate<'meals'>, 'slot' | 'amount_g' | 'kcal' | 'protein_g' | 'carbs_g' | 'fat_g' | 'name'>
}

type Snapshot = ListSnapshot<Meal>

export const useAddMeal = () => useMutation<unknown, Error, NewMeal, Snapshot>({ mutationKey: mutationKeys.addMeal })
export const useUpdateMeal = () => useMutation<unknown, Error, MealPatch, Snapshot>({ mutationKey: mutationKeys.updateMeal })
export const useDeleteMeal = () => useMutation<unknown, Error, { id: string }, Snapshot>({ mutationKey: mutationKeys.deleteMeal })

/** Registered up front so meals logged offline (no signal in the canteen) are sent once the app is back online. */
export function registerMealMutations(qc: QueryClient) {
  const refresh = () => void qc.invalidateQueries({ queryKey: queryKeys.meals })
  const rollback = (_e: Error, _v: unknown, ctx?: Snapshot) => rollbackList(qc, ctx)

  qc.setMutationDefaults(mutationKeys.addMeal, {
    // upsert on the client-generated id makes a replayed offline insert idempotent
    mutationFn: async (meal: NewMeal) => unwrap(await supabase.from('meals').upsert(meal)),
    onMutate: (meal: NewMeal) =>
      updateList<Meal>(qc, queryKeys.meals, (old) => upsertById(old, { ...meal, created_at: new Date().toISOString() })),
    onError: rollback,
    onSettled: refresh,
  })

  qc.setMutationDefaults(mutationKeys.updateMeal, {
    mutationFn: async ({ id, patch }: MealPatch) => unwrap(await supabase.from('meals').update(patch).eq('id', id)),
    onMutate: ({ id, patch }: MealPatch) =>
      updateList<Meal>(qc, queryKeys.meals, (old) => old.map((m) => (m.id === id ? { ...m, ...patch } : m))),
    onError: rollback,
    onSettled: refresh,
  })

  qc.setMutationDefaults(mutationKeys.deleteMeal, {
    mutationFn: async ({ id }: { id: string }) => unwrap(await supabase.from('meals').delete().eq('id', id)),
    onMutate: ({ id }: { id: string }) => updateList<Meal>(qc, queryKeys.meals, (old) => old.filter((m) => m.id !== id)),
    onError: rollback,
    onSettled: refresh,
  })
}

export function useSaveProteinGoal() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ profileId, goal }: { profileId: string; goal: number | null }) =>
      unwrap(await supabase.from('profiles').update({ protein_goal_g: goal }).eq('id', profileId)),
    onSettled: () => void qc.invalidateQueries({ queryKey: queryKeys.profile }),
  })
}
