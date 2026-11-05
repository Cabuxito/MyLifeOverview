import { useQuery } from '@tanstack/react-query'
import { queryKeys } from '../../lib/queryKeys'
import { supabase } from '../../lib/supabase'
import { unwrap } from '../../lib/supabaseResult'
import type { WeeklySummary } from './weeklyLogic'

/** Summary of the Monday–Sunday week that contains `weekStart`, counting only its first `days` days. */
export function useWeeklySummary(weekStart: string, days = 7) {
  return useQuery({
    queryKey: [...queryKeys.weeklySummary, weekStart, days],
    queryFn: async () =>
      unwrap(await supabase.rpc('weekly_summary', { p_week_start: weekStart, p_days: days })) as unknown as WeeklySummary,
  })
}
