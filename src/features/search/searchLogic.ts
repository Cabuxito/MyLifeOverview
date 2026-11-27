import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { fromISODate } from '../../lib/dates'
import type { DocumentRow } from '../documents/documentsLogic'
import { kindInfo } from '../documents/documentsLogic'
import type { FinanceTransaction, Subscription } from '../finance/api'
import { formatMoney, merchantLabel } from '../finance/financeLogic'
import type { SavingsGoal } from '../finance/savingsLogic'
import type { GuideGroup } from '../gym/exerciseGuide'
import type { Person } from '../people/peopleLogic'

/** Lower case, no accents, single spaces: "Mañana  Pasó" → "manana paso". */
export function fold(text: string | null | undefined): string {
  return (text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

export type SearchKind =
  | 'page'
  | 'task'
  | 'habit'
  | 'person'
  | 'document'
  | 'goal'
  | 'subscription'
  | 'transaction'
  | 'workout'
  | 'exercise'
  | 'reminder'
  | 'note'

export interface SearchItem {
  kind: SearchKind
  id: string
  title: string
  subtitle?: string
  icon: string
  to: string
  /** folded title, for ranking */
  titleKey: string
  /** folded title + everything else searchable */
  haystack: string
  /** ISO date/time, newer first among equally good matches */
  sortDate?: string
}

export const GROUPS: Array<{ kind: SearchKind; label: string }> = [
  { kind: 'page', label: 'Ir a' },
  { kind: 'person', label: 'Personas' },
  { kind: 'task', label: 'Tareas' },
  { kind: 'habit', label: 'Hábitos' },
  { kind: 'document', label: 'Documentos' },
  { kind: 'goal', label: 'Metas de ahorro' },
  { kind: 'subscription', label: 'Suscripciones' },
  { kind: 'transaction', label: 'Movimientos' },
  { kind: 'workout', label: 'Entrenos' },
  { kind: 'exercise', label: 'Guía de ejercicios' },
  { kind: 'reminder', label: 'Recordatorios' },
  { kind: 'note', label: 'Notas de salud' },
]

function item(base: Omit<SearchItem, 'titleKey' | 'haystack'>, ...extra: Array<string | null | undefined>): SearchItem {
  const titleKey = fold(base.title)
  return { ...base, titleKey, haystack: [titleKey, ...extra.map(fold)].filter(Boolean).join(' · ') }
}

/** Screens of the app, so typing "presu" jumps to the budget. */
export const PAGES: SearchItem[] = [
  item({ kind: 'page', id: 'hoy', title: 'Hoy', icon: '🏠', to: '/' }, 'inicio base resumen del dia'),
  item({ kind: 'page', id: 'resumen', title: 'Resumen semanal', icon: '📊', to: '/resumen' }, 'semana estadisticas'),
  item({ kind: 'page', id: 'descubrimientos', title: 'Descubrimientos', icon: '💡', to: '/descubrimientos' }, 'patrones correlaciones datos insights'),
  item({ kind: 'page', id: 'preguntar', title: 'Pregúntale a tu vida', icon: '💬', to: '/preguntar' }, 'chat ia claude preguntar asistente'),
  item({ kind: 'page', id: 'gym', title: 'Gimnasio', icon: '🏋️', to: '/gym' }, 'gym forja entrenar entreno rutina'),
  item({ kind: 'page', id: 'progreso', title: 'Progreso del gimnasio', icon: '📈', to: '/gym/progreso' }, 'records pesos 1rm'),
  item({ kind: 'page', id: 'guia', title: 'Guía de ejercicios', icon: '📘', to: '/gym/guia' }, 'como se hace tecnica'),
  item({ kind: 'page', id: 'habitos', title: 'Hábitos', icon: '✅', to: '/habitos' }, 'rachas misiones diarias'),
  item({ kind: 'page', id: 'tareas', title: 'Tareas', icon: '☑️', to: '/habitos?vista=tareas' }, 'pendientes to do encargos'),
  item({ kind: 'page', id: 'comidas', title: 'Comidas y proteína', icon: '🍽️', to: '/comidas' }, 'comer proteina calorias escanear codigo barras'),
  item({ kind: 'page', id: 'salud', title: 'Salud', icon: '🩺', to: '/salud' }, 'vitalidad peso sueno agua pasos animo check-in'),
  item({ kind: 'page', id: 'dinero', title: 'Dinero', icon: '💰', to: '/dinero' }, 'tesoro banco saldo nordea gastos'),
  item({ kind: 'page', id: 'movimientos', title: 'Movimientos', icon: '🧾', to: '/dinero/movimientos' }, 'transacciones banco gastos'),
  item({ kind: 'page', id: 'presupuesto', title: 'Presupuesto', icon: '🎯', to: '/dinero/presupuesto' }, 'budget limite'),
  item({ kind: 'page', id: 'suscripciones', title: 'Suscripciones', icon: '🔁', to: '/dinero/suscripciones' }, 'netflix spotify cobros'),
  item({ kind: 'page', id: 'metas', title: 'Metas de ahorro', icon: '🐷', to: '/dinero/metas' }, 'ahorrar objetivo'),
  item({ kind: 'page', id: 'correo', title: 'Correo', icon: '📬', to: '/correo' }, 'gmail hotmail email mail'),
  item({ kind: 'page', id: 'personas', title: 'Personas y cumpleaños', icon: '👥', to: '/personas' }, 'contactos amigos familia'),
  item({ kind: 'page', id: 'documentos', title: 'Documentos', icon: '🗂️', to: '/documentos' }, 'pasaporte carne seguro garantia papeles'),
  item({ kind: 'page', id: 'recordatorios', title: 'Recordatorios', icon: '🔔', to: '/recordatorios' }, 'notificaciones avisos'),
  item({ kind: 'page', id: 'siri', title: 'Siri y Atajos', icon: '🎙️', to: '/siri' }, 'voz captura rapida'),
  item({ kind: 'page', id: 'cazador', title: 'Cazador', icon: '⚔️', to: '/cazador' }, 'juego portal heroe jefe boss botin equipo clase nivel xp logros'),
  item({ kind: 'page', id: 'menu', title: 'Menú', icon: '🧭', to: '/menu' }, 'todo secciones mas'),
  item({ kind: 'page', id: 'perfil', title: 'Perfil', icon: '👤', to: '/perfil' }, 'nombre objetivo bloqueo face id exportar ajustes sesion'),
]

export interface SearchSources {
  tasks?: Array<{ id: string; title: string; notes: string | null; due_date: string | null; done_at: string | null; created_at: string }>
  habits?: Array<{ id: string; name: string; icon: string; archived_at: string | null }>
  people?: Person[]
  documents?: DocumentRow[]
  goals?: SavingsGoal[]
  subscriptions?: Subscription[]
  transactions?: FinanceTransaction[]
  workouts?: Array<{ id: string; name: string; started_at: string; notes: string | null; ended_at: string | null }>
  reminders?: Array<{ id: string; title: string; body: string | null; active: boolean }>
  healthNotes?: Array<{ id: string; date: string; note: string | null }>
  guide?: GuideGroup[]
}

const shortDate = (iso: string) => format(fromISODate(iso.slice(0, 10)), 'd MMM yyyy', { locale: es })

/** Everything searchable, built from data the app already has in its cache. */
export function buildIndex(s: SearchSources): SearchItem[] {
  const out: SearchItem[] = [...PAGES]
  for (const t of s.tasks ?? []) {
    out.push(item({
      kind: 'task', id: t.id, title: t.title, icon: t.done_at ? '☑️' : '⬜', to: '/habitos?vista=tareas',
      subtitle: t.done_at ? 'Hecha' : t.due_date ? `Para el ${shortDate(t.due_date)}` : 'Pendiente',
      sortDate: t.done_at ? t.created_at : `9${t.created_at}`, // open tasks before done ones
    }, t.notes))
  }
  for (const h of s.habits ?? []) {
    if (h.archived_at) continue
    out.push(item({ kind: 'habit', id: h.id, title: h.name, icon: h.icon, to: '/habitos' }))
  }
  for (const p of s.people ?? []) {
    out.push(item({ kind: 'person', id: p.id, title: p.name, icon: p.icon, to: `/personas?p=${p.id}` }, p.notes))
  }
  for (const d of s.documents ?? []) {
    out.push(item({
      kind: 'document', id: d.id, title: d.name, icon: kindInfo(d.kind).icon, to: `/documentos?d=${d.id}`,
      subtitle: d.expires_on ? `Caduca el ${shortDate(d.expires_on)}` : kindInfo(d.kind).label,
    }, kindInfo(d.kind).label, d.notes, d.file_name))
  }
  for (const g of s.goals ?? []) {
    out.push(item({
      kind: 'goal', id: g.id, title: g.name, icon: g.icon, to: '/dinero/metas',
      subtitle: `Objetivo ${formatMoney(Number(g.target_amount), { whole: true })}${g.achieved_at ? ' · cumplida' : ''}`,
    }))
  }
  for (const sub of s.subscriptions ?? []) {
    out.push(item({
      kind: 'subscription', id: sub.id, title: sub.name, icon: '🔁', to: '/dinero/suscripciones',
      subtitle: `${formatMoney(sub.amount)} ${sub.cycle === 'yearly' ? 'al año' : 'al mes'}`,
    }, sub.merchant_key))
  }
  for (const tx of s.transactions ?? []) {
    const label = merchantLabel(tx)
    out.push(item({
      kind: 'transaction', id: tx.id, title: label, icon: tx.amount > 0 ? '💚' : '💳',
      to: `/dinero/movimientos?q=${encodeURIComponent(label)}&mes=${tx.booking_date.slice(0, 7)}`,
      subtitle: `${formatMoney(tx.amount, { signed: true, currency: tx.currency })} · ${shortDate(tx.booking_date)}`,
      sortDate: tx.booking_date,
    }, tx.description, tx.counterparty))
  }
  for (const w of s.workouts ?? []) {
    if (!w.ended_at) continue
    out.push(item({
      kind: 'workout', id: w.id, title: w.name, icon: '🏋️', to: `/gym/entreno/${w.id}`,
      subtitle: shortDate(w.started_at), sortDate: w.started_at,
    }, w.notes))
  }
  for (const g of s.guide ?? []) {
    for (const ex of g.exercises) {
      out.push(item({
        kind: 'exercise', id: `${g.key}:${ex.name}`, title: ex.name, icon: '📘', to: `/gym/guia?grupo=${g.key}`, subtitle: g.label,
      }, g.label, ex.equipment))
    }
  }
  for (const r of s.reminders ?? []) {
    out.push(item({ kind: 'reminder', id: r.id, title: r.title, icon: r.active ? '🔔' : '🔕', to: '/recordatorios' }, r.body))
  }
  for (const n of s.healthNotes ?? []) {
    if (!n.note) continue
    out.push(item({
      kind: 'note', id: n.id, title: n.note.length > 70 ? `${n.note.slice(0, 70)}…` : n.note, icon: '🗒️', to: '/salud',
      subtitle: shortDate(n.date), sortDate: n.date,
    }, n.note))
  }
  return out
}

/** 0 = title starts with the query, 1 = a title word does, 2 = title contains it, 3 = only the other fields. */
function rank(it: SearchItem, q: string): number {
  if (it.titleKey.startsWith(q)) return 0
  if (it.titleKey.includes(` ${q}`)) return 1
  if (it.titleKey.includes(q)) return 2
  return 3
}

export interface SearchGroup {
  kind: SearchKind
  label: string
  items: SearchItem[]
  /** matches beyond the ones shown */
  more: number
}

/** What Enter opens: the best title match, a specific item before a screen when they are equally good. */
export function bestMatch(groups: SearchGroup[], query: string): SearchItem | null {
  const q = fold(query)
  const ordered = [...groups.filter((g) => g.kind !== 'page'), ...groups.filter((g) => g.kind === 'page')].flatMap((g) => g.items)
  let best: SearchItem | null = null
  for (const it of ordered) if (!best || rank(it, q) < rank(best, q)) best = it
  return best
}

/** Items containing every word of the query, grouped, best matches first. */
export function search(index: SearchItem[], query: string, perGroup = 5): SearchGroup[] {
  const q = fold(query)
  if (!q) return []
  const words = q.split(' ')
  const hits = index.filter((it) => words.every((w) => it.haystack.includes(w)))
  const groups: SearchGroup[] = []
  for (const g of GROUPS) {
    const items = hits
      .filter((it) => it.kind === g.kind)
      .sort((a, b) => rank(a, q) - rank(b, q) || (b.sortDate ?? '').localeCompare(a.sortDate ?? '') || a.title.localeCompare(b.title, 'es'))
    if (items.length) groups.push({ kind: g.kind, label: g.label, items: items.slice(0, perGroup), more: Math.max(0, items.length - perGroup) })
  }
  return groups
}
