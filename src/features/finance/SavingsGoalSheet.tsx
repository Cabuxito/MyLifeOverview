import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { useState } from 'react'
import { BottomSheet } from '../../components/BottomSheet'
import { fromISODate, toISODate } from '../../lib/dates'
import { useNow } from '../../lib/useNow'
import { useBankAccounts } from './api'
import { formatMoney, parseAmount } from './financeLogic'
import { useAddContribution, useArchiveGoal, useDeleteContribution, useDeleteGoal, useSaveGoal, useSavingsContributions } from './savingsApi'
import { GOAL_ICONS, GOAL_XP, goalProgress, goalSaved, type SavingsGoal } from './savingsLogic'
import { GoalBar } from './savingsUi'

interface SavingsGoalSheetProps {
  /** the goal to show, 'new' for an empty form, null when closed */
  goal: SavingsGoal | 'new' | null
  onClose: () => void
}

export function SavingsGoalSheet({ goal, onClose }: SavingsGoalSheetProps) {
  return (
    <BottomSheet open={goal !== null} title={goal === 'new' ? 'Nueva meta de ahorro' : (goal?.name ?? '')} onClose={onClose}>
      {goal === 'new' && <GoalForm goal={null} onDone={onClose} />}
      {goal && goal !== 'new' && <GoalDetail key={goal.id} goal={goal} onClose={onClose} />}
    </BottomSheet>
  )
}

const chip = (on: boolean) =>
  `rounded-2xl border py-2.5 text-sm font-medium ${on ? 'border-lime bg-lime/10 text-ink' : 'border-line bg-surface-2 text-muted'}`

function GoalDetail({ goal, onClose }: { goal: SavingsGoal; onClose: () => void }) {
  const now = useNow()
  const todayIso = toISODate(now)
  const accounts = useBankAccounts()
  const contributions = useSavingsContributions()
  const addContribution = useAddContribution()
  const removeContribution = useDeleteContribution()
  const archive = useArchiveGoal()
  const remove = useDeleteGoal()
  const [editing, setEditing] = useState(false)
  const [direction, setDirection] = useState<'in' | 'out'>('in')
  const [amountText, setAmountText] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  if (editing) return <GoalForm goal={goal} onDone={() => setEditing(false)} />

  const own = (contributions.data ?? []).filter((c) => c.goal_id === goal.id)
  const contributed = own.reduce((s, c) => s + Number(c.amount), 0)
  const account = goal.account_id ? accounts.data?.find((a) => a.id === goal.account_id) : undefined
  const progress = goalProgress(goal, goalSaved(goal, contributed, account?.balance), todayIso)

  const add = () => {
    const amount = parseAmount(amountText)
    if (amount === null) return setError('Escribe el importe, por ejemplo 500 o 249,50.')
    setError(null)
    addContribution.mutate(
      { goal_id: goal.id, amount: direction === 'in' ? amount : -amount, date: todayIso, note: note.trim().slice(0, 100) || null },
      { onError: () => setError('No se pudo guardar. Comprueba tu conexión.') },
    )
    setAmountText('')
    setNote('')
  }

  return (
    <div className="space-y-4">
      <section aria-label="Progreso">
        <p className="font-display text-3xl font-bold tabular-nums">
          {formatMoney(progress.saved, { whole: true })}
          <span className="text-base font-medium text-muted"> de {formatMoney(progress.target, { whole: true })}</span>
        </p>
        <GoalBar ratio={progress.ratio} reached={progress.reached} />
        <p className={`mt-2 text-sm ${progress.reached ? 'font-semibold text-lime' : progress.late ? 'text-pink' : 'text-muted'}`}>
          {progress.reached
            ? `🎉 ¡Meta cumplida! +${GOAL_XP} XP`
            : progress.late
              ? `La fecha ya pasó; te faltan ${formatMoney(progress.remaining, { whole: true })}.`
              : progress.perMonth != null
                ? `Te faltan ${formatMoney(progress.remaining, { whole: true })}: unos ${formatMoney(progress.perMonth, { whole: true })} al mes hasta el ${format(fromISODate(goal.target_date!), "d 'de' MMMM yyyy", { locale: es })}.`
                : `Te faltan ${formatMoney(progress.remaining, { whole: true })}.`}
        </p>
        {goal.account_id && (
          <p className="mt-1 text-xs text-muted">
            Cuenta {account?.name ?? 'enlazada'}:{' '}
            {Number(goal.start_balance) > 0
              ? `cuenta lo que pase de ${formatMoney(Number(goal.start_balance), { whole: true })}`
              : 'cuenta todo su saldo'}
            , más los aportes a mano.
          </p>
        )}
      </section>

      <section aria-label="Añadir aporte" className="space-y-2 rounded-2xl bg-bg p-3">
        <div className="grid grid-cols-2 gap-2">
          <button type="button" aria-pressed={direction === 'in'} onClick={() => setDirection('in')} className={chip(direction === 'in')}>
            Meto dinero
          </button>
          <button type="button" aria-pressed={direction === 'out'} onClick={() => setDirection('out')} className={chip(direction === 'out')}>
            Saco dinero
          </button>
        </div>
        <div className="flex gap-2">
          <input
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            inputMode="decimal"
            aria-label="Importe del aporte"
            placeholder="500"
            className="w-28 rounded-2xl border border-line bg-surface-2 px-3 py-2.5 text-base tabular-nums"
          />
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={100}
            aria-label="Nota del aporte"
            placeholder="Nota (opcional)"
            className="min-w-0 flex-1 rounded-2xl border border-line bg-surface-2 px-3 py-2.5 text-base"
          />
        </div>
        <button type="button" onClick={add} disabled={!amountText.trim()} className="w-full rounded-2xl bg-lime py-2.5 font-semibold text-bg disabled:opacity-40">
          {direction === 'in' ? 'Añadir aporte' : 'Registrar retirada'}
        </button>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </section>

      {own.length > 0 && (
        <section aria-label="Aportes">
          <h3 className="mb-1 text-xs font-semibold tracking-wider text-muted uppercase">Aportes</h3>
          <ul className="divide-y divide-line text-sm">
            {own.map((c) => (
              <li key={c.id} className="flex items-center gap-3 py-2">
                <span className="w-14 shrink-0 text-xs text-muted">{format(fromISODate(c.date), 'd MMM', { locale: es })}</span>
                <span className="min-w-0 flex-1 truncate text-muted">{c.note}</span>
                <span className={`font-semibold tabular-nums ${Number(c.amount) < 0 ? 'text-pink' : ''}`}>
                  {formatMoney(Number(c.amount), { signed: true, whole: Number.isInteger(Number(c.amount)) })}
                </span>
                <button
                  type="button"
                  onClick={() => removeContribution.mutate(c.id)}
                  aria-label={`Borrar aporte de ${formatMoney(Number(c.amount))}`}
                  className="px-1 text-muted"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setEditing(true)} className="rounded-2xl border border-line py-3 text-sm font-semibold">
          Editar meta
        </button>
        <button
          type="button"
          onClick={() => {
            archive.mutate(goal.id)
            onClose()
          }}
          className="rounded-2xl border border-line py-3 text-sm font-semibold text-muted"
        >
          Archivar
        </button>
      </div>
      <button
        type="button"
        onClick={() => {
          if (!confirmDelete) return setConfirmDelete(true)
          remove.mutate(goal.id)
          onClose()
        }}
        className="w-full rounded-2xl border border-line py-3 text-sm font-semibold text-danger"
      >
        {confirmDelete ? 'Pulsa otra vez para borrarla con sus aportes' : 'Borrar meta'}
      </button>
    </div>
  )
}

function GoalForm({ goal, onDone }: { goal: SavingsGoal | null; onDone: () => void }) {
  const accounts = useBankAccounts()
  const save = useSaveGoal()
  const accountList = accounts.data ?? []
  const [icon, setIcon] = useState(goal?.icon ?? GOAL_ICONS[0])
  const [name, setName] = useState(goal?.name ?? '')
  const [targetText, setTargetText] = useState(goal ? String(goal.target_amount).replace('.', ',') : '')
  const [targetDate, setTargetDate] = useState(goal?.target_date ?? '')
  const [accountId, setAccountId] = useState<string | null>(goal?.account_id ?? null)
  const [fromToday, setFromToday] = useState(goal ? Number(goal.start_balance) > 0 : true)
  const [error, setError] = useState<string | null>(null)
  const selected = accountList.find((a) => a.id === accountId)

  const submit = () => {
    const trimmed = name.trim()
    const target = parseAmount(targetText)
    if (!trimmed) return setError('Ponle un nombre, por ejemplo «Viaje a Japón».')
    if (target === null) return setError('Escribe cuánto quieres ahorrar, por ejemplo 15.000.')
    if (targetDate && !/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) return setError('Elige una fecha válida o déjala vacía.')
    // keep the starting point when nothing about the account changed; otherwise take today's balance (or 0 = all)
    const sameSource = goal != null && goal.account_id === accountId && Number(goal.start_balance) > 0 === fromToday
    const startBalance = !accountId ? 0 : sameSource ? Number(goal!.start_balance) : fromToday ? Math.max(0, selected?.balance ?? 0) : 0
    save.mutate(
      {
        id: goal?.id ?? crypto.randomUUID(),
        isNew: goal === null,
        fields: {
          name: trimmed.slice(0, 40),
          icon,
          target_amount: target,
          target_date: targetDate || null,
          account_id: accountId,
          start_balance: startBalance,
        },
      },
      { onError: () => setError('No se pudo guardar. Comprueba tu conexión.') },
    )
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
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-muted">Icono</legend>
        <div className="flex flex-wrap gap-1.5">
          {GOAL_ICONS.map((i) => (
            <button
              key={i}
              type="button"
              aria-pressed={icon === i}
              aria-label={`Icono ${i}`}
              onClick={() => setIcon(i)}
              className={`h-10 w-10 rounded-xl border text-lg ${icon === i ? 'border-lime bg-lime/10' : 'border-line bg-surface-2'}`}
            >
              {i}
            </button>
          ))}
        </div>
      </fieldset>

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-muted">Nombre</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={40}
          autoComplete="off"
          placeholder="Viaje a Japón"
          className="w-full rounded-2xl border border-line bg-surface-2 px-4 py-3 text-base"
        />
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-muted">Objetivo (kr)</span>
          <input
            value={targetText}
            onChange={(e) => setTargetText(e.target.value)}
            inputMode="decimal"
            placeholder="15.000"
            className="w-full rounded-2xl border border-line bg-surface-2 px-4 py-3 text-base tabular-nums"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-muted">Para (opcional)</span>
          <input
            type="date"
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value)}
            className="w-full rounded-2xl border border-line bg-surface-2 px-3 py-3 text-base"
          />
        </label>
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-muted">Cómo se cuenta lo ahorrado</legend>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" aria-pressed={accountId === null} onClick={() => setAccountId(null)} className={chip(accountId === null)}>
            Aportes a mano
          </button>
          <button
            type="button"
            aria-pressed={accountId !== null}
            disabled={accountList.length === 0}
            onClick={() => setAccountId(accountId ?? accountList[0]?.id ?? null)}
            className={`${chip(accountId !== null)} disabled:opacity-40`}
          >
            Saldo de una cuenta
          </button>
        </div>
        {accountList.length === 0 && <p className="mt-1 text-xs text-muted">Conecta tu banco en «Tesoro» para usar el saldo de una cuenta.</p>}
      </fieldset>

      {accountId !== null && (
        <div className="space-y-2">
          {accountList.length > 1 && (
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-muted">Cuenta</span>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full rounded-2xl border border-line bg-surface-2 px-4 py-3 text-base"
              >
                {accountList.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name ?? 'Cuenta'} · {formatMoney(a.balance ?? 0, { whole: true })}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" aria-pressed={fromToday} onClick={() => setFromToday(true)} className={chip(fromToday)}>
              Desde hoy
            </button>
            <button type="button" aria-pressed={!fromToday} onClick={() => setFromToday(false)} className={chip(!fromToday)}>
              Todo el saldo
            </button>
          </div>
          <p className="text-xs text-muted">
            {fromToday
              ? `Cuenta lo que la cuenta suba por encima de su saldo de hoy (${formatMoney(selected?.balance ?? 0, { whole: true })}). Útil si es tu cuenta de siempre.`
              : 'Cuenta todo lo que haya en la cuenta. Útil si es una cuenta solo para ahorrar.'}{' '}
            Los aportes a mano se suman igualmente.
          </p>
        </div>
      )}

      <p className="text-xs text-muted">
        Al cumplirla ganas <b className="text-ink">+{GOAL_XP} XP</b>.
      </p>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      <button type="submit" className="w-full rounded-2xl bg-lime py-3.5 font-semibold text-bg">
        {goal ? 'Guardar cambios' : 'Crear meta'}
      </button>
    </form>
  )
}
