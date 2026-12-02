import { useRef, useState, type FormEvent } from 'react'
import { BottomSheet } from '../../components/BottomSheet'
import { parseDecimal } from '../../lib/text'
import { useAddMeal, useDeleteMeal, useUpdateMeal } from './api'
import { BarcodeScanner } from './BarcodeScanner'
import {
  formatGrams,
  mealRow,
  recentFoods,
  round1,
  scaleTotals,
  SLOTS,
  type Food,
  type Meal,
  type RecentFood,
  type Slot,
  type Totals,
} from './mealsLogic'
import { lookupBarcode, offErrorMessage, searchFoods } from './openFoodFacts'

interface MealSheetProps {
  open: boolean
  onClose: () => void
  date: string
  slot: Slot
  meals: readonly Meal[]
  /** Set to change or delete a logged meal instead of adding one. */
  editing: Meal | null
}

export function MealSheet({ open, onClose, date, slot, meals, editing }: MealSheetProps) {
  return (
    <BottomSheet open={open} title={editing ? 'Editar' : 'Añadir comida'} onClose={onClose}>
      {editing ? (
        <EditMeal meal={editing} onDone={onClose} />
      ) : (
        <AddMeal date={date} initialSlot={slot} meals={meals} onDone={onClose} />
      )}
    </BottomSheet>
  )
}

type Chosen = { food: Food; amountG: number | null; totals: Totals | null }

function AddMeal({ date, initialSlot, meals, onDone }: { date: string; initialSlot: Slot; meals: readonly Meal[]; onDone: () => void }) {
  const add = useAddMeal()
  const [view, setView] = useState<'pick' | 'scan' | 'details'>('pick')
  const [chosen, setChosen] = useState<Chosen | null>(null)
  const [slot, setSlot] = useState<Slot>(initialSlot)

  const choose = (next: Chosen) => {
    setChosen(next)
    setView('details')
  }

  const save = (food: Food, amountG: number | null, totals: Totals) => {
    add.mutate(mealRow({ id: crypto.randomUUID(), date, slot, food, amountG, totals }))
    onDone()
  }

  if (view === 'scan') {
    return <ScanFlow onChosen={choose} onBack={() => setView('pick')} />
  }
  if (view === 'details' && chosen) {
    return (
      <FoodDetails
        key={chosen.food.name + chosen.food.barcode}
        chosen={chosen}
        slot={slot}
        onSlot={setSlot}
        submitLabel="Añadir"
        onSubmit={save}
        onBack={() => setView('pick')}
      />
    )
  }
  return (
    <PickFood
      meals={meals}
      onScan={() => setView('scan')}
      onChosen={choose}
      onManual={() => choose({ food: { name: '', brand: null, barcode: null, per100: null, servingG: null }, amountG: null, totals: null })}
    />
  )
}

function PickFood({
  meals,
  onScan,
  onChosen,
  onManual,
}: {
  meals: readonly Meal[]
  onScan: () => void
  onChosen: (c: Chosen) => void
  onManual: () => void
}) {
  const recents = recentFoods(meals)
  const [tab, setTab] = useState<'recientes' | 'buscar'>(recents.length > 0 ? 'recientes' : 'buscar')

  const pickRecent = (r: RecentFood) =>
    onChosen({
      food: r.food,
      amountG: r.last.amount_g,
      totals: { kcal: r.last.kcal, protein: r.last.protein_g, carbs: r.last.carbs_g, fat: r.last.fat_g },
    })

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={onScan} className="rounded-2xl bg-lime py-3 font-semibold text-bg">
          📷 Escanear
        </button>
        <button type="button" onClick={onManual} className="rounded-2xl bg-surface-2 py-3 font-semibold">
          ✍️ A mano
        </button>
      </div>

      <div role="tablist" className="grid grid-cols-2 rounded-2xl bg-bg p-1 text-sm font-semibold">
        {(['recientes', 'buscar'] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`rounded-xl py-2 ${tab === t ? 'bg-surface-2 text-ink' : 'text-muted'}`}
          >
            {t === 'recientes' ? 'Recientes' : 'Buscar'}
          </button>
        ))}
      </div>

      {tab === 'recientes' ? (
        recents.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted">Lo que apuntes aparecerá aquí para repetirlo con un toque.</p>
        ) : (
          <ul className="divide-y divide-line">
            {recents.map((r) => (
              <li key={r.key}>
                <button type="button" onClick={() => pickRecent(r)} className="flex w-full items-center gap-3 py-2.5 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{r.food.name}</span>
                    <span className="block truncate text-xs text-muted">
                      {[r.food.brand, r.last.amount_g !== null ? formatGrams(r.last.amount_g) : null].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm font-semibold text-lime tabular-nums">{formatGrams(r.last.protein_g)}</span>
                </button>
              </li>
            ))}
          </ul>
        )
      ) : (
        <SearchFoods onChosen={(food) => onChosen({ food, amountG: food.servingG ?? 100, totals: null })} />
      )}
    </div>
  )
}

function SearchFoods({ onChosen }: { onChosen: (food: Food) => void }) {
  const [text, setText] = useState('')
  const [state, setState] = useState<{ status: 'idle' | 'loading' | 'done' | 'error'; results: Food[]; error?: string }>({
    status: 'idle',
    results: [],
  })
  const abort = useRef<AbortController | null>(null)

  const run = async (e: FormEvent) => {
    e.preventDefault()
    if (text.trim().length < 2) return
    abort.current?.abort()
    const controller = new AbortController()
    abort.current = controller
    setState({ status: 'loading', results: [] })
    try {
      const results = await searchFoods(text, controller.signal)
      setState({ status: 'done', results })
    } catch (err) {
      if (!controller.signal.aborted) setState({ status: 'error', results: [], error: offErrorMessage(err) })
    }
  }

  return (
    <div className="space-y-3">
      <form onSubmit={run} className="flex gap-2" role="search">
        <input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Skyr, pechuga de pollo, avena…"
          aria-label="Buscar alimento"
          enterKeyHint="search"
          className="min-w-0 flex-1 rounded-2xl border border-line bg-bg px-4 py-3 focus:border-cyan focus:outline-none"
        />
        <button
          type="submit"
          disabled={text.trim().length < 2 || state.status === 'loading'}
          className="rounded-2xl bg-surface-2 px-4 font-semibold text-lime disabled:opacity-40"
        >
          Buscar
        </button>
      </form>
      {state.status === 'loading' && <p className="py-3 text-center text-sm text-muted">Buscando en Open Food Facts…</p>}
      {state.status === 'error' && (
        <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">
          {state.error}
        </p>
      )}
      {state.status === 'done' && state.results.length === 0 && (
        <p className="py-3 text-center text-sm text-muted">Nada con valores nutricionales. Prueba otras palabras o apúntalo a mano.</p>
      )}
      {state.results.length > 0 && (
        <ul className="divide-y divide-line" aria-label="Resultados">
          {state.results.map((food, i) => (
            <li key={`${food.barcode ?? food.name}-${i}`}>
              <button type="button" onClick={() => onChosen(food)} className="flex w-full items-center gap-3 py-2.5 text-left">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{food.name}</span>
                  <span className="block truncate text-xs text-muted">{food.brand ?? 'Sin marca'}</span>
                </span>
                <span className="shrink-0 text-right text-xs text-muted tabular-nums">
                  <span className="block font-semibold text-lime">
                    {food.per100?.protein !== null && food.per100?.protein !== undefined ? formatGrams(food.per100.protein) : '–'}
                  </span>
                  por 100 g
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-center text-[11px] text-muted">Datos de Open Food Facts (ODbL), hechos por voluntarios: revísalos.</p>
    </div>
  )
}

function ScanFlow({ onChosen, onBack }: { onChosen: (c: Chosen) => void; onBack: () => void }) {
  const [state, setState] = useState<{ status: 'scanning' | 'looking' | 'missing' | 'error'; code?: string; error?: string }>({
    status: 'scanning',
  })

  const lookup = async (code: string) => {
    setState({ status: 'looking', code })
    try {
      const food = await lookupBarcode(code)
      if (food) onChosen({ food, amountG: food.servingG ?? 100, totals: null })
      else setState({ status: 'missing', code })
    } catch (err) {
      setState({ status: 'error', code, error: offErrorMessage(err) })
    }
  }

  const manualWithCode = () =>
    onChosen({ food: { name: '', brand: null, barcode: state.code ?? null, per100: null, servingG: null }, amountG: null, totals: null })

  return (
    <div className="space-y-4">
      {state.status === 'scanning' && <BarcodeScanner onDetected={(code) => void lookup(code)} />}
      {state.status === 'looking' && <p className="py-8 text-center text-muted">Buscando {state.code}…</p>}
      {(state.status === 'missing' || state.status === 'error') && (
        <div className="space-y-3 py-2 text-center">
          <p className="font-mono text-sm text-muted">{state.code}</p>
          <p role="alert" className={state.status === 'error' ? 'text-sm text-danger' : 'text-sm'}>
            {state.status === 'missing' ? 'Este producto no está en Open Food Facts.' : state.error}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setState({ status: 'scanning' })} className="rounded-2xl bg-surface-2 py-3 font-semibold">
              Escanear otro
            </button>
            <button type="button" onClick={manualWithCode} className="rounded-2xl bg-lime py-3 font-semibold text-bg">
              Apuntarlo a mano
            </button>
          </div>
        </div>
      )}
      <button type="button" onClick={onBack} className="w-full text-center text-sm text-muted">
        ‹ Volver
      </button>
    </div>
  )
}

const numberText = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n).replace('.', ','))

function SlotPicker({ value, onChange }: { value: Slot; onChange: (s: Slot) => void }) {
  return (
    <fieldset>
      <legend className="text-sm font-medium text-muted">Comida del día</legend>
      <div className="mt-1.5 grid grid-cols-4 gap-1.5">
        {SLOTS.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-pressed={value === s.id}
            onClick={() => onChange(s.id)}
            className={`rounded-xl py-2 text-xs font-semibold ${value === s.id ? 'bg-surface-2 text-ink ring-2 ring-lime' : 'bg-bg text-muted'}`}
          >
            <span className="block text-lg" aria-hidden="true">
              {s.icon}
            </span>
            {s.label}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

/**
 * A product: choose the grams and the numbers follow. A typed-in dish (no per-100 g values): type the numbers.
 */
function FoodDetails({
  chosen,
  slot,
  onSlot,
  submitLabel,
  onSubmit,
  onBack,
}: {
  chosen: Chosen
  slot: Slot
  onSlot: (s: Slot) => void
  submitLabel: string
  onSubmit: (food: Food, amountG: number | null, totals: Totals) => void
  onBack?: () => void
}) {
  const { food } = chosen
  const isProduct = food.per100 !== null
  const [name, setName] = useState(food.name)
  const [amountText, setAmountText] = useState(numberText(chosen.amountG))
  const [protein, setProtein] = useState(numberText(chosen.totals?.protein))
  const [kcal, setKcal] = useState(numberText(chosen.totals?.kcal))
  const [carbs, setCarbs] = useState(numberText(chosen.totals?.carbs))
  const [fat, setFat] = useState(numberText(chosen.totals?.fat))

  const amount = parseDecimal(amountText)
  const amountOk = amount !== null && amount > 0 && amount <= 5000
  const productTotals = isProduct && amountOk ? scaleTotals(food.per100!, amount) : null

  const typed = {
    protein: parseDecimal(protein),
    kcal: parseDecimal(kcal),
    carbs: parseDecimal(carbs),
    fat: parseDecimal(fat),
  }
  const typedOk =
    name.trim().length > 0 &&
    (typed.protein ?? 0) >= 0 &&
    (typed.protein ?? 0) <= 1000 &&
    (typed.kcal === null || (typed.kcal >= 0 && typed.kcal <= 20000)) &&
    (typed.carbs === null || (typed.carbs >= 0 && typed.carbs <= 2000)) &&
    (typed.fat === null || (typed.fat >= 0 && typed.fat <= 1000)) &&
    (typed.protein !== null || typed.kcal !== null)
  const canSave = isProduct ? amountOk : typedOk

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!canSave) return
    if (isProduct) onSubmit(food, amount, productTotals!)
    else
      onSubmit(
        { ...food, name: name.trim() },
        amount !== null && amount > 0 && amount <= 5000 ? amount : null,
        {
          protein: round1(typed.protein ?? 0),
          kcal: typed.kcal === null ? null : round1(typed.kcal),
          carbs: typed.carbs === null ? null : round1(typed.carbs),
          fat: typed.fat === null ? null : round1(typed.fat),
        },
      )
  }

  const amountChips = [...new Set([food.servingG, chosen.amountG, 100].filter((g): g is number => g !== null && g > 0))]

  return (
    <form onSubmit={submit} className="space-y-4">
      {isProduct ? (
        <div>
          <p className="font-semibold">{food.name}</p>
          <p className="text-sm text-muted">
            {[food.brand, food.per100!.protein !== null ? `${formatGrams(food.per100!.protein)} proteína por 100 g` : 'sin dato de proteína']
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
      ) : (
        <label className="block">
          <span className="text-sm font-medium text-muted">Qué has comido</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={120}
            placeholder="Batido de proteína, tortilla…"
            className="mt-1.5 w-full rounded-2xl border border-line bg-bg px-4 py-3 focus:border-cyan focus:outline-none"
          />
        </label>
      )}

      <label className="block">
        <span className="text-sm font-medium text-muted">{isProduct ? 'Cantidad' : 'Cantidad (opcional)'}</span>
        <span className="mt-1.5 flex items-center gap-2">
          <input
            inputMode="decimal"
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            aria-label="Gramos"
            className="w-28 rounded-2xl border border-line bg-bg px-4 py-3 text-right tabular-nums focus:border-cyan focus:outline-none"
          />
          <span className="text-muted">g</span>
          {isProduct &&
            amountChips.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setAmountText(String(g))}
                className="rounded-full bg-surface-2 px-3 py-1.5 text-xs font-semibold text-muted"
              >
                {formatGrams(g)}
              </button>
            ))}
        </span>
      </label>

      {isProduct ? (
        <dl className="grid grid-cols-4 gap-2 rounded-2xl bg-bg p-3 text-center text-xs text-muted">
          <MacroCell label="Proteína" value={productTotals?.protein ?? null} unit="g" strong />
          <MacroCell label="kcal" value={productTotals?.kcal ?? null} unit="" />
          <MacroCell label="HC" value={productTotals?.carbs ?? null} unit="g" />
          <MacroCell label="Grasa" value={productTotals?.fat ?? null} unit="g" />
        </dl>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <MacroInput label="Proteína (g)" value={protein} onChange={setProtein} />
          <MacroInput label="Calorías (kcal)" value={kcal} onChange={setKcal} />
          <MacroInput label="Hidratos (g)" value={carbs} onChange={setCarbs} />
          <MacroInput label="Grasa (g)" value={fat} onChange={setFat} />
        </div>
      )}

      <SlotPicker value={slot} onChange={onSlot} />

      <button type="submit" disabled={!canSave} className="w-full rounded-2xl bg-lime py-3 font-semibold text-bg disabled:opacity-40">
        {submitLabel}
      </button>
      {onBack && (
        <button type="button" onClick={onBack} className="w-full text-center text-sm text-muted">
          ‹ Elegir otro
        </button>
      )}
    </form>
  )
}

function MacroCell({ label, value, unit, strong }: { label: string; value: number | null; unit: string; strong?: boolean }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd className={`mt-0.5 text-base font-semibold tabular-nums ${strong ? 'text-lime' : 'text-ink'}`}>
        {value === null ? '–' : `${value.toLocaleString('es-ES', { maximumFractionDigits: 1 })}${unit ? ` ${unit}` : ''}`}
      </dd>
    </div>
  )
}

function MacroInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-muted">{label}</span>
      <input
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full rounded-2xl border border-line bg-bg px-4 py-3 tabular-nums focus:border-cyan focus:outline-none"
      />
    </label>
  )
}

function EditMeal({ meal, onDone }: { meal: Meal; onDone: () => void }) {
  const update = useUpdateMeal()
  const remove = useDeleteMeal()
  const [slot, setSlot] = useState<Slot>(meal.slot as Slot)
  const hasPer100 = meal.amount_g !== null && (meal.protein_100g !== null || meal.kcal_100g !== null)
  const chosen: Chosen = {
    food: {
      name: meal.name,
      brand: meal.brand,
      barcode: meal.barcode,
      per100: hasPer100 ? { kcal: meal.kcal_100g, protein: meal.protein_100g, carbs: meal.carbs_100g, fat: meal.fat_100g } : null,
      servingG: null,
    },
    amountG: meal.amount_g,
    totals: { kcal: meal.kcal, protein: meal.protein_g, carbs: meal.carbs_g, fat: meal.fat_g },
  }

  return (
    <div className="space-y-4">
      <FoodDetails
        chosen={chosen}
        slot={slot}
        onSlot={setSlot}
        submitLabel="Guardar"
        onSubmit={(food, amountG, totals) => {
          update.mutate({
            id: meal.id,
            patch: {
              slot,
              name: food.name,
              amount_g: amountG,
              kcal: totals.kcal,
              protein_g: totals.protein,
              carbs_g: totals.carbs,
              fat_g: totals.fat,
            },
          })
          onDone()
        }}
      />
      <button
        type="button"
        onClick={() => {
          remove.mutate({ id: meal.id })
          onDone()
        }}
        className="w-full rounded-2xl border border-line py-3 font-medium text-danger"
      >
        Borrar
      </button>
    </div>
  )
}
