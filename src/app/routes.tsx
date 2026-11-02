import { Navigate, type RouteObject } from 'react-router'
import { GymPage } from '../features/gym/GymPage'
import { ProgressPage } from '../features/gym/ProgressPage'
import { WorkoutPage } from '../features/gym/WorkoutPage'
import { HabitsPage } from '../features/habits/HabitsPage'
import { HealthPage } from '../features/health/HealthPage'
import { ProfilePage } from '../features/profile/ProfilePage'
import { RemindersPage } from '../features/reminders/RemindersPage'
import { TodayPage } from '../features/today/TodayPage'
import { Layout } from './Layout'

export const routes: RouteObject[] = [
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <TodayPage /> },
      { path: 'gym', element: <GymPage /> },
      { path: 'gym/entreno/:id', element: <WorkoutPage /> },
      { path: 'gym/progreso', element: <ProgressPage /> },
      { path: 'habitos', element: <HabitsPage /> },
      { path: 'salud', element: <HealthPage /> },
      { path: 'perfil', element: <ProfilePage /> },
      { path: 'recordatorios', element: <RemindersPage /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]
