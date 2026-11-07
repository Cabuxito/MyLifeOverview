import { useQuery } from '@tanstack/react-query'
import { queryKeys } from '../../lib/queryKeys'
import { supabase } from '../../lib/supabase'
import { unwrap } from '../../lib/supabaseResult'

export interface AchievementDef {
  code: string
  icon: string
  title: string
  description: string
}

/** Server-verified in public.check_achievements(); each one is worth ACHIEVEMENT_XP. */
export const ACHIEVEMENTS: AchievementDef[] = [
  { code: 'first_habit', icon: '🌱', title: 'Despertar', description: 'Cumple un hábito por primera vez.' },
  { code: 'streak_7', icon: '🔥', title: 'Semana en llamas', description: '7 días seguidos cumpliendo un hábito.' },
  { code: 'streak_30', icon: '☄️', title: 'Imparable', description: '30 días seguidos cumpliendo un hábito.' },
  { code: 'first_workout', icon: '💪', title: 'Primera incursión', description: 'Termina tu primer entreno.' },
  { code: 'workouts_10', icon: '🏋️', title: 'Curtido en combate', description: 'Termina 10 entrenos.' },
  { code: 'workouts_50', icon: '🦾', title: 'Hierro', description: 'Termina 50 entrenos.' },
  { code: 'workouts_100', icon: '🏛️', title: 'Centurión', description: 'Termina 100 entrenos.' },
  { code: 'first_pr', icon: '🏆', title: 'Límite superado', description: 'Supera tu mejor marca en un ejercicio.' },
  { code: 'checkins_7', icon: '🩺', title: 'Ojo interior', description: '7 check-ins de salud seguidos.' },
  { code: 'checkins_30', icon: '🧘', title: 'En sintonía', description: '30 check-ins de salud seguidos.' },
  { code: 'tasks_25', icon: '📋', title: 'Cazador de misiones', description: 'Completa 25 tareas.' },
  { code: 'level_5', icon: '⭐', title: 'Rango en ascenso', description: 'Llega al nivel 5.' },
  { code: 'level_10', icon: '🌟', title: 'Veterano', description: 'Llega al nivel 10.' },
  { code: 'level_25', icon: '👑', title: 'Leyenda', description: 'Llega al nivel 25.' },
  { code: 'bank_connected', icon: '🏦', title: 'Tesoro a salvo', description: 'Conecta tu banco.' },
  { code: 'budget_3', icon: '🎯', title: 'Guardián del oro', description: '3 meses dentro del presupuesto.' },
  { code: 'first_boss', icon: '⚔️', title: 'Matajefes', description: 'Vence a tu primer jefe semanal y reclama su botín.' },
]

export const ACHIEVEMENT_XP = 50

export const achievementByCode = new Map(ACHIEVEMENTS.map((a) => [a.code, a]))

export function useAchievements() {
  return useQuery({
    queryKey: queryKeys.achievements,
    queryFn: async () => unwrap(await supabase.from('achievements').select('code, unlocked_at')),
  })
}

/** Asks the server to unlock whatever the user's data now qualifies for; returns the newly unlocked codes. */
export async function checkAchievements(): Promise<string[]> {
  const { data, error } = await supabase.rpc('check_achievements')
  if (error) throw error
  return (data ?? []) as string[]
}
