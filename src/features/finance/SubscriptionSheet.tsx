import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { useState } from 'react'
import { BottomSheet } from '../../components/BottomSheet'
import { fromISODate, toISODate } from '../../lib/dates'
import { useDeleteSubscription, useSaveSubscription } from './api'
import { formatMoney, parseAmount } from './financeLogic'
import { chargeNotSeen, REMIND_OPTIONS, type Subscription, type SubscriptionCycle } from './subscriptionLogic'

interface SubscriptionSheetProps {
  /** the subscription to edit, 'new' for an empty form, null when closed */
  sub: Subscription | 'new' | null
  now: Date
  onClose: () => void
}

export function SubscriptionSheet({ sub, now, onClose }: SubscriptionSheetProps) {
  return (
    <BottomSheet open={sub !== null} title={sub === 'new' ? 'Nueva suscripción' : 'Suscripción'} onClose={onClose}>
      {sub && <SubscriptionForm key={sub === 'new' ? 'new' : sub.id} sub={sub === 'new' ? null : sub} now={now} onDone={onClose} />}
    </BottomSheet>
  )
}

const CYCLES: Array<{ value: SubscriptionCycle; label: string }> = [
  { value: 'monthly', label: 'Cada mes' },
  { value: 'yearly', label: 'Cada año' },
]

function SubscriptionForm({ sub, now, onDone }: { sub: Subscription | null; now: Date; onDone: () => void }) {
  const save = useSaveSubscription()
  const remove = useDeleteSubscription()
  const [name, setName] = useState(sub?.name ?? '')
  const [amountText, setAmountText] = useState(sub ? String(sub.amount).replace('.', ',') : '')
  const [cycle, setCycle] = useState<SubscriptionCycle>(sub?.cycle ?? 'monthly')
  const [nextDate, setNextDate] = useState(sub?.next_charge_date ?? toISODate(now))
  const [remind, setRemind] = useState<number | null>(sub ? sub.remind_days_before : 2)
  const [error, setError] = useState<string | null>(null)
  const linked = sub?.merchant_key != null

  const submit = () => {
    const trimmed = name.trim()
    const amount = parseAmount(amountText)
    if (!trimmed) return setError('Ponle un nombre.')
    if (amount === null) return setError('Escribe el importe, por ejemplo 179 o 114,99.')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) return setError('Elige la fecha del próximo cobro.')
    save.mutate({
      id: sub?.id ?? crypto.randomUUID(),
      isNew: sub === null,
      name: trimmed.slice(0, 60),
      amount,
      cycle,
      nextChargeDate: nextDate,
      remindDaysBefore: remind,
      status: 'active',
    })
    onDone()
  }

  // a bank-linked one is dismissed (so it is not proposed again); a manual one is simply deleted
  const stop = () => {
    if (!sub) return
    if (linked) {
      save.mutate({
        id: sub.id,
        isNew: false,
        name: sub.name,
        amount: sub.amount,
        cycle: sub.cycle,
        nextChargeDate: sub.next_charge_date,
        remindDaysBefore: sub.remind_days_before,
        status: 'dismissed',
      })
    } else {
      remove.mutate({ id: sub.id })
    }
    onDone()
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      className="space-y-4"
      noValidate
    >
      {sub && chargeNotSeen(sub, now) && (
        <p className="rounded-2xl bg-flame/10 p-3 text-sm text-flame">
          No hemos visto el cobro del {format(fromISODate(sub.next_charge_date), "d 'de' MMMM", { locale: es })}. Si la
          cancelaste, pulsa «Ya no la tengo».
        </p>
      )}

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-muted">Nombre</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={60}
          autoComplete="off"
          className="w-full rounded-2xl border border-line bg-surface-2 px-4 py-3 text-base"
        />
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-muted">Importe (kr)</span>
          <input
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            inputMode="decimal"
            placeholder="179"
            className="w-full rounded-2xl border border-line bg-surface-2 px-4 py-3 text-base tabular-nums"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-muted">Próximo cobro</span>
          <input
            type="date"
            value={nextDate}
            onChange={(e) => setNextDate(e.target.value)}
            className="w-full rounded-2xl border border-line bg-surface-2 px-3 py-3 text-base"
          />
        </label>
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-muted">Se cobra</legend>
        <div className="grid grid-cols-2 gap-2">
          {CYCLES.map((c) => (
            <button
              key={c.value}
              type="button"
              aria-pressed={cycle === c.value}
              onClick={() => setCycle(c.value)}
              className={`rounded-2xl border py-2.5 text-sm font-medium ${
                cycle === c.value ? 'border-lime bg-lime/10 text-ink' : 'border-line bg-surface-2 text-muted'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-muted">Aviso en el móvil</legend>
        <div className="flex flex-wrap gap-2">
          {REMIND_OPTIONS.map((o) => (
            <button
              key={o.label}
              type="button"
              aria-pressed={remind === o.value}
              onClick={() => setRemind(o.value)}
              className={`rounded-full border px-3 py-1.5 text-sm ${
                remind === o.value ? 'border-lime bg-lime/10 text-ink' : 'border-line bg-surface-2 text-muted'
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
      </fieldset>

      {linked && sub && (
        <p className="text-xs text-muted">
          Enlazada a tus movimientos de Nordea: cada cobro nuevo actualiza la fecha y el importe
          {sub.last_charge_date &&
            ` (último: ${format(fromISODate(sub.last_charge_date), 'd MMM', { locale: es })}, ${formatMoney(sub.amount, { currency: sub.currency })})`}
          .
        </p>
      )}

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      <button type="submit" className="w-full rounded-2xl bg-lime py-3.5 font-semibold text-bg">
        Guardar
      </button>
      {sub && (
        <button type="button" onClick={stop} className="w-full rounded-2xl border border-line py-3 text-sm font-semibold text-danger">
          Ya no la tengo
        </button>
      )}
    </form>
  )
}
