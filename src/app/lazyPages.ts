import { lazy } from 'react'

// "Hoy" ships in the main bundle; every other screen loads on first visit (and is precached for offline use).
export const GymPage = lazy(() => import('../features/gym/GymPage').then((m) => ({ default: m.GymPage })))
export const WorkoutPage = lazy(() => import('../features/gym/WorkoutPage').then((m) => ({ default: m.WorkoutPage })))
export const ProgressPage = lazy(() => import('../features/gym/ProgressPage').then((m) => ({ default: m.ProgressPage })))
export const GuidePage = lazy(() => import('../features/gym/GuidePage').then((m) => ({ default: m.GuidePage })))
export const HabitsPage = lazy(() => import('../features/habits/HabitsPage').then((m) => ({ default: m.HabitsPage })))
export const HealthPage = lazy(() => import('../features/health/HealthPage').then((m) => ({ default: m.HealthPage })))
export const ProfilePage = lazy(() => import('../features/profile/ProfilePage').then((m) => ({ default: m.ProfilePage })))
export const FinancePage = lazy(() => import('../features/finance/FinancePage').then((m) => ({ default: m.FinancePage })))
export const TransactionsPage = lazy(() =>
  import('../features/finance/TransactionsPage').then((m) => ({ default: m.TransactionsPage })),
)
export const BudgetPage = lazy(() => import('../features/finance/BudgetPage').then((m) => ({ default: m.BudgetPage })))
export const SubscriptionsPage = lazy(() =>
  import('../features/finance/SubscriptionsPage').then((m) => ({ default: m.SubscriptionsPage })),
)
export const HeroPage = lazy(() => import('../features/hero/HeroPage').then((m) => ({ default: m.HeroPage })))
export const MailPage = lazy(() => import('../features/mail/MailPage').then((m) => ({ default: m.MailPage })))
export const RemindersPage =lazy(() => import('../features/reminders/RemindersPage').then((m) => ({ default: m.RemindersPage })))
export const WeeklySummaryPage = lazy(() =>
  import('../features/summary/WeeklySummaryPage').then((m) => ({ default: m.WeeklySummaryPage })),
)
export const SiriPage = lazy(() => import('../features/capture/SiriPage').then((m) => ({ default: m.SiriPage })))
export const SavingsPage = lazy(() => import('../features/finance/SavingsPage').then((m) => ({ default: m.SavingsPage })))
export const PeoplePage = lazy(() => import('../features/people/PeoplePage').then((m) => ({ default: m.PeoplePage })))
export const DocumentsPage = lazy(() => import('../features/documents/DocumentsPage').then((m) => ({ default: m.DocumentsPage })))
export const MenuPage = lazy(() => import('../features/menu/MenuPage').then((m) => ({ default: m.MenuPage })))
export const SearchPage = lazy(() => import('../features/search/SearchPage').then((m) => ({ default: m.SearchPage })))
export const MealsPage = lazy(() => import('../features/meals/MealsPage').then((m) => ({ default: m.MealsPage })))
export const InsightsPage =lazy(() => import('../features/insights/InsightsPage').then((m) => ({ default: m.InsightsPage })))
export const AskPage = lazy(() => import('../features/ask/AskPage').then((m) => ({ default: m.AskPage })))
