import { Navigate, type RouteObject } from 'react-router'
import { TodayPage } from '../features/today/TodayPage'
import { Layout } from './Layout'
import {
  BudgetPage,
  DocumentsPage,
  FinancePage,
  GuidePage,
  GymPage,
  HabitsPage,
  HealthPage,
  MailPage,
  PeoplePage,
  ProfilePage,
  ProgressPage,
  RemindersPage,
  SavingsPage,
  SearchPage,
  SiriPage,
  SubscriptionsPage,
  TransactionsPage,
  WeeklySummaryPage,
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
      { path: 'gym/guia', element: <GuidePage /> },
      { path: 'habitos', element: <HabitsPage /> },
      { path: 'salud', element: <HealthPage /> },
      { path: 'dinero', element: <FinancePage /> },
      { path: 'dinero/movimientos', element: <TransactionsPage /> },
      { path: 'dinero/presupuesto', element: <BudgetPage /> },
      { path: 'dinero/suscripciones', element: <SubscriptionsPage /> },
      { path: 'dinero/metas', element: <SavingsPage /> },
      { path: 'correo', element: <MailPage /> },
      { path: 'perfil', element: <ProfilePage /> },
      { path: 'recordatorios', element: <RemindersPage /> },
      { path: 'resumen', element: <WeeklySummaryPage /> },
      { path: 'siri', element: <SiriPage /> },
      { path: 'personas', element: <PeoplePage /> },
      { path: 'documentos', element: <DocumentsPage /> },
      { path: 'buscar', element: <SearchPage /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]
