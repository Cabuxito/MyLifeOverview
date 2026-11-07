import { Link } from 'react-router'
import { ListSkeleton } from '../../components/LoadStates'
import { WINDOW_WEEKS, type Insight } from './insightsLogic'
import { useInsights } from './useInsights'

const NEEDS =
  'Hacen falta unas semanas de check-ins (sueño, ánimo, energía, pasos), entrenos y hábitos apuntados. Con al menos 4 días en cada lado de la comparación empezarán a salir.'

export function InsightRow({ insight, withDetail }: { insight: Insight; withDetail: boolean }) {
  return (
    <li className="flex gap-3 py-3">
      <span className="text-2xl" aria-hidden="true">
        {insight.icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{insight.title}</span>
        {withDetail && <span className="mt-0.5 block text-sm text-muted">{insight.detail}</span>}
      </span>
    </li>
  )
}

/** Card for the weekly summary: the three most striking patterns. */
export function InsightsCard() {
  const { insights, isPending } = useInsights()
  if (isPending) return null
  return (
    <section aria-label="Lo que dicen tus datos" className="mx-5 rounded-3xl border border-violet/40 bg-surface p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-semibold tracking-wider text-muted uppercase">💡 Lo que dicen tus datos</h2>
        {insights.length > 0 && (
          <Link to="/descubrimientos" className="text-xs font-semibold text-cyan">
            Ver todo
          </Link>
        )}
      </div>
      {insights.length === 0 ? (
        <p className="mt-1 text-sm text-muted">Aún no hay patrones claros. {NEEDS}</p>
      ) : (
        <ul className="divide-y divide-line">
          {insights.slice(0, 3).map((i) => (
            <InsightRow key={i.id} insight={i} withDetail={false} />
          ))}
        </ul>
      )}
    </section>
  )
}

export function InsightsPage() {
  const { insights, isPending } = useInsights()
  return (
    <>
      <header className="px-5 pt-6 pb-4">
        <Link to="/perfil" className="text-xs font-semibold tracking-wider text-muted uppercase">
          ‹ Estado
        </Link>
        <h1 className="font-display text-3xl font-bold tracking-tight">Descubrimientos</h1>
      </header>
      <div className="space-y-4 pb-4">
        <p className="mx-5 text-sm text-muted">
          Patrones en tus últimas {WINDOW_WEEKS} semanas: cruzan sueño, ánimo, energía, pasos, entrenos, hábitos y gastos.
        </p>
        {isPending ? (
          <ListSkeleton />
        ) : insights.length === 0 ? (
          <section className="mx-5 rounded-3xl border border-line bg-surface p-5 text-center">
            <p className="text-3xl" aria-hidden="true">
              🔍
            </p>
            <p className="mt-2 font-semibold">Todavía no hay patrones claros</p>
            <p className="mt-1 text-sm text-muted">{NEEDS}</p>
          </section>
        ) : (
          <ul aria-label="Patrones" className="mx-5 divide-y divide-line rounded-3xl border border-line bg-surface px-4">
            {insights.map((i) => (
              <InsightRow key={i.id} insight={i} withDetail />
            ))}
          </ul>
        )}
        <p className="mx-5 text-xs text-muted">
          Son coincidencias en tus datos, no causas demostradas: úsalas como pistas. Solo se muestran diferencias claras con al menos 4 días en
          cada grupo, y se recalculan cada día.
        </p>
      </div>
    </>
  )
}
