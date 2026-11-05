import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { fromISODate } from '../../lib/dates'
import { formatMoney } from './financeLogic'
import type { GoalProgress, SavingsGoal } from './savingsLogic'

/** Progress bar of a goal; the state is spelled out for screen readers too. */
export function GoalBar({ ratio, reached }: { ratio: number; reached: boolean }) {
  return (
    <div
      role="meter"
      aria-label={reached ? 'Meta cumplida' : 'Progreso de la meta'}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(ratio * 100)}
      className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-2"
    >
      <div className={`h-full rounded-full ${reached ? 'bg-lime' : 'bg-cyan'}`} style={{ width: `${ratio * 100}%` }} />
    </div>
  )
}

export function GoalRow({ goal, progress, onSelect }: { goal: SavingsGoal; progress: GoalProgress; onSelect: () => void }) {
  return (
    <button type="button" onClick={onSelect} className="block w-full py-3 text-left">
      <span className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-xl" aria-hidden="true">
          {goal.icon}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="truncate font-semibold">{goal.name}</span>
            <span className="shrink-0 text-sm font-semibold tabular-nums">{Math.round(progress.ratio * 100)} %</span>
          </span>
          <span className="block text-xs text-muted tabular-nums">
            {formatMoney(progress.saved, { whole: true })} de {formatMoney(progress.target, { whole: true })}
            {progress.reached
              ? ' · ¡cumplida!'
              : progress.late
                ? ' · fecha pasada'
                : progress.perMonth != null && goal.target_date
                  ? ` · ${formatMoney(progress.perMonth, { whole: true })}/mes hasta ${format(fromISODate(goal.target_date), 'MMM yyyy', { locale: es })}`
                  : ''}
          </span>
        </span>
      </span>
      <GoalBar ratio={progress.ratio} reached={progress.reached} />
    </button>
  )
}
