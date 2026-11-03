import { createClient } from '@supabase/supabase-js'
import type { Database } from './database.types'

export const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
export const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey)

// With missing env the client is still created so imports never crash; the app shows a setup screen instead.
export const supabase = createClient<Database>(supabaseUrl ?? 'http://localhost:54321', supabasePublishableKey ?? 'not-configured', {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    // Login uses typed OTP codes, never redirect links (iOS PWAs don't share storage with Safari).
    detectSessionInUrl: false,
  },
})
