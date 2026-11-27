import { useState } from 'react'
import { Link } from 'react-router'
import { askYourLife, type ChatTurn } from './askApi'
import { MAX_TURNS, SUGGESTIONS } from './askLogic'

/** "Pregúntale a tu vida": a chat with Claude over your own data. The conversation lives only here. */
export function AskPage() {
  const [turns, setTurns] = useState<ChatTurn[]>([])
  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const full = turns.length >= MAX_TURNS

  async function send(question: string) {
    const text = question.trim()
    if (!text || pending || full) return
    const asked: ChatTurn[] = [...turns, { role: 'user', content: text }]
    setTurns(asked)
    setDraft('')
    setError(null)
    setPending(true)
    try {
      const answer = await askYourLife(asked)
      setTurns([...asked, { role: 'assistant', content: answer }])
    } catch (e) {
      setTurns(turns)
      setDraft(text)
      setError((e as Error).message)
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <header className="px-5 pt-6 pb-4">
        <Link to="/menu" className="text-xs font-semibold tracking-wider text-muted uppercase">
          ‹ Menú
        </Link>
        <div className="flex items-end justify-between gap-3">
          <h1 className="font-display text-3xl font-bold tracking-tight">Pregúntale a tu vida</h1>
          {turns.length > 0 && !pending && (
            <button
              type="button"
              onClick={() => {
                setTurns([])
                setError(null)
              }}
              className="shrink-0 pb-1 text-sm font-semibold text-cyan"
            >
              Nueva
            </button>
          )}
        </div>
      </header>

      <div className="space-y-4 px-5 pb-4">
        {turns.length === 0 ? (
          <section aria-label="Ideas" className="rounded-3xl border border-violet/40 bg-surface p-4">
            <p className="text-sm text-muted">
              Pregunta lo que quieras sobre tus tareas, hábitos, gym, salud, comidas, dinero, personas o documentos.
            </p>
            <ul className="mt-3 space-y-2">
              {SUGGESTIONS.map((s) => (
                <li key={s}>
                  <button
                    type="button"
                    onClick={() => void send(s)}
                    disabled={pending}
                    className="w-full rounded-2xl border border-line px-3 py-2 text-left text-sm"
                  >
                    {s}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <ol aria-label="Conversación" className="space-y-3">
            {turns.map((t, i) => (
              <li
                key={i}
                className={
                  t.role === 'user'
                    ? 'ml-10 rounded-3xl rounded-br-md bg-violet/20 px-4 py-3'
                    : 'mr-6 rounded-3xl rounded-bl-md border border-line bg-surface px-4 py-3'
                }
              >
                <span className="sr-only">{t.role === 'user' ? 'Tú:' : 'Respuesta:'}</span>
                <p className="text-sm whitespace-pre-wrap">{t.content}</p>
              </li>
            ))}
          </ol>
        )}

        {pending && (
          <p role="status" className="mr-6 rounded-3xl rounded-bl-md border border-line bg-surface px-4 py-3 text-sm text-muted">
            Mirando tus datos…
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">
            {error}
          </p>
        )}

        {full ? (
          <p className="text-sm text-muted">Esta conversación ya es larga. Pulsa «Nueva» para seguir preguntando.</p>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void send(draft)
            }}
            className="space-y-2"
          >
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={3}
              maxLength={2000}
              aria-label="Tu pregunta"
              placeholder="¿Cuántos pasos di de media en noviembre?"
              className="w-full rounded-2xl border border-line bg-surface px-4 py-3 text-base placeholder:text-muted"
            />
            <button type="submit" disabled={pending || !draft.trim()} className="w-full rounded-2xl bg-lime py-3 font-semibold text-bg disabled:opacity-40">
              Preguntar
            </button>
          </form>
        )}

        <p className="text-xs text-muted">
          Para responder, los datos que hagan falta pasan por la API de Claude (Anthropic). Solo se leen tus tareas, hábitos, gym, salud,
          comidas, dinero, personas y documentos (sin los archivos). La conversación no se guarda: se borra al salir de esta pantalla.
        </p>
      </div>
    </>
  )
}
