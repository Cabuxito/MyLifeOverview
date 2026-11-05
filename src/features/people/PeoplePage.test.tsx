import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { PeoplePage } from './PeoplePage'
import { PeopleTodayCard } from './PeopleTodayCard'
import type { Contact, Person } from './peopleLogic'

const api = vi.hoisted(() => ({
  people: [] as unknown[],
  contacts: [] as unknown[],
  save: vi.fn(),
  remove: vi.fn(),
  log: vi.fn(),
  removeContact: vi.fn(),
}))
vi.mock('./api', async () => {
  const { peopleView } = await import('./peopleLogic')
  return {
    usePeopleView: () => ({
      views: peopleView(api.people as Person[], api.contacts as Contact[], '2026-11-05'),
      contacts: api.contacts,
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    }),
    useSavePerson: () => ({ mutate: api.save }),
    useDeletePerson: () => ({ mutate: api.remove }),
    useLogContact: () => ({ mutate: api.log }),
    useDeleteContact: () => ({ mutate: api.removeContact }),
  }
})

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 5, 12))
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open')
  }
})
afterAll(() => vi.useRealTimers())

const person = (over: Partial<Person>): Person => ({
  id: 'ana',
  user_id: 'u',
  name: 'Ana',
  icon: '👩',
  circle: 'family',
  birth_month: 11,
  birth_day: 6,
  birth_year: 1996,
  contact_every_days: null,
  notes: null,
  created_at: '2026-09-01T10:00:00Z',
  ...over,
})

const renderAt = (ui: React.ReactElement, path = '/personas') => render(<MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>)

describe('PeoplePage', () => {
  beforeEach(() => {
    api.people = []
    api.contacts = []
    for (const fn of [api.save, api.remove, api.log, api.removeContact]) fn.mockReset()
  })

  it('adds a person with a birthday and a cadence', async () => {
    renderAt(<PeoplePage />)
    await userEvent.click(screen.getByRole('button', { name: 'Añadir a alguien' }))
    const dialog = screen.getByRole('dialog')
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Nombre' }), 'Pablo')
    await userEvent.selectOptions(within(dialog).getByRole('combobox', { name: 'Día del cumpleaños' }), '14')
    await userEvent.selectOptions(within(dialog).getByRole('combobox', { name: 'Mes del cumpleaños' }), 'marzo')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cada 2 meses' }))
    await userEvent.type(within(dialog).getByRole('textbox', { name: /Notas/ }), 'Le gusta el café')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Añadir' }))
    expect(api.save).toHaveBeenCalledWith(
      expect.objectContaining({
        isNew: true,
        fields: {
          name: 'Pablo',
          icon: '🙂',
          circle: 'friends',
          birth_month: 3,
          birth_day: 14,
          birth_year: null,
          contact_every_days: 60,
          notes: 'Le gusta el café',
        },
      }),
      expect.anything(),
    )
  })

  it('refuses half a birthday', async () => {
    renderAt(<PeoplePage />, '/personas?p=nueva')
    const dialog = screen.getByRole('dialog')
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Nombre' }), 'Pablo')
    await userEvent.selectOptions(within(dialog).getByRole('combobox', { name: 'Mes del cumpleaños' }), 'marzo')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Añadir' }))
    expect(within(dialog).getByRole('alert')).toHaveTextContent('elige el día y el mes')
    expect(api.save).not.toHaveBeenCalled()
  })

  it('shows upcoming birthdays and who is overdue, and logs a call', async () => {
    api.people = [person({}), person({ id: 'luis', name: 'Luis', icon: '👨', circle: 'friends', birth_month: null, birth_day: null, birth_year: null, contact_every_days: 14 })]
    api.contacts = [{ id: 'c1', user_id: 'u', person_id: 'luis', date: '2026-10-01', kind: 'call', note: 'su mudanza', created_at: '' }]
    renderAt(<PeoplePage />)
    const birthdays = screen.getByRole('region', { name: '🎂 Próximos cumpleaños' })
    expect(within(birthdays).getByText('🎂 mañana · cumple 30')).toBeInTheDocument()
    const overdue = screen.getByRole('region', { name: '💬 Toca hablar' })
    expect(within(overdue).getByText('Último contacto hace 5 semanas')).toBeInTheDocument()

    await userEvent.click(within(overdue).getByRole('button', { name: /Luis/ }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('su mudanza')).toBeInTheDocument()
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Nota del contacto' }), 'quedamos el sábado')
    await userEvent.click(within(dialog).getByRole('button', { name: /Llamada/ }))
    expect(api.log).toHaveBeenCalledWith({ person_id: 'luis', kind: 'call', date: '2026-11-05', note: 'quedamos el sábado' }, expect.anything())
  })

  it('opens the person from a notification link', () => {
    api.people = [person({ notes: 'Regalo: un libro' })]
    renderAt(<PeoplePage />, '/personas?p=ana')
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('Regalo: un libro')).toBeInTheDocument()
    expect(within(dialog).getByText('🎂 mañana · cumple 30')).toHaveClass('text-flame')
  })
})

describe('PeopleTodayCard', () => {
  beforeEach(() => {
    api.people = []
    api.contacts = []
    api.log.mockReset()
  })

  it('is hidden with nothing to show', () => {
    api.people = [person({ birth_month: 3, birth_day: 1 })]
    renderAt(<PeopleTodayCard />, '/')
    expect(screen.queryByRole('region', { name: 'Personas' })).not.toBeInTheDocument()
  })

  it('shows this week\'s birthdays and logs a quick contact', async () => {
    api.people = [person({}), person({ id: 'luis', name: 'Luis', birth_month: null, birth_day: null, birth_year: null, contact_every_days: 30 })]
    renderAt(<PeopleTodayCard />, '/')
    const card = screen.getByRole('region', { name: 'Personas' })
    expect(within(card).getByText('🎂 mañana · cumple 30')).toBeInTheDocument()
    await userEvent.click(within(card).getByRole('button', { name: 'Hablamos hoy' }))
    expect(api.log).toHaveBeenCalledWith({ person_id: 'luis', kind: 'other', date: '2026-11-05', note: null })
  })
})
