import type { FinanceCategory, FinanceTransaction } from './financeLogic'
import { formatMoney, merchantLabel } from './financeLogic'

interface TransactionRowProps {
  tx: FinanceTransaction
  category: FinanceCategory | undefined
  onSelect?: (tx: FinanceTransaction) => void
}

export function TransactionRow({ tx, category, onSelect }: TransactionRowProps) {
  const label = merchantLabel(tx)
  const income = tx.amount > 0
  const content = (
    <>
      <span
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-lg"
        aria-hidden="true"
      >
        {category?.icon ?? '📦'}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{label}</span>
        <span className="flex items-center gap-1.5 text-xs text-muted">
          {category?.name ?? 'Sin categoría'}
          {tx.status === 'pending' && <span className="rounded-full bg-flame/15 px-1.5 font-semibold text-flame">Pendiente</span>}
        </span>
      </span>
      <span className={`shrink-0 font-semibold tabular-nums ${income ? 'text-lime' : ''}`}>
        {formatMoney(tx.amount, { signed: true, currency: tx.currency })}
      </span>
    </>
  )

  if (!onSelect) return <div className="flex items-center gap-3 py-2.5">{content}</div>
  return (
    <button
      type="button"
      onClick={() => onSelect(tx)}
      aria-label={`${label}, ${formatMoney(tx.amount, { signed: true, currency: tx.currency })}, ${category?.name ?? 'sin categoría'}. Cambiar categoría`}
      className="flex w-full items-center gap-3 py-2.5 text-left active:opacity-70"
    >
      {content}
    </button>
  )
}
