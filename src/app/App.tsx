import { defaultShouldDehydrateQuery } from '@tanstack/react-query'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { PERSIST_MAX_AGE, queryClient, queryPersister } from '../lib/queryClient'
import './mutations'
import { isSupabaseConfigured } from '../lib/supabase'
import { AuthProvider, useAuth } from './auth'
import { routes } from './routes'
import { ConfigMissingScreen, SplashScreen } from './StatusScreens'
import { LoginPage } from '../features/auth/LoginPage'
import { AppLock } from '../features/lock/AppLock'

const router = createBrowserRouter(routes)

function AuthGate() {
  const { session, loading } = useAuth()
  if (loading) return <SplashScreen />
  if (!session) return <LoginPage />
  return (
    <AppLock key={session.user.id} userId={session.user.id} email={session.user.email}>
      <RouterProvider router={router} />
    </AppLock>
  )
}

export default function App() {
  if (!isSupabaseConfigured) return <ConfigMissingScreen />

  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister: queryPersister,
        maxAge: PERSIST_MAX_AGE,
        // queries marked `meta: { persist: false }` (mail bodies) stay in memory only
        dehydrateOptions: { shouldDehydrateQuery: (q) => defaultShouldDehydrateQuery(q) && q.meta?.persist !== false },
      }}
      // Writes made offline (e.g. sets logged in the gym) are replayed once the cache is restored.
      onSuccess={() => void queryClient.resumePausedMutations()}
    >
      <AuthProvider>
        <AuthGate />
      </AuthProvider>
    </PersistQueryClientProvider>
  )
}
