import { useEffect, useState } from 'react'
import { ShareIcon } from '../../components/icons'
import { disablePush, enablePush, pushStatus, sendTestPush, type PushStatus } from '../../lib/push'

const COPY: Record<PushStatus, { title: string; text: string }> = {
  unsupported: {
    title: 'Este navegador no admite notificaciones',
    text: 'Abre MyLife en Safari en tu iPhone (iOS 16.4 o posterior) e instálala en la pantalla de inicio.',
  },
  'needs-install': {
    title: 'Instala la app para recibir avisos',
    text: 'En iPhone las notificaciones solo funcionan con MyLife en la pantalla de inicio: toca Compartir y luego «Añadir a pantalla de inicio».',
  },
  denied: {
    title: 'Notificaciones bloqueadas',
    text: 'Actívalas en Ajustes del iPhone → Notificaciones → MyLife, y vuelve aquí.',
  },
  off: {
    title: 'Notificaciones desactivadas',
    text: 'Actívalas para que tus recordatorios te lleguen aunque la app esté cerrada.',
  },
  on: {
    title: 'Notificaciones activadas',
    text: 'Este dispositivo recibirá tus recordatorios.',
  },
}

export function NotificationsCard() {
  const [status, setStatus] = useState<PushStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    pushStatus()
      .then((s) => alive && setStatus(s))
      .catch(() => alive && setStatus('unsupported'))
    return () => {
      alive = false
    }
  }, [])

  const run = async (action: () => Promise<PushStatus | void>, success?: string) => {
    setBusy(true)
    setMessage(null)
    try {
      const next = await action()
      if (next) setStatus(next)
      if (success) setMessage(success)
    } catch {
      setMessage('No se pudo completar. Comprueba tu conexión e inténtalo de nuevo.')
    } finally {
      setBusy(false)
    }
  }

  if (!status) return <div className="mx-5 h-28 animate-pulse rounded-3xl bg-surface" />
  const copy = COPY[status]

  return (
    <section
      className={`mx-5 rounded-3xl border bg-surface p-5 ${status === 'on' ? 'border-lime/40' : 'border-flame/40'}`}
      aria-label="Notificaciones"
    >
      <p className="flex items-center gap-2 font-semibold">
        <span aria-hidden="true">{status === 'on' ? '🔔' : '🔕'}</span>
        {copy.title}
      </p>
      <p className="mt-1 text-sm leading-relaxed text-muted">
        {status === 'needs-install' && <ShareIcon className="mr-1 inline h-4 w-4 align-[-2px] text-cyan" />}
        {copy.text}
      </p>

      <div className="mt-4 flex gap-2">
        {status === 'off' && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void run(enablePush)}
            className="flex-1 rounded-2xl bg-lime py-3 font-semibold text-bg disabled:opacity-50"
          >
            Activar notificaciones
          </button>
        )}
        {status === 'on' && (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const r = await sendTestPush()
                  if (r.sent === 0) throw new Error('not sent')
                }, 'Enviada. Debería llegarte en unos segundos.')
              }
              className="flex-1 rounded-2xl bg-cyan py-3 font-semibold text-bg disabled:opacity-50"
            >
              Enviar prueba
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void run(disablePush)}
              className="rounded-2xl border border-line px-4 py-3 text-sm font-medium text-muted disabled:opacity-50"
            >
              Desactivar
            </button>
          </>
        )}
      </div>
      {message && (
        <p role="status" className="mt-3 text-sm text-muted">
          {message}
        </p>
      )}
    </section>
  )
}
