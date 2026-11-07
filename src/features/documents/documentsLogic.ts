import { differenceInCalendarDays, format } from 'date-fns'
import type { Tables } from '../../lib/database.types'
import { fromISODate } from '../../lib/dates'

export type DocumentRow = Tables<'documents'>
export type DocumentKind = 'id' | 'license' | 'insurance' | 'warranty' | 'contract' | 'health' | 'vehicle' | 'other'

export const DOCUMENT_KINDS: Array<{ value: DocumentKind; label: string; icon: string }> = [
  { value: 'id', label: 'Identidad', icon: '🛂' },
  { value: 'license', label: 'Carné', icon: '🪪' },
  { value: 'insurance', label: 'Seguro', icon: '🛡️' },
  { value: 'warranty', label: 'Garantía', icon: '🧾' },
  { value: 'contract', label: 'Contrato', icon: '📝' },
  { value: 'health', label: 'Salud', icon: '🩺' },
  { value: 'vehicle', label: 'Vehículo', icon: '🚗' },
  { value: 'other', label: 'Otro', icon: '📄' },
]

export const kindInfo = (kind: string) => DOCUMENT_KINDS.find((k) => k.value === kind) ?? DOCUMENT_KINDS[DOCUMENT_KINDS.length - 1]

/** Lead times allowed by documents.remind_days_before. */
export const REMIND_OPTIONS: Array<{ value: number | null; label: string }> = [
  { value: null, label: 'Sin aviso' },
  { value: 7, label: '1 semana antes' },
  { value: 14, label: '2 semanas antes' },
  { value: 30, label: '1 mes antes' },
  { value: 60, label: '2 meses antes' },
  { value: 90, label: '3 meses antes' },
]

/** Same limits as the "documents" Storage bucket. */
export const MAX_FILE_BYTES = 10 * 1024 * 1024
export const ALLOWED_FILE_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/heic', 'image/heif', 'image/webp']

/** Why a file cannot be attached, or null when it is fine. */
export function fileProblem(file: Pick<File, 'size' | 'type'>): string | null {
  if (!ALLOWED_FILE_TYPES.includes(file.type)) return 'Solo PDF o fotos (JPG, PNG, HEIC, WebP).'
  if (file.size > MAX_FILE_BYTES) return 'El archivo pasa de 10 MB.'
  return null
}

/** Storage key: <user>/<document>/<safe file name>. The first folder must be the user's id (bucket policies). */
export function storagePath(userId: string, documentId: string, fileName: string): string {
  const dot = fileName.lastIndexOf('.')
  const ext = dot > 0 ? fileName.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) : ''
  const base = (dot > 0 ? fileName.slice(0, dot) : fileName)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'archivo'
  return `${userId}/${documentId}/${base}${ext ? `.${ext}` : ''}`
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`
}

export type ExpiryState = 'expired' | 'soon' | 'ok' | 'none'

export interface Expiry {
  state: ExpiryState
  daysLeft: number | null
  /** "Caducó hace 3 días", "Caduca hoy", "Caduca en 20 días", "Válido hasta 12/03/2027", "Sin caducidad" */
  text: string
}

/** "soon" = within its reminder lead time (or 30 days when it has no reminder). */
export function expiry(doc: Pick<DocumentRow, 'expires_on' | 'remind_days_before'>, todayIso: string): Expiry {
  if (!doc.expires_on) return { state: 'none', daysLeft: null, text: 'Sin caducidad' }
  const daysLeft = differenceInCalendarDays(fromISODate(doc.expires_on), fromISODate(todayIso))
  const date = format(fromISODate(doc.expires_on), 'dd/MM/yyyy')
  if (daysLeft < 0) return { state: 'expired', daysLeft, text: `Caducó hace ${-daysLeft === 1 ? '1 día' : `${-daysLeft} días`} (${date})` }
  if (daysLeft <= (doc.remind_days_before ?? 30)) {
    return { state: 'soon', daysLeft, text: daysLeft === 0 ? 'Caduca hoy' : `Caduca en ${daysLeft === 1 ? '1 día' : `${daysLeft} días`} (${date})` }
  }
  return { state: 'ok', daysLeft, text: `Válido hasta ${date}` }
}

const STATE_ORDER: Record<ExpiryState, number> = { expired: 0, soon: 1, ok: 2, none: 3 }

/** Expired first, then expiring soon, then the rest by date; undated last, A–Z. */
export function sortDocuments<T extends Pick<DocumentRow, 'name' | 'expires_on' | 'remind_days_before'>>(docs: T[], todayIso: string): T[] {
  return [...docs].sort((a, b) => {
    const ea = expiry(a, todayIso)
    const eb = expiry(b, todayIso)
    if (ea.state !== eb.state) return STATE_ORDER[ea.state] - STATE_ORDER[eb.state]
    if (ea.daysLeft !== null && eb.daysLeft !== null && ea.daysLeft !== eb.daysLeft) return ea.daysLeft - eb.daysLeft
    return a.name.localeCompare(b.name, 'es')
  })
}
