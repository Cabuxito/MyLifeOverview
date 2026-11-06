import { afterEach, describe, expect, it, vi } from 'vitest'
import { foodFromProduct, lookupBarcode, OffError, offErrorMessage, searchFoods } from './openFoodFacts'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } })

afterEach(() => vi.unstubAllGlobals())

describe('foodFromProduct', () => {
  it('prefers the Spanish name, the first brand and the per-100 g values', () => {
    const food = foodFromProduct({
      code: '5711953068881',
      product_name: 'Skyr naturel',
      product_name_es: 'Skyr natural',
      brands: 'Arla, Arla Foods',
      nutriments: { 'energy-kcal_100g': 63, proteins_100g: 11, carbohydrates_100g: '4,0', fat_100g: 0.2 },
      serving_quantity: '150',
      serving_quantity_unit: 'g',
    })
    expect(food).toEqual({
      name: 'Skyr natural',
      brand: 'Arla',
      barcode: '5711953068881',
      per100: { kcal: 63, protein: 11, carbs: 4, fat: 0.2 },
      servingG: 150,
    })
  })

  it('works out kcal from kJ and drops impossible numbers', () => {
    const food = foodFromProduct({ product_name: 'X', nutriments: { 'energy-kj_100g': 1674, proteins_100g: 400, fat_100g: -1 } })
    expect(food?.per100).toEqual({ kcal: 400.1, protein: null, carbs: null, fat: null })
    expect(food?.servingG).toBeNull()
  })

  it('gives up on products with neither name nor numbers', () => {
    expect(foodFromProduct({ code: '123456789' })).toBeNull()
    expect(foodFromProduct({ code: '5700000000000', nutriments: { proteins_100g: 3 } })?.name).toBe('Producto 5700000000000')
  })
})

describe('lookupBarcode', () => {
  it('returns the product', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ status: 1, product: { code: '5711953068881', product_name: 'Skyr', nutriments: { proteins_100g: 11 } } }))
    vi.stubGlobal('fetch', fetchMock)
    expect((await lookupBarcode('5711953068881'))?.per100?.protein).toBe(11)
    expect(fetchMock.mock.calls[0][0]).toMatch(/^https:\/\/world\.openfoodfacts\.org\/api\/v2\/product\/5711953068881\.json\?fields=/)
  })

  it('returns null for an unknown product and retries a 12-digit UPC as EAN-13', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json({ status: 0, status_verbose: 'product not found' }, 404))
      .mockResolvedValueOnce(json({ status: 1, product: { code: '0012345678905', product_name: 'Peanut butter', nutriments: { proteins_100g: 25 } } }))
    vi.stubGlobal('fetch', fetchMock)
    expect((await lookupBarcode('012345678905'))?.name).toBe('Peanut butter')
    expect(fetchMock.mock.calls[1][0]).toContain('/product/0012345678905.json')

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ status: 0 }, 404)))
    expect(await lookupBarcode('5700000000000')).toBeNull()
    expect(await lookupBarcode('12')).toBeNull()
  })

  it('tells busy, offline and broken answers apart', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>', { status: 503, headers: { 'content-type': 'text/html' } })))
    await expect(lookupBarcode('5711953068881')).rejects.toMatchObject({ kind: 'busy' })
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    await expect(lookupBarcode('5711953068881')).rejects.toMatchObject({ kind: 'offline' })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>', { status: 200, headers: { 'content-type': 'text/html' } })))
    await expect(lookupBarcode('5711953068881')).rejects.toMatchObject({ kind: 'failed' })
  })
})

describe('searchFoods', () => {
  it('keeps hits that have nutrition values', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      json({ products: [{ code: '1', product_name: 'Sin datos' }, { code: '4016241030573', product_name: 'Skyr', nutriments: { proteins_100g: 10 } }] }),
    )
    vi.stubGlobal('fetch', fetchMock)
    expect((await searchFoods('skyr arla')).map((f) => f.name)).toEqual(['Skyr'])
    expect(fetchMock.mock.calls[0][0]).toContain('search_terms=skyr%20arla')
  })

  it('does not search for a single letter', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    expect(await searchFoods(' s ')).toEqual([])
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('offErrorMessage', () => {
  it('speaks Spanish', () => {
    expect(offErrorMessage(new OffError('busy'))).toMatch(/saturado/)
    expect(offErrorMessage(new OffError('offline'))).toMatch(/Sin conexión/)
    expect(offErrorMessage(new Error('x'))).toMatch(/No se pudo/)
  })
})
