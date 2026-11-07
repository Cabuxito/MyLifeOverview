import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { BottomSheet } from '../../components/BottomSheet'
import { ListSkeleton, LoadError } from '../../components/LoadStates'
import { NumberStepper } from '../../components/NumberStepper'
import { ProgressRing } from '../../components/ProgressRing'
import { fromISODate, shiftISODate, toISODate } from '../../lib/dates'
import { useNow } from '../../lib/useNow'
import { useProfile, type Profile } from '../gamification/useProfile'
import { useHealthLogs } from '../health/api'
import { useMeals, useSaveProteinGoal } from './api'
import { MealSheet } from './MealSheet'
import {
  dayTotals,
  DEFAULT_PROTEIN_GOAL,
  formatGrams,
  mealsBySlot,
  slotForHour,
  suggestedProteinGoal,
  type Meal,
  type Slot,
} from './mealsLogic'

const fmtDay = (iso: string) => format(fromISODate(iso), "EEEE d 'de' MMMM", { locale: es })

export function MealsPage() {
  const now = useNow()
  const todayIso = toISODate(now)
  const [params, setParams] = useSearchParams()
  const [date, setDate] = useState(todayIso)
  const [editing, setEditing] = useState<Meal | null>(null)
  const [addSlot, setAddSlot] = useState<Slot>(() => slotForHour(now.getHours()))
  const [goalOpen, setGoalOpen] = useState(false)
  // ?nueva opens the add sheet straight away (the "+ Añadir" on the Salud card links here)
  const adding = params.has('nueva')
  const setAdding = (open: boolean) => setParams(open ? { nueva: '' } : {}, { replace: true })

  const meals = useMeals()
  const { data: profile } = useProfile()
  const goal = profile?.protein_goal_g ?? null

  const isToday = date === todayIso
  const dayLabel = isToday ? 'Hoy' : date === shiftISODate(todayIso, -1) ? 'Ayer' : fmtDay(date)
  const list = meals.data ?? []
  const totals = dayTotals(list, date)
  const target = goal ?? DEFAULT_PROTEIN_GOAL

  const openAdd = (slot: Slot) => {
    setEditing(null)
    setAddSlot(slot)
    setAdding(true)
  }

  return (
    <>
      <header className="flex items-end justify-between gap-4 px-5 pt-6 pb-4">
        <div>
          <Link to="/salud" className="text-xs font-semibold tracking-wider text-muted uppercase">
            ‹ Vitalidad
          </Link>
          <h1 className="font-display text-3xl font-bold tracking-tight">Comidas</h1>
        </div>
        <button
          type="button"
          onClick={() => openAdd(isToday ? slotForHour(now.getHours()) : 'comida')}
          className="rounded-full bg-lime px-4 py-2 text-sm font-semibold text-bg"
        >
          + Añadir
        </button>
      </header>

      <div className="space-y-4 pb-4">
        <div className="mx-5 flex items-center justify-between rounded-2xl bg-surface p-1">
          <button type="button" onClick={() => setDate(shiftISODate(date, -1))} aria-label="Día anterior" className="rounded-xl px-4 py-2 text-lg">
            ‹
          </button>
          <span className="font-semibold first-letter:uppercase">{dayLabel}</span>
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

        {meals.isPending ? (
          <ListSkeleton />
        ) : meals.isError ? (
          <LoadError onRetry={() => void meals.refetch()} />
        ) : (
          <>
            <section className="mx-5 flex items-center gap-5 rounded-3xl border border-line bg-surface p-5" aria-label="Proteína del día">
              <ProgressRing value={totals.protein / target} size={92} stroke={9} label="Proteína del objetivo">
                <span className="font-display text-xl font-bold tabular-nums">{Math.round(totals.protein)}</span>
                <span className="text-[10px] text-muted">de {target} g</span>
              </ProgressRing>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {totals.protein >= target ? '¡Objetivo de proteína cumplido! 💪' : `Te faltan ${formatGrams(Math.max(0, Math.round((target - totals.protein) * 10) / 10))}`}
                </p>
                <p className="mt-1 text-sm text-muted tabular-nums">
                  {totals.kcal.toLocaleString('es-ES')} kcal · {formatGrams(totals.carbs)} HC · {formatGrams(totals.fat)} grasa
                </p>
                <button type="button" onClick={() => setGoalOpen(true)} className="mt-2 text-xs font-semibold text-cyan">
                  {goal === null ? 'Fijar mi objetivo' : `Objetivo: ${goal} g ✎`}
                </button>
              </div>
            </section>

            {mealsBySlot(list, date).map(({ slot, meals: slotMeals }) => (
              <section key={slot.id} className="mx-5 rounded-3xl border border-line bg-surface p-4" aria-label={slot.label}>
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold">
                    <span aria-hidden="true">{slot.icon}</span> {slot.label}
                  </h2>
                  <button
                    type="button"
                    onClick={() => openAdd(slot.id)}
                    aria-label={`Añadir a ${slot.label.toLowerCase()}`}
                    className="rounded-full bg-surface-2 px-3 py-1 text-sm font-semibold text-lime"
                  >
                    +
                  </button>
                </div>
                {slotMeals.length > 0 && (
                  <ul className="mt-2 divide-y divide-line">
                    {slotMeals.map((m) => (
                      <li key={m.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setAdding(false)
                            setEditing(m)
                          }}
                          className="flex w-full items-center gap-3 py-2 text-left"
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">{m.name}</span>
                            <span className="block truncate text-xs text-muted">
                              {[m.amount_g !== null ? formatGrams(m.amount_g) : null, m.kcal !== null ? `${Math.round(m.kcal)} kcal` : null]
                                .filter(Boolean)
                                .join(' · ') || m.brand}
                            </span>
                          </span>
                          <span className="shrink-0 font-semibold text-lime tabular-nums">{formatGrams(m.protein_g)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </>
        )}
      </div>

      <MealSheet
        open={adding || editing !== null}
        onClose={() => {
          setAdding(false)
          setEditing(null)
        }}
        date={date}
        slot={addSlot}
        meals={list}
        editing={editing}
      />
      {profile && <GoalSheet key={String(goalOpen)} open={goalOpen} onClose={() => setGoalOpen(false)} profile={profile} />}
    </>
  )
}

function GoalSheet({ open, onClose, profile }: { open: boolean; onClose: () => void; profile: Profile }) {
  const save = useSaveProteinGoal()
  const health = useHealthLogs()
  const latestWeight = [...(health.data ?? [])].reverse().find((l) => l.weight_kg !== null)?.weight_kg ?? null
  const suggestion = suggestedProteinGoal(latestWeight)
  const [goal, setGoal] = useState<number | null>(profile.protein_goal_g ?? suggestion)

  return (
    <BottomSheet open={open} title="Objetivo de proteína" onClose={onClose}>
      <div className="space-y-4">
        <NumberStepper label="Al día" unit="g" value={goal} onChange={setGoal} step={5} min={20} max={400} start={suggestion} />
        <p className="text-sm text-muted">
          {latestWeight
            ? `Con tu último peso (${latestWeight.toLocaleString('es-ES')} kg), 1,6 g por kilo son ${suggestion} g, una referencia habitual si entrenas fuerza.`
            : `Una referencia habitual si entrenas fuerza es 1,6 g por kilo de peso. Apunta tu peso en Vitalidad para calcularlo.`}
        </p>
        <button
          type="button"
          disabled={goal === null || save.isPending}
          onClick={() => {
            save.mutate({ profileId: profile.id, goal }, { onSuccess: onClose })
          }}
          className="w-full rounded-2xl bg-lime py-3 font-semibold text-bg disabled:opacity-40"
        >
          {save.isPending ? 'Guardando…' : 'Guardar'}
        </button>
        {save.isError && (
          <p role="alert" className="text-sm text-danger">
            No se pudo guardar. Comprueba tu conexión.
          </p>
        )}
      </div>
    </BottomSheet>
  )
}
