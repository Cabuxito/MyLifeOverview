import { format } from 'date-fns'
import { supabase } from './supabase'
import { fetchAllPages } from './supabaseResult'

// Every table holding the user's own data. RLS limits each query to the signed-in user.
const TABLES = [
  'profiles',
  'habits',
  'habit_logs',
  'tasks',
  'routines',
  'workouts',
  'workout_sets',
  'exercises',
  'health_logs',
  'meals',
  'reminders',
  'achievements',
  'xp_events',
  'heroes',
  'hero_items',
  'boss_encounters',
  'boss_hits',
  'bank_connections',
  'bank_accounts',
  'transactions',
  'categories',
  'category_rules',
  'budgets',
  'subscriptions',
  'savings_goals',
  'savings_contributions',
  'people',
  'people_contacts',
  // document details; the attached files stay in private Storage and are opened from the app
  'documents',
  // which mailboxes are connected; messages and tokens are never stored where the app can read them
  'mail_accounts',
] as const

// Shared catalogs (user_id null): export only the user's own rows.
const SHARED_CATALOGS = new Set<string>(['exercises', 'categories', 'category_rules'])

export async function buildExport(): Promise<Blob> {
  const data: Record<string, unknown[]> = {}
  for (const table of TABLES) {
    data[table] = await fetchAllPages<unknown>((from, to) => {
      const query = supabase.from(table).select('*')
      return (SHARED_CATALOGS.has(table) ? query.not('user_id', 'is', null) : query).range(from, to)
    })
  }
  const payload = { app: 'MyLife', format: 1, exported_at: new Date().toISOString(), data }
  return new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
}

/** iOS PWAs can't trigger normal downloads reliably, so prefer the share sheet ("Guardar en Archivos"). */
export async function saveExport(blob: Blob): Promise<'shared' | 'downloaded'> {
  const name = `mylife-${format(new Date(), 'yyyy-MM-dd')}.json`
  const file = new File([blob], name, { type: 'application/json' })
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: 'Copia de MyLife' })
    return 'shared'
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return 'downloaded'
}
