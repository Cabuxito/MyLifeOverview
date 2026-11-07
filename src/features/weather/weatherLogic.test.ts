import { describe, expect, it } from 'vitest'
import { cityById, condition, forecastUrl, mm, parseForecast, summarize } from './weatherLogic'

/** DMI-shaped GeoJSON: hourly steps, Kelvin, cumulative precipitation. */
function dmi(hours: Array<{ at: string; c: number; totalMm: number; cloud: number; wind?: number }>) {
  return {
    type: 'FeatureCollection',
    features: hours.map((h) => ({
      type: 'Feature',
      properties: {
        step: new Date(h.at).toISOString(),
        'temperature-2m': h.c + 273.15,
        'total-precipitation': h.totalMm,
        'fraction-of-cloud-cover': h.cloud,
        'wind-speed-10m': h.wind ?? 3,
      },
    })),
  }
}

describe('parseForecast', () => {
  it('converts Kelvin and turns cumulative rain into rain per hour, in time order', () => {
    const points = parseForecast(
      dmi([
        { at: '2026-11-06T12:00:00', c: 8, totalMm: 1, cloud: 1 },
        { at: '2026-11-06T10:00:00', c: 6, totalMm: 0.2, cloud: 1 },
        { at: '2026-11-06T11:00:00', c: 7, totalMm: 0.5, cloud: 1 },
      ]),
    )
    expect(points.map((p) => Math.round(p.tempC))).toEqual([6, 7, 8])
    expect(points.map((p) => +p.rainMm.toFixed(2))).toEqual([0, 0.3, 0.5])
  })
})

describe('summarize', () => {
  const now = new Date('2026-11-06T09:10:00')
  const hours = []
  for (let h = 9; h <= 23; h++) hours.push({ at: `2026-11-06T${String(h).padStart(2, '0')}:00:00`, c: 6 + (h % 5), totalMm: h >= 15 ? (h - 14) * 0.3 : 0, cloud: 0.9 })
  for (let h = 0; h <= 23; h++) hours.push({ at: `2026-11-07T${String(h).padStart(2, '0')}:00:00`, c: 2 + (h % 3), totalMm: 2.7, cloud: 0.2, wind: 12 })
  const s = summarize(parseForecast(dmi(hours)), now)

  it('gives now, the rest of today and tomorrow', () => {
    expect(s.now).toMatchObject({ icon: '☁️', label: 'Nublado' })
    expect(Math.round(s.now!.tempC)).toBe(10) // 09:00 → 6 + 4
    expect(s.today).toMatchObject({ minC: 6, maxC: 10, icon: '🌧️', rainFrom: '14:00' })
    expect(s.today!.rainMm).toBeCloseTo(2.7)
    expect(s.tomorrow).toMatchObject({ minC: 2, maxC: 4, rainMm: 0, icon: '☀️', maxWindMs: 12 })
  })

  it('suggests what to do about it', () => {
    expect(s.tips).toEqual(['🌂 Coge paraguas: lluvia desde las 14:00.'])
    const cold = summarize(parseForecast(dmi([{ at: '2026-11-06T10:00:00', c: 1, totalMm: 0, cloud: 0, wind: 14 }])), now)
    expect(cold.tips).toEqual(['🧥 Abrígate: no pasa de 5 °C.', '💨 Viento fuerte, hasta 14 m/s.'])
  })

  it('copes with an empty answer', () => {
    expect(summarize([], now)).toEqual({ now: null, today: null, tomorrow: null, tips: [] })
  })
})

describe('helpers', () => {
  it('names the sky', () => {
    expect(condition(0.1, 0)).toEqual({ icon: '☀️', label: 'Despejado' })
    expect(condition(0.1, 0, true).icon).toBe('🌙')
    expect(condition(0.5, 0).icon).toBe('⛅')
    expect(condition(1, 0.5).icon).toBe('🌦️')
  })

  it('builds the DMI URL and falls back to Sønderborg', () => {
    expect(forecastUrl(cityById('aarhus'))).toBe(
      'https://opendataapi.dmi.dk/v1/forecastedr/collections/harmonie_dini_sf/position?coords=POINT(10.211%2056.157)&crs=crs84&parameter-name=temperature-2m,total-precipitation,wind-speed-10m,fraction-of-cloud-cover&f=GeoJSON',
    )
    expect(cityById('atlantis').name).toBe('Sønderborg')
    expect(mm(0.04)).toBe('sin lluvia')
    expect(mm(2.71)).toBe('2,7 mm')
  })
})
