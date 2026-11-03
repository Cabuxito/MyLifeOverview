import { useState } from 'react'
import { readPlatform, shouldShowInstallHint } from '../lib/platform'
import { CloseIcon, ShareIcon } from './icons'

const DISMISS_KEY = 'mylife.installHintDismissedAt'
const REMIND_AFTER_MS = 1000 * 60 * 60 * 24 * 3

function recentlyDismissed(): boolean {
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY))
    return Number.isFinite(at) && Date.now() - at < REMIND_AFTER_MS
  } catch {
    return false
  }
}

export function InstallHint() {
  const [visible, setVisible] = useState(() => shouldShowInstallHint(readPlatform()) && !recentlyDismissed())
  if (!visible) return null

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()))
    } catch {
      // Private mode: the hint simply comes back next visit.
    }
    setVisible(false)
  }

  return (
    <div
      role="note"
      className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+5rem)] z-40 mx-auto max-w-lg rounded-2xl border border-cyan/30 bg-surface/95 p-4 shadow-glow-cyan backdrop-blur-xl"
    >
      <div className="flex items-start gap-3">
        <div className="flex-1 text-sm leading-relaxed">
          <p className="font-semibold">Instala MyLife en tu iPhone</p>
          <p className="mt-1 text-muted">
            Toca <ShareIcon className="inline h-4 w-4 align-[-2px] text-cyan" /> <b className="text-ink">Compartir</b> y
            luego <b className="text-ink">Añadir a pantalla de inicio</b>. Así funciona a pantalla completa, offline y con
            notificaciones.
          </p>
        </div>
        <button type="button" onClick={dismiss} aria-label="Cerrar" className="-m-1 rounded-full p-1 text-muted">
          <CloseIcon className="h-5 w-5" />
        </button>
      </div>
    </div>
  )
}
