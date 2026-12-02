import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { useEffect, useState } from 'react'
import { BottomSheet } from '../../components/BottomSheet'
import { safeExternalUrl } from '../../lib/safeUrl'
import { useAddTask } from '../tasks/api'
import { useArchiveMail, useMailMessage, useMarkRead } from './api'
import { providerLabel, senderLabel, taskFromMail, type MailItem } from './mailLogic'

interface MailSheetProps {
  item: MailItem | null
  onClose: () => void
}

export function MailSheet({ item, onClose }: MailSheetProps) {
  return (
    <BottomSheet open={item !== null} title="Correo" onClose={onClose}>
      {item && <MailView key={`${item.account_id}:${item.id}`} item={item} onDone={onClose} />}
    </BottomSheet>
  )
}

function MailView({ item, onDone }: { item: MailItem; onDone: () => void }) {
  const message = useMailMessage(item)
  const markRead = useMarkRead()
  const archive = useArchiveMail()
  const addTask = useAddTask()
  const [taskCreated, setTaskCreated] = useState(false)
  // the link comes from the provider: open it only if it is a real web address
  const webUrl = safeExternalUrl(item.web_url)

  // opening a message reads it, as in the provider's own app
  const { mutate: markAsRead } = markRead
  useEffect(() => {
    if (item.unread) markAsRead({ accountId: item.account_id, messageId: item.id, read: true })
  }, [item, markAsRead])

  const createTask = () => {
    const { title, notes } = taskFromMail(item)
    addTask.mutate({ id: crypto.randomUUID(), title, notes, priority: 2, due_date: null })
    setTaskCreated(true)
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="font-display text-lg leading-snug font-bold">{item.subject}</p>
        <p className="mt-1 text-sm">
          <b className="font-semibold">{senderLabel(item)}</b>
          {item.from_name && item.from_email && <span className="text-muted"> · {item.from_email}</span>}
        </p>
        <p className="text-xs text-muted">
          {format(new Date(item.received_at), "EEEE d 'de' MMMM, HH:mm", { locale: es })} · {providerLabel(item.provider)}
        </p>
      </div>

      <div className="max-h-[45dvh] overflow-y-auto rounded-2xl bg-surface-2 p-3 text-sm leading-relaxed whitespace-pre-wrap break-words">
        {message.isPending ? (
          <p className="text-muted">Cargando…</p>
        ) : message.isError ? (
          <p className="text-danger">{message.error.message}</p>
        ) : (
          message.data.text || <span className="text-muted">{item.snippet || 'Este correo no tiene texto.'}</span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            archive.mutate({ accountId: item.account_id, messageId: item.id })
            onDone()
          }}
          className="rounded-2xl border border-line py-3 text-sm font-semibold"
        >
          🗂️ Archivar
        </button>
        <button
          type="button"
          onClick={createTask}
          disabled={taskCreated}
          className="rounded-2xl border border-line py-3 text-sm font-semibold disabled:text-lime"
        >
          {taskCreated ? '✓ Tarea creada' : '✅ Crear tarea'}
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            markRead.mutate({ accountId: item.account_id, messageId: item.id, read: false })
            onDone()
          }}
          className="rounded-2xl py-2.5 text-sm font-semibold text-muted"
        >
          Marcar no leído
        </button>
        {webUrl && (
          <a
            href={webUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-2xl py-2.5 text-center text-sm font-semibold text-cyan"
          >
            Abrir en {item.provider === 'google' ? 'Gmail' : 'Outlook'} ↗
          </a>
        )}
      </div>
    </div>
  )
}
