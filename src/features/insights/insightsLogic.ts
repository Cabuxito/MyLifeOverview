import { fromISODate, isoWeekday, shiftISODate, toISODate } from '../../lib/dates'
import { formatMoney } from '../finance/financeLogic'
import { isDoneOn, isScheduledOn } from '../habits/habitLogic'

/** Weeks of history each pattern looks at (complete days only: today is still in progress). */
export const WINDOW_WEEKS = 12
/** Days needed in each group before a difference is worth mentioning. */
export const MIN_DAYS = 4

export interface Insight {
  id: string
  icon: string
  /** one plain sentence: "La noche después de entrenar duermes 40 min más." */
  title: string
  /** the numbers behind it */
  detail: string
  /** effect size scaled to 0..1, for ordering */
  strength: number
}

export interface InsightSources {
  todayIso: string
  health?: Array<{ date: string; sleep_hours: number | null; mood: number | null; energy: number | null; steps: number | null }>
  workouts?: Array<{ started_at: string; ended_at: string | null }>
  habits?: Array<{ id: string; days_of_week: number[]; target_per_day: number; created_at: string; archived_at: string | null }>
  habitLogs?: Array<{ habit_id: string; date: string; count: number }>
  transactions?: Array<{ booking_date: string; amount: number; status: string; category_id: string | null }>
  /** category id → kind ('expense' | 'income' | 'transfer') */
  categoryKinds?: Map<string, string>
  /** fixed costs (rent, bills, subscriptions): they land on set dates and say nothing about spending habits */
  fixedCategoryIds?: Set<string>
}

/** Category codes treated as fixed costs by the spending pattern. */
export const FIXED_COST_CODES = ['housing', 'bills', 'subscriptions']

const WEEKDAYS_PLURAL = ['', 'los lunes', 'los martes', 'los miércoles', 'los jueves', 'los viernes', 'los sábados', 'los domingos']

const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length
const one = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 1 })
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const days = (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`
const kr = (n: number) => formatMoney(n, { whole: true })

/** [first, last] ISO dates of the window: the WINDOW_WEEKS weeks before today. */
export function windowOf(todayIso: string): [string, string] {
  return [shiftISODate(todayIso, -WINDOW_WEEKS * 7), shiftISODate(todayIso, -1)]
}

const inWindow = (iso: string, [from, to]: [string, string]) => iso >= from && iso <= to

/** Local dates with a finished workout. */
export function workoutDates(workouts: InsightSources['workouts']): Set<string> {
  return new Set((workouts ?? []).filter((w) => w.ended_at).map((w) => toISODate(new Date(w.started_at))))
}

/** Splits values into two groups and describes the difference, or null when there is too little data or no real gap. */
function compare(a: number[], b: number[], minGap: number) {
  if (a.length < MIN_DAYS || b.length < MIN_DAYS) return null
  const diff = mean(a) - mean(b)
  if (Math.abs(diff) < minGap) return null
  return { diff, meanA: mean(a), meanB: mean(b), nA: a.length, nB: b.length }
}

/** Sleep the night after a workout vs other nights. A check-in's sleep_hours is the night before its date. */
function sleepAfterTraining(s: InsightSources, win: [string, string], trained: Set<string>): Insight | null {
  const after: number[] = []
  const other: number[] = []
  for (const h of s.health ?? []) {
    if (h.sleep_hours == null || !inWindow(h.date, win)) continue
    ;(trained.has(shiftISODate(h.date, -1)) ? after : other).push(Number(h.sleep_hours))
  }
  const c = compare(after, other, 0.25)
  if (!c) return null
  const min = Math.round(Math.abs(c.diff) * 60)
  return {
    id: 'sleep-after-training',
    icon: '😴',
    title: `La noche después de entrenar duermes ${min} min ${c.diff > 0 ? 'más' : 'menos'}.`,
    detail: `${one(c.meanA)} h tras entrenar (${days(c.nA)}) frente a ${one(c.meanB)} h el resto (${days(c.nB)}).`,
    strength: Math.min(1, Math.abs(c.diff) / 1.5),
  }
}

function moodOnTrainingDays(s: InsightSources, win: [string, string], trained: Set<string>): Insight | null {
  const on: number[] = []
  const off: number[] = []
  for (const h of s.health ?? []) {
    if (h.mood == null || !inWindow(h.date, win)) continue
    ;(trained.has(h.date) ? on : off).push(h.mood)
  }
  const c = compare(on, off, 0.3)
  if (!c) return null
  return {
    id: 'mood-training',
    icon: c.diff > 0 ? '🙂' : '😕',
    title: c.diff > 0 ? 'Los días que entrenas estás de mejor ánimo.' : 'Los días que entrenas tu ánimo es más bajo.',
    detail: `Ánimo medio ${one(c.meanA)}/5 entrenando (${days(c.nA)}) y ${one(c.meanB)}/5 sin entrenar (${days(c.nB)}).`,
    strength: Math.min(1, Math.abs(c.diff) / 1.5),
  }
}

function energyAfterGoodSleep(s: InsightSources, win: [string, string]): Insight | null {
  const good: number[] = []
  const short: number[] = []
  for (const h of s.health ?? []) {
    if (h.energy == null || h.sleep_hours == null || !inWindow(h.date, win)) continue
    if (h.sleep_hours >= 7.5) good.push(h.energy)
    else if (h.sleep_hours < 6.5) short.push(h.energy)
  }
  const c = compare(good, short, 0.3)
  if (!c) return null
  return {
    id: 'energy-sleep',
    icon: '⚡',
    title:
      c.diff > 0
        ? `Con 7 h y media de sueño o más tienes ${one(c.diff)} puntos más de energía.`
        : 'Curiosamente, dormir más no te da más energía al día siguiente.',
    detail: `Energía ${one(c.meanA)}/5 tras dormir bien (${days(c.nA)}) y ${one(c.meanB)}/5 tras dormir menos de 6 h y media (${days(c.nB)}).`,
    strength: Math.min(1, Math.abs(c.diff) / 1.5),
  }
}

function moodAndSteps(s: InsightSources, win: [string, string]): Insight | null {
  const active: number[] = []
  const quiet: number[] = []
  for (const h of s.health ?? []) {
    if (h.mood == null || h.steps == null || !inWindow(h.date, win)) continue
    if (h.steps >= 8000) active.push(h.mood)
    else if (h.steps <= 5000) quiet.push(h.mood)
  }
  const c = compare(active, quiet, 0.3)
  if (!c) return null
  return {
    id: 'mood-steps',
    icon: '🚶',
    title: c.diff > 0 ? 'Cuando caminas más de 8.000 pasos, tu ánimo sube.' : 'Los días de muchos pasos tu ánimo es algo más bajo.',
    detail: `Ánimo ${one(c.meanA)}/5 con más de 8.000 pasos (${days(c.nA)}) y ${one(c.meanB)}/5 con menos de 5.000 (${days(c.nB)}).`,
    strength: Math.min(1, Math.abs(c.diff) / 1.5),
  }
}

/** The weekday you spend most on, compared with an average day (transfers, income and fixed costs left out). */
function spendingByWeekday(s: InsightSources, win: [string, string]): Insight | null {
  const kinds = s.categoryKinds ?? new Map<string, string>()
  const spentOn = new Map<string, number>()
  let any = false
  for (const tx of s.transactions ?? []) {
    if (tx.status !== 'booked' || !inWindow(tx.booking_date, win)) continue
    const kind = (tx.category_id && kinds.get(tx.category_id)) || 'expense'
    if (kind !== 'expense' || (tx.category_id && s.fixedCategoryIds?.has(tx.category_id))) continue
    any = true
    spentOn.set(tx.booking_date, (spentOn.get(tx.booking_date) ?? 0) - Number(tx.amount))
  }
  if (!any) return null
  const perWeekday = Array.from({ length: 8 }, () => [] as number[])
  for (let d = win[0]; d <= win[1]; d = shiftISODate(d, 1)) perWeekday[isoWeekday(fromISODate(d))].push(spentOn.get(d) ?? 0)
  const allDays = perWeekday.flat()
  const overall = mean(allDays)
  if (overall <= 0) return null
  let top = 1
  for (let w = 2; w <= 7; w++) if (mean(perWeekday[w]) > mean(perWeekday[top])) top = w
  const ratio = mean(perWeekday[top]) / overall
  if (ratio < 1.4) return null
  const how = ratio >= 1.9 && ratio < 2.2 ? 'el doble que' : ratio >= 2.2 ? `${one(ratio)} veces más que` : `un ${Math.round((ratio - 1) * 100)} % más que`
  return {
    id: 'spend-weekday',
    icon: '💸',
    title: `${capitalize(WEEKDAYS_PLURAL[top])} gastas ${how} un día normal.`,
    detail: `${kr(mean(perWeekday[top]))} de media ${WEEKDAYS_PLURAL[top]} frente a ${kr(overall)} al día en las últimas ${WINDOW_WEEKS} semanas, sin contar alquiler, facturas ni suscripciones.`,
    strength: Math.min(1, (ratio - 1) / 2),
  }
}

/** The weekday your habits slip, compared with the rest of the week. */
function habitsByWeekday(s: InsightSources, win: [string, string]): Insight | null {
  const logs = new Map<string, Map<string, number>>()
  for (const l of s.habitLogs ?? []) {
    let m = logs.get(l.habit_id)
    if (!m) logs.set(l.habit_id, (m = new Map()))
    m.set(l.date, l.count)
  }
  const scheduled = Array(8).fill(0)
  const done = Array(8).fill(0)
  for (const h of s.habits ?? []) {
    const start = toISODate(new Date(h.created_at))
    const end = h.archived_at ? toISODate(new Date(h.archived_at)) : null
    for (let d = win[0] > start ? win[0] : start; d <= win[1]; d = shiftISODate(d, 1)) {
      if (end && d >= end) break
      if (!isScheduledOn(h, d)) continue
      const w = isoWeekday(fromISODate(d))
      scheduled[w]++
      if (isDoneOn(h, logs.get(h.id) ?? new Map(), d)) done[w]++
    }
  }
  const rate = (w: number) => done[w] / scheduled[w]
  const valid = [1, 2, 3, 4, 5, 6, 7].filter((w) => scheduled[w] >= 6)
  if (valid.length < 4) return null
  const worst = valid.reduce((a, b) => (rate(b) < rate(a) ? b : a))
  const others = valid.filter((w) => w !== worst)
  const restRate = others.reduce((s2, w) => s2 + done[w], 0) / others.reduce((s2, w) => s2 + scheduled[w], 0)
  const gap = restRate - rate(worst)
  if (gap < 0.2) return null
  return {
    id: 'habits-weekday',
    icon: '📅',
    title: `${capitalize(WEEKDAYS_PLURAL[worst])} es cuando más te cuestan los hábitos.`,
    detail: `Cumples el ${Math.round(rate(worst) * 100)} % ${WEEKDAYS_PLURAL[worst]} frente al ${Math.round(restRate * 100)} % el resto de la semana.`,
    strength: Math.min(1, gap / 0.6),
  }
}

/** Habits on training days vs rest days. */
function habitsOnTrainingDays(s: InsightSources, win: [string, string], trained: Set<string>): Insight | null {
  const logs = new Map<string, Map<string, number>>()
  for (const l of s.habitLogs ?? []) {
    let m = logs.get(l.habit_id)
    if (!m) logs.set(l.habit_id, (m = new Map()))
    m.set(l.date, l.count)
  }
  const on: number[] = []
  const off: number[] = []
  for (let d = win[0]; d <= win[1]; d = shiftISODate(d, 1)) {
    let sch = 0
    let ok = 0
    for (const h of s.habits ?? []) {
      if (toISODate(new Date(h.created_at)) > d || (h.archived_at && toISODate(new Date(h.archived_at)) <= d)) continue
      if (!isScheduledOn(h, d)) continue
      sch++
      if (isDoneOn(h, logs.get(h.id) ?? new Map(), d)) ok++
    }
    if (sch) (trained.has(d) ? on : off).push(ok / sch)
  }
  const c = compare(on, off, 0.15)
  if (!c) return null
  return {
    id: 'habits-training',
    icon: '🔗',
    title: c.diff > 0 ? 'Los días que entrenas también cumples más hábitos.' : 'Los días que entrenas descuidas un poco los hábitos.',
    detail: `${Math.round(c.meanA * 100)} % de hábitos cumplidos entrenando (${days(c.nA)}) y ${Math.round(c.meanB * 100)} % sin entrenar (${days(c.nB)}).`,
    strength: Math.min(1, Math.abs(c.diff) / 0.5),
  }
}

/** Every pattern strong enough to mention, most striking first. */
export function findInsights(s: InsightSources): Insight[] {
  const win = windowOf(s.todayIso)
  const trained = workoutDates(s.workouts)
  return [
    sleepAfterTraining(s, win, trained),
    moodOnTrainingDays(s, win, trained),
    energyAfterGoodSleep(s, win),
    moodAndSteps(s, win),
    spendingByWeekday(s, win),
    habitsByWeekday(s, win),
    habitsOnTrainingDays(s, win, trained),
  ]
    .filter((i): i is Insight => i !== null)
    .sort((a, b) => b.strength - a.strength)
}
