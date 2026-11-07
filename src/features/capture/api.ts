import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../../lib/queryKeys'
import { supabase } from '../../lib/supabase'
import { unwrap } from '../../lib/supabaseResult'
import type { CaptureResult, CaptureTokenStatus } from './captureLogic'

/** Sends one line of text to public.capture; refreshes whatever it may have written. */
export function useCapture() {
  const qc = useQueryClient()
  return useMutation({
    // the server decides what the text means, so this needs a connection: fail at once instead of queueing
    networkMode: 'always',
    mutationFn: async (text: string) => unwrap(await supabase.rpc('capture', { p_text: text })) as unknown as CaptureResult,
    onSuccess: (result) => {
      if (!result.ok) return
      for (const key of [queryKeys.tasks, queryKeys.healthLogs, queryKeys.habitLogs, queryKeys.profile, queryKeys.weeklySummary]) {
        void qc.invalidateQueries({ queryKey: key })
      }
    },
  })
}

export function useCaptureTokenStatus() {
  return useQuery({
    queryKey: queryKeys.captureToken,
    // refresh on every visit and when coming back from the Shortcuts app, to show the last use
    staleTime: 0,
    queryFn: async () => unwrap(await supabase.rpc('capture_token_status')) as unknown as CaptureTokenStatus,
  })
}

/** New token for the Siri Shortcut; the previous one stops working. */
export function useRotateCaptureToken() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => unwrap(await supabase.rpc('rotate_capture_token')),
    onSettled: () => void qc.invalidateQueries({ queryKey: queryKeys.captureToken }),
  })
}
