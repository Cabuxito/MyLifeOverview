import { describe, expect, it } from 'vitest'
import { expiry, fileProblem, formatSize, sortDocuments, storagePath } from './documentsLogic'

describe('expiry', () => {
  const today = '2026-11-05'
  it('spells out the state', () => {
    expect(expiry({ expires_on: null, remind_days_before: 30 }, today)).toEqual({ state: 'none', daysLeft: null, text: 'Sin caducidad' })
    expect(expiry({ expires_on: '2027-03-12', remind_days_before: 30 }, today)).toEqual({
      state: 'ok',
      daysLeft: 127,
      text: 'Válido hasta 12/03/2027',
    })
    expect(expiry({ expires_on: '2026-11-25', remind_days_before: 30 }, today)).toMatchObject({ state: 'soon', text: 'Caduca en 20 días (25/11/2026)' })
    expect(expiry({ expires_on: '2026-11-05', remind_days_before: 7 }, today).text).toBe('Caduca hoy')
    expect(expiry({ expires_on: '2026-11-02', remind_days_before: 7 }, today)).toMatchObject({ state: 'expired', text: 'Caducó hace 3 días (02/11/2026)' })
  })

  it('uses the reminder lead time as "soon", or 30 days without one', () => {
    expect(expiry({ expires_on: '2027-01-20', remind_days_before: 90 }, today).state).toBe('soon')
    expect(expiry({ expires_on: '2026-11-25', remind_days_before: 7 }, today).state).toBe('ok')
    expect(expiry({ expires_on: '2026-11-25', remind_days_before: null }, today).state).toBe('soon')
  })

  it('sorts expired, soon, by date, then undated', () => {
    const d = (name: string, expires_on: string | null) => ({ name, expires_on, remind_days_before: 30 })
    expect(
      sortDocuments([d('Seguro', '2027-06-01'), d('Garantía', null), d('DNI', '2026-10-01'), d('Pasaporte', '2026-11-20'), d('Carné', '2027-01-01')], today).map(
        (x) => x.name,
      ),
    ).toEqual(['DNI', 'Pasaporte', 'Carné', 'Seguro', 'Garantía'])
  })
})

describe('files', () => {
  it('accepts PDFs and photos up to 10 MB', () => {
    expect(fileProblem({ type: 'application/pdf', size: 1_000_000 })).toBeNull()
    expect(fileProblem({ type: 'image/heic', size: 3_000_000 })).toBeNull()
    expect(fileProblem({ type: 'application/zip', size: 10 })).toMatch(/Solo PDF/)
    expect(fileProblem({ type: 'image/jpeg', size: 11 * 1024 * 1024 })).toMatch(/10 MB/)
  })

  it('keeps every file in the owner\'s folder with a safe name', () => {
    expect(storagePath('u1', 'd1', 'Pasaporte España (2027).PDF')).toBe('u1/d1/Pasaporte-Espana-2027.pdf')
    expect(storagePath('u1', 'd1', '../../secreto.jpg')).toBe('u1/d1/secreto.jpg')
    expect(storagePath('u1', 'd1', '.heic')).toBe('u1/d1/heic')
  })

  it('formats sizes', () => {
    expect(formatSize(900)).toBe('900 B')
    expect(formatSize(120_000)).toBe('117 KB')
    expect(formatSize(3_400_000)).toBe('3,2 MB')
  })
})
