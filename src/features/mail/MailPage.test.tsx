import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Inbox, MailAccount, MailItem } from './mailLogic'
import { MailPage } from './MailPage'

const api = vi.hoisted(() => ({
  accounts: [] as MailAccount[],
  inbox: undefined as Inbox | undefined,
  markRead: vi.fn(),
  archive: vi.fn(),
  disconnect: vi.fn(),
  addTask: vi.fn(),
}))
vi.mock('./api', () => ({
  useMailAccounts: () => ({ data: api.accounts, isPending: false, isError: false, refetch: vi.fn() }),
  useInbox: () => ({ data: api.inbox, isPending: !api.inbox, isError: false, isFetching: false, refetch: vi.fn() }),
  useMailMessage: (item: MailItem | null) => ({
    data: item ? { ...item, text: `Cuerpo de ${item.subject}` } : undefined,
    isPending: false,
    isError: false,
  }),
  useMarkRead: () => ({ mutate: api.markRead }),
  useArchiveMail: () => ({ mutate: api.archive }),
  useDisconnectMail: () => ({ mutate: api.disconnect }),
}))
vi.mock('../tasks/api', () => ({ useAddTask: () => ({ mutate: api.addTask }) }))
vi.mock('./mailApi', () => ({
  startMailConnection: () => Promise.resolve('https://accounts.google.com/o/oauth2/v2/auth?x=1'),
  mailErrorMessage: (code: string) => `error:${code}`,
  MailError: class MailError extends Error {},
}))

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 3, 18))
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open')
  }
})
afterAll(() => vi.useRealTimers())

const gmail: MailAccount = { id: 'g', provider: 'google', email: 'brian@gmail.example', status: 'active', last_error: null, connected_at: '' }
const hotmail: MailAccount = { id: 'h', provider: 'microsoft', email: 'brian@hotmail.example', status: 'active', last_error: null, connected_at: '' }
const mail = (over: Partial<MailItem>): MailItem => ({
  id: 'm1',
  account_id: 'g',
  provider: 'google',
  from_name: 'Norlys',
  from_email: 'kundeservice@norlys.dk',
  subject: 'Din regning',
  snippet: 'Beløb 323,60 kr',
  received_at: new Date(2026, 10, 3, 9, 30).toISOString(),
  unread: true,
  important: true,
  web_url: 'https://mail.google.com/mail/#all/t1',
  ...over,
})

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <MailPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )

describe('MailPage', () => {
  beforeEach(() => {
    for (const fn of [api.markRead, api.archive, api.disconnect, api.addTask]) fn.mockReset()
  })

  it('offers Gmail and Hotmail when nothing is connected, opening the provider in a new window', async () => {
    api.accounts = []
    api.inbox = undefined
    renderPage()
    expect(screen.getByRole('heading', { name: 'Tu correo, dentro de MyLife' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Conectar Gmail/ }))
    const link = await screen.findByRole('link', { name: /Abrir Google/ })
    expect(link).toHaveAttribute('target', '_blank')
    expect(screen.getByRole('button', { name: /Conectar Hotmail/ })).toBeInTheDocument()
  })

  it('lists both inboxes together and filters by account and unread', async () => {
    api.accounts = [gmail, hotmail]
    api.inbox = {
      accounts: [
        { account_id: 'g', unread: 12, error: null },
        { account_id: 'h', unread: 3, error: null },
      ],
      messages: [
        mail({}),
        mail({ id: 'm2', account_id: 'h', provider: 'microsoft', from_name: 'Mikkel', subject: '¿Fútbol el sábado?', unread: false, important: false }),
      ],
      fetched_at: '',
    }
    renderPage()
    expect(screen.getByText('15 sin leer')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Sin leer\. Norlys: Din regning/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Mikkel: ¿Fútbol el sábado\?/ })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Solo no leídos' }))
    expect(screen.queryByRole('button', { name: /Mikkel/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Solo no leídos' }))
    await userEvent.click(within(screen.getByRole('group', { name: 'Filtrar por cuenta' })).getByRole('button', { name: /^Hotmail/ }))
    expect(screen.queryByRole('button', { name: /Norlys/ })).not.toBeInTheDocument()
  })

  it('opens a message: marks it read, archives it and turns it into a task', async () => {
    api.accounts = [gmail]
    api.inbox = { accounts: [{ account_id: 'g', unread: 1, error: null }], messages: [mail({})], fetched_at: '' }
    renderPage()
    await userEvent.click(screen.getByRole('button', { name: /Norlys: Din regning/ }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('Cuerpo de Din regning')).toBeInTheDocument()
    expect(api.markRead).toHaveBeenCalledWith({ accountId: 'g', messageId: 'm1', read: true })

    await userEvent.click(within(dialog).getByRole('button', { name: /Crear tarea/ }))
    expect(api.addTask).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Din regning', notes: expect.stringContaining('https://mail.google.com/mail/#all/t1'), priority: 2 }),
    )
    expect(within(dialog).getByRole('button', { name: /Tarea creada/ })).toBeDisabled()

    await userEvent.click(within(dialog).getByRole('button', { name: /Archivar/ }))
    expect(api.archive).toHaveBeenCalledWith({ accountId: 'g', messageId: 'm1' })
  })

  it('links to the provider only with a real web address', async () => {
    api.accounts = [gmail]
    api.inbox = {
      accounts: [{ account_id: 'g', unread: 0, error: null }],
      messages: [mail({ unread: false }), mail({ id: 'm2', subject: 'Raro', unread: false, web_url: 'javascript:alert(1)' })],
      fetched_at: '',
    }
    renderPage()
    await userEvent.click(screen.getByRole('button', { name: /Norlys: Din regning/ }))
    expect(within(screen.getByRole('dialog')).getByRole('link', { name: /Abrir en Gmail/ })).toHaveAttribute(
      'href',
      'https://mail.google.com/mail/#all/t1',
    )
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Marcar no leído/ }))

    await userEvent.click(screen.getByRole('button', { name: /Norlys: Raro/ }))
    expect(within(screen.getByRole('dialog')).queryByRole('link', { name: /Abrir en Gmail/ })).not.toBeInTheDocument()
  })

  it('asks to reconnect an expired account and confirms before disconnecting', async () => {
    api.accounts = [gmail, { ...hotmail, status: 'expired' }]
    api.inbox = {
      accounts: [
        { account_id: 'g', unread: 0, error: null },
        { account_id: 'h', unread: null, error: 'account_expired' },
      ],
      messages: [],
      fetched_at: '',
    }
    renderPage()
    expect(screen.getByRole('alert')).toHaveTextContent('brian@hotmail.example')
    expect(screen.getByRole('button', { name: /Reconectar Hotmail/ })).toBeInTheDocument()

    const accounts = screen.getByRole('heading', { name: 'Cuentas' }).parentElement!
    await userEvent.click(within(accounts).getAllByRole('button', { name: 'Desconectar' })[0])
    expect(api.disconnect).not.toHaveBeenCalled()
    await userEvent.click(within(accounts).getByRole('button', { name: /¿Seguro\?/ }))
    expect(api.disconnect).toHaveBeenCalledWith({ accountId: 'g' })
  })
})
