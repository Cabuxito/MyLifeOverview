import { useState } from 'react'
import { BottomSheet } from '../../components/BottomSheet'
import { supabasePublishableKey, supabaseUrl } from '../../lib/supabase'
import { useRotateStepsToken } from './stepsApi'
import { ingestStepsUrl, runShortcutUrl, STEPS_SHORTCUT_NAME } from './stepsLogic'

interface StepsSetupSheetProps {
  open: boolean
  connected: boolean
  onClose: () => void
}

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="rounded-2xl bg-bg p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold tracking-wide text-muted uppercase">{label}</span>
        <button
          type="button"
          onClick={() => void navigator.clipboard.writeText(value).then(() => setCopied(true))}
          className="rounded-lg bg-surface-2 px-2.5 py-1 text-xs font-semibold text-cyan"
        >
          {copied ? 'Copiado ✓' : 'Copiar'}
        </button>
      </div>
      <p className="mt-1 font-mono text-xs break-all">{value}</p>
    </div>
  )
}

/** How to build the iOS Shortcut that reads today's steps from Apple Health and sends them to MyLife. */
export function StepsSetupSheet({ open, connected, onClose }: StepsSetupSheetProps) {
  const rotate = useRotateStepsToken()
  const token = rotate.data
  // the app only renders behind isSupabaseConfigured
  if (!supabaseUrl || !supabasePublishableKey) throw new Error('Supabase is not configured')

  return (
    <BottomSheet open={open} title="Pasos desde Apple Salud" onClose={onClose}>
      <div className="space-y-4 text-sm">
        <p className="text-muted">
          Una app web no puede leer Apple Salud. Un Atajo de iOS lee tus pasos de hoy y se los envía a MyLife con una clave solo tuya.
        </p>

        <section className="space-y-2">
          <h3 className="font-semibold">1. Tu clave</h3>
          {token ? (
            <p className="text-xs text-flame">Cópiala ahora: solo se muestra una vez.</p>
          ) : (
            <>
              {connected && <p className="text-xs text-muted">Ya tienes una clave. Si generas otra, la anterior deja de funcionar.</p>}
              <button
                type="button"
                onClick={() => rotate.mutate()}
                disabled={rotate.isPending}
                className="w-full rounded-2xl bg-lime py-3 font-semibold text-bg disabled:opacity-40"
              >
                {rotate.isPending ? 'Generando…' : connected ? 'Generar clave nueva' : 'Generar clave'}
              </button>
              {rotate.isError && <p className="text-xs text-danger">No se pudo generar la clave. Comprueba tu conexión.</p>}
            </>
          )}
        </section>

        <section className="space-y-2">
          <h3 className="font-semibold">2. Crea el Atajo «{STEPS_SHORTCUT_NAME}»</h3>
          <ol className="list-decimal space-y-1.5 pl-5 text-muted">
            <li>
              En la app <b className="text-ink">Atajos</b>, pulsa <b className="text-ink">+</b> y llámalo exactamente <b className="text-ink">{STEPS_SHORTCUT_NAME}</b>.
            </li>
            <li>
              Añade <b className="text-ink">Buscar muestras de salud</b>: tipo <b className="text-ink">Pasos</b>, fecha de inicio <b className="text-ink">es hoy</b>,
              agrupar por <b className="text-ink">Día</b>. Si llevas Apple Watch y te salen el doble, añade el filtro <b className="text-ink">Origen</b> = tu reloj.
            </li>
            <li>
              Añade <b className="text-ink">Calcular estadísticas</b>: <b className="text-ink">Suma</b> de las muestras de salud.
            </li>
            <li>
              Añade <b className="text-ink">Obtener contenido de URL</b> con la URL de abajo, método <b className="text-ink">POST</b>, una cabecera{' '}
              <b className="text-ink">apikey</b> y un cuerpo <b className="text-ink">JSON</b> con <b className="text-ink">p_token</b> (texto: tu clave) y{' '}
              <b className="text-ink">p_steps</b> (número: Estadísticas).
            </li>
          </ol>
          <CopyRow label="URL" value={ingestStepsUrl(supabaseUrl)} />
          <CopyRow label="Cabecera apikey" value={supabasePublishableKey} />
          {token && <CopyRow label="p_token (tu clave)" value={token} />}
        </section>

        <section className="space-y-2">
          <h3 className="font-semibold">3. Automático (opcional)</h3>
          <p className="text-muted">
            En Atajos → <b className="text-ink">Automatización</b> → <b className="text-ink">Hora del día</b>, crea varias (p. ej. 12:00, 18:00 y 22:00) con{' '}
            <b className="text-ink">Ejecutar inmediatamente</b>. iOS solo deja leer Salud con el iPhone desbloqueado, así que si está bloqueado a esa hora esa vez no se
            envía; el botón «Actualizar» siempre funciona.
          </p>
        </section>

        <a href={runShortcutUrl(STEPS_SHORTCUT_NAME)} className="block w-full rounded-2xl bg-surface-2 py-3 text-center font-semibold text-cyan">
          Probar el Atajo
        </a>
      </div>
    </BottomSheet>
  )
}
