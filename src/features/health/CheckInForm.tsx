import { useState, type FormEvent } from 'react'
import { NumberStepper } from '../../components/NumberStepper'
import { useSaveCheckIn, type CheckInFields, type HealthLog } from './api'
import { ENERGY_FACES, ENERGY_LABELS, isCompleteCheckIn, MOOD_FACES, MOOD_LABELS, WATER_TARGET } from './healthLogic'

interface CheckInFormProps {
  date: string
  log: HealthLog | undefined
}

const fromLog = (log: HealthLog | undefined): CheckInFields => ({
  weight_kg: log?.weight_kg ?? null,
  sleep_hours: log?.sleep_hours ?? null,
  sleep_quality: log?.sleep_quality ?? null,
  water_glasses: log?.water_glasses ?? null,
  steps: log?.steps ?? null,
  mood: log?.mood ?? null,
  energy: log?.energy ?? null,
  note: log?.note ?? null,
})

function Scale(props: {
  legend: string
  faces: readonly string[]
  labels: readonly string[]
  value: number | null
  onChange: (v: number | null) => void
}) {
  const { legend, faces, labels, value, onChange } = props
  return (
    <fieldset>
      <legend className="flex w-full justify-between text-sm font-medium text-muted">
        <span>{legend}</span>
        {value !== null && <span className="text-ink">{labels[value - 1]}</span>}
      </legend>
      <div className="mt-2 grid grid-cols-5 gap-2">
        {faces.map((face, i) => {
          const v = i + 1
          const on = value === v
          return (
            <button
              key={v}
              type="button"
              aria-pressed={on}
              aria-label={labels[i]}
              onClick={() => onChange(on ? null : v)}
              className={`rounded-2xl py-2.5 text-2xl transition-all ${on ? 'scale-105 bg-surface-2 ring-2 ring-lime' : 'bg-bg opacity-70'}`}
            >
              {face}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

const parseDecimal = (s: string): number | null => {
  const n = Number(s.replace(',', '.'))
  return s.trim() === '' || !Number.isFinite(n) ? null : n
}

export function CheckInForm({ date, log }: CheckInFormProps) {
  const save = useSaveCheckIn()
  const [fields, setFields] = useState<CheckInFields>(() => fromLog(log))
  const [initialSteps] = useState(log?.steps ?? null)
  // The Apple Watch Shortcut may send last night's sleep while this form is open: until it is touched here, show the
  // latest synced value and leave it out of the save, so a stale empty field never wipes it.
  const [sleepTouched, setSleepTouched] = useState(false)
  const sleep = sleepTouched ? fields.sleep_hours : (log?.sleep_hours ?? null)
  const sleepFromWatch = !sleepTouched && log?.sleep_source === 'watch' && sleep !== null
  const [weightText, setWeightText] = useState(log?.weight_kg != null ? String(log.weight_kg).replace('.', ',') : '')
  const [saved, setSaved] = useState(false)
  const set = <K extends keyof CheckInFields>(key: K, value: CheckInFields[K]) => {
    setSaved(false)
    setFields((f) => ({ ...f, [key]: value }))
  }

  const weight = parseDecimal(weightText)
  const weightInvalid = weight !== null && (weight < 20 || weight > 400)
  const complete = isCompleteCheckIn({ ...fields, sleep_hours: sleep })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (weightInvalid) return
    // steps and sleep are usually synced by the iOS Shortcut while this form is open; send them only when edited here
    const { steps, sleep_hours, ...rest } = fields
    save.mutate({
      date,
      ...rest,
      ...(steps !== initialSteps && { steps }),
      ...(sleepTouched && { sleep_hours }),
      weight_kg: weight,
      note: fields.note?.trim() || null,
    })
    setSaved(true)
  }

  return (
    <form onSubmit={submit} className="mx-5 space-y-5 rounded-3xl border border-line bg-surface p-5">
      <Scale legend="¿Cómo te sientes?" faces={MOOD_FACES} labels={MOOD_LABELS} value={fields.mood} onChange={(v) => set('mood', v)} />
      <Scale legend="Energía" faces={ENERGY_FACES} labels={ENERGY_LABELS} value={fields.energy} onChange={(v) => set('energy', v)} />

      <div className="space-y-3 border-t border-line pt-4">
        <NumberStepper
          label="Sueño"
          unit="h"
          value={sleep}
          onChange={(v) => {
            setSleepTouched(true)
            set('sleep_hours', v)
          }}
          step={0.5}
          min={0}
          max={24}
          start={7.5}
        />
        {sleepFromWatch && <p className="-mt-1 text-xs text-muted">⌚ Del Apple Watch. Si lo cambias, se queda el tuyo.</p>}
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-muted">Calidad</span>
          <div className="flex gap-1" role="radiogroup" aria-label="Calidad del sueño">
            {[1, 2, 3, 4, 5].map((q) => (
              <button
                key={q}
                type="button"
                role="radio"
                aria-checked={fields.sleep_quality === q}
                aria-label={`${q} de 5`}
                onClick={() => set('sleep_quality', fields.sleep_quality === q ? null : q)}
                className={`text-2xl ${(fields.sleep_quality ?? 0) >= q ? 'text-flame' : 'text-line'}`}
              >
                ★
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="space-y-3 border-t border-line pt-4">
        <NumberStepper
          label="Agua"
          unit={fields.water_glasses === 1 ? 'vaso' : 'vasos'}
          value={fields.water_glasses}
          onChange={(v) => set('water_glasses', v)}
          step={1}
          min={0}
          max={40}
          start={1}
        />
        <div className="flex gap-1" aria-hidden="true">
          {Array.from({ length: WATER_TARGET }, (_, i) => (
            <span
              key={i}
              className={`h-2 flex-1 rounded-full ${(fields.water_glasses ?? 0) > i ? 'bg-cyan shadow-glow-cyan' : 'bg-bg'}`}
            />
          ))}
        </div>
        <label className="flex items-center justify-between gap-3">
          <span className="text-sm font-medium text-muted">Pasos</span>
          <input
            inputMode="numeric"
            value={fields.steps ?? ''}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, '').slice(0, 6)
              set('steps', digits ? Math.min(200000, Number(digits)) : null)
            }}
            placeholder="0"
            className="w-32 rounded-xl bg-bg px-3 py-2 text-right font-semibold tabular-nums"
          />
        </label>
        <label className="flex items-center justify-between gap-3">
          <span className="text-sm font-medium text-muted">Peso</span>
          <span className="flex items-center gap-2">
            <input
              inputMode="decimal"
              value={weightText}
              onChange={(e) => {
                setSaved(false)
                setWeightText(e.target.value.replace(/[^\d.,]/g, '').slice(0, 6))
              }}
              placeholder="–"
              aria-invalid={weightInvalid}
              className={`w-24 rounded-xl bg-bg px-3 py-2 text-right font-semibold tabular-nums ${weightInvalid ? 'ring-2 ring-danger' : ''}`}
            />
            <span className="text-sm text-muted">kg</span>
          </span>
        </label>
      </div>

      <label className="block border-t border-line pt-4">
        <span className="text-sm font-medium text-muted">Nota (opcional)</span>
        <textarea
          value={fields.note ?? ''}
          onChange={(e) => set('note', e.target.value.slice(0, 500))}
          rows={2}
          placeholder="¿Algo que destacar de hoy?"
          className="mt-1.5 w-full resize-none rounded-2xl bg-bg px-4 py-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan"
        />
      </label>

      <button type="submit" disabled={weightInvalid} className="w-full rounded-2xl bg-lime py-3.5 font-semibold text-bg shadow-glow-lime disabled:opacity-40">
        {saved ? 'Guardado ✓' : 'Guardar check-in'}
      </button>
      <p className="text-center text-xs text-muted">
        {complete ? 'Check-in completo.' : 'Ánimo, energía y sueño completan el check-in.'}
      </p>
    </form>
  )
}
