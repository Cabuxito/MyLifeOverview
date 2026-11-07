import type { ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ListSkeleton, LoadError } from '../../components/LoadStates'
import { isoWeekday, shiftISODate, toISODate } from '../../lib/dates'
import { useNow } from '../../lib/useNow'
import { formatMoney } from '../finance/financeLogic'
import { deviceTimezone, useReminders, useSaveReminder } from '../reminders/api'
import { InsightsCard } from '../insights/InsightsPage'
import { useWeeklySummary } from './api'
import {
  delta,
  formatDecimal,
  formatWhole,
  habitRate,
  mondayOf,
  weekRangeLabel,
  weekTitle,
  WEEKLY_SUMMARY_PRESET,
  WEEKLY_SUMMARY_URL,
  type Delta,
  type WeeklySummary,
} from './weeklyLogic'

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

export function WeeklySummaryPage() {
  const now = useNow()
  const todayIso = toISODate(now)
  const currentWeek = mondayOf(todayIso)
  const [params, setParams] = useSearchParams()
  const requested = params.get('semana')
  const weekStart = requested && ISO_DATE.test(requested) && requested <= currentWeek ? mondayOf(requested) : currentWeek
  const isCurrent = weekStart === currentWeek

  const summary = useWeeklySummary(weekStart)
  // a week in progress is compared with the same days of the previous week (Mon–Thu vs Mon–Thu)
  const daysSoFar = isCurrent ? isoWeekday(now) : 7
  const previous = useWeeklySummary(shiftISODate(weekStart, -7), daysSoFar)
  const goTo = (start: string) => setParams(start === currentWeek ? {} : { semana: start }, { replace: true })

  const s = summary.data
  const p = previous.data

  return (
    <>
      <header className="px-5 pt-6 pb-4">
        <Link to="/" className="text-xs font-semibold tracking-wider text-muted uppercase">
          ‹ Base
        </Link>
        <h1 className="font-display text-3xl font-bold tracking-tight">{weekTitle(weekStart, todayIso)}</h1>
      </header>

      <div className="space-y-4">
        <nav aria-label="Cambiar de semana" className="mx-5 flex items-center justify-between rounded-2xl border border-line bg-surface px-2 py-1.5">
          <button
            type="button"
            onClick={() => goTo(shiftISODate(weekStart, -7))}
            className="rounded-xl px-3 py-1.5 text-lg font-semibold text-cyan"
            aria-label="Semana anterior"
          >
            ‹
          </button>
          <span className="text-sm font-semibold tabular-nums">{weekRangeLabel(weekStart, shiftISODate(weekStart, 6))}</span>
          <button
            type="button"
            onClick={() => goTo(shiftISODate(weekStart, 7))}
            disabled={isCurrent}
            className="rounded-xl px-3 py-1.5 text-lg font-semibold text-cyan disabled:text-line"
            aria-label="Semana siguiente"
          >
            ›
          </button>
        </nav>

        {summary.isPending ? (
          <ListSkeleton />
        ) : summary.isError || !s ? (
          <LoadError onRetry={() => void summary.refetch()} />
        ) : (
          <SummaryCards s={s} p={p} />
        )}

        <InsightsCard />

        <NotifyCard />
      </div>
    </>
  )
}

function SummaryCards({ s, p }: { s: WeeklySummary; p: WeeklySummary | undefined }) {
  const rate = habitRate(s)
  const prevRate = p ? habitRate(p) : null
  const h = s.health
  const weightChange = h.weight != null && h.weight_before != null ? Math.round((h.weight - h.weight_before) * 10) / 10 : null

  return (
    <>
      <p className="mx-5 -mt-1 text-xs text-muted">
        {s.days_counted < 7
          ? `Llevas ${s.days_counted} de 7 días · las cifras de color comparan con los mismos días de la semana pasada.`
          : 'Las cifras de color comparan con la semana anterior.'}
      </p>

      <section aria-label="XP de la semana" className="mx-5 rounded-3xl border border-lime/30 bg-lime/5 p-4">
        <p className="text-xs font-semibold tracking-wider text-muted uppercase">XP ganado</p>
        <p className="font-display text-4xl font-bold text-lime tabular-nums">+{formatWhole(s.xp)}</p>
        <DeltaText d={delta(s.xp, p?.xp)} good="up" />
      </section>

      <div className="mx-5 grid grid-cols-2 gap-3">
        <Stat label="Hábitos" icon="✅" value={rate == null ? '—' : `${rate} %`} sub={`${s.habits.done} de ${s.habits.scheduled} días`}
          d={delta(rate, prevRate, { unit: 'pts' })} good="up" />
        <Stat label="Entrenos" icon="🏋️" value={formatWhole(s.gym.workouts)}
          sub={s.gym.workouts ? `${formatWhole(s.gym.minutes)} min` : 'Ninguno'} d={delta(s.gym.workouts, p?.gym.workouts)} good="up" />
        <Stat label="Tareas hechas" icon="☑️" value={formatWhole(s.tasks.done)}
          sub={s.tasks.overdue ? `${s.tasks.overdue} ${s.tasks.overdue === 1 ? 'vencida' : 'vencidas'}` : 'Nada vencido'} d={delta(s.tasks.done, p?.tasks.done)} good="up" />
        <Stat label="Sueño medio" icon="😴" value={h.sleep_avg == null ? '—' : `${formatDecimal(h.sleep_avg)} h`}
          sub={`${h.check_ins} check-ins`} d={delta(h.sleep_avg, p?.health.sleep_avg, { unit: 'h', decimals: true })} good="up" />
      </div>

      {s.gym.workouts > 0 && (
        <Card title="Forja" to="/gym/progreso">
          <Row label="Volumen" value={`${formatWhole(s.gym.volume_kg)} kg`} d={delta(s.gym.volume_kg, p?.gym.volume_kg, { percent: true })} good="up" />
          <Row label="Series" value={formatWhole(s.gym.sets)} />
          <Row label="Récords" value={s.gym.prs ? `🏆 ${s.gym.prs}` : '0'} />
        </Card>
      )}

      <Card title="Vitalidad" to="/salud">
        <Row label="Ánimo medio" value={h.mood_avg == null ? '—' : `${formatDecimal(h.mood_avg)} / 5`}
          d={delta(h.mood_avg, p?.health.mood_avg, { decimals: true })} good="up" />
        <Row label="Energía media" value={h.energy_avg == null ? '—' : `${formatDecimal(h.energy_avg)} / 5`}
          d={delta(h.energy_avg, p?.health.energy_avg, { decimals: true })} good="up" />
        <Row label="Pasos al día" value={h.steps_avg == null ? '—' : formatWhole(h.steps_avg)}
          d={delta(h.steps_avg, p?.health.steps_avg, { percent: true })} good="up" />
        <Row label="Agua al día" value={h.water_avg == null ? '—' : `${formatDecimal(h.water_avg)} vasos`} />
        <Row
          label="Peso"
          value={h.weight == null ? '—' : `${formatDecimal(h.weight)} kg`}
          d={weightChange == null ? null : delta(weightChange, 0, { unit: 'kg', decimals: true })}
          good="none"
        />
      </Card>

      {s.money.connected && (
        <Card title="Tesoro" to="/dinero/movimientos">
          <Row label="Gastado" value={formatMoney(s.money.spent, { whole: true })}
            d={delta(s.money.spent, p?.money.spent, { percent: true })} good="down" />
          <Row label="Ingresos" value={formatMoney(s.money.income, { whole: true })} />
          {s.money.top.length > 0 && (
            <ul className="mt-2 space-y-1.5 border-t border-line pt-2.5" aria-label="Donde más gastaste">
              {s.money.top.map((c) => (
                <li key={c.name} className="flex items-center gap-2 text-sm">
                  <span aria-hidden="true">{c.icon}</span>
                  <span className="flex-1 truncate">{c.name}</span>
                  <span className="font-semibold tabular-nums">{formatMoney(c.spent, { whole: true })}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </>
  )
}

type Good = 'up' | 'down' | 'none'

function DeltaText({ d, good }: { d: Delta | null; good: Good }) {
  if (!d) return null
  const color =
    d.trend === 'same' || good === 'none' ? 'text-muted' : d.trend === good ? 'text-lime' : 'text-pink'
  return (
    <span className={`text-xs font-semibold tabular-nums ${color}`}>
      {d.text}
      <span className="sr-only"> vs semana anterior</span>
    </span>
  )
}

function Stat(props: { label: string; icon: string; value: string; sub: string; d: Delta | null; good: Good }) {
  return (
    <div className="rounded-3xl border border-line bg-surface p-3.5">
      <p className="text-xs font-semibold text-muted">
        <span aria-hidden="true">{props.icon}</span> {props.label}
      </p>
      <p className="mt-1 font-display text-2xl font-bold tabular-nums">{props.value}</p>
      <p className="text-xs text-muted">{props.sub}</p>
      <DeltaText d={props.d} good={props.good} />
    </div>
  )
}

function Card({ title, to, children }: { title: string; to: string; children: ReactNode }) {
  return (
    <section className="mx-5 rounded-3xl border border-line bg-surface p-4">
      <div className="mb-1 flex items-center justify-between">
        <h2 className="text-xs font-semibold tracking-wider text-muted uppercase">{title}</h2>
        <Link to={to} className="text-xs font-semibold text-cyan">
          Ver
        </Link>
      </div>
      <dl className="divide-y divide-line">{children}</dl>
    </section>
  )
}

function Row({ label, value, d, good = 'none' }: { label: string; value: string; d?: Delta | null; good?: Good }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="text-right">
        <span className="font-semibold tabular-nums">{value}</span>
        {d && (
          <span className="block">
            <DeltaText d={d} good={good} />
          </span>
        )}
      </dd>
    </div>
  )
}

/** Sunday notification with the summary: a normal weekly reminder that opens this screen. */
function NotifyCard() {
  const reminders = useReminders()
  const save = useSaveReminder()
  if (reminders.isPending || reminders.isError) return null
  const existing = reminders.data.find((r) => r.url === WEEKLY_SUMMARY_URL && r.active)

  return (
    <section className="mx-5 rounded-3xl border border-line bg-surface p-4">
      <h2 className="font-semibold">📬 Resumen cada semana</h2>
      {existing ? (
        <p className="mt-1 text-sm text-muted">
          Te llega como notificación con las cifras de la semana.{' '}
          <Link to="/recordatorios" className="font-semibold text-cyan">
            Cambiar día u hora
          </Link>
        </p>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted">
            Recibe una notificación los domingos a las 19:00 con tus entrenos, hábitos, sueño, gasto y XP.
          </p>
          <button
            type="button"
            onClick={() =>
              save.mutate({
                id: crypto.randomUUID(),
                isNew: true,
                title: WEEKLY_SUMMARY_PRESET.title,
                body: null,
                url: WEEKLY_SUMMARY_PRESET.url,
                kind: WEEKLY_SUMMARY_PRESET.kind,
                time_of_day: WEEKLY_SUMMARY_PRESET.time,
                days_of_week: WEEKLY_SUMMARY_PRESET.days,
                day_of_month: null,
                fire_at: null,
                timezone: deviceTimezone(),
                active: true,
              })
            }
            className="mt-3 w-full rounded-2xl bg-cyan py-3 font-semibold text-bg"
          >
            Avisarme los domingos
          </button>
        </>
      )}
    </section>
  )
}
