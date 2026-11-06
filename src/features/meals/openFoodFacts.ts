import type { Food, Per100 } from './mealsLogic'

// Open Food Facts: open product database, no key, CORS allowed. Product lookups are generous (100/min); text search
// is limited to 10/min and answers 503 with an HTML page when over it, so search only runs when asked.
export const OFF_ORIGIN = 'https://world.openfoodfacts.org'
const FIELDS = 'code,product_name,product_name_es,generic_name,brands,nutriments,serving_quantity,serving_quantity_unit'

export type OffErrorKind = 'busy' | 'offline' | 'failed'

export class OffError extends Error {
  readonly kind: OffErrorKind
  constructor(kind: OffErrorKind) {
    super(`Open Food Facts: ${kind}`)
    this.name = 'OffError'
    this.kind = kind
  }
}

interface OffProduct {
  code?: string
  product_name?: string
  product_name_es?: string
  generic_name?: string
  brands?: string
  nutriments?: Record<string, unknown>
  serving_quantity?: number | string
  serving_quantity_unit?: string
}

function num(value: unknown): number | null {
  const n = typeof value === 'string' ? Number(value.replace(',', '.')) : typeof value === 'number' ? value : NaN
  return Number.isFinite(n) ? n : null
}

/** Community data has typos (kJ in the kcal field, 400 g of protein…): anything impossible is treated as unknown. */
function inRange(value: number | null, max: number): number | null {
  if (value === null || value < 0 || value > max) return null
  return Math.round(value * 10) / 10
}

export function foodFromProduct(product: OffProduct, fallbackCode?: string): Food | null {
  const n = product.nutriments ?? {}
  const kcalDirect = num(n['energy-kcal_100g'])
  const kj = num(n['energy-kj_100g']) ?? num(n['energy_100g'])
  const per100: Per100 = {
    kcal: inRange(kcalDirect ?? (kj !== null ? kj / 4.184 : null), 950),
    protein: inRange(num(n.proteins_100g), 100),
    carbs: inRange(num(n.carbohydrates_100g), 100),
    fat: inRange(num(n.fat_100g), 100),
  }
  const hasNutrition = per100.kcal !== null || per100.protein !== null
  const name = (product.product_name_es || product.product_name || product.generic_name || '').trim()
  const code = (product.code ?? fallbackCode ?? '').replace(/\D/g, '')
  if (!name && !hasNutrition) return null

  const unit = (product.serving_quantity_unit ?? 'g').toLowerCase()
  const serving = num(product.serving_quantity)
  return {
    name: (name || `Producto ${code}`).slice(0, 120),
    brand: product.brands?.split(',')[0]?.trim().slice(0, 80) || null,
    barcode: /^[0-9]{6,14}$/.test(code) ? code : null,
    per100: hasNutrition ? per100 : null,
    servingG: (unit === 'g' || unit === 'ml') && serving !== null && serving > 0 && serving <= 2000 ? Math.round(serving) : null,
  }
}

async function getJson(url: string, signal?: AbortSignal): Promise<{ status: number; body: unknown }> {
  let res: Response
  try {
    res = await fetch(url, { signal })
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') throw err
    throw new OffError('offline')
  }
  if (res.status === 429 || res.status === 503) throw new OffError('busy')
  if (!(res.headers.get('content-type') ?? '').includes('json')) throw new OffError(res.ok ? 'failed' : 'busy')
  try {
    return { status: res.status, body: await res.json() }
  } catch {
    throw new OffError('failed')
  }
}

async function fetchProduct(code: string, signal?: AbortSignal): Promise<Food | null> {
  const { status, body } = await getJson(`${OFF_ORIGIN}/api/v2/product/${code}.json?fields=${FIELDS}`, signal)
  const data = body as { status?: number; product?: OffProduct }
  if (status === 404 || data.status === 0 || !data.product) return null
  if (status >= 400) throw new OffError('failed')
  return foodFromProduct(data.product, code)
}

/** The product behind a barcode, or null when Open Food Facts does not know it. */
export async function lookupBarcode(code: string, signal?: AbortSignal): Promise<Food | null> {
  const digits = code.replace(/\D/g, '')
  if (!/^[0-9]{6,14}$/.test(digits)) return null
  const found = await fetchProduct(digits, signal)
  // UPC-A (12 digits, US products) is usually stored as the 13-digit EAN with a leading 0
  if (!found && digits.length === 12) return fetchProduct(`0${digits}`, signal)
  return found
}

export async function searchFoods(text: string, signal?: AbortSignal): Promise<Food[]> {
  const terms = text.trim()
  if (terms.length < 2) return []
  const url = `${OFF_ORIGIN}/cgi/search.pl?search_terms=${encodeURIComponent(terms)}&search_simple=1&json=1&page_size=24&fields=${FIELDS}`
  const { status, body } = await getJson(url, signal)
  if (status >= 400) throw new OffError('failed')
  const products = ((body as { products?: OffProduct[] }).products ?? []).map((p) => foodFromProduct(p))
  // Without numbers a search hit is no help for counting protein.
  return products.filter((f): f is Food => f !== null && f.per100 !== null)
}

export function offErrorMessage(error: unknown): string {
  const kind = error instanceof OffError ? error.kind : 'failed'
  if (kind === 'busy') return 'Open Food Facts está saturado. Prueba de nuevo en un minuto.'
  if (kind === 'offline') return 'Sin conexión. Puedes apuntarlo a mano o elegirlo de tus recientes.'
  return 'No se pudo consultar Open Food Facts. Inténtalo de nuevo.'
}
