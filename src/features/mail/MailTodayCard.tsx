import { Link } from 'react-router'
import { useInbox, useMailAccounts } from './api'
import { importantUnread, providerLabel, senderLabel, unreadTotal } from './mailLogic'

/** Today's "Correo" card: unread per account and the newest important unread messages. Hidden until a mailbox is connected. */
export function MailTodayCard() {
  const accounts = useMailAccounts()
  const list = accounts.data ?? []
  const inbox = useInbox(list.length > 0)
  if (list.length === 0) return null

  const status = new Map((inbox.data?.accounts ?? []).map((a) => [a.account_id, a]))
  const unread = unreadTotal(inbox.data?.accounts ?? [])
  const important = importantUnread(inbox.data?.messages ?? [])
  const needsAttention = list.some((a) => a.status !== 'active' || status.get(a.id)?.error === 'account_expired')

  return (
    <Link to="/correo" className="mx-5 block rounded-3xl border border-line bg-surface p-4 active:bg-surface-2">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-wide text-muted uppercase">Correo</h2>
        <span className="text-xs font-semibold text-cyan">Ver bandeja</span>
      </div>
      {inbox.isPending ? (
        <p className="mt-1 text-sm text-muted">Cargando…</p>
      ) : (
        <>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums">
            {unread}
            <span className="text-base font-medium text-muted"> sin leer</span>
          </p>
          {list.length > 1 && (
            <p className="text-xs text-muted tabular-nums">
              {list.map((a) => `${providerLabel(a.provider)} ${status.get(a.id)?.unread ?? '–'}`).join(' · ')}
            </p>
          )}
          {important.length > 0 && (
            <ul className="mt-2 space-y-1 border-t border-line pt-2 text-sm">
              {important.map((m) => (
                <li key={`${m.account_id}:${m.id}`} className="truncate">
                  <span aria-hidden="true">⭐ </span>
                  <b className="font-semibold">{senderLabel(m)}</b> <span className="text-muted">· {m.subject}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {needsAttention && <p className="mt-2 text-xs font-semibold text-flame">Hay una cuenta que reconectar.</p>}
    </Link>
  )
}
