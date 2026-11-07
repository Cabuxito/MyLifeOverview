import { useEffect, useId, useState } from 'react'
import { useAppLock } from './lockContext'
import { GRACE_OPTIONS } from './lockStore'
import { isCancelled, LockSetupError, platformAuthenticatorAvailable } from './webauthn'

type EnableState = 'idle' | 'busy' | 'error' | 'unsupported'

/** Perfil card: switch the Face ID lock on or off for this device and choose how soon it locks again. */
export function LockSettingsCard() {
  const lock = useAppLock()
  const id = useId()
  const [available, setAvailable] = useState<boolean | null>(null)
  const [state, setState] = useState<EnableState>('idle')

  useEffect(() => {
    let alive = true
    void platformAuthenticatorAvailable().then((value) => {
      if (alive) setAvailable(value)
    })
    return () => {
      alive = false
    }
  }, [])

  const enable = async () => {
    setState('busy')
    try {
      await lock.enable()
      setState('idle')
    } catch (err) {
      if (isCancelled(err)) setState('idle')
      else setState(err instanceof LockSetupError ? 'unsupported' : 'error')
    }
  }

  return (
    <section className="mx-5 rounded-3xl border border-line bg-surface p-5" aria-labelledby="lock-title">
      <div className="flex items-center gap-3">
        <span className="text-2xl" aria-hidden="true">
          🔒
        </span>
        <div className="flex-1">
          <h2 id="lock-title" className="font-semibold">
            Bloqueo con Face ID
          </h2>
          <p className="text-sm text-muted">{lock.config ? 'Activado en este dispositivo' : 'Desactivado'}</p>
        </div>
      </div>

      {lock.config ? (
        <>
          <div className="mt-4">
            <label htmlFor={`${id}-grace`} className="text-sm font-medium text-muted">
              Pedir Face ID al volver a la app
            </label>
            <select
              id={`${id}-grace`}
              aria-describedby={`${id}-grace-hint`}
              value={lock.config.graceSeconds}
              onChange={(e) => lock.setGraceSeconds(Number(e.target.value))}
              className="mt-1.5 w-full rounded-2xl border border-line bg-bg px-4 py-3 focus:border-cyan focus:outline-none"
            >
              {GRACE_OPTIONS.map((option) => (
                <option key={option.seconds} value={option.seconds}>
                  {option.label}
                </option>
              ))}
            </select>
            <p id={`${id}-grace-hint`} className="mt-1 text-xs text-muted">
              Al abrir la app desde cero siempre lo pide.
            </p>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={lock.lockNow}
              className="rounded-2xl border border-line py-3 font-medium active:bg-surface-2"
            >
              Bloquear ahora
            </button>
            <button
              type="button"
              onClick={() => {
                lock.disable()
                setState('idle')
              }}
              className="rounded-2xl border border-line py-3 font-medium text-danger active:bg-surface-2"
            >
              Desactivar
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="mt-3 text-sm text-muted">
            Pide Face ID cada vez que abres MyLife, para que nadie más vea tus finanzas, tu correo o tu salud si coge tu
            iPhone. Si algún día Face ID falla, puedes entrar con un código del correo.
          </p>
          {available === false ? (
            <p className="mt-4 rounded-xl bg-surface-2 px-3 py-2 text-sm text-muted">
              Este dispositivo o navegador no ofrece Face ID ni Touch ID a las webs. Actívalo desde la app instalada en
              tu iPhone.
            </p>
          ) : (
            <button
              type="button"
              onClick={() => void enable()}
              disabled={state === 'busy' || available === null}
              className="mt-4 w-full rounded-2xl bg-lime py-3 font-semibold text-bg disabled:opacity-40"
            >
              {state === 'busy' ? 'Esperando a Face ID…' : 'Activar Face ID'}
            </button>
          )}
          {state === 'unsupported' && (
            <p role="alert" className="mt-2 text-sm text-danger">
              Este navegador no permite comprobar la llave en la app. Actualiza iOS o prueba desde la app instalada.
            </p>
          )}
          {state === 'error' && (
            <p role="alert" className="mt-2 text-sm text-danger">
              No se pudo activar. Inténtalo de nuevo.
            </p>
          )}
        </>
      )}
    </section>
  )
}
