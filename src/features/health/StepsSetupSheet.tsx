import { BottomSheet } from '../../components/BottomSheet'
import { CopyRow } from '../../components/CopyRow'
import { supabasePublishableKey, supabaseUrl } from '../../lib/supabase'
import { useRotateStepsToken } from './stepsApi'
import { ingestHealthUrl, runShortcutUrl, STEPS_SHORTCUT_NAME } from './stepsLogic'

interface StepsSetupSheetProps {
  open: boolean
  connected: boolean
  onClose: () => void
}

const b = (text: string) => <b className="text-ink">{text}</b>

/**
 * How to build the iOS Shortcut that reads Apple Health and sends it to MyLife: today's steps, and with an Apple Watch
 * also last night's sleep, resting heart rate, HRV and active calories (public.ingest_health).
 */
export function StepsSetupSheet({ open, connected, onClose }: StepsSetupSheetProps) {
  const rotate = useRotateStepsToken()
  const token = rotate.data
  // the app only renders behind isSupabaseConfigured
  if (!supabaseUrl || !supabasePublishableKey) throw new Error('Supabase is not configured')

  return (
    <BottomSheet open={open} title="Apple Salud y Apple Watch" onClose={onClose}>
      <div className="space-y-4 text-sm">
        <p className="text-muted">
          Una app web no puede leer Apple Salud. Un Atajo de iOS lee tus datos de hoy y se los envía a MyLife con una clave solo tuya.
          Con Apple Watch también manda tu sueño, tu pulso en reposo, la VFC y las calorías activas, y en Hoy verás «Cómo estás hoy».
        </p>

        <section className="space-y-2">
          <h3 className="font-semibold">1. Tu clave</h3>
          {token ? (
            <p className="text-xs text-flame">Cópiala ahora: solo se muestra una vez.</p>
          ) : (
            <>
              {connected && (
                <p className="text-xs text-muted">
                  Ya tienes una clave y sirve también para el reloj. Si generas otra, la anterior deja de funcionar.
                </p>
              )}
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
          <h3 className="font-semibold">2. El Atajo «{STEPS_SHORTCUT_NAME}»</h3>
          <p className="text-muted">
            Si ya lo tienes para los pasos, no lo crees de nuevo: añade lo del reloj y cambia la URL por la de abajo.
          </p>
          <ol className="list-decimal space-y-1.5 pl-5 text-muted">
            <li>
              En la app {b('Atajos')}, pulsa {b('+')} y llámalo exactamente {b(STEPS_SHORTCUT_NAME)}.
            </li>
            <li>
              {b('Pasos')}: {b('Buscar muestras de salud')}, tipo {b('Pasos')}, fecha de inicio {b('es hoy')}, agrupar por {b('Día')} →{' '}
              {b('Calcular estadísticas')} {b('Suma')}. Con Apple Watch añade el filtro {b('Origen')} = tu iPhone si te salen el doble.
            </li>
          </ol>
        </section>

        <section className="space-y-2">
          <h3 className="font-semibold">3. Con Apple Watch (cada uno es opcional)</h3>
          <ol className="list-decimal space-y-1.5 pl-5 text-muted">
            <li>
              {b('Calorías activas')}: tipo {b('Energía activa')}, {b('es hoy')}, agrupar por {b('Día')} → {b('Calcular estadísticas')}{' '}
              {b('Suma')}.
            </li>
            <li>
              {b('Pulso en reposo')}: tipo {b('Frecuencia cardiaca en reposo')}, ordenar por {b('Fecha de inicio')} (la más reciente
              primero), límite {b('1')}.
            </li>
            <li>
              {b('VFC')}: tipo {b('Variabilidad de la frecuencia cardiaca')}, fecha de inicio {b('en los últimos 1 días')} →{' '}
              {b('Calcular estadísticas')} {b('Media')}.
            </li>
            <li>
              {b('Sueño')}: tipo {b('Análisis del sueño')}, fecha de inicio {b('en las últimas 18 horas')}, con los filtros Valor{' '}
              {b('no es En cama')} y {b('no es Despierto')} → {b('Obtener detalles de muestras de salud')}: {b('Duración')} →{' '}
              {b('Calcular estadísticas')} {b('Suma')}. Da igual si sale en horas, minutos o segundos: MyLife lo entiende.
            </li>
          </ol>
        </section>

        <section className="space-y-2">
          <h3 className="font-semibold">4. Enviar a MyLife</h3>
          <p className="text-muted">
            Añade {b('Obtener contenido de URL')} con la URL de abajo, método {b('POST')}, una cabecera {b('apikey')} y un cuerpo{' '}
            {b('JSON')} con {b('p_token')} (texto: tu clave) y los campos que tengas, cada uno con su resultado:{' '}
            {b('p_steps')}, {b('p_active_kcal')}, {b('p_resting_hr')}, {b('p_hrv_ms')} y {b('p_sleep')}. Los que no uses, déjalos fuera.
            La primera vez añade {b('Mostrar resultado')} al final para ver lo que se ha guardado.
          </p>
          <CopyRow label="URL" value={ingestHealthUrl(supabaseUrl)} />
          <CopyRow label="Cabecera apikey" value={supabasePublishableKey} />
          {token && <CopyRow label="p_token (tu clave)" value={token} />}
        </section>

        <section className="space-y-2">
          <h3 className="font-semibold">5. Automático (opcional)</h3>
          <p className="text-muted">
            En Atajos → {b('Automatización')} → {b('Hora del día')}, crea varias (p. ej. 8:00, 12:00, 18:00 y 22:00) con{' '}
            {b('Ejecutar inmediatamente')}. La de la mañana trae el sueño de la noche. iOS solo deja leer Salud con el iPhone
            desbloqueado, así que si está bloqueado a esa hora esa vez no se envía; el botón «Actualizar» siempre funciona.
          </p>
          <p className="text-muted">
            El sueño que mande el reloj rellena el check-in. Si lo escribes tú a mano, se queda el tuyo.
          </p>
        </section>

        <a href={runShortcutUrl(STEPS_SHORTCUT_NAME)} className="block w-full rounded-2xl bg-surface-2 py-3 text-center font-semibold text-cyan">
          Probar el Atajo
        </a>
      </div>
    </BottomSheet>
  )
}
