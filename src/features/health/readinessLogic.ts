import { shiftISODate } from '../../lib/dates'

/**
 * «Cómo estás hoy»: today's sleep, resting heart rate and HRV (from the Apple Watch through the iOS Shortcut) compared
 * with your own usual of the previous 30 days. Orientative only: it never replaces how you feel.
 */

export interface ReadinessDay {
  date: string
  sleep_hours: number | null
  resting_hr: number | null
  hrv_ms: number | null
}

export type Metric = 'sleep' | 'resting_hr' | 'hrv'
export type SignalStatus = 'good' | 'ok' | 'low'
export type ReadinessLevel = 'push' | 'normal' | 'easy'

export interface Signal {
  metric: Metric
  today: number
  usual: number
  status: SignalStatus
}

export type Readiness =
  /** No heart data from the watch today: the card stays hidden. */
  | { kind: 'none' }
  /** Heart data today, but too few earlier days to know your usual yet. */
  | { kind: 'learning'; days: number; needed: number }
  | { kind: 'ready'; level: ReadinessLevel; signals: Signal[] }

/** Days before today the usual is taken from. */
export const BASELINE_DAYS = 30
/** Earlier days with a value a metric needs before it is compared. */
export const MIN_BASELINE_DAYS = 7

const round1 = (n: number) => Math.round(n * 10) / 10

function usualOf(days: readonly ReadinessDay[], pick: (d: ReadinessDay) => number | null, todayIso: string) {
  const from = shiftISODate(todayIso, -BASELINE_DAYS)
  const values = days
    .filter((d) => d.date >= from && d.date < todayIso)
    .map(pick)
    .filter((v): v is number => v !== null)
  return {
    count: values.length,
    usual: values.length >= MIN_BASELINE_DAYS ? values.reduce((a, b) => a + b, 0) / values.length : null,
  }
}

/** Sleep: short is under 6 h or an hour below your usual; good is at least your usual and 7 h. */
function sleepStatus(today: number, usual: number): SignalStatus {
  if (today < 6 || today <= usual - 1) return 'low'
  return today >= usual && today >= 7 ? 'good' : 'ok'
}

/** Resting heart rate: 5 bpm or more above your usual means the body is still working; at or below it is good. */
function restingHrStatus(today: number, usual: number): SignalStatus {
  if (today >= usual + 5) return 'low'
  return today <= usual ? 'good' : 'ok'
}

/** HRV: 15 % or more below your usual is a strain sign; at or above it is good. */
function hrvStatus(today: number, usual: number): SignalStatus {
  if (today <= usual * 0.85) return 'low'
  return today >= usual ? 'good' : 'ok'
}

export function readiness(days: readonly ReadinessDay[], todayIso: string): Readiness {
  const today = days.find((d) => d.date === todayIso)
  if (!today || (today.resting_hr === null && today.hrv_ms === null)) return { kind: 'none' }

  const metrics: Array<{
    metric: Metric
    value: number | null
    pick: (d: ReadinessDay) => number | null
    status: (today: number, usual: number) => SignalStatus
    round: (n: number) => number
  }> = [
    { metric: 'sleep', value: today.sleep_hours, pick: (d) => d.sleep_hours, status: sleepStatus, round: round1 },
    { metric: 'resting_hr', value: today.resting_hr, pick: (d) => d.resting_hr, status: restingHrStatus, round: Math.round },
    { metric: 'hrv', value: today.hrv_ms, pick: (d) => d.hrv_ms, status: hrvStatus, round: Math.round },
  ]

  const signals: Signal[] = []
  let heartDays = 0
  for (const m of metrics) {
    const { count, usual } = usualOf(days, m.pick, todayIso)
    if (m.metric !== 'sleep' && m.value !== null) heartDays = Math.max(heartDays, count)
    if (m.value === null || usual === null) continue
    const rounded = m.round(usual)
    signals.push({ metric: m.metric, today: m.value, usual: rounded, status: m.status(m.value, rounded) })
  }

  // The heart metrics are what the watch adds; without one of them compared there is nothing to say yet.
  if (!signals.some((s) => s.metric !== 'sleep')) {
    return { kind: 'learning', days: Math.min(heartDays, MIN_BASELINE_DAYS - 1), needed: MIN_BASELINE_DAYS }
  }

  const lows = signals.filter((s) => s.status === 'low').length
  const goods = signals.filter((s) => s.status === 'good').length
  const level: ReadinessLevel = lows >= 2 || lows === signals.length ? 'easy' : lows === 0 && goods >= 2 ? 'push' : 'normal'
  return { kind: 'ready', level, signals }
}

export const LEVEL_TEXT: Record<ReadinessLevel, { title: string; hint: string; icon: string }> = {
  push: { icon: '💪', title: 'Día para apretar', hint: 'Has descansado bien: buen día para un entreno exigente.' },
  normal: { icon: '👌', title: 'Día normal', hint: 'Sigue con lo que tenías pensado.' },
  easy: { icon: '🌿', title: 'Día suave', hint: 'Tu cuerpo va cargado: mejor algo ligero, un paseo o descansar.' },
}

const decimal = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 1 })

/** «Sueño 6,2 h · sueles 7,4 h» */
export function signalLine(s: Signal): string {
  switch (s.metric) {
    case 'sleep':
      return `Sueño ${decimal(s.today)} h · sueles ${decimal(s.usual)} h`
    case 'resting_hr':
      return `Pulso en reposo ${s.today} · sueles ${s.usual}`
    case 'hrv':
      return `VFC ${s.today} ms · sueles ${s.usual} ms`
  }
}
