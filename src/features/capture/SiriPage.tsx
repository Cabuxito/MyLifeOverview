import { formatDistanceToNow } from 'date-fns'
import { es } from 'date-fns/locale'
import { Link } from 'react-router'
import { CopyRow } from '../../components/CopyRow'
import { supabasePublishableKey, supabaseUrl } from '../../lib/supabase'
import { runShortcutUrl } from '../health/stepsLogic'
import { useCaptureTokenStatus, useRotateCaptureToken } from './api'
import { CAPTURE_EXAMPLES, CAPTURE_SHORTCUT_NAME, quickCaptureUrl, SIRI_PHRASE } from './captureLogic'

/** How to build the iOS Shortcut "Apunta en MyLife" that sends dictated text to public.quick_capture. */
export function SiriPage() {
  const status = useCaptureTokenStatus()
  const rotate = useRotateCaptureToken()
  const token = rotate.data
  const connected = status.data?.connected ?? false
  const lastUsed = status.data?.last_used_at
  // the app only renders behind isSupabaseConfigured
  if (!supabaseUrl || !supabasePublishableKey) throw new Error('Supabase is not configured')

  return (
    <>
      <header className="px-5 pt-6 pb-4">
        <Link to="/menu" className="text-xs font-semibold tracking-wider text-muted uppercase">
          ‹ Menú
        </Link>
        <h1 className="font-display text-3xl font-bold tracking-tight">Siri y Atajos</h1>
      </header>

      <div className="space-y-4 text-sm">
        <p className="mx-5 text-muted">
          Di <b className="text-ink">«Oye Siri, {SIRI_PHRASE}»</b>, dicta lo que sea y MyLife lo guarda sin abrir la app. Entiende lo
          mismo que la caja <b className="text-ink">«Apunta algo»</b> de Hoy.
        </p>

        <section className="mx-5 rounded-3xl border border-line bg-surface p-4">
          <h2 className="mb-2 text-xs font-semibold tracking-wider text-muted uppercase">Qué puedes decir</h2>
          <ul className="divide-y divide-line">
            {CAPTURE_EXAMPLES.map((ex) => (
              <li key={ex.say} className="py-2">
                <span className="font-semibold">«{ex.say}»</span>
                <span className="block text-xs text-muted">{ex.does}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted">Cualquier otra cosa se guarda como tarea.</p>
        </section>

        <section className="mx-5 space-y-2 rounded-3xl border border-line bg-surface p-4">
          <h2 className="font-semibold">1. Tu clave</h2>
          {connected && !token && (
            <p className="text-xs text-muted">
              Ya tienes una clave{lastUsed ? `; último uso ${formatDistanceToNow(new Date(lastUsed), { locale: es, addSuffix: true })}` : ', aún sin usar'}. Si
              generas otra, la anterior deja de funcionar.
            </p>
          )}
          {token ? (
            <p className="text-xs text-flame">Cópiala ahora: solo se muestra una vez.</p>
          ) : (
            <>
              <button
                type="button"
                onClick={() => rotate.mutate()}
                disabled={rotate.isPending || status.isPending}
                className="w-full rounded-2xl bg-lime py-3 font-semibold text-bg disabled:opacity-40"
              >
                {rotate.isPending ? 'Generando…' : connected ? 'Generar clave nueva' : 'Generar clave'}
              </button>
              {rotate.isError && <p className="text-xs text-danger">No se pudo generar la clave. Comprueba tu conexión.</p>}
            </>
          )}
          {token && <CopyRow label="p_token (tu clave)" value={token} />}
        </section>

        <section className="mx-5 space-y-2 rounded-3xl border border-line bg-surface p-4">
          <h2 className="font-semibold">2. Crea el Atajo «{CAPTURE_SHORTCUT_NAME}»</h2>
          <ol className="list-decimal space-y-1.5 pl-5 text-muted">
            <li>
              En la app <b className="text-ink">Atajos</b>, pulsa <b className="text-ink">+</b> y llámalo exactamente{' '}
              <b className="text-ink">{CAPTURE_SHORTCUT_NAME}</b>: ese nombre es lo que le dices a Siri.
            </li>
            <li>
              Añade <b className="text-ink">Pedir entrada</b>: tipo <b className="text-ink">Texto</b>, pregunta <b className="text-ink">«¿Qué apunto?»</b>. Con
              Siri te lo pregunta en voz alta y te escucha.
            </li>
            <li>
              Añade <b className="text-ink">Obtener contenido de URL</b> con la URL de abajo, método <b className="text-ink">POST</b>, una cabecera{' '}
              <b className="text-ink">apikey</b> y un cuerpo <b className="text-ink">JSON</b> con <b className="text-ink">p_token</b> (texto: tu clave) y{' '}
              <b className="text-ink">p_text</b> (texto: <b className="text-ink">Entrada proporcionada</b>).
            </li>
            <li>
              Añade <b className="text-ink">Obtener valor del diccionario</b>: clave <b className="text-ink">message</b> del Contenido de la URL.
            </li>
            <li>
              Añade <b className="text-ink">Mostrar resultado</b> con ese valor: Siri te dirá qué ha guardado («📝 Tarea apuntada: …»).
            </li>
          </ol>
          <CopyRow label="URL" value={quickCaptureUrl(supabaseUrl)} />
          <CopyRow label="Cabecera apikey" value={supabasePublishableKey} />
        </section>

        <section className="mx-5 space-y-2 rounded-3xl border border-line bg-surface p-4">
          <h2 className="font-semibold">3. Úsalo</h2>
          <p className="text-muted">
            «Oye Siri, {SIRI_PHRASE}» y dicta. También puedes ponerlo en el <b className="text-ink">botón de Acción</b>, en{' '}
            <b className="text-ink">Tocar atrás</b> (Ajustes → Accesibilidad → Tocar) o como widget en la pantalla de inicio.
          </p>
          <p className="text-muted">
            ⌚ Con Apple Watch: en los detalles del Atajo activa <b className="text-ink">Mostrar en el Apple Watch</b> y podrás decirle
            «Oye Siri, {SIRI_PHRASE}» al reloj.
          </p>
          <a href={runShortcutUrl(CAPTURE_SHORTCUT_NAME)} className="block w-full rounded-2xl bg-surface-2 py-3 text-center font-semibold text-cyan">
            Probar el Atajo
          </a>
        </section>
      </div>
    </>
  )
}
