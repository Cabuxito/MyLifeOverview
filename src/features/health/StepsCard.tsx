import { useQueryClient } from '@tanstack/react-query'
import { formatDistanceToNow } from 'date-fns'
import { es } from 'date-fns/locale'
import { useState } from 'react'
import { toISODate } from '../../lib/dates'
import { queryKeys } from '../../lib/queryKeys'
import { useNow } from '../../lib/useNow'
import { useHealthLogs } from './api'
import { useStepsSyncStatus } from './stepsApi'
import { runShortcutUrl, STEPS_GOAL, STEPS_SHORTCUT_NAME, stepsProgress } from './stepsLogic'
import { StepsSetupSheet } from './StepsSetupSheet'

/** Today's steps (sent by the iOS Shortcut) against the daily goal, with a button that runs the Shortcut. */
export function StepsCard() {
  const qc = useQueryClient()
  const todayIso = toISODate(useNow())
  const health = useHealthLogs()
  const status = useStepsSyncStatus()
  const [setupOpen, setSetupOpen] = useState(false)

  const today = health.data?.find((l) => l.date === todayIso)
  const steps = today?.steps ?? null
  const kcal = today?.active_kcal ?? null
  const connected = status.data?.connected === true
  const lastSync = status.data?.last_sync_at ?? null

  // The Shortcut runs in another app: mark the data stale so returning to MyLife refetches it,
  // even within the 30 s staleTime.
  const markStale = () => {
    void qc.invalidateQueries({ queryKey: queryKeys.healthLogs, refetchType: 'none' })
    void qc.invalidateQueries({ queryKey: queryKeys.stepsSync, refetchType: 'none' })
  }

  return (
    <section aria-label="Pasos de hoy" className="mx-5 rounded-3xl border border-line bg-surface p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-wide text-muted uppercase">Pasos hoy</h2>
        <button type="button" onClick={() => setSetupOpen(true)} className="text-xs font-semibold text-cyan">
          {connected ? 'Ajustes' : 'Conectar'}
        </button>
      </div>
      <p className="mt-1 font-display text-2xl font-bold tabular-nums">
        {(steps ?? 0).toLocaleString('es-ES')}
        <span className="text-base font-medium text-muted"> / {STEPS_GOAL.toLocaleString('es-ES')}</span>
        {kcal !== null && <span className="ml-2 text-sm font-medium text-muted">· 🔥 {kcal.toLocaleString('es-ES')} kcal activas</span>}
      </p>
      <div className="mt-2 h-2 rounded-full bg-bg" aria-hidden="true">
        <div className="h-2 rounded-full bg-lime" style={{ width: `${stepsProgress(steps) * 100}%` }} />
      </div>
      {connected ? (
        <div className="mt-3 flex items-center justify-between gap-3">
          <span className="text-xs text-muted">
            {lastSync ? `Actualizado ${formatDistanceToNow(new Date(lastSync), { addSuffix: true, locale: es })}` : 'Aún no ha llegado ningún dato'}
          </span>
          <a
            href={runShortcutUrl(STEPS_SHORTCUT_NAME)}
            onClick={markStale}
            className="shrink-0 rounded-xl bg-surface-2 px-3 py-1.5 text-sm font-semibold text-lime"
          >
            Actualizar
          </a>
        </div>
      ) : (
        <p className="mt-3 text-xs text-muted">Conecta Apple Salud con un Atajo de iOS: pasos y, con Apple Watch, sueño y pulso sin apuntarlos.</p>
      )}
      <StepsSetupSheet open={setupOpen} connected={connected} onClose={() => setSetupOpen(false)} />
    </section>
  )
}
