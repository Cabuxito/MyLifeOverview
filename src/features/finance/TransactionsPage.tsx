import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ListSkeleton, LoadError } from '../../components/LoadStates'
import { PageHeader } from '../../components/PageHeader'
import { useNow } from '../../lib/useNow'
import { CategorySheet } from './CategorySheet'
import { dayLabel, monthLabel } from './financeFormat'
import { formatMoney, groupByDay, inMonth, matchesSearch, monthKey, monthSummary, shiftMonth, type FinanceTransaction } from './financeLogic'
import { TransactionRow } from './TransactionRow'
import { useFinanceData } from './useFinanceData'

export function TransactionsPage() {
  const current = monthKey(useNow())
  // ?q=<text>&mes=YYYY-MM: opened from the global search
  const [params] = useSearchParams()
  const linkedMonth = params.get('mes')
  const [month, setMonth] = useState(linkedMonth && /^\d{4}-\d{2}$/.test(linkedMonth) && linkedMonth <= current ? linkedMonth : current)
  const [query, setQuery] = useState(params.get('q') ?? '')
  const [category, setCategory] = useState('')
  const [editing, setEditing] = useState<FinanceTransaction | null>(null)
  const data = useFinanceData()

  const header = (
    <PageHeader
      title="Movimientos"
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

  const filtered = data.transactions.filter(
    (tx) => inMonth(tx, month) && matchesSearch(tx, query) && (!category || tx.category_id === category),
  )
  const groups = groupByDay(filtered)
  const summary = monthSummary(data.transactions, data.categoryById, month)
  const oldest = data.transactions.at(-1)?.booking_date.slice(0, 7) ?? current

  return (
    <>
      {header}
      <div className="space-y-3 pb-4">
        <div className="mx-5 flex items-center justify-between rounded-2xl bg-surface p-1">
          <button
            type="button"
            onClick={() => setMonth(shiftMonth(month, -1))}
            disabled={month <= oldest}
            aria-label="Mes anterior"
            className="rounded-xl px-4 py-2 text-lg disabled:opacity-30"
          >
            ‹
          </button>
          <span className="font-semibold">{monthLabel(month)}</span>
          <button
            type="button"
            onClick={() => setMonth(shiftMonth(month, 1))}
            disabled={month >= current}
            aria-label="Mes siguiente"
            className="rounded-xl px-4 py-2 text-lg disabled:opacity-30"
          >
            ›
          </button>
        </div>

        <p className="mx-5 text-sm text-muted">
          Gastado <b className="text-ink tabular-nums">{formatMoney(summary.spent, { whole: true })}</b> · Ingresos{' '}
          <b className="text-lime tabular-nums">{formatMoney(summary.income, { whole: true })}</b>
        </p>

        <div className="mx-5 flex gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar comercio…"
            aria-label="Buscar movimientos"
            className="min-w-0 flex-1 rounded-2xl border border-line bg-surface px-4 py-2.5 text-base placeholder:text-muted"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Filtrar por categoría"
            className="w-36 rounded-2xl border border-line bg-surface px-3 py-2.5 text-sm"
          >
            <option value="">Todas</option>
            {data.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.icon} {c.name}
              </option>
            ))}
          </select>
        </div>

        <section className="mx-5 rounded-3xl border border-line bg-surface px-4 py-2">
          {groups.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted">No hay movimientos{query || category ? ' con ese filtro' : ' este mes'}.</p>
          ) : (
            groups.map((group) => (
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
      </div>
      <CategorySheet tx={editing} categories={data.categories} onClose={() => setEditing(null)} />
    </>
  )
}
