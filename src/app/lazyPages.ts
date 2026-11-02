import { lazy } from 'react'

// "Hoy" ships in the main bundle; every other screen loads on first visit (and is precached for offline use).
export const GymPage = lazy(() => import('../features/gym/GymPage').then((m) => ({ default: m.GymPage })))
export const WorkoutPage = lazy(() => import('../features/gym/WorkoutPage').then((m) => ({ default: m.WorkoutPage })))
export const ProgressPage = lazy(() => import('../features/gym/ProgressPage').then((m) => ({ default: m.ProgressPage })))
export const HabitsPage = lazy(() => import('../features/habits/HabitsPage').then((m) => ({ default: m.HabitsPage })))
export const HealthPage = lazy(() => import('../features/health/HealthPage').then((m) => ({ default: m.HealthPage })))
export const ProfilePage = lazy(() => import('../features/profile/ProfilePage').then((m) => ({ default: m.ProfilePage })))
export const RemindersPage = lazy(() => import('../features/reminders/RemindersPage').then((m) => ({ default: m.RemindersPage })))
