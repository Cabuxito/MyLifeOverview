import type { Tables } from '../../lib/database.types'

export type Meal = Omit<Tables<'meals'>, 'user_id'>

export const SLOTS = [
  { id: 'desayuno', label: 'Desayuno', icon: '🍳' },
  { id: 'comida', label: 'Comida', icon: '🍝' },
  { id: 'cena', label: 'Cena', icon: '🍲' },
  { id: 'picoteo', label: 'Picoteo', icon: '🍎' },
] as const

export type Slot = (typeof SLOTS)[number]['id']

export const slotLabel = (slot: string) => SLOTS.find((s) => s.id === slot)?.label ?? slot

/** The meal you are most likely logging at this hour. */
export function slotForHour(hour: number): Slot {
  if (hour < 11) return 'desayuno'
  if (hour < 16) return 'comida'
  if (hour < 19) return 'picoteo'
  return 'cena'
}

export interface Per100 {
  kcal: number | null
  protein: number | null
  carbs: number | null
  fat: number | null
}

/** Something that can be eaten: a product (with per-100 g values) or a typed-in dish (totals only). */
export interface Food {
  name: string
  brand: string | null
  barcode: string | null
  per100: Per100 | null
  /** Suggested amount in grams (the product's serving), if known. */
  servingG: number | null
}

export interface Totals {
  kcal: number | null
  protein: number
  carbs: number | null
  fat: number | null
}

export const round1 = (n: number) => Math.round(n * 10) / 10

/** "30,5" or "30.5" → 30.5; empty or not a number → null. */
export function parseDecimal(text: string): number | null {
  const trimmed = text.trim()
  if (trimmed === '') return null
  const n = Number(trimmed.replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

/** Totals for `grams` of a product. */
export function scaleTotals(per100: Per100, grams: number): Totals {
  const part = (v: number | null) => (v === null ? null : round1((v * grams) / 100))
  return { kcal: part(per100.kcal), protein: part(per100.protein) ?? 0, carbs: part(per100.carbs), fat: part(per100.fat) }
}

export interface DayTotals {
  kcal: number
  protein: number
  carbs: number
  fat: number
  count: number
}

export function dayTotals(meals: readonly Meal[], date: string): DayTotals {
  const totals: DayTotals = { kcal: 0, protein: 0, carbs: 0, fat: 0, count: 0 }
  for (const m of meals) {
    if (m.date !== date) continue
    totals.kcal += m.kcal ?? 0
    totals.protein += m.protein_g
    totals.carbs += m.carbs_g ?? 0
    totals.fat += m.fat_g ?? 0
    totals.count++
  }
  return { kcal: Math.round(totals.kcal), protein: round1(totals.protein), carbs: round1(totals.carbs), fat: round1(totals.fat), count: totals.count }
}

/** The day's meals per slot, in slot order, oldest first within a slot. */
export function mealsBySlot(meals: readonly Meal[], date: string): Array<{ slot: (typeof SLOTS)[number]; meals: Meal[] }> {
  const day = meals.filter((m) => m.date === date).sort((a, b) => a.created_at.localeCompare(b.created_at))
  return SLOTS.map((slot) => ({ slot, meals: day.filter((m) => m.slot === slot.id) }))
}

export interface RecentFood {
  key: string
  food: Food
  /** What was logged last time: re-adding repeats it. */
  last: Pick<Meal, 'amount_g' | 'kcal' | 'protein_g' | 'carbs_g' | 'fat_g' | 'slot'>
}

const foodKey = (m: Pick<Meal, 'barcode' | 'name' | 'brand'>) =>
  m.barcode ? `b:${m.barcode}` : `n:${m.name.trim().toLowerCase()}|${(m.brand ?? '').trim().toLowerCase()}`

/** Different foods logged before, most recent first: the fastest way to log what you eat every day. */
export function recentFoods(meals: readonly Meal[], limit = 20): RecentFood[] {
  const seen = new Set<string>()
  const out: RecentFood[] = []
  const newestFirst = [...meals].sort((a, b) => b.created_at.localeCompare(a.created_at))
  for (const m of newestFirst) {
    const key = foodKey(m)
    if (seen.has(key)) continue
    seen.add(key)
    const hasPer100 = m.amount_g !== null && (m.protein_100g !== null || m.kcal_100g !== null)
    out.push({
      key,
      food: {
        name: m.name,
        brand: m.brand,
        barcode: m.barcode,
        per100: hasPer100 ? { kcal: m.kcal_100g, protein: m.protein_100g, carbs: m.carbs_100g, fat: m.fat_100g } : null,
        servingG: m.amount_g,
      },
      last: { amount_g: m.amount_g, kcal: m.kcal, protein_g: m.protein_g, carbs_g: m.carbs_g, fat_g: m.fat_g, slot: m.slot },
    })
    if (out.length >= limit) break
  }
  return out
}

export const DEFAULT_PROTEIN_GOAL = 120

/** 1.6 g per kg of body weight (a common target when training), rounded to 5 g. */
export function suggestedProteinGoal(weightKg: number | null | undefined): number {
  if (!weightKg) return DEFAULT_PROTEIN_GOAL
  return Math.min(400, Math.max(20, Math.round((weightKg * 1.6) / 5) * 5))
}

/** Row to insert for a food and amount (product) or typed totals (no per-100 g values). */
export function mealRow(input: {
  id: string
  date: string
  slot: Slot
  food: Food
  amountG: number | null
  totals: Totals
}): Omit<Meal, 'created_at'> {
  const { food } = input
  const withPer100 = food.per100 !== null && input.amountG !== null
  return {
    id: input.id,
    date: input.date,
    slot: input.slot,
    name: food.name.trim().slice(0, 120),
    brand: food.brand?.trim().slice(0, 80) || null,
    barcode: food.barcode,
    amount_g: input.amountG,
    kcal: input.totals.kcal,
    protein_g: input.totals.protein,
    carbs_g: input.totals.carbs,
    fat_g: input.totals.fat,
    kcal_100g: withPer100 ? food.per100!.kcal : null,
    protein_100g: withPer100 ? food.per100!.protein : null,
    carbs_100g: withPer100 ? food.per100!.carbs : null,
    fat_100g: withPer100 ? food.per100!.fat : null,
  }
}

export const formatGrams = (n: number) => `${n.toLocaleString('es-ES', { maximumFractionDigits: 1 })} g`
