import { Link } from 'react-router'
import { toISODate } from '../../lib/dates'
import { useNow } from '../../lib/useNow'
import { useHealthLogs } from './api'
import { LEVEL_TEXT, readiness, signalLine, type SignalStatus } from './readinessLogic'

const STATUS_DOT: Record<SignalStatus, string> = {
  good: 'bg-lime',
  ok: 'bg-muted',
  low: 'bg-pink',
}

/** «Cómo estás hoy» on Hoy: only when the Apple Watch sent heart data today, otherwise nothing at all. */
export function ReadinessCard() {
  const todayIso = toISODate(useNow())
  const health = useHealthLogs()
  if (!health.data) return null

  const r = readiness(health.data, todayIso)
  if (r.kind === 'none') return null

  if (r.kind === 'learning') {
    return (
      <section aria-label="Cómo estás hoy" className="mx-5 rounded-3xl border border-line bg-surface p-4">
        <h2 className="text-xs font-semibold tracking-wider text-muted uppercase">⌚ Cómo estás hoy</h2>
        <p className="mt-1 text-sm">
          Estoy aprendiendo cuál es tu normal: llevo <b>{r.days}</b> de {r.needed} días con datos del reloj.
        </p>
      </section>
    )
  }

  const text = LEVEL_TEXT[r.level]
  return (
    <Link to="/salud" aria-label={`Cómo estás hoy: ${text.title}`} className="mx-5 block rounded-3xl border border-line bg-surface p-4 active:bg-surface-2">
      <h2 className="text-xs font-semibold tracking-wider text-muted uppercase">⌚ Cómo estás hoy</h2>
      <p className="mt-1 flex items-center gap-2 font-display text-xl font-bold">
        <span aria-hidden="true">{text.icon}</span>
        {text.title}
      </p>
      <p className="text-sm text-muted">{text.hint}</p>
      <ul className="mt-3 space-y-1">
        {r.signals.map((s) => (
          <li key={s.metric} className="flex items-center gap-2 text-sm">
            <span className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT[s.status]}`} aria-hidden="true" />
            {signalLine(s)}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[11px] text-muted">Orientativo: comparado con tus últimos 30 días. Lo que sientes manda.</p>
    </Link>
  )
}
