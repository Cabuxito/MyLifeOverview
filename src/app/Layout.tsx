import { Suspense } from 'react'
import { Outlet } from 'react-router'
import { ListSkeleton } from '../components/LoadStates'
import { InstallHint } from '../components/InstallHint'
import { TabBar } from '../components/TabBar'
import { UpdatePrompt } from '../components/UpdatePrompt'
import { XpProvider } from '../features/gamification/XpProvider'
import { BossHitWatcher } from '../features/hero/BossHitWatcher'
import { PortalButton } from '../features/hero/PortalButton'

export function Layout() {
  return (
    <XpProvider>
      <BossHitWatcher />
      <div className="pt-safe min-h-dvh">
        <main className="mx-auto max-w-lg pb-[calc(env(safe-area-inset-bottom)+5.5rem)]">
          <Suspense fallback={<div className="pt-20"><ListSkeleton /></div>}>
            <Outlet />
          </Suspense>
        </main>
        <TabBar center={<PortalButton />} />
        <InstallHint />
        <UpdatePrompt />
      </div>
    </XpProvider>
  )
}
