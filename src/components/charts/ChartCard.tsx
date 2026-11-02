import { lazy, Suspense, useState } from 'react'
import type { SeriesDef } from './LineSeriesChart'

// Recharts is heavy; only screens that draw charts download it.
const LineSeriesChart = lazy(() => import('./LineSeriesChart'))

interface ChartCardProps<K extends string> {
  title: string
  data: Array<{ label: string } & Record<K, number | null>>
  series: SeriesDef<K>[]
  unit: string
  formatX?: (label: string) => string
  empty?: string
  height?: number
}

/** Chart + legend (for 2+ series) + a data table toggle, so the numbers never depend on colour or hover alone. */
export function ChartCard<K extends string>({ title, data, series, unit, formatX, empty, height = 220 }: ChartCardProps<K>) {
  const [showTable, setShowTable] = useState(false)

  return (
    <section className="mx-5 rounded-3xl border border-line bg-surface p-4" aria-label={title}>
      <div className="mb-2 flex items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold">{title}</h2>
          {series.length > 1 && (
            <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
              {series.map((s) => (
                <li key={s.key} className="flex items-center gap-1.5">
                  <span className="h-0.5 w-4 rounded-full" style={{ background: s.color }} aria-hidden="true" />
                  {s.label}
                </li>
              ))}
            </ul>
          )}
        </div>
        {data.length > 0 && (
          <button
            type="button"
            onClick={() => setShowTable((v) => !v)}
            aria-pressed={showTable}
            className="shrink-0 rounded-full bg-bg px-3 py-1 text-xs font-semibold text-muted"
          >
            {showTable ? 'Gráfica' : 'Datos'}
          </button>
        )}
      </div>

      {data.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">{empty ?? 'Aún no hay datos.'}</p>
      ) : showTable ? (
        <div className="max-h-64 overflow-y-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th className="py-1 font-medium">Fecha</th>
                {series.map((s) => (
                  <th key={s.key} className="py-1 text-right font-medium">
                    {s.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {[...data].reverse().map((row) => (
                <tr key={row.label}>
                  <td className="py-1.5 text-muted">{formatX ? formatX(row.label) : row.label}</td>
                  {series.map((s) => (
                    <td key={s.key} className="py-1.5 text-right tabular-nums">
                      {row[s.key] === null ? '–' : `${(row[s.key] as number).toLocaleString('es-ES', { maximumFractionDigits: 1 })} ${unit}`}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Suspense fallback={<div className="animate-pulse rounded-2xl bg-bg" style={{ height }} />}>
          <LineSeriesChart data={data} series={series} unit={unit} formatX={formatX} height={height} />
        </Suspense>
      )}
    </section>
  )
}
