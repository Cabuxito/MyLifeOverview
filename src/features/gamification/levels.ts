// Mirrors public.level_for_xp in supabase/migrations: reaching level n takes 50·(n-1)·n XP in total.
const STEP = 50

export function xpForLevel(level: number): number {
  const n = Math.max(1, Math.floor(level))
  return STEP * (n - 1) * n
}

export function levelForXp(xp: number): number {
  const safe = Math.max(0, Math.floor(xp))
  let level = Math.max(1, Math.floor((1 + Math.sqrt(1 + (4 * safe) / STEP)) / 2))
  // Guard against floating-point drift at exact thresholds.
  while (xpForLevel(level + 1) <= safe) level++
  while (level > 1 && xpForLevel(level) > safe) level--
  return level
}

export interface LevelProgress {
  level: number
  /** XP earned inside the current level. */
  current: number
  /** XP needed to go from this level to the next. */
  needed: number
  /** 0..1 */
  ratio: number
}

export function levelProgress(xp: number): LevelProgress {
  const level = levelForXp(xp)
  const floor = xpForLevel(level)
  const needed = xpForLevel(level + 1) - floor
  const current = Math.max(0, Math.floor(xp)) - floor
  return { level, current, needed, ratio: current / needed }
}

const TITLES: Array<[minLevel: number, title: string]> = [
  [1, 'Despertado'],
  [3, 'Rastreador'],
  [5, 'Cazador'],
  [10, 'Veterano de portales'],
  [15, 'Cazador de élite'],
  [25, 'Leyenda'],
]

export function titleForLevel(level: number): string {
  let title = TITLES[0][1]
  for (const [min, t] of TITLES) if (level >= min) title = t
  return title
}
