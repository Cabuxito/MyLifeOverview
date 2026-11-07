import { useState } from 'react'
import { BottomSheet } from '../../components/BottomSheet'
import { toISODate } from '../../lib/dates'
import { useNow } from '../../lib/useNow'
import { useDeleteDocument, useDocumentUrl, useSaveDocument } from './api'
import {
  DOCUMENT_KINDS,
  expiry,
  fileProblem,
  formatSize,
  kindInfo,
  REMIND_OPTIONS,
  type DocumentKind,
  type DocumentRow,
} from './documentsLogic'

interface DocumentSheetProps {
  /** the document to show, 'new' for an empty form, null when closed */
  doc: DocumentRow | 'new' | null
  onClose: () => void
}

export function DocumentSheet({ doc, onClose }: DocumentSheetProps) {
  return (
    <BottomSheet open={doc !== null} title={doc === 'new' ? 'Nuevo documento' : (doc?.name ?? '')} onClose={onClose}>
      {doc === 'new' && <DocumentForm doc={null} onDone={onClose} />}
      {doc && doc !== 'new' && <DocumentDetail key={doc.id} doc={doc} onClose={onClose} />}
    </BottomSheet>
  )
}

const chip = (on: boolean) =>
  `rounded-full border px-3 py-1.5 text-sm ${on ? 'border-lime bg-lime/10 text-ink' : 'border-line bg-surface-2 text-muted'}`

const STATE_CLASS = { expired: 'font-semibold text-danger', soon: 'font-semibold text-flame', ok: 'text-muted', none: 'text-muted' } as const

function DocumentDetail({ doc, onClose }: { doc: DocumentRow; onClose: () => void }) {
  const now = useNow()
  const url = useDocumentUrl(doc.file_path)
  const remove = useDeleteDocument()
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  if (editing) return <DocumentForm doc={doc} onDone={() => setEditing(false)} />
  const e = expiry(doc, toISODate(now))
  const remind = REMIND_OPTIONS.find((o) => o.value === doc.remind_days_before)

  return (
    <div className="space-y-4 text-sm">
      <section aria-label="Caducidad" className="space-y-1">
        <p className="text-muted">
          {kindInfo(doc.kind).icon} {kindInfo(doc.kind).label}
        </p>
        <p className={STATE_CLASS[e.state]}>{e.text}</p>
        {doc.expires_on && (
          <p className="text-xs text-muted">
            {!doc.remind_days_before
              ? 'Sin aviso al móvil.'
              : doc.reminder_id
                ? `Aviso al móvil ${remind?.label.toLowerCase()}, a las 10:00.`
                : e.state === 'expired'
                  ? 'Ya caducó: no queda ningún aviso pendiente.'
                  : `El aviso de ${remind?.label.toLowerCase()} ya había pasado al guardarlo, así que no llegará notificación.`}
          </p>
        )}
        {doc.notes && <p className="rounded-2xl bg-bg p-3 whitespace-pre-line">{doc.notes}</p>}
      </section>

      {doc.file_path && (
        <section aria-label="Archivo" className="flex items-center gap-3 rounded-2xl bg-bg p-3">
          <span className="text-2xl" aria-hidden="true">
            {doc.file_type === 'application/pdf' ? '📕' : '🖼️'}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{doc.file_name}</span>
            {doc.file_size != null && <span className="text-xs text-muted">{formatSize(doc.file_size)}</span>}
          </span>
          {url.data ? (
            <a href={url.data} target="_blank" rel="noopener noreferrer" className="rounded-full bg-cyan px-4 py-2 font-semibold text-bg">
              Abrir
            </a>
          ) : (
            <span className="text-xs text-muted">{url.isError ? 'Sin conexión' : 'Preparando…'}</span>
          )}
        </section>
      )}

      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setEditing(true)} className="rounded-2xl border border-line py-3 font-semibold">
          Editar
        </button>
        <button
          type="button"
          onClick={() => {
            if (!confirmDelete) return setConfirmDelete(true)
            remove.mutate({ id: doc.id, file_path: doc.file_path })
            onClose()
          }}
          className="rounded-2xl border border-line py-3 font-semibold text-danger"
        >
          {confirmDelete ? '¿Seguro? Pulsa otra vez' : 'Borrar'}
        </button>
      </div>
    </div>
  )
}

function DocumentForm({ doc, onDone }: { doc: DocumentRow | null; onDone: () => void }) {
  const save = useSaveDocument()
  const [kind, setKind] = useState<DocumentKind>((doc?.kind as DocumentKind) ?? 'id')
  const [name, setName] = useState(doc?.name ?? '')
  const [expiresOn, setExpiresOn] = useState(doc?.expires_on ?? '')
  const [remind, setRemind] = useState<number | null>(doc ? doc.remind_days_before : 30)
  const [notes, setNotes] = useState(doc?.notes ?? '')
  const [file, setFile] = useState<File | null>(null)
  const [removeFile, setRemoveFile] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const hasFile = Boolean(doc?.file_path) && !removeFile

  const pick = (f: File | undefined) => {
    if (!f) return
    const problem = fileProblem(f)
    if (problem) return setError(problem)
    setError(null)
    setFile(f)
    setRemoveFile(false)
  }

  const submit = () => {
    const trimmed = name.trim() || (kind !== 'other' ? kindInfo(kind).label : '')
    if (!trimmed) return setError('Ponle un nombre, por ejemplo «Pasaporte».')
    if (expiresOn && !/^\d{4}-\d{2}-\d{2}$/.test(expiresOn)) return setError('Elige una fecha válida o déjala vacía.')
    setError(null)
    save.mutate(
      {
        id: doc?.id ?? crypto.randomUUID(),
        isNew: !doc,
        fields: {
          name: trimmed.slice(0, 80),
          kind,
          expires_on: expiresOn || null,
          remind_days_before: expiresOn ? remind : null,
          notes: notes.trim().slice(0, 1000) || null,
        },
        file,
        removeFile,
        currentPath: doc?.file_path ?? null,
      },
      { onSuccess: onDone, onError: () => setError('No se pudo guardar. Comprueba tu conexión e inténtalo de nuevo.') },
    )
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      className="space-y-4"
      noValidate
    >
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-muted">Tipo</legend>
        <div className="flex flex-wrap gap-2">
          {DOCUMENT_KINDS.map((k) => (
            <button key={k.value} type="button" aria-pressed={kind === k.value} onClick={() => setKind(k.value)} className={chip(kind === k.value)}>
              {k.icon} {k.label}
            </button>
          ))}
        </div>
      </fieldset>

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-muted">Nombre</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={80}
          autoComplete="off"
          placeholder={kind === 'id' ? 'Pasaporte' : kind === 'insurance' ? 'Seguro de hogar' : kind === 'warranty' ? 'Garantía portátil' : ''}
          className="w-full rounded-2xl border border-line bg-surface-2 px-4 py-3 text-base"
        />
      </label>

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-muted">Caduca el (opcional)</span>
        <input
          type="date"
          value={expiresOn}
          onChange={(e) => setExpiresOn(e.target.value)}
          className="w-full rounded-2xl border border-line bg-surface-2 px-3 py-3 text-base"
        />
      </label>

      {expiresOn && (
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-muted">Avísame</legend>
          <div className="flex flex-wrap gap-2">
            {REMIND_OPTIONS.map((o) => (
              <button key={o.label} type="button" aria-pressed={remind === o.value} onClick={() => setRemind(o.value)} className={chip(remind === o.value)}>
                {o.label}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-muted">Archivo (PDF o foto, hasta 10 MB)</legend>
        {file ? (
          <p className="text-sm">
            📎 {file.name} <span className="text-muted">· {formatSize(file.size)}</span>
          </p>
        ) : hasFile ? (
          <p className="text-sm">
            📎 {doc!.file_name}{' '}
            <button type="button" onClick={() => setRemoveFile(true)} className="font-semibold text-danger">
              Quitar
            </button>
          </p>
        ) : null}
        <label className="mt-2 block w-full cursor-pointer rounded-2xl border border-dashed border-line py-3 text-center text-sm font-semibold text-cyan">
          {file || hasFile ? 'Cambiar archivo' : 'Adjuntar archivo'}
          <input
            type="file"
            accept="application/pdf,image/*"
            aria-label="Archivo del documento"
            onChange={(e) => pick(e.target.files?.[0])}
            className="sr-only"
          />
        </label>
        <p className="mt-1 text-xs text-muted">Se guarda en un espacio privado solo tuyo; se abre con un enlace que caduca a los 15 minutos.</p>
      </fieldset>

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-muted">Notas</span>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          maxLength={1000}
          rows={2}
          placeholder="Dónde está el original, teléfono de la aseguradora…"
          className="w-full rounded-2xl border border-line bg-surface-2 px-4 py-3 text-base"
        />
      </label>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      <button type="submit" disabled={save.isPending} className="w-full rounded-2xl bg-lime py-3.5 font-semibold text-bg disabled:opacity-60">
        {save.isPending ? (file ? 'Subiendo…' : 'Guardando…') : doc ? 'Guardar cambios' : 'Guardar documento'}
      </button>
    </form>
  )
}
