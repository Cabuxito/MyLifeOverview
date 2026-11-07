import { useNow } from '../../lib/useNow'
import { useWeather, useWeatherCity } from './api'
import { CITIES, degrees, mm, summarize, type DayForecast } from './weatherLogic'

function DayLine({ label, day }: { label: string; day: DayForecast }) {
  return (
    <div className="flex-1 rounded-2xl bg-bg px-3 py-2">
      <p className="text-xs font-semibold text-muted">{label}</p>
      <p className="mt-0.5 font-semibold tabular-nums">
        <span aria-hidden="true">{day.icon}</span> {degrees(day.minC)}–{degrees(day.maxC)}
      </p>
      <p className="text-xs text-muted">{mm(day.rainMm)}</p>
    </div>
  )
}

/** «Hoy» card: DMI forecast for now, the rest of today and tomorrow, with a practical tip. */
export function WeatherCard() {
  const now = useNow()
  const [city, setCity] = useWeatherCity()
  const weather = useWeather(city)
  const s = weather.data ? summarize(weather.data, now) : null

  return (
    <section aria-label="El tiempo" className="mx-5 rounded-3xl border border-line bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold tracking-wider text-muted uppercase">El tiempo</h2>
        <select
          value={city.id}
          onChange={(e) => setCity(e.target.value)}
          aria-label="Ciudad del tiempo"
          className="rounded-lg bg-transparent text-right text-xs font-semibold text-cyan"
        >
          {CITIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {weather.isPending ? (
        <div className="mt-2 h-16 animate-pulse rounded-2xl bg-surface-2" aria-busy="true" aria-label="Cargando el tiempo" />
      ) : !s?.now ? (
        <p className="mt-2 text-sm text-muted">
          No se pudo cargar la previsión.{' '}
          <button type="button" onClick={() => void weather.refetch()} className="font-semibold text-cyan">
            Reintentar
          </button>
        </p>
      ) : (
        <>
          <div className="mt-1 flex items-center gap-3">
            <span className="text-4xl" aria-hidden="true">
              {s.now.icon}
            </span>
            <p>
              <span className="font-display text-3xl font-bold tabular-nums">{degrees(s.now.tempC)}</span>
              <span className="ml-2 text-sm text-muted">
                {s.now.label} · {Math.round(s.now.windMs)} m/s
              </span>
            </p>
          </div>
          <div className="mt-3 flex gap-2">
            {s.today && <DayLine label="Resto de hoy" day={s.today} />}
            {s.tomorrow && <DayLine label="Mañana" day={s.tomorrow} />}
          </div>
          {s.tips.length > 0 && (
            <ul className="mt-2 space-y-0.5 text-sm">
              {s.tips.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          )}
        </>
      )}
      <p className="mt-2 text-[10px] text-muted">Datos de DMI (Danmarks Meteorologiske Institut)</p>
    </section>
  )
}
