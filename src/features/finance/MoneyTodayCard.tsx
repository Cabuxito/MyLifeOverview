import { Link } from 'react-router'
import { useNow } from '../../lib/useNow'
import { budgetProgress, formatMoney, monthKey, monthSummary } from './financeLogic'
import { BudgetBar } from './financeUi'
import { useFinanceData } from './useFinanceData'

/** Today's "Dinero" card: this month's spending against the budget. Hidden until a bank is connected. */
export function MoneyTodayCard() {
  const key = monthKey(useNow())
  const data = useFinanceData()
  if (data.isPending || data.isError || data.connections.length === 0) return null

  const summary = monthSummary(data.transactions, data.categoryById, key)
  const progress = budgetProgress(data.budgets, summary.byCategory)
  const hasBudget = data.budgets.length > 0
  const left = progress.totalBudget - progress.totalSpent

  return (
    <Link to="/dinero" className="mx-5 block rounded-3xl border border-line bg-surface p-4 active:bg-surface-2">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-wide text-muted uppercase">Dinero este mes</h2>
        <span className="text-xs font-semibold text-cyan">Ver</span>
      </div>
      <p className="mt-1 font-display text-2xl font-bold tabular-nums">
        {formatMoney(hasBudget ? progress.totalSpent : summary.spent, { whole: true })}
        {hasBudget && <span className="text-base font-medium text-muted"> de {formatMoney(progress.totalBudget, { whole: true })}</span>}
      </p>
      {hasBudget ? (
        <>
          <BudgetBar spent={progress.totalSpent} budget={progress.totalBudget} />
          <p className={`mt-2 text-sm ${left >= 0 ? 'text-muted' : 'font-semibold text-danger'}`}>
            {left >= 0 ? `Te quedan ${formatMoney(left, { whole: true })}` : `Te has pasado ${formatMoney(-left, { whole: true })}`}
          </p>
        </>
      ) : (
        <p className="mt-1 text-sm text-muted">Gastado hasta hoy. Crea un presupuesto para ganar XP al cerrar el mes.</p>
      )}
    </Link>
  )
}
