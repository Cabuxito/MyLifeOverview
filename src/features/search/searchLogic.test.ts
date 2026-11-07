import { describe, expect, it } from 'vitest'
import { EXERCISE_GUIDE } from '../gym/exerciseGuide'
import { bestMatch, buildIndex, fold, search, type SearchSources } from './searchLogic'

const sources: SearchSources = {
  tasks: [
    { id: 't1', title: 'Llamar al banco', notes: 'por la hipoteca', due_date: '2026-11-07', done_at: null, created_at: '2026-11-01T10:00:00Z' },
    { id: 't2', title: 'Renovar pasaporte', notes: null, due_date: null, done_at: '2026-10-01T10:00:00Z', created_at: '2026-09-01T10:00:00Z' },
  ],
  habits: [
    { id: 'h1', name: 'Leer 20 min', icon: '📚', archived_at: null },
    { id: 'h2', name: 'Leer antiguo', icon: '📕', archived_at: '2026-01-01T00:00:00Z' },
  ],
  people: [
    {
      id: 'p1', user_id: 'u', name: 'Mamá', icon: '👵', circle: 'family', birth_month: 11, birth_day: 6, birth_year: 1965,
      contact_every_days: 14, notes: 'Le gusta el café de Colombia', created_at: '2026-11-01T00:00:00Z',
    },
  ],
  documents: [
    {
      id: 'd1', user_id: 'u', name: 'Pasaporte', kind: 'id', expires_on: '2027-03-01', remind_days_before: 30, notes: null,
      file_path: null, file_name: null, file_type: null, file_size: null, reminder_id: null, created_at: '',
    },
  ],
  transactions: [
    { id: 'x1', account_id: 'a', booking_date: '2026-10-03', amount: -79.5, currency: 'DKK', description: 'Dankort-nota NETTO 4521', counterparty: null, status: 'booked', category_id: null, category_source: 'auto' },
    { id: 'x2', account_id: 'a', booking_date: '2026-11-02', amount: -120, currency: 'DKK', description: 'Dankort-nota NETTO 4521', counterparty: null, status: 'booked', category_id: null, category_source: 'auto' },
  ],
  healthNotes: [{ id: 'n1', date: '2026-11-03', note: 'Dormí fatal, mucho café' }],
  guide: EXERCISE_GUIDE,
}

describe('fold', () => {
  it('ignores case and accents', () => {
    expect(fold('  Mañana  PASÓ ')).toBe('manana paso')
  })
})

describe('search', () => {
  const index = buildIndex(sources)

  it('finds across everything, accents and case ignored', () => {
    const groups = search(index, 'cafe')
    expect(groups.map((g) => g.kind)).toEqual(['person', 'note'])
    expect(groups[0].items[0]).toMatchObject({ title: 'Mamá', to: '/personas?p=p1' })
  })

  it('needs every word and ranks title matches first', () => {
    expect(search(index, 'banco hipoteca')[0].items.map((i) => i.id)).toEqual(['t1'])
    // the Documentos screen lists "pasaporte" among its keywords, so it is offered too
    expect(search(index, 'pasaporte').map((g) => g.kind)).toEqual(['page', 'task', 'document'])
    expect(search(index, 'pasaporte')[0].items[0].title).toBe('Documentos')
  })

  it('jumps to screens', () => {
    const [pages] = search(index, 'presu')
    expect(pages).toMatchObject({ kind: 'page', items: [{ title: 'Presupuesto', to: '/dinero/presupuesto' }] })
    expect(search(index, 'gmail')[0].items[0].to).toBe('/correo')
  })

  it('links transactions to their month with the merchant as filter, newest first', () => {
    const tx = search(index, 'netto').find((g) => g.kind === 'transaction')!
    expect(tx.items.map((i) => i.id)).toEqual(['x2', 'x1'])
    expect(tx.items[0].to).toBe('/dinero/movimientos?q=Dankort-nota%20NETTO%204521&mes=2026-11')
    expect(tx.items[0].subtitle).toBe('−120,00 kr · 2 nov 2026')
  })

  it('skips archived habits and finds guide exercises', () => {
    expect(search(index, 'leer')[0].items.map((i) => i.id)).toEqual(['h1'])
    const guide = search(index, 'sentadilla').find((g) => g.kind === 'exercise')!
    expect(guide.items[0].to).toBe('/gym/guia?grupo=piernas')
  })

  it('opens the best title match with Enter, items before screens', () => {
    // the document "Pasaporte" starts with the query, the task "Renovar pasaporte" only contains it
    expect(bestMatch(search(index, 'pasaporte'), 'pasaporte')?.to).toBe('/documentos?d=d1')
    expect(bestMatch(search(index, 'presu'), 'presu')?.to).toBe('/dinero/presupuesto')
    expect(bestMatch(search(index, 'mama'), 'mama')?.to).toBe('/personas?p=p1')
    expect(bestMatch([], 'x')).toBeNull()
  })

  it('caps each group and counts the rest', () => {
    const many = buildIndex({ habits: Array.from({ length: 8 }, (_, i) => ({ id: `h${i}`, name: `Correr ${i}`, icon: '🏃', archived_at: null })) })
    const [habits] = search(many, 'correr', 5)
    expect(habits.items).toHaveLength(5)
    expect(habits.more).toBe(3)
    expect(search(many, '   ')).toEqual([])
  })
})
