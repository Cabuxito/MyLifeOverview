import { Suspense } from 'react'
import { Outlet } from 'react-router'
import { ListSkeleton } from '../components/LoadStates'
import { InstallHint } from '../components/InstallHint'
import { TabBar } from '../components/TabBar'
import { UpdatePrompt } from '../components/UpdatePrompt'
import { XpProvider } from '../features/gamification/XpProvider'

export function Layout() {
  return (
    <XpProvider>
      <div className="pt-safe min-h-dvh">
        <main className="mx-auto max-w-lg pb-[calc(env(safe-area-inset-bottom)+5.5rem)]">
          <Suspense fallback={<div className="pt-20"><ListSkeleton /></div>}>
            <Outlet />
          </Suspense>
        </main>
        <TabBar />
        <InstallHint />
        <UpdatePrompt />
      </div>
    </XpProvider>
  )
}
