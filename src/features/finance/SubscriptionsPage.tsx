import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { useState } from 'react'
import { Link } from 'react-router'
import { ListSkeleton, LoadError } from '../../components/LoadStates'
import { PageHeader } from '../../components/PageHeader'
import { fromISODate } from '../../lib/dates'
import { useNow } from '../../lib/useNow'
import { useSaveSubscription, useSubscriptions } from './api'
import { formatMoney } from './financeLogic'
import { SubscriptionSheet } from './SubscriptionSheet'
import {
  chargeNotSeen,
  chargeWhen,
  cycleLabel,
  daysUntilCharge,
  subscriptionTotals,
  upcomingCharges,
  type Subscription,
} from './subscriptionLogic'

const shortDate = (iso: string) => format(fromISODate(iso), 'd MMM', { locale: es })

export function SubscriptionsPage() {
  const now = useNow()
  const subs = useSubscriptions()
  const [editing, setEditing] = useState<Subscription | 'new' | null>(null)

  const header = (
    <PageHeader
      title="Suscripciones"
      eyebrow="Dinero"
      action={
        <Link to="/dinero" className="pb-1 text-sm font-semibold text-cyan">
          ‹ Volver
        </Link>
      }
    />
  )
  if (subs.isPending) return (<>{header}<ListSkeleton /></>)
  if (subs.isError) return (<>{header}<LoadError onRetry={() => void subs.refetch()} /></>)

  const list = subs.data
  const totals = subscriptionTotals(list)
  const suggestions = list.filter((s) => s.status === 'suggested')
  const active = upcomingCharges(list)

  return (
    <>
      {header}
      <div className="space-y-4 pb-4">
        <section aria-label="Total" className="mx-5 grid grid-cols-2 gap-3 rounded-3xl border border-line bg-surface p-4">
          <div>
            <p className="text-xs font-semibold tracking-wider text-muted uppercase">Al mes</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums">{formatMoney(totals.monthly, { whole: true })}</p>
          </div>
          <div>
            <p className="text-xs font-semibold tracking-wider text-muted uppercase">Al año</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums">{formatMoney(totals.yearly, { whole: true })}</p>
          </div>
          <p className="col-span-2 text-xs text-muted">
            {totals.count === 0
              ? 'Aún no tienes suscripciones confirmadas.'
              : `${totals.count} ${totals.count === 1 ? 'suscripción activa' : 'suscripciones activas'}. Las anuales cuentan como 1/12 al mes.`}
          </p>
        </section>

        {suggestions.length > 0 && (
          <section className="mx-5 rounded-3xl border border-cyan/40 bg-surface p-4">
            <h2 className="text-sm font-semibold tracking-wide text-muted uppercase">Propuestas</h2>
            <p className="mt-1 text-sm text-muted">Cargos que se repiten en tu cuenta. ¿Son suscripciones?</p>
            <ul className="mt-2 divide-y divide-line">
              {suggestions.map((s) => (
                <SuggestionRow key={s.id} sub={s} />
              ))}
            </ul>
          </section>
        )}

        <section className="mx-5 rounded-3xl border border-line bg-surface p-4">
          <h2 className="mb-1 text-sm font-semibold tracking-wide text-muted uppercase">Próximos cobros</h2>
          {active.length === 0 ? (
            <p className="py-2 text-sm text-muted">
              Cuando confirmes una propuesta o añadas una suscripción, aparecerá aquí con su próximo cobro.
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {active.map((s) => (
                <li key={s.id}>
                  <ActiveRow sub={s} now={now} onSelect={setEditing} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <button
          type="button"
          onClick={() => setEditing('new')}
          className="mx-5 block w-[calc(100%-2.5rem)] rounded-2xl border border-line bg-surface py-3 text-sm font-semibold text-cyan"
        >
          + Añadir suscripción
        </button>
        <p className="mx-5 text-xs text-muted">
          Las detectamos en tus movimientos de Nordea y te avisamos con una notificación antes de cada cobro. También
          puedes marcar un movimiento como suscripción desde su ficha.
        </p>
      </div>

      <SubscriptionSheet sub={editing} now={now} onClose={() => setEditing(null)} />
    </>
  )
}

function SuggestionRow({ sub }: { sub: Subscription }) {
  const save = useSaveSubscription()
  const decide = (status: 'active' | 'dismissed') =>
    save.mutate({
      id: sub.id,
      isNew: false,
      name: sub.name,
      amount: sub.amount,
      cycle: sub.cycle,
      nextChargeDate: sub.next_charge_date,
      remindDaysBefore: sub.remind_days_before,
      status,
    })

  return (
    <li className="py-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate font-medium">{sub.name}</span>
        <span className="shrink-0 font-semibold tabular-nums">
          {formatMoney(sub.amount, { currency: sub.currency })}
          <span className="text-xs font-normal text-muted"> {cycleLabel(sub.cycle)}</span>
        </span>
      </div>
      {sub.last_charge_date && (
        <p className="text-xs text-muted">
          Último cobro {shortDate(sub.last_charge_date)} · próximo {shortDate(sub.next_charge_date)}
        </p>
      )}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => decide('active')}
          aria-label={`Sí, ${sub.name} es una suscripción`}
          className="rounded-xl bg-lime py-2 text-sm font-semibold text-bg"
        >
          Sí, es una suscripción
        </button>
        <button
          type="button"
          onClick={() => decide('dismissed')}
          aria-label={`No, ${sub.name} no es una suscripción`}
          className="rounded-xl border border-line py-2 text-sm font-semibold text-muted"
        >
          No
        </button>
      </div>
    </li>
  )
}

function ActiveRow({ sub, now, onSelect }: { sub: Subscription; now: Date; onSelect: (s: Subscription) => void }) {
  const days = daysUntilCharge(sub, now)
  const notSeen = chargeNotSeen(sub, now)
  return (
    <button type="button" onClick={() => onSelect(sub)} className="flex w-full items-center gap-3 py-3 text-left active:opacity-70">
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{sub.name}</span>
        <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
          {shortDate(sub.next_charge_date)} · {chargeWhen(days)}
          {sub.remind_days_before !== null && <span aria-label="con aviso">🔔</span>}
          {notSeen && <span className="rounded-full bg-flame/15 px-1.5 font-semibold text-flame">Cobro no visto</span>}
        </span>
      </span>
      <span className="shrink-0 text-right">
        <span className="block font-semibold tabular-nums">{formatMoney(sub.amount, { currency: sub.currency })}</span>
        <span className="text-xs text-muted">{cycleLabel(sub.cycle)}</span>
      </span>
    </button>
  )
}
