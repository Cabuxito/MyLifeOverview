import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { queryKeys } from '../../lib/queryKeys'
import { cityById, forecastUrl, parseForecast, type City } from './weatherLogic'

/** Hourly DMI forecast for a city; refreshed every 30 minutes, the last one stays available offline. */
export function useWeather(city: City) {
  return useQuery({
    queryKey: [...queryKeys.weather, city.id],
    staleTime: 30 * 60_000,
    queryFn: async ({ signal }) => {
      const res = await fetch(forecastUrl(city), { signal })
      if (!res.ok) throw new Error(`DMI ${res.status}`)
      return parseForecast(await res.json())
    },
  })
}

const CITY_KEY = 'mylife.weather.city'

/** The city is a per-device choice (no account data needed for it). */
export function useWeatherCity(): [City, (id: string) => void] {
  const [id, setId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(CITY_KEY)
    } catch {
      return null
    }
  })
  const choose = (next: string) => {
    setId(next)
    try {
      localStorage.setItem(CITY_KEY, next)
    } catch {
      // private mode: the choice lasts for this visit
    }
  }
  return [cityById(id), choose]
}
