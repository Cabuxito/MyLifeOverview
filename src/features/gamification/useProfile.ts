import { useQuery } from '@tanstack/react-query'
import type { Tables } from '../../lib/database.types'
import { queryKeys } from '../../lib/queryKeys'
import { supabase } from '../../lib/supabase'
import { unwrap } from '../../lib/supabaseResult'

export type Profile = Tables<'profiles'>

export function useProfile() {
  return useQuery({
    queryKey: queryKeys.profile,
    // RLS returns exactly the signed-in user's row.
    queryFn: async () => unwrap(await supabase.from('profiles').select('*').maybeSingle()),
  })
}
