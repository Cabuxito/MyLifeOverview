import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DocumentRow } from './documentsLogic'
import { DocumentsPage } from './DocumentsPage'
import { DocumentsTodayCard } from './DocumentsTodayCard'

const api = vi.hoisted(() => ({
  docs: [] as unknown[],
  save: vi.fn(),
  remove: vi.fn(),
}))
vi.mock('./api', () => ({
  useDocuments: () => ({ data: api.docs, isPending: false, isError: false, refetch: vi.fn() }),
  useDocumentUrl: (path: string | null) => ({ data: path ? `https://files.test/${path}?token=t` : undefined, isError: false }),
  useSaveDocument: () => ({ mutate: api.save, isPending: false }),
  useDeleteDocument: () => ({ mutate: api.remove }),
}))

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

const doc = (over: Partial<DocumentRow>): DocumentRow => ({
  id: 'pass',
  user_id: 'u',
  name: 'Pasaporte',
  kind: 'id',
  expires_on: '2027-06-01',
  remind_days_before: 30,
  notes: null,
  file_path: null,
  file_name: null,
  file_type: null,
  file_size: null,
  reminder_id: null,
  created_at: '2026-11-01T10:00:00Z',
  ...over,
})

const renderAt = (ui: ReactElement, path = '/documentos') => render(<MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>)

describe('DocumentsPage', () => {
  beforeEach(() => {
    api.docs = []
    api.save.mockReset()
    api.remove.mockReset()
  })

  it('saves a passport with its expiry, reminder and a PDF', async () => {
    renderAt(<DocumentsPage />)
    await userEvent.click(screen.getByRole('button', { name: 'Añadir el primero' }))
    const dialog = screen.getByRole('dialog')
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Nombre' }), 'Pasaporte')
    // date inputs are filled by value in jsdom
    const date = within(dialog).getByLabelText('Caduca el (opcional)')
    await userEvent.type(date, '2027-06-01')
    await userEvent.click(within(dialog).getByRole('button', { name: '2 meses antes' }))
    const pdf = new File(['%PDF-1.4'], 'pasaporte.pdf', { type: 'application/pdf' })
    await userEvent.upload(within(dialog).getByLabelText('Archivo del documento'), pdf)
    expect(within(dialog).getByText(/pasaporte\.pdf/)).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar documento' }))
    expect(api.save).toHaveBeenCalledWith(
      expect.objectContaining({
        isNew: true,
        fields: { name: 'Pasaporte', kind: 'id', expires_on: '2027-06-01', remind_days_before: 60, notes: null },
        file: pdf,
        removeFile: false,
        currentPath: null,
      }),
      expect.anything(),
    )
  })

  it('refuses files that are not PDFs or photos', async () => {
    renderAt(<DocumentsPage />, '/documentos?d=nuevo')
    const dialog = screen.getByRole('dialog')
    const zip = new File(['x'], 'cosas.zip', { type: 'application/zip' })
    await userEvent.upload(within(dialog).getByLabelText('Archivo del documento'), zip, { applyAccept: false })
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Solo PDF o fotos')
  })

  it('puts expired and expiring documents first and opens the file', async () => {
    api.docs = [
      doc({}),
      doc({ id: 'dni', name: 'DNI', expires_on: '2026-11-20', file_path: 'u/dni/dni.pdf', file_name: 'dni.pdf', file_type: 'application/pdf', file_size: 120000 }),
      doc({ id: 'seguro', name: 'Seguro coche', kind: 'insurance', expires_on: '2026-10-30' }),
    ]
    renderAt(<DocumentsPage />)
    const attention = screen.getByRole('region', { name: 'Necesitan atención' })
    const rows = within(attention).getAllByRole('button')
    expect(rows.map((r) => r.textContent)).toEqual([expect.stringContaining('Seguro coche'), expect.stringContaining('DNI')])
    expect(within(attention).getByText('Caducó hace 6 días (30/10/2026)')).toHaveClass('text-danger')

    await userEvent.click(within(attention).getByRole('button', { name: /DNI/ }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('Caduca en 15 días (20/11/2026)')).toBeInTheDocument()
    // no reminder row: the 30-day lead time had already passed when it was saved
    expect(within(dialog).getByText(/El aviso de 1 mes antes ya había pasado/)).toBeInTheDocument()
    expect(within(dialog).getByRole('link', { name: 'Abrir' })).toHaveAttribute('href', 'https://files.test/u/dni/dni.pdf?token=t')
  })

  it('deletes a document and its file after a second tap', async () => {
    api.docs = [doc({ file_path: 'u/pass/p.pdf', file_name: 'p.pdf' })]
    renderAt(<DocumentsPage />, '/documentos?d=pass')
    const dialog = screen.getByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Borrar' }))
    expect(api.remove).not.toHaveBeenCalled()
    await userEvent.click(within(dialog).getByRole('button', { name: '¿Seguro? Pulsa otra vez' }))
    expect(api.remove).toHaveBeenCalledWith({ id: 'pass', file_path: 'u/pass/p.pdf' })
  })
})

describe('DocumentsTodayCard', () => {
  it('is hidden while everything is up to date', () => {
    api.docs = [doc({})]
    renderAt(<DocumentsTodayCard />, '/')
    expect(screen.queryByRole('region', { name: 'Documentos por renovar' })).not.toBeInTheDocument()
  })

  it('lists what needs renewing', () => {
    api.docs = [doc({ expires_on: '2026-11-20' }), doc({ id: 'x', name: 'Seguro', expires_on: '2026-10-01' })]
    renderAt(<DocumentsTodayCard />, '/')
    const card = screen.getByRole('region', { name: 'Documentos por renovar' })
    expect(within(card).getByText('Caducado')).toBeInTheDocument()
    expect(within(card).getByText('15 días')).toBeInTheDocument()
  })
})
