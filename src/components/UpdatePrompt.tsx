import { useRegisterSW } from 'virtual:pwa-register/react'

const HOUR = 60 * 60 * 1000

export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      // An installed PWA can stay open for days; check for new versions periodically.
      if (registration) setInterval(() => void registration.update(), HOUR)
    },
  })

  if (!needRefresh) return null

  return (
    <div
      role="status"
      className="pt-safe fixed inset-x-3 top-3 z-50 mx-auto flex max-w-lg items-center gap-3 rounded-2xl border border-lime/30 bg-surface/95 p-3 pl-4 shadow-glow-lime backdrop-blur-xl"
    >
      <p className="flex-1 text-sm font-medium">Hay una nueva versión de MyLife.</p>
      <button type="button" onClick={() => setNeedRefresh(false)} className="px-2 text-sm text-muted">
        Luego
      </button>
      <button
        type="button"
        onClick={() => void updateServiceWorker(true)}
        className="rounded-xl bg-lime px-3 py-2 text-sm font-semibold text-bg"
      >
        Actualizar
      </button>
    </div>
  )
}
