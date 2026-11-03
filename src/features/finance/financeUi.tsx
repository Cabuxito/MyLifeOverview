import { budgetTone } from './financeFormat'

const TONE_CLASS = { ok: 'bg-lime', near: 'bg-flame', over: 'bg-danger' } as const

/** Thin progress bar; the state is also spelled out for screen readers, never colour alone. */
export function BudgetBar({ spent, budget }: { spent: number; budget: number }) {
  const tone = budgetTone(spent, budget)
  const pct = budget > 0 ? Math.min(100, (spent / budget) * 100) : 0
  const label = tone === 'over' ? 'Te has pasado del presupuesto' : tone === 'near' ? 'Cerca del límite' : 'Dentro del presupuesto'
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={Math.round(budget)}
      aria-valuenow={Math.round(Math.min(spent, budget))}
      className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-2"
    >
      <div className={`h-full rounded-full ${TONE_CLASS[tone]}`} style={{ width: `${pct}%` }} />
    </div>
  )
}
