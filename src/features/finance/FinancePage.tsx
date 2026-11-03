import { formatDistanceToNow } from 'date-fns'
import { es } from 'date-fns/locale'
import { useState } from 'react'
import { Link } from 'react-router'
import { ListSkeleton, LoadError } from '../../components/LoadStates'
import { PageHeader } from '../../components/PageHeader'
import { ProgressRing } from '../../components/ProgressRing'
import { useNow } from '../../lib/useNow'
import { CategorySheet } from './CategorySheet'
import { ConnectBankCard } from './ConnectBankCard'
import {
  budgetProgress,
  consentDaysLeft,
  formatMoney,
  groupByDay,
  monthKey,
  monthSummary,
  type FinanceTransaction,
} from './financeLogic'
import { dayLabel, monthLabel } from './financeFormat'
import { BudgetBar } from './financeUi'
import { TransactionRow } from './TransactionRow'
import { useFinanceData } from './useFinanceData'

export function FinancePage() {
  const now = useNow()
  const key = monthKey(now)
  const data = useFinanceData()
  const [editing, setEditing] = useState<FinanceTransaction | null>(null)

  if (data.isPending) {
    return (
      <>
        <PageHeader title="Dinero" />
        <ListSkeleton />
      </>
    )
  }
  if (data.isError) {
    return (
      <>
        <PageHeader title="Dinero" />
        <LoadError onRetry={data.refetch} />
      </>
    )
  }

  const connection = data.connections.at(-1)
  if (!connection) {
    return (
      <>
        <PageHeader title="Dinero" />
        <ConnectBankCard />
      </>
    )
  }

  const summary = monthSummary(data.transactions, data.categoryById, key)
  const progress = budgetProgress(data.budgets, summary.byCategory)
  const totalBalance = data.accounts.reduce((s, a) => s + (a.balance ?? 0), 0)
  const balanceAt = data.accounts.map((a) => a.balance_at).filter(Boolean).sort().at(-1)
  const recent = groupByDay(data.transactions.slice(0, 8))
  const daysLeft = consentDaysLeft(connection.valid_until, now)
  const budgetByCategory = new Map(data.budgets.map((b) => [b.category_id, b]))
  const categoryRows = [...summary.byCategory]
    .filter(([, spent]) => spent > 0)
    .sort((a, b) => b[1] - a[1])

  return (
    <>
      <PageHeader title="Dinero" eyebrow={monthLabel(key)} />

      <div className="space-y-4 pb-4">
        <section aria-label="Saldo" className="mx-5 rounded-3xl border border-line bg-surface p-4">
          <p className="text-xs font-semibold tracking-wider text-muted uppercase">Saldo total</p>
          <p className="mt-1 font-display text-3xl font-bold tabular-nums">{formatMoney(totalBalance)}</p>
          <ul className="mt-3 divide-y divide-line text-sm">
            {data.accounts.map((a) => (
              <li key={a.id} className="flex items-center justify-between py-2">
                <span className="text-muted">
                  {a.name ?? 'Cuenta'}
                  {a.iban_last4 && <span className="ml-1 tabular-nums">·· {a.iban_last4}</span>}
                </span>
                <span className="font-semibold tabular-nums">{formatMoney(a.balance ?? 0, { currency: a.currency })}</span>
              </li>
            ))}
          </ul>
          {balanceAt && (
            <p className="mt-1 text-xs text-muted">
              Actualizado {formatDistanceToNow(new Date(balanceAt), { addSuffix: true, locale: es })}
            </p>
          )}
        </section>

        <section aria-label="Este mes" className="mx-5 flex items-center gap-4 rounded-3xl border border-line bg-surface p-4">
          {data.budgets.length > 0 ? (
            <ProgressRing
              value={progress.totalBudget ? progress.totalSpent / progress.totalBudget : 0}
              size={84}
              stroke={8}
              color={progress.within ? 'var(--color-lime)' : 'var(--color-danger)'}
              label="Presupuesto del mes"
            >
              <span className="text-sm font-bold">{Math.round((progress.totalSpent / progress.totalBudget) * 100)}%</span>
            </ProgressRing>
          ) : null}
          <dl className="grid flex-1 grid-cols-2 gap-x-3 gap-y-2 text-sm">
            <div>
              <dt className="text-xs text-muted">Gastado</dt>
              <dd className="font-semibold tabular-nums">{formatMoney(summary.spent, { whole: true })}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Ingresos</dt>
              <dd className="font-semibold tabular-nums text-lime">{formatMoney(summary.income, { whole: true })}</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-xs text-muted">{summary.net >= 0 ? 'Ahorro del mes' : 'Gastas más de lo que entra'}</dt>
              <dd className={`font-semibold tabular-nums ${summary.net >= 0 ? 'text-lime' : 'text-danger'}`}>
                {formatMoney(summary.net, { whole: true, signed: true })}
              </dd>
            </div>
          </dl>
        </section>

        <p className="mx-5 -mt-1 text-xs text-muted">
          Al cerrar el mes: <b className="text-ink">+100 XP</b> si no pasas del presupuesto y <b className="text-ink">+50 XP</b> si
          ahorras.{' '}
          <Link to="/dinero/presupuesto" className="font-semibold text-cyan">
            {data.budgets.length ? 'Editar presupuesto' : 'Crear presupuesto'}
          </Link>
        </p>

        <section className="mx-5 rounded-3xl border border-line bg-surface p-4">
          <h2 className="mb-2 text-sm font-semibold tracking-wide text-muted uppercase">Gasto por categoría</h2>
          {categoryRows.length === 0 ? (
            <p className="py-2 text-sm text-muted">Aún no hay gastos este mes.</p>
          ) : (
            <ul className="space-y-3">
              {categoryRows.map(([id, spent]) => {
                const category = data.categoryById.get(id)
                const budget = budgetByCategory.get(id)
                return (
                  <li key={id}>
                    <div className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2">
                        <span aria-hidden="true">{category?.icon ?? '📦'}</span>
                        {category?.name ?? 'Sin categoría'}
                      </span>
                      <span className="tabular-nums">
                        <b className="font-semibold">{formatMoney(spent, { whole: true })}</b>
                        {budget && <span className="text-muted"> / {formatMoney(budget.monthly_amount, { whole: true })}</span>}
                      </span>
                    </div>
                    {budget && <BudgetBar spent={spent} budget={budget.monthly_amount} />}
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section className="mx-5 rounded-3xl border border-line bg-surface p-4">
          <div className="mb-1 flex items-center justify-between">
            <h2 className="text-sm font-semibold tracking-wide text-muted uppercase">Últimos movimientos</h2>
            <Link to="/dinero/movimientos" className="text-xs font-semibold text-cyan">
              Ver todos
            </Link>
          </div>
          {recent.length === 0 ? (
            <p className="py-2 text-sm text-muted">Todavía no hay movimientos sincronizados.</p>
          ) : (
            recent.map((group) => (
              <div key={group.date}>
                <p className="mt-2 text-xs font-semibold text-muted">{dayLabel(group.date)}</p>
                <ul className="divide-y divide-line">
                  {group.items.map((tx) => (
                    <li key={tx.id}>
                      <TransactionRow tx={tx} category={tx.category_id ? data.categoryById.get(tx.category_id) : undefined} onSelect={setEditing} />
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
        </section>

        <p className="mx-5 text-center text-xs text-muted">
          {connection.aspsp_name}
          {connection.last_synced_at &&
            ` · sincronizado ${formatDistanceToNow(new Date(connection.last_synced_at), { addSuffix: true, locale: es })}`}
          {daysLeft !== null && (
            <span className={daysLeft <= 7 ? 'font-semibold text-flame' : ''}>
              {' '}
              · {daysLeft === 0 ? 'el permiso caduca hoy' : `permiso válido ${daysLeft} días más`}
            </span>
          )}
        </p>
      </div>

      <CategorySheet tx={editing} categories={data.categories} onClose={() => setEditing(null)} />
    </>
  )
}
