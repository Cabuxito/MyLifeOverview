import { Link } from 'react-router'
import { toISODate } from '../../lib/dates'
import { useNow } from '../../lib/useNow'
import { useDocuments } from './api'
import { expiry, kindInfo, sortDocuments } from './documentsLogic'

/** «Hoy» card for documents that expired or expire within their reminder window. Hidden otherwise. */
export function DocumentsTodayCard() {
  const now = useNow()
  const todayIso = toISODate(now)
  const docs = useDocuments()
  if (!docs.data) return null
  const due = sortDocuments(docs.data, todayIso).filter((d) => ['expired', 'soon'].includes(expiry(d, todayIso).state))
  if (due.length === 0) return null

  return (
    <section aria-label="Documentos por renovar" className="mx-5 rounded-3xl border border-flame/40 bg-surface p-4">
      <div className="mb-1 flex items-center justify-between">
        <h2 className="text-xs font-semibold tracking-wider text-muted uppercase">🗂️ Por renovar</h2>
        <Link to="/documentos" className="text-xs font-semibold text-cyan">
          Ver
        </Link>
      </div>
      <ul className="divide-y divide-line">
        {due.slice(0, 3).map((d) => {
          const e = expiry(d, todayIso)
          return (
            <li key={d.id}>
              <Link to={`/documentos?d=${d.id}`} className="flex items-center gap-3 py-2">
                <span aria-hidden="true">{kindInfo(d.kind).icon}</span>
                <span className="min-w-0 flex-1 truncate font-medium">{d.name}</span>
                <span className={`shrink-0 text-xs font-semibold ${e.state === 'expired' ? 'text-danger' : 'text-flame'}`}>
                  {e.state === 'expired' ? 'Caducado' : e.daysLeft === 0 ? 'Hoy' : `${e.daysLeft} días`}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
