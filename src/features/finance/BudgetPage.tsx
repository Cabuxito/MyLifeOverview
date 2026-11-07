import { useState } from 'react'
import { Link } from 'react-router'
import { ListSkeleton, LoadError } from '../../components/LoadStates'
import { PageHeader } from '../../components/PageHeader'
import { useNow } from '../../lib/useNow'
import { useDeleteBudget, useSaveBudget } from './api'
import {
  budgetProgress,
  formatMoney,
  monthKey,
  monthSummary,
  parseAmount,
  shiftMonth,
  type Budget,
  type FinanceCategory,
} from './financeLogic'
import { BudgetBar } from './financeUi'
import { useFinanceData } from './useFinanceData'

export function BudgetPage() {
  const key = monthKey(useNow())
  const data = useFinanceData()

  const header = (
    <PageHeader
      title="Presupuesto"
      eyebrow="Dinero"
      action={
        <Link to="/dinero" className="pb-1 text-sm font-semibold text-cyan">
          ‹ Volver
        </Link>
      }
    />
  )
  if (data.isPending) return (<>{header}<ListSkeleton /></>)
  if (data.isError) return (<>{header}<LoadError onRetry={data.refetch} /></>)

  const summary = monthSummary(data.transactions, data.categoryById, key)
  const progress = budgetProgress(data.budgets, summary.byCategory)
  const lastMonth = monthSummary(data.transactions, data.categoryById, shiftMonth(key, -1))
  const budgetByCategory = new Map(data.budgets.map((b) => [b.category_id, b]))

  return (
    <>
      {header}
      <div className="space-y-4 pb-4">
        <section className="mx-5 rounded-3xl border border-line bg-surface p-4">
          <p className="text-xs font-semibold tracking-wider text-muted uppercase">Este mes</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums">
            {formatMoney(progress.totalSpent, { whole: true })}
            <span className="text-base font-medium text-muted"> de {formatMoney(progress.totalBudget, { whole: true })}</span>
          </p>
          {data.budgets.length > 0 && <BudgetBar spent={progress.totalSpent} budget={progress.totalBudget} />}
          <p className="mt-3 text-sm text-muted">
            Si terminas el mes sin pasarte del total: <b className="text-lime">+100 XP</b>. Si además entra más de lo que sale:{' '}
            <b className="text-lime">+50 XP</b>.
          </p>
        </section>

        <ul className="mx-5 divide-y divide-line rounded-3xl border border-line bg-surface px-4">
          {data.expenseCategories.map((c) => (
            <BudgetRow
              key={c.id}
              category={c}
              budget={budgetByCategory.get(c.id)}
              spent={summary.byCategory.get(c.id) ?? 0}
              lastMonth={lastMonth.byCategory.get(c.id) ?? 0}
            />
          ))}
        </ul>
      </div>
    </>
  )
}

function BudgetRow({ category, budget, spent, lastMonth }: { category: FinanceCategory; budget?: Budget; spent: number; lastMonth: number }) {
  const save = useSaveBudget()
  const remove = useDeleteBudget()
  const [text, setText] = useState(budget ? String(budget.monthly_amount).replace('.', ',') : '')
  const [invalid, setInvalid] = useState(false)
  const inputId = `budget-${category.id}`

  const commit = () => {
    const trimmed = text.trim()
    if (!trimmed) {
      setInvalid(false)
      if (budget) remove.mutate({ id: budget.id })
      return
    }
    const amount = parseAmount(trimmed)
    if (amount === null) return setInvalid(true)
    setInvalid(false)
    if (amount !== budget?.monthly_amount) {
      save.mutate({ id: budget?.id ?? crypto.randomUUID(), categoryId: category.id, monthlyAmount: amount })
    }
  }

  return (
    <li className="py-3">
      <div className="flex items-center gap-3">
        <span className="text-xl" aria-hidden="true">
          {category.icon}
        </span>
        <label htmlFor={inputId} className="min-w-0 flex-1">
          <span className="block font-medium">{category.name}</span>
          <span className="text-xs text-muted tabular-nums">
            Este mes {formatMoney(spent, { whole: true })}
            {lastMonth > 0 && ` · mes pasado ${formatMoney(lastMonth, { whole: true })}`}
          </span>
        </label>
        <div className="flex items-center gap-1.5">
          <input
            id={inputId}
            inputMode="decimal"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
            placeholder="–"
            aria-invalid={invalid}
            aria-describedby={invalid ? `${inputId}-error` : undefined}
            className={`w-24 rounded-xl border bg-surface-2 px-3 py-2 text-right text-base tabular-nums ${
              invalid ? 'border-danger' : 'border-line'
            }`}
          />
          <span className="text-sm text-muted">kr</span>
        </div>
      </div>
      {invalid && (
        <p id={`${inputId}-error`} className="mt-1 text-right text-xs text-danger">
          Escribe un importe, por ejemplo 2.500
        </p>
      )}
      {budget && <BudgetBar spent={spent} budget={budget.monthly_amount} />}
    </li>
  )
}
