import { differenceInCalendarDays, format } from 'date-fns'
import { es } from 'date-fns/locale'

export type MailProvider = 'google' | 'microsoft'

/** One message as the `mail` Edge Function returns it (mirrors MailItem in supabase/functions/mail/lib.ts). */
export interface MailItem {
  id: string
  account_id: string
  provider: MailProvider
  from_name: string | null
  from_email: string | null
  subject: string
  snippet: string
  received_at: string
  unread: boolean
  important: boolean
  web_url: string
}

export interface MailMessage extends MailItem {
  text: string
}

export interface MailAccount {
  id: string
  provider: MailProvider
  email: string
  status: string
  last_error: string | null
  connected_at: string
}

export interface AccountInbox {
  account_id: string
  /** unread in the inbox (not only the loaded page); null when it could not be read */
  unread: number | null
  error: string | null
}

export interface Inbox {
  accounts: AccountInbox[]
  messages: MailItem[]
  fetched_at: string
}

export const providerLabel = (p: MailProvider) => (p === 'google' ? 'Gmail' : 'Hotmail')

export const senderLabel = (m: Pick<MailItem, 'from_name' | 'from_email'>) => m.from_name || m.from_email || 'Remitente desconocido'

/** "14:05" today, "Ayer", "3 nov" this year, "3 nov 2025" before. */
export function mailTime(iso: string, now: Date): string {
  const date = new Date(iso)
  const days = differenceInCalendarDays(now, date)
  if (days <= 0) return format(date, 'HH:mm')
  if (days === 1) return 'Ayer'
  return format(date, date.getFullYear() === now.getFullYear() ? 'd MMM' : 'd MMM yyyy', { locale: es })
}

export interface InboxFilter {
  accountId: string | null
  unreadOnly: boolean
}

export const filterInbox = (messages: MailItem[], f: InboxFilter) =>
  messages.filter((m) => (!f.accountId || m.account_id === f.accountId) && (!f.unreadOnly || m.unread))

/** Unread across accounts that could be read. */
export const unreadTotal = (accounts: AccountInbox[]) => accounts.reduce((sum, a) => sum + (a.unread ?? 0), 0)

/** The newest unread messages the provider marks as important (Gmail "Importante", Outlook "Prioritarios"). */
export const importantUnread = (messages: MailItem[], limit = 3) =>
  messages
    .filter((m) => m.unread && m.important)
    .sort((a, b) => b.received_at.localeCompare(a.received_at))
    .slice(0, limit)

/** A task for "Crear tarea": the subject as title, sender and a link back to the message as notes. */
export function taskFromMail(m: MailItem): { title: string; notes: string } {
  const sender = m.from_name && m.from_email ? `${m.from_name} <${m.from_email}>` : senderLabel(m)
  const title = m.subject === '(sin asunto)' ? `Responder a ${senderLabel(m)}` : m.subject
  return {
    title: title.slice(0, 200),
    notes: `Correo de ${sender} (${providerLabel(m.provider)})\n${m.web_url}`.slice(0, 2000),
  }
}

/** Inbox after marking one message read/unread: the flag and the account's unread count move together. */
export function withReadState(inbox: Inbox, accountId: string, id: string, read: boolean): Inbox {
  const target = inbox.messages.find((m) => m.account_id === accountId && m.id === id)
  if (!target || target.unread === !read) return inbox
  const delta = read ? -1 : 1
  return {
    ...inbox,
    messages: inbox.messages.map((m) => (m === target ? { ...m, unread: !read } : m)),
    accounts: inbox.accounts.map((a) =>
      a.account_id === accountId && a.unread !== null ? { ...a, unread: Math.max(0, a.unread + delta) } : a,
    ),
  }
}

/** Inbox after archiving one message. */
export function withoutMessage(inbox: Inbox, accountId: string, id: string): Inbox {
  const target = inbox.messages.find((m) => m.account_id === accountId && m.id === id)
  if (!target) return inbox
  const marked = target.unread ? withReadState(inbox, accountId, id, true) : inbox
  return { ...marked, messages: marked.messages.filter((m) => !(m.account_id === accountId && m.id === id)) }
}
