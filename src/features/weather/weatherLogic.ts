import { addDays, format } from 'date-fns'
import { toISODate } from '../../lib/dates'

/** DMI open data (no key, CORS allowed): HARMONIE DINI surface forecast, hourly, ~2.5 days ahead. */
export const DMI_FORECAST_URL = 'https://opendataapi.dmi.dk/v1/forecastedr/collections/harmonie_dini_sf/position'
export const DMI_PARAMETERS = ['temperature-2m', 'total-precipitation', 'wind-speed-10m', 'fraction-of-cloud-cover'] as const

export interface City {
  id: string
  name: string
  lat: number
  lon: number
}

export const CITIES: City[] = [
  { id: 'sonderborg', name: 'Sønderborg', lat: 54.91, lon: 9.792 },
  { id: 'kobenhavn', name: 'København', lat: 55.676, lon: 12.568 },
  { id: 'frederiksberg', name: 'Frederiksberg', lat: 55.679, lon: 12.533 },
  { id: 'aarhus', name: 'Aarhus', lat: 56.157, lon: 10.211 },
  { id: 'odense', name: 'Odense', lat: 55.403, lon: 10.402 },
  { id: 'aalborg', name: 'Aalborg', lat: 57.048, lon: 9.919 },
  { id: 'esbjerg', name: 'Esbjerg', lat: 55.476, lon: 8.459 },
  { id: 'roskilde', name: 'Roskilde', lat: 55.641, lon: 12.087 },
  { id: 'helsingor', name: 'Helsingør', lat: 56.036, lon: 12.613 },
]
export const DEFAULT_CITY = CITIES[0]
export const cityById = (id: string | null) => CITIES.find((c) => c.id === id) ?? DEFAULT_CITY

export function forecastUrl(city: Pick<City, 'lat' | 'lon'>): string {
  const coords = encodeURIComponent(`POINT(${city.lon} ${city.lat})`)
  return `${DMI_FORECAST_URL}?coords=${coords}&crs=crs84&parameter-name=${DMI_PARAMETERS.join(',')}&f=GeoJSON`
}

export interface HourPoint {
  /** ISO time (kept as text: the query cache is persisted as JSON) */
  time: string
  tempC: number
  /** rain in the hour ending at `time`, mm */
  rainMm: number
  windMs: number
  /** 0..1 */
  cloud: number
}

interface DmiFeature {
  properties: Record<string, number | string | null>
}

/** GeoJSON from DMI → hourly points. Kelvin to °C; the precipitation is cumulative, so each hour is a difference. */
export function parseForecast(json: { features?: DmiFeature[] }): HourPoint[] {
  const rows = (json.features ?? [])
    .map((f) => f.properties)
    .filter((p) => typeof p.step === 'string' && typeof p['temperature-2m'] === 'number')
    .sort((a, b) => String(a.step).localeCompare(String(b.step)))
  let previousTotal: number | null = null
  return rows.map((p) => {
    const total = Number(p['total-precipitation'] ?? 0)
    // rounded to 0.01 mm: differences of cumulative floats leave noise like 4e-16
    const rain = previousTotal === null ? 0 : Math.max(0, Math.round((total - previousTotal) * 100) / 100)
    previousTotal = total
    return {
      time: new Date(String(p.step)).toISOString(),
      tempC: Number(p['temperature-2m']) - 273.15,
      rainMm: rain,
      windMs: Number(p['wind-speed-10m'] ?? 0),
      cloud: Number(p['fraction-of-cloud-cover'] ?? 0),
    }
  })
}

export interface DayForecast {
  minC: number
  maxC: number
  rainMm: number
  maxWindMs: number
  icon: string
  label: string
  /** first hour with rain worth an umbrella, "15:00" */
  rainFrom: string | null
}

export interface WeatherSummary {
  now: { tempC: number; icon: string; label: string; windMs: number } | null
  today: DayForecast | null
  tomorrow: DayForecast | null
  tips: string[]
}

const RAIN_HOUR_MM = 0.2

export function condition(cloud: number, rainMm: number, night = false): { icon: string; label: string } {
  if (rainMm >= 2) return { icon: '🌧️', label: 'Lluvia' }
  if (rainMm >= 0.3) return { icon: '🌦️', label: 'Chubascos' }
  if (cloud >= 0.85) return { icon: '☁️', label: 'Nublado' }
  if (cloud >= 0.4) return { icon: night ? '☁️' : '⛅', label: 'Intervalos de nubes' }
  return { icon: night ? '🌙' : '☀️', label: 'Despejado' }
}

/** The current hour: rain thresholds per hour, not per day. */
function nowCondition(p: HourPoint, night: boolean): { icon: string; label: string } {
  if (p.rainMm >= 0.5) return { icon: '🌧️', label: 'Lloviendo' }
  if (p.rainMm >= 0.1) return { icon: '🌦️', label: 'Llovizna' }
  return condition(p.cloud, 0, night)
}

function day(points: HourPoint[]): DayForecast | null {
  if (points.length === 0) return null
  const temps = points.map((p) => p.tempC)
  const rainMm = points.reduce((s, p) => s + p.rainMm, 0)
  const daytime = points.filter((p) => new Date(p.time).getHours() >= 8 && new Date(p.time).getHours() <= 20)
  const cloud = (daytime.length ? daytime : points).reduce((s, p) => s + p.cloud, 0) / (daytime.length || points.length)
  const firstRain = points.find((p) => p.rainMm >= RAIN_HOUR_MM)
  return {
    minC: Math.min(...temps),
    maxC: Math.max(...temps),
    rainMm,
    maxWindMs: Math.max(...points.map((p) => p.windMs)),
    ...condition(cloud, rainMm),
    rainFrom: firstRain ? format(new Date(new Date(firstRain.time).getTime() - 3600_000), 'HH:mm') : null,
  }
}

/** Now, the rest of today and tomorrow, in the device's local time. */
export function summarize(points: HourPoint[], now: Date): WeatherSummary {
  const todayIso = toISODate(now)
  const tomorrowIso = toISODate(addDays(now, 1))
  const upcoming = points.filter((p) => new Date(p.time).getTime() >= now.getTime() - 30 * 60_000)
  const current = upcoming[0]
  const restOfToday = upcoming.filter((p) => toISODate(new Date(p.time)) === todayIso)
  const tomorrowPoints = points.filter((p) => toISODate(new Date(p.time)) === tomorrowIso)
  const today = day(restOfToday)
  const tomorrow = day(tomorrowPoints)
  const hour = now.getHours()

  const tips: string[] = []
  if (today && today.rainFrom) tips.push(`🌂 Coge paraguas: lluvia desde las ${today.rainFrom}.`)
  if (today && today.maxC < 5) tips.push('🧥 Abrígate: no pasa de 5 °C.')
  if (today && today.maxWindMs >= 10) tips.push(`💨 Viento fuerte, hasta ${Math.round(today.maxWindMs)} m/s.`)
  if (!today?.rainFrom && tomorrow?.rainFrom) tips.push(`🌧️ Mañana lloverá desde las ${tomorrow.rainFrom}.`)

  return {
    now: current ? { tempC: current.tempC, windMs: current.windMs, ...nowCondition(current, hour < 7 || hour >= 18) } : null,
    today,
    tomorrow,
    tips,
  }
}

export const degrees = (c: number) => `${Math.round(c)}°`
export const mm = (x: number) => (x < 0.1 ? 'sin lluvia' : `${x.toLocaleString('es-ES', { maximumFractionDigits: 1 })} mm`)
