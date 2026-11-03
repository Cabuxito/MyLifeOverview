import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { queryKeys } from '../../lib/queryKeys'
import { MailError, startMailConnection } from './mailApi'
import { providerLabel, type MailProvider } from './mailLogic'

type Stage = { kind: 'idle' } | { kind: 'loading' } | { kind: 'ready'; url: string } | { kind: 'error'; message: string }

const ICON: Record<MailProvider, string> = { google: '📮', microsoft: '📧' }

/**
 * Connect a mailbox. Two taps on purpose, as with the bank: the first asks the server for the Google / Microsoft
 * URL, the second is a real link, so iOS opens it in Safari (Google refuses sign-in inside an installed web app)
 * without blocking a pop-up.
 */
export function ConnectMailButton({ provider, label }: { provider: MailProvider; label?: string }) {
  const qc = useQueryClient()
  const [stage, setStage] = useState<Stage>({ kind: 'idle' })
  const name = providerLabel(provider)

  // the account appears while the user is in Safari: mark the lists stale so they reload when MyLife regains focus
  const opened = () => {
    setStage({ kind: 'idle' })
    void qc.invalidateQueries({ queryKey: queryKeys.mailAccounts, refetchType: 'none' })
    void qc.invalidateQueries({ queryKey: queryKeys.mailInbox, refetchType: 'none' })
  }

  const prepare = async () => {
    setStage({ kind: 'loading' })
    try {
      setStage({ kind: 'ready', url: await startMailConnection(provider) })
    } catch (err) {
      setStage({ kind: 'error', message: err instanceof MailError ? err.message : 'No se pudo preparar la conexión.' })
    }
  }

  return (
    <div>
      {stage.kind === 'ready' ? (
        <a
          href={stage.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={opened}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-lime py-3 font-semibold text-bg"
        >
          Abrir {provider === 'google' ? 'Google' : 'Microsoft'} ↗
        </a>
      ) : (
        <button
          type="button"
          onClick={() => void prepare()}
          disabled={stage.kind === 'loading'}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-line bg-surface-2 py-3 font-semibold disabled:opacity-60"
        >
          <span aria-hidden="true">{ICON[provider]}</span>
          {stage.kind === 'loading' ? 'Preparando…' : (label ?? `Conectar ${name}`)}
        </button>
      )}
      {stage.kind === 'error' && (
        <p role="alert" className="mt-1 text-center text-sm text-danger">
          {stage.message}
        </p>
      )}
    </div>
  )
}
