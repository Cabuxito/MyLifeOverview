interface NumberStepperProps {
  label: string
  value: number | null
  onChange: (value: number | null) => void
  step: number
  min: number
  max: number
  unit?: string
  /** Value used for the first tap when empty. */
  start?: number
}

export function NumberStepper({ label, value, onChange, step, min, max, unit, start }: NumberStepperProps) {
  const bump = (dir: 1 | -1) => {
    const base = value ?? start ?? min
    const next = value === null ? base : Math.round((base + dir * step) * 100) / 100
    onChange(Math.min(max, Math.max(min, next)))
  }
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm font-medium text-muted">{label}</span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => bump(-1)}
          disabled={value === null || value <= min}
          aria-label={`Menos ${label.toLowerCase()}`}
          className="h-10 w-10 rounded-full bg-bg text-lg disabled:opacity-30"
        >
          −
        </button>
        <span className="w-20 text-center text-lg font-semibold tabular-nums" aria-live="polite">
          {value === null ? '–' : `${value.toLocaleString('es-ES')}${unit ? ` ${unit}` : ''}`}
        </span>
        <button
          type="button"
          onClick={() => bump(1)}
          disabled={value !== null && value >= max}
          aria-label={`Más ${label.toLowerCase()}`}
          className="h-10 w-10 rounded-full bg-bg text-lg disabled:opacity-30"
        >
          +
        </button>
      </div>
    </div>
  )
}
