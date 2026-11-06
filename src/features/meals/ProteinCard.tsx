import { Link } from 'react-router'
import { toISODate } from '../../lib/dates'
import { useNow } from '../../lib/useNow'
import { useProfile } from '../gamification/useProfile'
import { useMeals } from './api'
import { dayTotals, DEFAULT_PROTEIN_GOAL } from './mealsLogic'

/** Today's protein against the goal, with the way into Comidas. Shown on Salud. */
export function ProteinCard() {
  const todayIso = toISODate(useNow())
  const meals = useMeals()
  const { data: profile } = useProfile()
  const goal = profile?.protein_goal_g ?? DEFAULT_PROTEIN_GOAL
  const totals = dayTotals(meals.data ?? [], todayIso)
  const progress = Math.min(1, totals.protein / goal)

  return (
    <section aria-label="Proteína de hoy" className="mx-5 rounded-3xl border border-line bg-surface p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-wide text-muted uppercase">Proteína hoy</h2>
        <Link to="/comidas" className="text-xs font-semibold text-cyan">
          Comidas ›
        </Link>
      </div>
      <p className="mt-1 font-display text-2xl font-bold tabular-nums">
        {Math.round(totals.protein)}
        <span className="text-base font-medium text-muted"> / {goal} g</span>
      </p>
      <div className="mt-2 h-2 rounded-full bg-bg" aria-hidden="true">
        <div className="h-2 rounded-full bg-pink" style={{ width: `${progress * 100}%` }} />
      </div>
      <div className="mt-3 flex items-center justify-between gap-3">
        <span className="text-xs text-muted">
          {totals.count === 0
            ? 'Aún no has apuntado nada hoy'
            : `${totals.count} ${totals.count === 1 ? 'cosa' : 'cosas'} · ${totals.kcal.toLocaleString('es-ES')} kcal`}
        </span>
        <Link to="/comidas?nueva" className="shrink-0 rounded-xl bg-surface-2 px-3 py-1.5 text-sm font-semibold text-lime">
          + Añadir
        </Link>
      </div>
    </section>
  )
}
