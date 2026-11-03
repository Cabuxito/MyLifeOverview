import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { useState } from 'react'
import { BottomSheet } from '../../components/BottomSheet'
import { fromISODate } from '../../lib/dates'
import { useSetTransactionCategory, useSubscribeTransaction } from './api'
import type { FinanceCategory, FinanceTransaction } from './financeLogic'
import { formatMoney, merchantLabel } from './financeLogic'

interface CategorySheetProps {
  tx: FinanceTransaction | null
  categories: FinanceCategory[]
  onClose: () => void
}

export function CategorySheet({ tx, categories, onClose }: CategorySheetProps) {
  return (
    <BottomSheet open={tx !== null} title="Categoría" onClose={onClose}>
      {tx && <CategoryForm key={tx.id} tx={tx} categories={categories} onDone={onClose} />}
    </BottomSheet>
  )
}

function CategoryForm({ tx, categories, onDone }: { tx: FinanceTransaction; categories: FinanceCategory[]; onDone: () => void }) {
  const [selected, setSelected] = useState(tx.category_id)
  const [applyToMerchant, setApplyToMerchant] = useState(true)
  const setCategory = useSetTransactionCategory()
  const subscribe = useSubscribeTransaction()
  const label = merchantLabel(tx)

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (!selected) return
        if (selected !== tx.category_id || applyToMerchant) {
          setCategory.mutate({ transactionId: tx.id, categoryId: selected, applyToMerchant })
        }
        onDone()
      }}
      className="space-y-4"
    >
      <div className="rounded-2xl bg-surface-2 p-3">
        <p className="truncate font-semibold">{label}</p>
        <p className="text-sm text-muted">
          {format(fromISODate(tx.booking_date), "d 'de' MMMM yyyy", { locale: es })} ·{' '}
          <span className="tabular-nums">{formatMoney(tx.amount, { signed: true, currency: tx.currency })}</span>
        </p>
        {tx.description && tx.description !== label && <p className="mt-1 truncate text-xs text-muted">{tx.description}</p>}
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-muted">Elige la categoría</legend>
        <div className="grid grid-cols-3 gap-2">
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={selected === c.id}
              onClick={() => setSelected(c.id)}
              className={`flex flex-col items-center gap-1 rounded-2xl border px-1 py-2.5 text-xs font-medium ${
                selected === c.id ? 'border-lime bg-lime/10 text-ink' : 'border-line bg-surface-2 text-muted'
              }`}
            >
              <span className="text-xl" aria-hidden="true">
                {c.icon}
              </span>
              <span className="leading-tight">{c.name}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <label className="flex items-start gap-3 rounded-2xl bg-surface-2 p-3 text-sm">
        <input
          type="checkbox"
          checked={applyToMerchant}
          onChange={(e) => setApplyToMerchant(e.target.checked)}
          className="mt-0.5 h-5 w-5 accent-lime"
        />
        <span>
          Recordarlo para <b className="font-semibold">{label}</b>: los demás movimientos de este comercio y los futuros
          irán a esta categoría.
        </span>
      </label>

      <button type="submit" disabled={!selected} className="w-full rounded-2xl bg-lime py-3.5 font-semibold text-bg disabled:opacity-40">
        Guardar
      </button>
      {tx.amount < 0 && (
        <button
          type="button"
          onClick={() => {
            subscribe.mutate({ transactionId: tx.id, cycle: 'monthly' })
            onDone()
          }}
          className="w-full rounded-2xl border border-line py-3 text-sm font-semibold text-cyan"
        >
          📺 Es una suscripción mensual
        </button>
      )}
    </form>
  )
}
