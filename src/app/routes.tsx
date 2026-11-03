import { Navigate, type RouteObject } from 'react-router'
import { TodayPage } from '../features/today/TodayPage'
import { Layout } from './Layout'
import {
  GymPage,
  HabitsPage,
  HealthPage,
  ProfilePage,
  ProgressPage,
  RemindersPage,
  WorkoutPage,
} from './lazyPages'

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
