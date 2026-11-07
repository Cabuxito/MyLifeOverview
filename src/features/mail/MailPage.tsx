import { useState } from 'react'
import { ListSkeleton, LoadError } from '../../components/LoadStates'
import { PageHeader } from '../../components/PageHeader'
import { useNow } from '../../lib/useNow'
import { useDisconnectMail, useInbox, useMailAccounts } from './api'
import { ConnectMailButton } from './ConnectMailButton'
import { mailErrorMessage } from './mailApi'
import {
  filterInbox,
  mailTime,
  providerLabel,
  senderLabel,
  unreadTotal,
  type MailAccount,
  type MailItem,
} from './mailLogic'
import { MailSheet } from './MailSheet'

export function MailPage() {
  const now = useNow()
  const accounts = useMailAccounts()
  const list = accounts.data ?? []
  const inbox = useInbox(list.length > 0)
  const [accountId, setAccountId] = useState<string | null>(null)
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [open, setOpen] = useState<MailItem | null>(null)

  const unread = unreadTotal(inbox.data?.accounts ?? [])
  const header = (
    <PageHeader
      title="Correo"
      eyebrow={list.length > 0 && inbox.data ? (unread === 1 ? '1 sin leer' : `${unread} sin leer`) : undefined}
      action={
        list.length > 0 ? (
          <button
            type="button"
            onClick={() => {
              void accounts.refetch()
              void inbox.refetch()
            }}
            disabled={inbox.isFetching}
            className="pb-1 text-sm font-semibold text-cyan disabled:opacity-50"
          >
            {inbox.isFetching ? 'Actualizando…' : 'Actualizar'}
          </button>
        ) : undefined
      }
    />
  )

  if (accounts.isPending) return (<>{header}<ListSkeleton /></>)
  if (accounts.isError) return (<>{header}<LoadError onRetry={() => void accounts.refetch()} /></>)
  if (list.length === 0) {
    return (
      <>
        {header}
        <section className="mx-5 rounded-3xl border border-cyan/30 bg-surface p-5">
          <p className="text-4xl" aria-hidden="true">
            📬
          </p>
          <h2 className="mt-3 font-display text-xl font-bold">Tu correo, dentro de MyLife</h2>
          <p className="mt-2 text-sm text-muted">
            Gmail y Hotmail juntos: los no leídos en «Base», una bandeja común y cualquier correo convertido en tarea con un
            toque. MyLife puede leer, marcar como leído y archivar; nunca envía ni borra correos.
          </p>
          <ol className="mt-4 space-y-2 text-sm">
            <li className="flex gap-3">
              <span className="font-bold text-cyan">1</span> Pulsa «Conectar» y después «Abrir»: se abre Safari.
            </li>
            <li className="flex gap-3">
              <span className="font-bold text-cyan">2</span> Entra en tu cuenta y acepta el permiso.
            </li>
            <li className="flex gap-3">
              <span className="font-bold text-cyan">3</span> Vuelve a MyLife: tus correos aparecerán aquí.
            </li>
          </ol>
          <div className="mt-5 space-y-2">
            <ConnectMailButton provider="google" />
            <ConnectMailButton provider="microsoft" />
          </div>
        </section>
      </>
    )
  }

  const status = new Map((inbox.data?.accounts ?? []).map((a) => [a.account_id, a]))
  const messages = filterInbox(inbox.data?.messages ?? [], { accountId, unreadOnly })
  const accountById = new Map(list.map((a) => [a.id, a]))
  const problems = list.filter((a) => a.status !== 'active' || status.get(a.id)?.error)

  return (
    <>
      {header}
      <div className="space-y-4 pb-4">
        <div className="flex flex-wrap gap-2 px-5" role="group" aria-label="Filtrar por cuenta">
          <FilterChip active={accountId === null} onClick={() => setAccountId(null)} label="Todas" count={unread} />
          {list.map((a) => (
            <FilterChip
              key={a.id}
              active={accountId === a.id}
              onClick={() => setAccountId(a.id)}
              label={providerLabel(a.provider)}
              title={a.email}
              count={status.get(a.id)?.unread ?? null}
            />
          ))}
          <button
            type="button"
            aria-pressed={unreadOnly}
            onClick={() => setUnreadOnly((v) => !v)}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-sm ${
              unreadOnly ? 'border-cyan bg-cyan/10 text-ink' : 'border-line bg-surface text-muted'
            }`}
          >
            Solo no leídos
          </button>
        </div>

        {problems.map((a) => (
          <section key={a.id} role="alert" className="mx-5 rounded-3xl border border-flame/40 bg-surface p-4">
            <p className="text-sm">
              <b className="font-semibold">{a.email}</b>:{' '}
              {mailErrorMessage(a.status !== 'active' ? 'account_expired' : (status.get(a.id)?.error ?? null))}
            </p>
            {(a.status !== 'active' || status.get(a.id)?.error === 'account_expired') && (
              <div className="mt-3">
                <ConnectMailButton provider={a.provider} label={`Reconectar ${providerLabel(a.provider)}`} />
              </div>
            )}
          </section>
        ))}

        <section className="mx-5 rounded-3xl border border-line bg-surface px-4 py-1">
          {inbox.isPending ? (
            <p className="py-4 text-sm text-muted">Cargando correos…</p>
          ) : inbox.isError && !inbox.data ? (
            <p className="py-4 text-sm text-danger">{inbox.error.message}</p>
          ) : messages.length === 0 ? (
            <p className="py-4 text-sm text-muted">{unreadOnly ? 'No tienes correos sin leer. 🎉' : 'La bandeja está vacía.'}</p>
          ) : (
            <ul className="divide-y divide-line">
              {messages.map((m) => (
                <li key={`${m.account_id}:${m.id}`}>
                  <MailRow item={m} now={now} account={list.length > 1 ? accountById.get(m.account_id) : undefined} onOpen={setOpen} />
                </li>
              ))}
            </ul>
          )}
        </section>
        <p className="mx-5 text-xs text-muted">Se muestran los 25 correos más recientes de cada bandeja de entrada.</p>

        <AccountsSection accounts={list} />
      </div>

      <MailSheet item={open} onClose={() => setOpen(null)} />
    </>
  )
}

function FilterChip(props: { active: boolean; onClick: () => void; label: string; title?: string; count: number | null }) {
  return (
    <button
      type="button"
      aria-pressed={props.active}
      onClick={props.onClick}
      title={props.title}
      className={`shrink-0 rounded-full border px-3 py-1.5 text-sm ${
        props.active ? 'border-lime bg-lime/10 text-ink' : 'border-line bg-surface text-muted'
      }`}
    >
      {props.label}
      {props.count ? <span className="ml-1.5 font-semibold tabular-nums">{props.count}</span> : null}
    </button>
  )
}

function MailRow({ item, now, account, onOpen }: { item: MailItem; now: Date; account?: MailAccount; onOpen: (m: MailItem) => void }) {
  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      aria-label={`${item.unread ? 'Sin leer. ' : ''}${senderLabel(item)}: ${item.subject}`}
      className="flex w-full gap-3 py-3 text-left active:opacity-70"
    >
      <span className="mt-1.5 w-2 shrink-0" aria-hidden="true">
        {item.unread && <span className="block h-2 w-2 rounded-full bg-cyan" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className={`min-w-0 flex-1 truncate ${item.unread ? 'font-semibold' : 'text-muted'}`}>
            {item.important && <span aria-label="importante">⭐ </span>}
            {senderLabel(item)}
          </span>
          <span className="shrink-0 text-xs text-muted tabular-nums">{mailTime(item.received_at, now)}</span>
        </span>
        <span className={`block truncate text-sm ${item.unread ? 'text-ink' : 'text-muted'}`}>{item.subject}</span>
        <span className="flex items-center gap-1.5 text-xs text-muted">
          {account && <span className="shrink-0 rounded bg-surface-2 px-1">{providerLabel(account.provider)}</span>}
          <span className="truncate">{item.snippet}</span>
        </span>
      </span>
    </button>
  )
}

function AccountsSection({ accounts }: { accounts: MailAccount[] }) {
  const disconnect = useDisconnectMail()
  const [confirming, setConfirming] = useState<string | null>(null)
  return (
    <section className="mx-5 rounded-3xl border border-line bg-surface p-4">
      <h2 className="mb-1 text-sm font-semibold tracking-wide text-muted uppercase">Cuentas</h2>
      <ul className="divide-y divide-line">
        {accounts.map((a) => (
          <li key={a.id} className="flex items-center gap-3 py-2.5">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{a.email}</span>
              <span className="text-xs text-muted">
                {providerLabel(a.provider)}
                {a.status !== 'active' && ' · hay que reconectarla'}
              </span>
            </span>
            {confirming === a.id ? (
              <button
                type="button"
                onClick={() => {
                  disconnect.mutate({ accountId: a.id })
                  setConfirming(null)
                }}
                className="shrink-0 rounded-xl bg-danger/15 px-3 py-1.5 text-sm font-semibold text-danger"
              >
                ¿Seguro? Desconectar
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirming(a.id)}
                className="shrink-0 rounded-xl px-3 py-1.5 text-sm font-semibold text-muted"
              >
                Desconectar
              </button>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <ConnectMailButton provider="google" label="Añadir Gmail" />
        <ConnectMailButton provider="microsoft" label="Añadir Hotmail" />
      </div>
    </section>
  )
}
