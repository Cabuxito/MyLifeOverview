import { useState } from 'react'
import { Link } from 'react-router'
import { ListSkeleton, LoadError } from '../../components/LoadStates'
import { useGoalsWithProgress } from './savingsApi'
import { SavingsGoalSheet } from './SavingsGoalSheet'
import { GOAL_XP } from './savingsLogic'
import { GoalRow } from './savingsUi'

export function SavingsPage() {
  const data = useGoalsWithProgress()
  const [selected, setSelected] = useState<string | 'new' | null>(null)
  // always the fresh row, so reaching the goal shows up while the sheet is open
  const goal = selected === 'new' ? 'new' : (data.items.find((i) => i.goal.id === selected)?.goal ?? null)
  const open = data.items.filter((i) => !i.progress.reached)
  const reached = data.items.filter((i) => i.progress.reached)

  return (
    <>
      <header className="flex items-end justify-between gap-4 px-5 pt-6 pb-4">
        <div>
          <Link to="/dinero" className="text-xs font-semibold tracking-wider text-muted uppercase">
            ‹ Dinero
          </Link>
          <h1 className="font-display text-3xl font-bold tracking-tight">Metas de ahorro</h1>
        </div>
        <button type="button" onClick={() => setSelected('new')} className="rounded-full bg-lime px-4 py-2 text-sm font-semibold text-bg">
          + Nueva
        </button>
      </header>

      <div className="space-y-4 pb-4">
        {data.isPending ? (
          <ListSkeleton />
        ) : data.isError ? (
          <LoadError onRetry={data.refetch} />
        ) : data.items.length === 0 ? (
          <section className="mx-5 rounded-3xl border border-line bg-surface p-5 text-center">
            <p className="text-3xl" aria-hidden="true">
              🎯
            </p>
            <p className="mt-2 font-semibold">Aún no tienes metas</p>
            <p className="mt-1 text-sm text-muted">
              Ponle nombre y cifra a lo que quieres conseguir. Al cumplir cada meta ganas +{GOAL_XP} XP.
            </p>
            <button type="button" onClick={() => setSelected('new')} className="mt-4 w-full rounded-2xl bg-lime py-3 font-semibold text-bg">
              Crear mi primera meta
            </button>
          </section>
        ) : (
          <>
            {open.length > 0 && (
              <section aria-label="En marcha" className="mx-5 rounded-3xl border border-line bg-surface px-4 py-1">
                <ul className="divide-y divide-line">
                  {open.map(({ goal: g, progress }) => (
                    <li key={g.id}>
                      <GoalRow goal={g} progress={progress} onSelect={() => setSelected(g.id)} />
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {reached.length > 0 && (
              <section aria-label="Cumplidas" className="mx-5">
                <h2 className="mb-1 text-xs font-semibold tracking-wider text-muted uppercase">🏆 Cumplidas</h2>
                <ul className="divide-y divide-line rounded-3xl border border-line bg-surface px-4 py-1">
                  {reached.map(({ goal: g, progress }) => (
                    <li key={g.id}>
                      <GoalRow goal={g} progress={progress} onSelect={() => setSelected(g.id)} />
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>

      <SavingsGoalSheet goal={goal} onClose={() => setSelected(null)} />
    </>
  )
}
