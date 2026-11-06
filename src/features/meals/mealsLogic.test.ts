import { describe, expect, it } from 'vitest'
import {
  dayTotals,
  mealRow,
  mealsBySlot,
  parseDecimal,
  recentFoods,
  scaleTotals,
  slotForHour,
  suggestedProteinGoal,
  type Meal,
} from './mealsLogic'

const meal = (over: Partial<Meal>): Meal => ({
  id: crypto.randomUUID(),
  date: '2026-11-06',
  slot: 'comida',
  name: 'Algo',
  brand: null,
  barcode: null,
  amount_g: null,
  kcal: null,
  protein_g: 0,
  carbs_g: null,
  fat_g: null,
  kcal_100g: null,
  protein_100g: null,
  carbs_100g: null,
  fat_100g: null,
  created_at: '2026-11-06T12:00:00Z',
  ...over,
})

describe('slotForHour', () => {
  it('guesses the meal from the time of day', () => {
    expect(slotForHour(8)).toBe('desayuno')
    expect(slotForHour(13)).toBe('comida')
    expect(slotForHour(17)).toBe('picoteo')
    expect(slotForHour(21)).toBe('cena')
  })
})

describe('parseDecimal', () => {
  it('accepts a decimal comma', () => {
    expect(parseDecimal('30,5')).toBe(30.5)
    expect(parseDecimal(' 12 ')).toBe(12)
    expect(parseDecimal('')).toBeNull()
    expect(parseDecimal('abc')).toBeNull()
  })
})

describe('scaleTotals', () => {
  it('scales per-100 g values to the amount eaten, keeping unknowns unknown', () => {
    expect(scaleTotals({ kcal: 63, protein: 11, carbs: 4, fat: null }, 250)).toEqual({ kcal: 157.5, protein: 27.5, carbs: 10, fat: null })
    expect(scaleTotals({ kcal: 100, protein: null, carbs: null, fat: null }, 50).protein).toBe(0)
  })
})

describe('day totals and slots', () => {
  const meals = [
    meal({ slot: 'cena', protein_g: 40, kcal: 500.4, created_at: '2026-11-06T19:00:00Z' }),
    meal({ slot: 'desayuno', protein_g: 30.25, kcal: 200, carbs_g: 10, fat_g: 2, created_at: '2026-11-06T08:00:00Z' }),
    meal({ slot: 'desayuno', protein_g: 5, created_at: '2026-11-06T08:30:00Z', name: 'Café' }),
    meal({ date: '2026-11-05', protein_g: 99 }),
  ]

  it('adds up the day only', () => {
    expect(dayTotals(meals, '2026-11-06')).toEqual({ kcal: 700, protein: 75.3, carbs: 10, fat: 2, count: 3 })
    expect(dayTotals(meals, '2026-11-04').count).toBe(0)
  })

  it('groups by slot in the order of the day', () => {
    const groups = mealsBySlot(meals, '2026-11-06')
    expect(groups.map((g) => g.slot.id)).toEqual(['desayuno', 'comida', 'cena', 'picoteo'])
    expect(groups[0].meals.map((m) => m.protein_g)).toEqual([30.25, 5])
    expect(groups[1].meals).toHaveLength(0)
  })
})

describe('recentFoods', () => {
  it('lists each food once, most recent first, remembering the last amount', () => {
    const recents = recentFoods([
      meal({ name: 'Skyr', brand: 'Arla', barcode: '5711953068881', amount_g: 250, protein_g: 27.5, kcal_100g: 63, protein_100g: 11, created_at: '2026-11-04T08:00:00Z' }),
      meal({ name: 'Skyr', brand: 'Arla', barcode: '5711953068881', amount_g: 150, protein_g: 16.5, kcal_100g: 63, protein_100g: 11, created_at: '2026-11-06T08:00:00Z' }),
      meal({ name: 'Batido ', protein_g: 30, created_at: '2026-11-05T08:00:00Z' }),
      meal({ name: 'batido', protein_g: 25, created_at: '2026-11-01T08:00:00Z' }),
    ])
    expect(recents.map((r) => r.food.name)).toEqual(['Skyr', 'Batido '])
    expect(recents[0].last.amount_g).toBe(150)
    expect(recents[0].food.per100).toEqual({ kcal: 63, protein: 11, carbs: null, fat: null })
    expect(recents[1].food.per100).toBeNull() // typed in: re-adding repeats the totals
    expect(recents[1].last.protein_g).toBe(30)
  })
})

describe('suggestedProteinGoal', () => {
  it('is 1.6 g per kg rounded to 5 g, with a default without a weight', () => {
    expect(suggestedProteinGoal(82)).toBe(130)
    expect(suggestedProteinGoal(null)).toBe(120)
    expect(suggestedProteinGoal(400)).toBe(400)
  })
})

describe('mealRow', () => {
  it('keeps per-100 g values only for a product with an amount', () => {
    const food = { name: '  Skyr ', brand: 'Arla', barcode: '5711953068881', per100: { kcal: 63, protein: 11, carbs: 4, fat: 0.2 }, servingG: null }
    const row = mealRow({ id: 'x', date: '2026-11-06', slot: 'comida', food, amountG: 200, totals: scaleTotals(food.per100, 200) })
    expect(row).toMatchObject({ name: 'Skyr', amount_g: 200, protein_g: 22, kcal: 126, protein_100g: 11, kcal_100g: 63 })

    const typed = mealRow({
      id: 'y',
      date: '2026-11-06',
      slot: 'cena',
      food: { name: 'Tortilla', brand: '', barcode: null, per100: null, servingG: null },
      amountG: null,
      totals: { protein: 20, kcal: 300, carbs: null, fat: null },
    })
    expect(typed).toMatchObject({ brand: null, amount_g: null, protein_100g: null, kcal_100g: null, protein_g: 20 })
  })
})
