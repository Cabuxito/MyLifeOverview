import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { useState } from 'react'
import { ChartCard } from '../../components/charts/ChartCard'
import { ListSkeleton, LoadError } from '../../components/LoadStates'
import { PageHeader } from '../../components/PageHeader'
import { fromISODate, shiftISODate, toISODate } from '../../lib/dates'
import { useNow } from '../../lib/useNow'
import { useHealthLogs } from './api'
import { CheckInForm } from './CheckInForm'
import { average, checkInStreak, daysInRange, movingAverage, weightChange } from './healthLogic'
import { ProteinCard } from '../meals/ProteinCard'
import { StepsCard } from './StepsCard'

const RANGES = [7, 30, 90] as const
const fmtDay = (iso: string) => format(fromISODate(iso), 'd MMM', { locale: es })

export function HealthPage() {
  const todayIso = toISODate(useNow())
  const [date, setDate] = useState(todayIso)
  const [range, setRange] = useState<(typeof RANGES)[number]>(30)
  const logs = useHealthLogs()

  if (logs.isPending) {
    return (
      <>
        <PageHeader title="Salud" />
        <ListSkeleton />
      </>
    )
  }
  if (logs.isError) {
    return (
      <>
        <PageHeader title="Salud" />
        <LoadError onRetry={() => void logs.refetch()} />
      </>
    )
  }

  const days = daysInRange(logs.data, todayIso, range)
  const weights = days.map((d) => d.log?.weight_kg ?? null)
  const sleep = days.map((d) => d.log?.sleep_hours ?? null)
  const steps = days.map((d) => d.log?.steps ?? null)
  const restingHr = days.map((d) => d.log?.resting_hr ?? null)
  const hrv = days.map((d) => d.log?.hrv_ms ?? null)
  const trend = movingAverage(weights, 7)
  const change = weightChange(weights)
  const streak = checkInStreak(logs.data, todayIso)
  const isToday = date === todayIso
  const dayLabel = isToday ? 'Hoy' : date === shiftISODate(todayIso, -1) ? 'Ayer' : fmtDay(date)

  return (
    <>
      <PageHeader title="Salud" eyebrow={streak > 1 ? `🔥 ${streak} días seguidos haciendo check-in` : undefined} />

      <div className="space-y-4">
        <StepsCard />
        <ProteinCard />

        <div className="mx-5 flex items-center justify-between rounded-2xl bg-surface p-1">
          <button
            type="button"
            onClick={() => setDate(shiftISODate(date, -1))}
            aria-label="Día anterior"
            className="rounded-xl px-4 py-2 text-lg"
          >
            ‹
          </button>
          <span className="font-semibold">{dayLabel}</span>
          <button
            type="button"
            onClick={() => setDate(shiftISODate(date, 1))}
            disabled={isToday}
            aria-label="Día siguiente"
            className="rounded-xl px-4 py-2 text-lg disabled:opacity-30"
          >
            ›
          </button>
        </div>

        <CheckInForm key={date} date={date} log={logs.data.find((l) => l.date === date)} />

        <div role="tablist" aria-label="Periodo" className="mx-5 flex gap-1 rounded-2xl bg-surface p-1">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              role="tab"
              aria-selected={range === r}
              onClick={() => setRange(r)}
              className={`flex-1 rounded-xl py-2 text-sm font-semibold ${range === r ? 'bg-surface-2 text-ink' : 'text-muted'}`}
            >
              {r} días
            </button>
          ))}
        </div>

        <section className="mx-5 grid grid-cols-3 gap-2">
          <Tile label="Sueño medio" value={fmt(average(sleep), 'h')} />
          <Tile label="Ánimo medio" value={fmt(average(days.map((d) => d.log?.mood ?? null)), '/5')} />
          {/* The change needs two weigh-ins in the range; until then show the latest weight itself. */}
          <Tile
            label={change === null ? 'Peso' : 'Cambio peso'}
            value={change === null ? fmt(weights.findLast((w) => w !== null) ?? null, 'kg') : `${change > 0 ? '+' : ''}${fmt(change, 'kg')}`}
          />
        </section>

        <ChartCard
          title="Peso"
          unit="kg"
          formatX={fmtDay}
          empty="Apunta tu peso en el check-in para ver la tendencia."
          data={weights.some((w) => w !== null) ? days.map((d, i) => ({ label: d.date, peso: weights[i], media: trend[i] })) : []}
          series={[
            { key: 'peso', label: 'Peso', color: 'var(--color-chart-2)' },
            { key: 'media', label: 'Media 7 días', color: 'var(--color-chart-1)' },
          ]}
        />
        <ChartCard
          title="Pasos"
          unit="pasos"
          formatX={fmtDay}
          empty="Tus pasos aparecerán aquí cuando el Atajo los envíe."
          data={steps.some((s) => s !== null) ? days.map((d, i) => ({ label: d.date, pasos: steps[i] })) : []}
          series={[{ key: 'pasos', label: 'Pasos', color: 'var(--color-chart-1)' }]}
        />
        <ChartCard
          title="Horas de sueño"
          unit="h"
          formatX={fmtDay}
          empty="Apunta cuánto dormiste para ver tu patrón de sueño."
          data={sleep.some((s) => s !== null) ? days.map((d, i) => ({ label: d.date, sueno: sleep[i] })) : []}
          series={[{ key: 'sueno', label: 'Sueño', color: 'var(--color-chart-1)' }]}
        />
        {/* Only with an Apple Watch: hidden until the Shortcut has sent heart data. */}
        {(restingHr.some((v) => v !== null) || hrv.some((v) => v !== null)) && (
          <ChartCard
            title="Pulso en reposo y VFC"
            unit=""
            formatX={fmtDay}
            data={days.map((d, i) => ({ label: d.date, pulso: restingHr[i], vfc: hrv[i] }))}
            series={[
              { key: 'pulso', label: 'Pulso en reposo (lpm)', color: 'var(--color-chart-2)' },
              { key: 'vfc', label: 'VFC (ms)', color: 'var(--color-chart-1)' },
            ]}
          />
        )}
        <ChartCard
          title="Ánimo y energía"
          unit="/5"
          formatX={fmtDay}
          empty="Tu ánimo y energía aparecerán aquí."
          data={
            days.some((d) => d.log?.mood != null || d.log?.energy != null)
              ? days.map((d) => ({ label: d.date, animo: d.log?.mood ?? null, energia: d.log?.energy ?? null }))
              : []
          }
          series={[
            { key: 'animo', label: 'Ánimo', color: 'var(--color-chart-1)' },
            { key: 'energia', label: 'Energía', color: 'var(--color-chart-2)' },
          ]}
        />
      </div>
    </>
  )
}

function fmt(value: number | null, unit: string): string {
  if (value === null) return '–'
  return `${value.toLocaleString('es-ES', { maximumFractionDigits: 1 })}${unit.startsWith('/') ? '' : ' '}${unit}`
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-3">
      <p className="truncate text-base font-bold">{value}</p>
      <p className="text-[11px] text-muted">{label}</p>
    </div>
  )
}
