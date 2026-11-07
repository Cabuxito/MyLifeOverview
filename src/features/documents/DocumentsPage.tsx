import { Link, useSearchParams } from 'react-router'
import { ListSkeleton, LoadError } from '../../components/LoadStates'
import { toISODate } from '../../lib/dates'
import { useNow } from '../../lib/useNow'
import { useDocuments } from './api'
import { DocumentSheet } from './DocumentSheet'
import { expiry, kindInfo, sortDocuments, type DocumentRow } from './documentsLogic'

const STATE_CLASS = { expired: 'text-danger', soon: 'text-flame', ok: 'text-muted', none: 'text-muted' } as const

export function DocumentRowButton({ doc, todayIso, onSelect }: { doc: DocumentRow; todayIso: string; onSelect: () => void }) {
  const e = expiry(doc, todayIso)
  return (
    <button type="button" onClick={onSelect} className="flex w-full items-center gap-3 py-2.5 text-left">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-xl" aria-hidden="true">
        {kindInfo(doc.kind).icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">
          {doc.name}
          {doc.file_path && (
            <span className="ml-1 text-xs" aria-label="con archivo">
              📎
            </span>
          )}
        </span>
        <span className={`block truncate text-xs ${STATE_CLASS[e.state]}`}>{e.text}</span>
      </span>
      <span className="text-muted" aria-hidden="true">
        ›
      </span>
    </button>
  )
}

export function DocumentsPage() {
  const now = useNow()
  const todayIso = toISODate(now)
  const docs = useDocuments()
  // ?d=<id> opens that document (expiry notifications link here); ?d=nuevo opens the empty form
  const [params, setParams] = useSearchParams()
  const selected = params.get('d')
  const open = (id: string | null) => setParams(id ? { d: id } : {}, { replace: true })
  const list = sortDocuments(docs.data ?? [], todayIso)
  const doc = selected === 'nuevo' ? 'new' : (list.find((d) => d.id === selected) ?? null)
  const attention = list.filter((d) => ['expired', 'soon'].includes(expiry(d, todayIso).state))
  const rest = list.filter((d) => !attention.includes(d))

  return (
    <>
      <header className="flex items-end justify-between gap-4 px-5 pt-6 pb-4">
        <div>
          <Link to="/perfil" className="text-xs font-semibold tracking-wider text-muted uppercase">
            ‹ Perfil
          </Link>
          <h1 className="font-display text-3xl font-bold tracking-tight">Documentos</h1>
        </div>
        <button type="button" onClick={() => open('nuevo')} className="rounded-full bg-lime px-4 py-2 text-sm font-semibold text-bg">
          + Añadir
        </button>
      </header>

      <div className="space-y-4 pb-4">
        {docs.isPending ? (
          <ListSkeleton />
        ) : docs.isError ? (
          <LoadError onRetry={() => void docs.refetch()} />
        ) : list.length === 0 ? (
          <section className="mx-5 rounded-3xl border border-line bg-surface p-5 text-center">
            <p className="text-3xl" aria-hidden="true">
              🗂️
            </p>
            <p className="mt-2 font-semibold">Tus papeles, siempre a mano</p>
            <p className="mt-1 text-sm text-muted">
              Pasaporte, carné, seguros, garantías… Guarda la fecha de caducidad (te avisamos antes) y, si quieres, una foto o el PDF.
            </p>
            <button type="button" onClick={() => open('nuevo')} className="mt-4 w-full rounded-2xl bg-lime py-3 font-semibold text-bg">
              Añadir el primero
            </button>
          </section>
        ) : (
          <>
            {attention.length > 0 && (
              <section aria-label="Necesitan atención" className="mx-5">
                <h2 className="mb-1 text-xs font-semibold tracking-wider text-muted uppercase">⚠️ Necesitan atención</h2>
                <ul className="divide-y divide-line rounded-3xl border border-flame/40 bg-surface px-4">
                  {attention.map((d) => (
                    <li key={d.id}>
                      <DocumentRowButton doc={d} todayIso={todayIso} onSelect={() => open(d.id)} />
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {rest.length > 0 && (
              <section aria-label="Todos" className="mx-5">
                {attention.length > 0 && <h2 className="mb-1 text-xs font-semibold tracking-wider text-muted uppercase">Al día</h2>}
                <ul className="divide-y divide-line rounded-3xl border border-line bg-surface px-4">
                  {rest.map((d) => (
                    <li key={d.id}>
                      <DocumentRowButton doc={d} todayIso={todayIso} onSelect={() => open(d.id)} />
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>

      <DocumentSheet doc={doc} onClose={() => open(null)} />
    </>
  )
}
