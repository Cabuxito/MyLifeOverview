import { Outlet } from 'react-router'
import { InstallHint } from '../components/InstallHint'
import { TabBar } from '../components/TabBar'
import { UpdatePrompt } from '../components/UpdatePrompt'

export function Layout() {
  return (
    <div className="pt-safe min-h-dvh">
      <main className="mx-auto max-w-lg pb-[calc(env(safe-area-inset-bottom)+5.5rem)]">
        <Outlet />
      </main>
      <TabBar />
      <InstallHint />
      <UpdatePrompt />
    </div>
  )
}
