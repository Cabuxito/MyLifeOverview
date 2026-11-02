import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { fromISODate, WEEKDAY_SHORT } from '../../lib/dates'
import type { HeatCell } from './habitLogic'

interface HeatmapProps {
  columns: HeatCell[][]
  color: string
}

function cellStyle(cell: HeatCell, color: string): React.CSSProperties {
  if (cell.future) return { border: '1px solid var(--color-line)', opacity: 0.35 }
  if (cell.ratio >= 1) return { background: color, boxShadow: `0 0 6px -1px ${color}` }
  if (cell.ratio > 0) return { background: color, opacity: 0.25 + cell.ratio * 0.5 }
  if (!cell.scheduled) return { background: 'var(--color-surface-2)', opacity: 0.35 }
  return { background: 'var(--color-surface-2)' }
}

export function Heatmap({ columns, color }: HeatmapProps) {
  return (
    <div className="flex gap-2" role="img" aria-label="Historial de las últimas semanas">
      <div className="grid grid-rows-7 gap-[3px] pt-px text-[9px] leading-[12px] text-muted" aria-hidden="true">
        {WEEKDAY_SHORT.map((d, i) => (
          <span key={d}>{i % 2 === 0 ? d : ''}</span>
        ))}
      </div>
      <div className="flex flex-1 justify-between gap-[3px]">
        {columns.map((col) => (
          <div key={col[0].iso} className="grid grid-rows-7 gap-[3px]">
            {col.map((cell) => (
              <span
                key={cell.iso}
                title={format(fromISODate(cell.iso), "EEE d 'de' MMM", { locale: es })}
                className="block h-3 w-3 rounded-[3px]"
                style={cellStyle(cell, color)}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
