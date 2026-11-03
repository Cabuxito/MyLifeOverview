import { Link } from 'react-router'
import { useSubscriptions } from './api'
import { formatMoney } from './financeLogic'
import { chargeWhen, daysUntilCharge, subscriptionTotals, upcomingCharges } from './subscriptionLogic'

/** "Dinero" card: what the subscriptions cost and which one is charged next. */
export function SubscriptionsCard({ now }: { now: Date }) {
  const subs = useSubscriptions()
  const list = subs.data ?? []
  const totals = subscriptionTotals(list)
  const next = upcomingCharges(list).find((s) => daysUntilCharge(s, now) >= 0)
  const pending = list.filter((s) => s.status === 'suggested').length

  return (
    <Link to="/dinero/suscripciones" className="mx-5 block rounded-3xl border border-line bg-surface p-4 active:bg-surface-2">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-wide text-muted uppercase">Suscripciones</h2>
        <span className="text-xs font-semibold text-cyan">Ver</span>
      </div>
      {totals.count > 0 ? (
        <>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums">
            {formatMoney(totals.monthly, { whole: true })}
            <span className="text-base font-medium text-muted"> al mes · {formatMoney(totals.yearly, { whole: true })} al año</span>
          </p>
          {next && (
            <p className="mt-1 text-sm text-muted">
              Próximo: <b className="font-semibold text-ink">{next.name}</b> ·{' '}
              <span className="tabular-nums">{formatMoney(next.amount, { whole: true })}</span> · {chargeWhen(daysUntilCharge(next, now)).toLowerCase()}
            </p>
          )}
        </>
      ) : (
        <p className="mt-1 text-sm text-muted">
          {subs.isPending ? 'Buscando cargos que se repiten…' : 'Te propondremos las que encontremos en tus movimientos.'}
        </p>
      )}
      {pending > 0 && (
        <p className="mt-2 inline-block rounded-full bg-cyan/15 px-2.5 py-0.5 text-xs font-semibold text-cyan">
          {pending === 1 ? '1 propuesta por revisar' : `${pending} propuestas por revisar`}
        </p>
      )}
    </Link>
  )
}
