export const HABIT_COLORS = {
  lime: 'var(--color-lime)',
  cyan: 'var(--color-cyan)',
  pink: 'var(--color-pink)',
  flame: 'var(--color-flame)',
  violet: 'var(--color-violet)',
} as const

export type HabitColor = keyof typeof HABIT_COLORS

export const habitColor = (color: string) => HABIT_COLORS[color as HabitColor] ?? HABIT_COLORS.lime

export const HABIT_ICONS = [
  '💪', '📚', '🧘', '💧', '🏃', '🥗', '😴', '🧠', '✍️', '🎸',
  '🚭', '💊', '🌅', '🧹', '📵', '🙏', '💰', '🦷', '🚶', '🍎',
]
