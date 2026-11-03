import { differenceInCalendarDays } from 'date-fns'

export interface FinanceTransaction {
  id: string
  account_id: string
  booking_date: string
  amount: number
  currency: string
  description: string | null
  counterparty: string | null
  status: string
  category_id: string | null
  category_source: string
}

export interface FinanceCategory {
  id: string
  code: string | null
  name: string
  icon: string
  kind: string
  sort_order: number
}

export interface Budget {
  id: string
  category_id: string
  monthly_amount: number
}

/** Same normalization as public.normalize_bank_text (without the padding), used for search. */
export function normalizeText(text: string | null | undefined): string {
  return (text ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9æøåäöüé&']+/g, ' ')
    .trim()
}

/** What to call a transaction in lists: the counterparty when the bank gives one, else its description. */
export function merchantLabel(tx: Pick<FinanceTransaction, 'counterparty' | 'description'>): string {
  return tx.counterparty?.trim() || tx.description?.trim() || 'Movimiento'
}

export function matchesSearch(tx: FinanceTransaction, query: string): boolean {
  const q = normalizeText(query)
  if (!q) return true
  return normalizeText(`${tx.counterparty ?? ''} ${tx.description ?? ''}`).includes(q)
}

/** "2026-11" for an ISO date or a Date. */
export function monthKey(date: string | Date): string {
  if (typeof date === 'string') return date.slice(0, 7)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function shiftMonth(key: string, delta: number): string {
  const [y, m] = key.split('-').map(Number)
  const d = new Date(y, m - 1 + delta, 1)
  return monthKey(d)
}

export const inMonth = (tx: Pick<FinanceTransaction, 'booking_date'>, key: string) => tx.booking_date.startsWith(key)

const kindOf = (tx: FinanceTransaction, categories: Map<string, FinanceCategory>) =>
  (tx.category_id && categories.get(tx.category_id)?.kind) || 'expense'

export interface MonthSummary {
  /** money out in expense categories, positive number (refunds in those categories reduce it) */
  spent: number
  income: number
  /** income minus spending, transfers between own accounts excluded (the +50 XP "saving" rule) */
  net: number
  /** category id → spent in that category this month (expense categories only) */
  byCategory: Map<string, number>
}

/** Booked transactions of one month. Mirrors private.close_finance_month. */
export function monthSummary(
  transactions: FinanceTransaction[],
  categories: Map<string, FinanceCategory>,
  key: string,
): MonthSummary {
  let spent = 0
  let income = 0
  let net = 0
  const byCategory = new Map<string, number>()
  for (const tx of transactions) {
    if (tx.status !== 'booked' || !inMonth(tx, key)) continue
    const kind = kindOf(tx, categories)
    if (kind === 'transfer') continue
    net += tx.amount
    if (kind === 'income') {
      income += tx.amount
    } else {
      spent -= tx.amount
      const id = tx.category_id ?? 'none'
      byCategory.set(id, (byCategory.get(id) ?? 0) - tx.amount)
    }
  }
  return { spent: round2(spent), income: round2(income), net: round2(net), byCategory }
}

export interface BudgetLine {
  budget: Budget
  spent: number
  /** spent / budget, can exceed 1 */
  ratio: number
}

export interface BudgetProgress {
  lines: BudgetLine[]
  totalBudget: number
  totalSpent: number
  /** the +100 XP rule: spending in budgeted categories ≤ the sum of those budgets */
  within: boolean
}

export function budgetProgress(budgets: Budget[], byCategory: Map<string, number>): BudgetProgress {
  const lines = budgets.map((budget) => {
    const spent = round2(byCategory.get(budget.category_id) ?? 0)
    return { budget, spent, ratio: budget.monthly_amount > 0 ? spent / budget.monthly_amount : 0 }
  })
  const totalBudget = round2(budgets.reduce((s, b) => s + b.monthly_amount, 0))
  const totalSpent = round2(lines.reduce((s, l) => s + l.spent, 0))
  return { lines, totalBudget, totalSpent, within: totalSpent <= totalBudget }
}

/** Average monthly spend per category over the `months` full months before `key` (a budget hint). */
export function averageMonthlySpend(
  transactions: FinanceTransaction[],
  categories: Map<string, FinanceCategory>,
  key: string,
  months = 3,
): Map<string, number> {
  const totals = new Map<string, number>()
  for (let i = 1; i <= months; i++) {
    for (const [id, value] of monthSummary(transactions, categories, shiftMonth(key, -i)).byCategory) {
      totals.set(id, (totals.get(id) ?? 0) + value)
    }
  }
  return new Map([...totals].map(([id, total]) => [id, round2(total / months)]))
}

export interface DayGroup {
  date: string
  items: FinanceTransaction[]
}

/** Newest day first, newest transaction first within a day (stable for equal dates). */
export function groupByDay(transactions: FinanceTransaction[]): DayGroup[] {
  const groups = new Map<string, FinanceTransaction[]>()
  for (const tx of [...transactions].sort((a, b) => b.booking_date.localeCompare(a.booking_date))) {
    const list = groups.get(tx.booking_date)
    if (list) list.push(tx)
    else groups.set(tx.booking_date, [tx])
  }
  return [...groups].map(([date, items]) => ({ date, items }))
}

/** Whole days until the bank consent expires (0 on the last day), or null if unknown. */
export function consentDaysLeft(validUntil: string | null, now: Date): number | null {
  if (!validUntil) return null
  return Math.max(0, differenceInCalendarDays(new Date(validUntil), now))
}

// es-ES only groups from five digits on ("9800" but "10.722"); money columns read better grouped always.
const NUMBER = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' })
const WHOLE = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0, useGrouping: 'always' })

/** "1.234,50 kr" (Danish kroner, Spanish number format); `whole` drops the øre; `signed` adds "+" to income. */
export function formatMoney(amount: number, opts: { whole?: boolean; signed?: boolean; currency?: string } = {}): string {
  const fmt = opts.whole ? WHOLE : NUMBER
  const sign = amount < 0 ? '−' : opts.signed && amount > 0 ? '+' : ''
  const unit = !opts.currency || opts.currency === 'DKK' ? 'kr' : opts.currency
  return `${sign}${fmt.format(Math.abs(amount))} ${unit}`
}

/** Parses "1.234,5" / "1234.5" / "1 234" typed by the user; null when it is not a positive amount. */
export function parseAmount(input: string): number | null {
  const cleaned = input.replace(/\s|kr/gi, '')
  if (!cleaned) return null
  // Spanish/Danish style: dots group thousands ("1.500"), comma is the decimal separator ("1.234,5")
  const normalized =
    cleaned.includes(',') || /^\d{1,3}(\.\d{3})+$/.test(cleaned) ? cleaned.replace(/\./g, '').replace(',', '.') : cleaned
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null
  const value = Number(normalized)
  return value > 0 && value <= 10_000_000 ? value : null
}

const round2 = (n: number) => Math.round(n * 100) / 100
