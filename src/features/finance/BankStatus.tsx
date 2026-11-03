import { useQueryClient } from '@tanstack/react-query'
import { formatDistanceToNow } from 'date-fns'
import { es } from 'date-fns/locale'
import { useState } from 'react'
import { queryKeys } from '../../lib/queryKeys'
import type { BankConnection } from './api'
import { BankError, disconnectBank, syncBank } from './bankApi'

const FINANCE_KEYS = [queryKeys.bankConnections, queryKeys.bankAccounts, queryKeys.transactions]

/** Footer of the Dinero screen: sync status, "Actualizar" and "Desconectar". */
export function BankStatus({ connection, daysLeft }: { connection: BankConnection; daysLeft: number | null }) {
  const qc = useQueryClient()
  const [busy, setBusy] = useState<'sync' | 'disconnect' | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [confirmDisconnect, setConfirmDisconnect] = useState(false)
  const active = connection.status === 'active'

  const refresh = () => Promise.all(FINANCE_KEYS.map((queryKey) => qc.invalidateQueries({ queryKey })))

  const run = async (kind: 'sync' | 'disconnect') => {
    setBusy(kind)
    setMessage(null)
    try {
      if (kind === 'sync') {
        const res = await syncBank()
        setMessage(res.skipped ? 'Ya estaba al día.' : 'Actualizado.')
      } else {
        await disconnectBank()
        setConfirmDisconnect(false)
        setMessage('Desconectado. Tu historial se conserva.')
      }
      await refresh()
    } catch (err) {
      setMessage(err instanceof BankError ? err.message : 'No se pudo completar.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="mx-5 space-y-2 text-center text-xs text-muted">
      <p>
        {connection.aspsp_name}
        {connection.last_synced_at &&
          ` · sincronizado ${formatDistanceToNow(new Date(connection.last_synced_at), { addSuffix: true, locale: es })}`}
        {active && daysLeft !== null && (
          <span className={daysLeft <= 7 ? 'font-semibold text-flame' : ''}>
            {' '}
            · {daysLeft === 0 ? 'el permiso caduca hoy' : `permiso válido ${daysLeft} días más`}
          </span>
        )}
        {!active && <span className="font-semibold text-flame"> · {connection.status === 'revoked' ? 'desconectado' : 'permiso caducado'}</span>}
      </p>
      {active && (
        <div className="flex justify-center gap-4">
          <button type="button" onClick={() => void run('sync')} disabled={busy !== null} className="font-semibold text-cyan disabled:opacity-50">
            {busy === 'sync' ? 'Actualizando…' : 'Actualizar ahora'}
          </button>
          <button
            type="button"
            onClick={() => (confirmDisconnect ? void run('disconnect') : setConfirmDisconnect(true))}
            disabled={busy !== null}
            className="font-semibold text-danger disabled:opacity-50"
          >
            {busy === 'disconnect' ? 'Desconectando…' : confirmDisconnect ? '¿Seguro? Pulsa otra vez' : 'Desconectar'}
          </button>
        </div>
      )}
      {message && (
        <p role="status" className="text-ink">
          {message}
        </p>
      )}
    </div>
  )
}
