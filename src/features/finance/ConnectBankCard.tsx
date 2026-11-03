import { useState } from 'react'
import { BankError, startBankConnection } from './bankApi'

type Stage = { kind: 'idle' } | { kind: 'loading' } | { kind: 'ready'; url: string } | { kind: 'error'; message: string }

/**
 * Connect (or renew) Nordea. Two taps on purpose: the first asks the server for the bank URL, the second is a
 * real link, so iOS opens Safari (MitID does not work inside the installed app) without blocking a pop-up.
 */
export function ConnectBankCard({ renew = false }: { renew?: boolean }) {
  const [stage, setStage] = useState<Stage>({ kind: 'idle' })

  const prepare = async () => {
    setStage({ kind: 'loading' })
    try {
      setStage({ kind: 'ready', url: await startBankConnection() })
    } catch (err) {
      setStage({ kind: 'error', message: err instanceof BankError ? err.message : 'No se pudo preparar la conexión.' })
    }
  }

  return (
    <section className="mx-5 rounded-3xl border border-cyan/30 bg-surface p-5">
      {renew ? (
        <>
          <h2 className="font-display text-lg font-bold">Renueva la conexión con Nordea</h2>
          <p className="mt-1 text-sm text-muted">
            El permiso para leer tus movimientos ha caducado o está a punto. Renuévalo con MitID; tu historial se mantiene.
          </p>
        </>
      ) : (
        <>
          <p className="text-4xl" aria-hidden="true">
            🏦
          </p>
          <h2 className="mt-3 font-display text-xl font-bold">Conecta tu cuenta de Nordea</h2>
          <p className="mt-2 text-sm text-muted">
            MyLife leerá tu saldo y tus movimientos (solo lectura) para mostrarte en qué gastas, ayudarte con un presupuesto
            mensual y darte XP cuando ahorras.
          </p>
          <ol className="mt-4 space-y-2 text-sm">
            <li className="flex gap-3">
              <span className="font-bold text-cyan">1</span> Pulsa «Conectar Nordea» y después «Abrir Nordea»: se abre Safari.
            </li>
            <li className="flex gap-3">
              <span className="font-bold text-cyan">2</span> Autoriza el acceso con MitID.
            </li>
            <li className="flex gap-3">
              <span className="font-bold text-cyan">3</span> Vuelve a MyLife: tus movimientos aparecerán aquí.
            </li>
          </ol>
        </>
      )}

      {stage.kind === 'ready' ? (
        <a
          href={stage.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => setStage({ kind: 'idle' })}
          className="mt-5 block w-full rounded-2xl bg-lime py-3.5 text-center font-semibold text-bg"
        >
          Abrir Nordea ↗
        </a>
      ) : (
        <button
          type="button"
          onClick={() => void prepare()}
          disabled={stage.kind === 'loading'}
          className="mt-5 w-full rounded-2xl bg-cyan py-3.5 font-semibold text-bg disabled:opacity-60"
        >
          {stage.kind === 'loading' ? 'Preparando…' : renew ? 'Renovar con MitID' : 'Conectar Nordea'}
        </button>
      )}
      {stage.kind === 'error' && (
        <p role="alert" className="mt-2 text-center text-sm text-danger">
          {stage.message}
        </p>
      )}
    </section>
  )
}
