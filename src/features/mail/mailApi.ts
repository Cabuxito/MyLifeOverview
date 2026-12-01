import { FunctionsHttpError } from '@supabase/supabase-js'
import { safeExternalUrl } from '../../lib/safeUrl'
import { supabase } from '../../lib/supabase'
import type { Inbox, MailMessage, MailProvider } from './mailLogic'

/** Error codes returned by the `mail` Edge Function, in Spanish for the UI. */
const MESSAGES: Record<string, string> = {
  provider_not_configured: 'La conexión con este correo aún no está activada.',
  account_expired: 'El permiso para leer este correo ha caducado. Vuelve a conectarlo.',
  account_not_found: 'Esta cuenta ya no está conectada.',
  message_not_found: 'Ese correo ya no está en la bandeja.',
  rate_limited: 'El proveedor limita las consultas. Inténtalo en un momento.',
  provider_error: 'El proveedor del correo no ha respondido. Inténtalo en unos minutos.',
  unauthorized: 'Tu sesión ha caducado. Vuelve a entrar.',
}

export class MailError extends Error {
  readonly code: string
  constructor(message: string, code: string) {
    super(message)
    this.code = code
  }
}

export const mailErrorMessage = (code: string | null) =>
  (code && MESSAGES[code]) || 'No se pudo leer el correo. Comprueba tu conexión.'

async function call<T>(action: string, body: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke('mail', { body: { action, ...body } })
  if (error) {
    let code = 'internal_error'
    if (error instanceof FunctionsHttpError) {
      const res = (await error.context.json().catch(() => ({}))) as { error?: string }
      code = res.error ?? code
    }
    throw new MailError(mailErrorMessage(code), code)
  }
  return data as T
}

/** Google / Microsoft authorization URL to open in Safari. */
export async function startMailConnection(provider: MailProvider): Promise<string> {
  const url = safeExternalUrl((await call<{ url?: unknown }>('connect', { provider })).url)
  // only a real web address is ever handed to the link
  if (!url) throw new MailError('No se pudo preparar la conexión.', 'invalid_url')
  return url
}
export const fetchInbox = () => call<Inbox>('inbox')
export const fetchMessage = (accountId: string, messageId: string) =>
  call<MailMessage>('message', { account_id: accountId, message_id: messageId })
export const markMessageRead = (accountId: string, messageId: string, read: boolean) =>
  call<{ ok: boolean }>('mark_read', { account_id: accountId, message_id: messageId, read })
export const archiveMessage = (accountId: string, messageId: string) =>
  call<{ ok: boolean }>('archive', { account_id: accountId, message_id: messageId })
export const disconnectMailAccount = (accountId: string) => call<{ ok: boolean }>('disconnect', { account_id: accountId })
