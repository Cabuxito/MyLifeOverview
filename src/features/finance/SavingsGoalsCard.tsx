import { Link, useNavigate } from 'react-router'
import { useGoalsWithProgress } from './savingsApi'
import { GoalRow } from './savingsUi'
import { GOAL_XP } from './savingsLogic'

/** "Dinero" card: the three most urgent open goals, or an invitation to create the first one. */
export function SavingsGoalsCard() {
  const data = useGoalsWithProgress()
  const navigate = useNavigate()
  if (data.isPending || data.isError) return null
  const open = data.items.filter((i) => !i.progress.reached)
  const reachedCount = data.items.length - open.length

  return (
    <section aria-label="Metas de ahorro" className="mx-5 rounded-3xl border border-line bg-surface p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-wide text-muted uppercase">🎯 Metas de ahorro</h2>
        <Link to="/dinero/metas" className="text-xs font-semibold text-cyan">
          {data.items.length ? 'Ver todas' : 'Crear'}
        </Link>
      </div>
      {data.items.length === 0 ? (
        <p className="mt-1 text-sm text-muted">
          Ahorra para algo concreto (un viaje, un colchón…) y gana +{GOAL_XP} XP al conseguirlo.
        </p>
      ) : open.length === 0 ? (
        <p className="mt-1 text-sm text-lime">🏆 ¡Todas cumplidas! Crea la siguiente.</p>
      ) : (
        <ul className="divide-y divide-line">
          {open.slice(0, 3).map(({ goal, progress }) => (
            <li key={goal.id}>
              <GoalRow goal={goal} progress={progress} onSelect={() => void navigate('/dinero/metas')} />
            </li>
          ))}
        </ul>
      )}
      {reachedCount > 0 && open.length > 0 && <p className="text-xs text-muted">🏆 {reachedCount} cumplida{reachedCount === 1 ? '' : 's'}</p>}
    </section>
  )
}
