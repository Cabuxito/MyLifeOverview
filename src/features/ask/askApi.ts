import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'

export interface ChatTurn {
  role: 'user' | 'assistant'
  content: string
}

/** Error codes returned by the `ask` Edge Function, in Spanish for the UI. */
const MESSAGES: Record<string, string> = {
  ai_not_configured: 'La IA aún no está activada: falta la clave de la API de Claude.',
  refused: 'Claude no ha querido responder a esta pregunta. Prueba a decirla de otra forma.',
  too_many_steps: 'La pregunta necesitaba demasiadas consultas. Prueba con algo más concreto.',
  too_long: 'La respuesta salía demasiado larga. Prueba con algo más concreto.',
  rate_limited: 'Demasiadas preguntas seguidas. Espera un minuto.',
  bad_request: 'La conversación es demasiado larga. Empieza una nueva.',
  unauthorized: 'Tu sesión ha caducado. Vuelve a entrar.',
  ai_error: 'Claude no ha respondido. Inténtalo en unos minutos.',
}

export class AskError extends Error {}

/** Sends the whole conversation (it lives only on this screen) and returns Claude's answer. */
export async function askYourLife(messages: ChatTurn[]): Promise<string> {
  const { data, error } = await supabase.functions.invoke<{ answer: string }>('ask', { body: { messages } })
  if (error) {
    let code = 'internal_error'
    if (error instanceof FunctionsHttpError) {
      const body = (await error.context.json().catch(() => ({}))) as { error?: string }
      code = body.error ?? code
    }
    throw new AskError(MESSAGES[code] ?? 'No se pudo contactar con la IA. Comprueba tu conexión.')
  }
  return data!.answer
}
