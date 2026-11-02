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
  'reminders',
  'achievements',
  'xp_events',
] as const

export async function buildExport(): Promise<Blob> {
  const data: Record<string, unknown[]> = {}
  for (const table of TABLES) {
    data[table] = await fetchAllPages<unknown>((from, to) => {
      const query = supabase.from(table).select('*')
      // The exercise catalog is shared; export only the user's own exercises.
      return (table === 'exercises' ? query.not('user_id', 'is', null) : query).range(from, to)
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
