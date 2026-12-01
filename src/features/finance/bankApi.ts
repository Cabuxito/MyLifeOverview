import { FunctionsHttpError } from '@supabase/supabase-js'
import { safeExternalUrl } from '../../lib/safeUrl'
import { supabase } from '../../lib/supabase'

/** Error codes returned by the `bank` Edge Function, in Spanish for the UI. */
const MESSAGES: Record<string, string> = {
  bank_not_configured: 'La conexión con el banco aún no está activada.',
  bank_not_available: 'Nordea no está disponible ahora mismo. Inténtalo más tarde.',
  rate_limited: 'El banco limita las consultas. Se actualizará solo más tarde.',
  bank_error: 'El banco no ha respondido. Inténtalo en unos minutos.',
  not_connected: 'Primero conecta tu cuenta.',
  unauthorized: 'Tu sesión ha caducado. Vuelve a entrar.',
}

export class BankError extends Error {}

async function call<T>(action: string): Promise<T> {
  const { data, error } = await supabase.functions.invoke('bank', { body: { action } })
  if (error) {
    let code = 'internal_error'
    if (error instanceof FunctionsHttpError) {
      const body = (await error.context.json().catch(() => ({}))) as { error?: string }
      code = body.error ?? code
    }
    throw new BankError(MESSAGES[code] ?? 'No se pudo contactar con el banco. Comprueba tu conexión.')
  }
  return data as T
}

/** Bank authorization URL to open in Safari (MitID). Only a real web address is ever handed to the link. */
export async function startBankConnection(): Promise<string> {
  const url = safeExternalUrl((await call<{ url?: unknown }>('connect')).url)
  if (!url) throw new BankError('No se pudo preparar la conexión.')
  return url
}
export const syncBank = () => call<{ ok?: boolean; skipped?: boolean }>('sync')
export const disconnectBank = () => call<{ ok: boolean }>('disconnect')
