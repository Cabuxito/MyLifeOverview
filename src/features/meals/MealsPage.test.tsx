import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { MealsPage } from './MealsPage'
import type { Meal } from './mealsLogic'
import { ProteinCard } from './ProteinCard'

const api = vi.hoisted(() => ({
  meals: [] as unknown[],
  add: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  saveGoal: vi.fn(),
  goal: 140 as number | null,
  lookup: vi.fn(),
  search: vi.fn(),
}))
vi.mock('./api', () => ({
  useMeals: () => ({ data: api.meals, isPending: false, isError: false, refetch: vi.fn() }),
  useAddMeal: () => ({ mutate: api.add }),
  useUpdateMeal: () => ({ mutate: api.update }),
  useDeleteMeal: () => ({ mutate: api.remove }),
  useSaveProteinGoal: () => ({ mutate: api.saveGoal, isPending: false, isError: false }),
}))
vi.mock('../gamification/useProfile', () => ({ useProfile: () => ({ data: { id: 'me', protein_goal_g: api.goal } }) }))
vi.mock('../health/api', () => ({ useHealthLogs: () => ({ data: [{ date: '2026-11-01', weight_kg: 82 }] }) }))
vi.mock('./openFoodFacts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./openFoodFacts')>()),
  lookupBarcode: api.lookup,
  searchFoods: api.search,
}))
// The camera is not available here: the stand-in "reads" a code when tapped.
vi.mock('./BarcodeScanner', () => ({
  BarcodeScanner: ({ onDetected }: { onDetected: (code: string) => void }) => (
    <button type="button" onClick={() => onDetected('5711953068881')}>
      Simular lectura
    </button>
  ),
}))

const TODAY = '2026-11-06'
const meal = (over: Partial<Meal>): Meal => ({
  id: crypto.randomUUID(),
  date: TODAY,
  slot: 'desayuno',
  name: 'Algo',
  brand: null,
  barcode: null,
  amount_g: null,
  kcal: null,
  protein_g: 0,
  carbs_g: null,
  fat_g: null,
  kcal_100g: null,
  protein_100g: null,
  carbs_100g: null,
  fat_100g: null,
  created_at: `${TODAY}T08:00:00Z`,
  ...over,
})
const skyr = { name: 'Skyr natural', brand: 'Arla', barcode: '5711953068881', per100: { kcal: 63, protein: 11, carbs: 4, fat: 0.2 }, servingG: 150 }

const renderPage = (url = '/comidas') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <MealsPage />
    </MemoryRouter>,
  )

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 6, 13, 0)) // lunchtime
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open')
  }
})
afterAll(() => vi.useRealTimers())

beforeEach(() => {
  api.goal = 140
  api.meals = [
    meal({ name: 'Batido', protein_g: 30, kcal: 120 }),
    meal({
      name: 'Skyr natural',
      brand: 'Arla',
      barcode: '5711953068881',
      slot: 'comida',
      amount_g: 250,
      protein_g: 27.5,
      kcal: 157.5,
      kcal_100g: 63,
      protein_100g: 11,
      carbs_100g: 4,
      fat_100g: 0.2,
      created_at: `${TODAY}T12:00:00Z`,
    }),
    meal({ date: '2026-11-05', name: 'Ayer', protein_g: 50 }),
  ]
  for (const fn of [api.add, api.update, api.remove, api.saveGoal, api.lookup, api.search]) fn.mockReset()
})

const sheet = () => screen.getByRole('dialog')

describe('MealsPage', () => {
  it('shows the day against the protein goal, per meal', () => {
    renderPage()
    expect(screen.getByText('Te faltan 82,5 g')).toBeInTheDocument()
    expect(screen.getByText(/278 kcal/)).toBeInTheDocument()
    const breakfast = screen.getByRole('region', { name: 'Desayuno' })
    expect(within(breakfast).getByText('Batido')).toBeInTheDocument()
    expect(within(breakfast).queryByText('Ayer')).not.toBeInTheDocument()
  })

  it('adds a recent food again with a new amount', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByRole('button', { name: '+ Añadir' }))
    await user.click(within(sheet()).getByRole('button', { name: /Skyr natural/ }))

    const grams = within(sheet()).getByLabelText('Gramos')
    expect(grams).toHaveValue('250')
    await user.clear(grams)
    await user.type(grams, '200')
    expect(within(sheet()).getByText('22 g')).toBeInTheDocument()
    await user.click(within(sheet()).getByRole('button', { name: 'Añadir' }))

    expect(api.add).toHaveBeenCalledWith(
      expect.objectContaining({ date: TODAY, slot: 'comida', name: 'Skyr natural', amount_g: 200, protein_g: 22, kcal: 126, protein_100g: 11 }),
    )
  })

  it('types a dish in by hand', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByRole('button', { name: 'Añadir a cena' }))
    await user.click(within(sheet()).getByRole('button', { name: '✍️ A mano' }))
    const add = within(sheet()).getByRole('button', { name: 'Añadir' })
    expect(add).toBeDisabled()
    await user.type(within(sheet()).getByLabelText('Qué has comido'), 'Tortilla')
    await user.type(within(sheet()).getByLabelText('Proteína (g)'), '20,5')
    await user.type(within(sheet()).getByLabelText('Calorías (kcal)'), '300')
    await user.click(add)
    expect(api.add).toHaveBeenCalledWith(
      expect.objectContaining({ slot: 'cena', name: 'Tortilla', protein_g: 20.5, kcal: 300, amount_g: null, protein_100g: null }),
    )
  })

  it('finds a product by name in Open Food Facts', async () => {
    api.search.mockResolvedValue([skyr])
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByRole('button', { name: '+ Añadir' }))
    await user.click(within(sheet()).getByRole('tab', { name: 'Buscar' }))
    await user.type(within(sheet()).getByLabelText('Buscar alimento'), 'skyr')
    await user.click(within(sheet()).getByRole('button', { name: 'Buscar' }))
    expect(api.search).toHaveBeenCalledWith('skyr', expect.any(AbortSignal))
    await user.click(await within(sheet()).findByRole('button', { name: /Skyr natural.*Arla/ }))
    expect(within(sheet()).getByLabelText('Gramos')).toHaveValue('150') // the product's serving
    await user.click(within(sheet()).getByRole('button', { name: 'Añadir' }))
    expect(api.add).toHaveBeenCalledWith(expect.objectContaining({ barcode: '5711953068881', amount_g: 150, protein_g: 16.5 }))
  })

  it('shows a clear message when Open Food Facts is busy', async () => {
    const { OffError } = await import('./openFoodFacts')
    api.search.mockRejectedValue(new OffError('busy'))
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByRole('button', { name: '+ Añadir' }))
    await user.click(within(sheet()).getByRole('tab', { name: 'Buscar' }))
    await user.type(within(sheet()).getByLabelText('Buscar alimento'), 'skyr')
    await user.click(within(sheet()).getByRole('button', { name: 'Buscar' }))
    expect(await within(sheet()).findByRole('alert')).toHaveTextContent('saturado')
  })

  it('scans a barcode and logs the product', async () => {
    api.lookup.mockResolvedValue(skyr)
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByRole('button', { name: '+ Añadir' }))
    await user.click(within(sheet()).getByRole('button', { name: '📷 Escanear' }))
    await user.click(within(sheet()).getByRole('button', { name: 'Simular lectura' }))
    expect(api.lookup).toHaveBeenCalledWith('5711953068881')
    expect(await within(sheet()).findByText('Skyr natural')).toBeInTheDocument()
    await user.click(within(sheet()).getByRole('button', { name: 'Añadir' }))
    expect(api.add).toHaveBeenCalledWith(expect.objectContaining({ name: 'Skyr natural', amount_g: 150 }))
  })

  it('offers to type in a scanned product Open Food Facts does not know', async () => {
    api.lookup.mockResolvedValue(null)
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByRole('button', { name: '+ Añadir' }))
    await user.click(within(sheet()).getByRole('button', { name: '📷 Escanear' }))
    await user.click(within(sheet()).getByRole('button', { name: 'Simular lectura' }))
    expect(await within(sheet()).findByText('Este producto no está en Open Food Facts.')).toBeInTheDocument()
    await user.click(within(sheet()).getByRole('button', { name: 'Apuntarlo a mano' }))
    await user.type(within(sheet()).getByLabelText('Qué has comido'), 'Rugbrød')
    await user.type(within(sheet()).getByLabelText('Proteína (g)'), '6')
    await user.click(within(sheet()).getByRole('button', { name: 'Añadir' }))
    expect(api.add).toHaveBeenCalledWith(expect.objectContaining({ name: 'Rugbrød', barcode: '5711953068881', protein_g: 6 }))
  })

  it('changes the amount of a logged product and deletes a meal', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByRole('button', { name: /Skyr natural/ }))
    const grams = within(sheet()).getByLabelText('Gramos')
    await user.clear(grams)
    await user.type(grams, '100')
    await user.click(within(sheet()).getByRole('button', { name: 'Guardar' }))
    expect(api.update).toHaveBeenCalledWith({
      id: expect.any(String),
      patch: expect.objectContaining({ amount_g: 100, protein_g: 11, kcal: 63, slot: 'comida' }),
    })

    await user.click(screen.getByRole('button', { name: /Batido/ }))
    await user.click(within(sheet()).getByRole('button', { name: 'Borrar' }))
    expect(api.remove).toHaveBeenCalledWith({ id: (api.meals[0] as Meal).id })
  })

  it('sets the protein goal, suggesting one from the weight', async () => {
    api.goal = null
    const user = userEvent.setup()
    renderPage()
    expect(screen.getByText('de 120 g')).toBeInTheDocument() // default until set
    await user.click(screen.getByRole('button', { name: 'Fijar mi objetivo' }))
    expect(within(sheet()).getByText(/1,6 g por kilo son 130 g/)).toBeInTheDocument()
    await user.click(within(sheet()).getByRole('button', { name: 'Más al día' }))
    await user.click(within(sheet()).getByRole('button', { name: 'Guardar' }))
    expect(api.saveGoal).toHaveBeenCalledWith({ profileId: 'me', goal: 135 }, expect.anything())
  })

  it('opens the add sheet from a ?nueva link', () => {
    renderPage('/comidas?nueva')
    expect(screen.getByRole('dialog', { name: 'Añadir comida' })).toBeInTheDocument()
  })
})

describe('ProteinCard', () => {
  it('sums today against the goal', () => {
    render(
      <MemoryRouter>
        <ProteinCard />
      </MemoryRouter>,
    )
    const card = screen.getByRole('region', { name: 'Proteína de hoy' })
    expect(card).toHaveTextContent('58 / 140 g')
    expect(card).toHaveTextContent('2 cosas · 278 kcal')
    expect(within(card).getByRole('link', { name: '+ Añadir' })).toHaveAttribute('href', '/comidas?nueva')
  })
})
