import { describe, expect, it } from 'vitest'
import {
  filterInbox,
  importantUnread,
  mailTime,
  senderLabel,
  taskFromMail,
  unreadTotal,
  withoutMessage,
  withReadState,
  type Inbox,
  type MailItem,
} from './mailLogic'

const mail = (over: Partial<MailItem>): MailItem => ({
  id: 'm1',
  account_id: 'gmail',
  provider: 'google',
  from_name: 'Norlys',
  from_email: 'kundeservice@norlys.dk',
  subject: 'Din regning',
  snippet: 'Beløb 323,60 kr',
  received_at: '2026-11-03T09:30:00.000Z',
  unread: true,
  important: false,
  web_url: 'https://mail.google.com/mail/?authuser=b%40gmail.com#all/t1',
  ...over,
})

const inbox = (): Inbox => ({
  accounts: [
    { account_id: 'gmail', unread: 12, error: null },
    { account_id: 'hotmail', unread: 3, error: null },
    { account_id: 'broken', unread: null, error: 'account_expired' },
  ],
  messages: [
    mail({ id: 'a' }),
    mail({ id: 'b', unread: false }),
    mail({ id: 'c', account_id: 'hotmail', provider: 'microsoft' }),
  ],
  fetched_at: '2026-11-03T10:00:00.000Z',
})

describe('mailTime', () => {
  const now = new Date(2026, 10, 3, 18, 0)
  it('shows the hour today, "Ayer", a short date this year and the year before that', () => {
    expect(mailTime(new Date(2026, 10, 3, 9, 5).toISOString(), now)).toBe('09:05')
    expect(mailTime(new Date(2026, 10, 2, 23, 59).toISOString(), now)).toBe('Ayer')
    expect(mailTime(new Date(2026, 9, 28, 12).toISOString(), now)).toBe('28 oct')
    expect(mailTime(new Date(2025, 11, 24, 12).toISOString(), now)).toBe('24 dic 2025')
  })
})

describe('inbox helpers', () => {
  it('filters by account and unread', () => {
    const all = inbox().messages
    expect(filterInbox(all, { accountId: null, unreadOnly: false }).map((m) => m.id)).toEqual(['a', 'b', 'c'])
    expect(filterInbox(all, { accountId: 'gmail', unreadOnly: true }).map((m) => m.id)).toEqual(['a'])
  })

  it('sums unread over the accounts that could be read', () => {
    expect(unreadTotal(inbox().accounts)).toBe(15)
  })

  it('picks the newest important unread messages', () => {
    const list = [
      mail({ id: 'old', important: true, received_at: '2026-11-01T08:00:00.000Z' }),
      mail({ id: 'read', important: true, unread: false, received_at: '2026-11-03T08:00:00.000Z' }),
      mail({ id: 'new', important: true, received_at: '2026-11-03T07:00:00.000Z' }),
      mail({ id: 'plain', received_at: '2026-11-03T09:00:00.000Z' }),
    ]
    expect(importantUnread(list, 2).map((m) => m.id)).toEqual(['new', 'old'])
  })

  it('names the sender by name, else address', () => {
    expect(senderLabel(mail({}))).toBe('Norlys')
    expect(senderLabel(mail({ from_name: null }))).toBe('kundeservice@norlys.dk')
    expect(senderLabel(mail({ from_name: null, from_email: null }))).toBe('Remitente desconocido')
  })
})

describe('optimistic updates', () => {
  it('marking read flips the flag and lowers that account\'s count, once', () => {
    const next = withReadState(inbox(), 'gmail', 'a', true)
    expect(next.messages.find((m) => m.id === 'a')?.unread).toBe(false)
    expect(next.accounts[0].unread).toBe(11)
    expect(withReadState(next, 'gmail', 'a', true)).toBe(next) // already read: nothing changes
    expect(withReadState(next, 'gmail', 'a', false).accounts[0].unread).toBe(12)
  })

  it('archiving removes the message and counts it as read', () => {
    const next = withoutMessage(inbox(), 'hotmail', 'c')
    expect(next.messages.map((m) => m.id)).toEqual(['a', 'b'])
    expect(next.accounts[1].unread).toBe(2)
    expect(withoutMessage(inbox(), 'gmail', 'b').accounts[0].unread).toBe(12) // a read one does not change the count
  })
})

describe('taskFromMail', () => {
  it('uses the subject as title and links back to the message', () => {
    expect(taskFromMail(mail({}))).toEqual({
      title: 'Din regning',
      notes: 'Correo de Norlys <kundeservice@norlys.dk> (Gmail)\nhttps://mail.google.com/mail/?authuser=b%40gmail.com#all/t1',
    })
  })

  it('names the sender when there is no subject and keeps within the task limits', () => {
    expect(taskFromMail(mail({ subject: '(sin asunto)', from_name: null })).title).toBe('Responder a kundeservice@norlys.dk')
    const long = taskFromMail(mail({ subject: 'x'.repeat(300), web_url: `https://o/${'y'.repeat(3000)}` }))
    expect(long.title).toHaveLength(200)
    expect(long.notes.length).toBeLessThanOrEqual(2000)
  })
})
