/** Answer of public.capture / public.quick_capture; `message` is what the app shows and Siri says. */
export interface CaptureResult {
  ok: boolean
  kind: 'task' | 'water' | 'weight' | 'sleep' | 'mood' | 'energy' | 'habit' | 'note' | 'empty' | 'too_long'
  message: string
}

export interface CaptureTokenStatus {
  connected: boolean
  last_used_at: string | null
}

/** Name of the iOS Shortcut; Siri runs it by saying its name ("Oye Siri, apunta en MyLife"). */
export const CAPTURE_SHORTCUT_NAME = 'Apunta en MyLife'

/** What to say after "Oye Siri," (the Shortcut's name, mid-sentence). */
export const SIRI_PHRASE = CAPTURE_SHORTCUT_NAME.charAt(0).toLowerCase() + CAPTURE_SHORTCUT_NAME.slice(1)

/** Endpoint the Shortcut posts to (PostgREST RPC public.quick_capture). */
export const quickCaptureUrl = (supabaseUrl: string) => `${supabaseUrl.replace(/\/+$/, '')}/rest/v1/rpc/quick_capture`

/** What can be said or typed, as understood by private.capture_for. */
export const CAPTURE_EXAMPLES: Array<{ say: string; does: string }> = [
  { say: 'Comprar pan mañana', does: 'Tarea para mañana (también «hoy», «pasado mañana», «el viernes»)' },
  { say: 'Urgente: pagar el alquiler', does: 'Tarea con prioridad alta' },
  { say: 'Agua · 2 vasos de agua', does: 'Suma vasos de agua a hoy' },
  { say: 'Peso 81,5', does: 'Peso de hoy' },
  { say: 'Dormí siete horas y media', does: 'Horas de sueño' },
  { say: 'Ánimo 4 · Energía 3', does: 'Ánimo y energía del 1 al 5' },
  { say: 'Hecho leer', does: 'Marca el hábito «Leer…» de hoy' },
  { say: 'Nota: hoy me he sentido genial', does: 'Nota en el check-in de hoy' },
]
