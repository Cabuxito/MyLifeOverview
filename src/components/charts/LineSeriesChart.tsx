import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

export interface SeriesDef<K extends string> {
  key: K
  label: string
  color: string
}

interface LineSeriesChartProps<K extends string> {
  data: Array<{ label: string } & Record<K, number | null>>
  series: SeriesDef<K>[]
  unit: string
  height?: number
  /** Label shown in the tooltip header for each x value. */
  formatX?: (label: string) => string
}

function ChartTooltip<K extends string>({
  active,
  payload,
  label,
  series,
  unit,
  formatX,
}: {
  active?: boolean
  payload?: Array<{ dataKey?: unknown; value?: unknown }>
  label?: string
  series: SeriesDef<K>[]
  unit: string
  formatX?: (l: string) => string
}) {
  if (!active || !payload?.length || label === undefined) return null
  return (
    <div className="rounded-xl border border-line bg-bg/95 px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-semibold text-ink">{formatX ? formatX(label) : label}</p>
      {series.map((s) => {
        const v = payload.find((p) => p.dataKey === s.key)?.value
        if (typeof v !== 'number') return null
        return (
          <p key={s.key} className="flex items-center gap-2 text-muted">
            <span className="h-2 w-2 rounded-full" style={{ background: s.color }} aria-hidden="true" />
            {s.label}: <b className="text-ink">{v.toLocaleString('es-ES', { maximumFractionDigits: 1 })} {unit}</b>
          </p>
        )
      })}
    </div>
  )
}

/** Single-axis line chart: 2px lines, 8px markers, recessive grid, crosshair tooltip (dataviz mark specs). */
export default function LineSeriesChart<K extends string>({ data, series, unit, height = 220, formatX }: LineSeriesChartProps<K>) {
  return (
    <div style={{ height }} aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
          <CartesianGrid vertical={false} stroke="var(--color-line)" strokeOpacity={0.6} />
          <XAxis
            dataKey="label"
            tickFormatter={formatX}
            tick={{ fill: 'var(--color-muted)', fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: 'var(--color-line)' }}
            minTickGap={24}
          />
          <YAxis
            tick={{ fill: 'var(--color-muted)', fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            width={44}
            domain={['auto', 'auto']}
            allowDecimals={false}
          />
          <Tooltip
            cursor={{ stroke: 'var(--color-muted)', strokeDasharray: '3 3' }}
            content={<ChartTooltip series={series} unit={unit} formatX={formatX} />}
          />
          {series.map((s) => (
            <Line
              key={s.key}
              type="monotone"
              dataKey={s.key}
              name={s.label}
              stroke={s.color}
              strokeWidth={2}
              dot={{ r: 4, fill: s.color, stroke: 'var(--color-surface)', strokeWidth: 2 }}
              activeDot={{ r: 6, stroke: 'var(--color-surface)', strokeWidth: 2 }}
              connectNulls
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
