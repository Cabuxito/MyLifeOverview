import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useCapture } from './api'
import type { CaptureResult } from './captureLogic'

/** One box for everything: a task, water, weight, sleep, a habit done or a note. Same parser Siri uses. */
export function QuickCaptureCard() {
  const capture = useCapture()
  const [text, setText] = useState('')
  const [result, setResult] = useState<CaptureResult | null>(null)
  const [failed, setFailed] = useState(false)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const value = text.trim()
    if (!value || capture.isPending) return
    setFailed(false)
    capture.mutate(value, {
      onSuccess: (res) => {
        setResult(res)
        if (res.ok) setText('')
      },
      onError: () => {
        setResult(null)
        setFailed(true)
      },
    })
  }

  return (
    <section aria-label="Captura rápida" className="mx-5 rounded-3xl border border-line bg-surface p-4">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-xs font-semibold tracking-wider text-muted uppercase">⚡ Apunta algo</h2>
        <Link to="/siri" className="text-xs font-semibold text-cyan">
          🎙️ Con Siri
        </Link>
      </div>
      <form onSubmit={submit} className="flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={300}
          enterKeyHint="send"
          aria-label="Qué quieres apuntar"
          placeholder="p. ej. comprar pan mañana"
          className="min-w-0 flex-1 rounded-2xl border border-line bg-bg px-4 py-2.5 text-sm placeholder:text-muted"
        />
        <button
          type="submit"
          disabled={!text.trim() || capture.isPending}
          className="rounded-2xl bg-lime px-4 font-semibold text-bg disabled:opacity-40"
        >
          {capture.isPending ? '…' : 'Apuntar'}
        </button>
      </form>
      <p aria-live="polite" className="text-sm">
        {failed ? (
          <span className="mt-2 block text-danger">No se pudo apuntar: necesitas conexión.</span>
        ) : result ? (
          <span className={`mt-2 block ${result.ok ? 'text-lime' : 'text-pink'}`}>{result.message}</span>
        ) : null}
      </p>
    </section>
  )
}
