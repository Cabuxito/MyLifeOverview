import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../../lib/queryKeys'
import { supabase } from '../../lib/supabase'
import { unwrap } from '../../lib/supabaseResult'
import type { StepsSyncStatus } from './stepsLogic'

export function useStepsSyncStatus() {
  return useQuery({
    queryKey: queryKeys.stepsSync,
    queryFn: async () => unwrap(await supabase.rpc('steps_sync_status')) as unknown as StepsSyncStatus,
  })
}

/** New token for the Shortcut; the previous one stops working. */
export function useRotateStepsToken() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => unwrap(await supabase.rpc('rotate_steps_token')),
    onSettled: () => void qc.invalidateQueries({ queryKey: queryKeys.stepsSync }),
  })
}
