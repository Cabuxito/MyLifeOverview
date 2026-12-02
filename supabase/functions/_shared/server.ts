// What every Edge Function (bank, mail, push) needs at runtime: the service-role client, JSON answers with CORS,
// the redirect back to the app, the caller's user and the cron secret check. Pure helpers live in crypto.ts.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { safeEqual } from './crypto.ts'

export const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SECRET_KEY')!
export const APP_URL = 'https://mylife-nine-lake.vercel.app'

/** Service role: RLS does not apply, so every query must be limited to the caller's own rows. */
export const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

/** Answer to the browser's CORS preflight (OPTIONS). */
export const preflight = () => new Response('ok', { headers: CORS })

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

/** Back to one of the app's static pages, e.g. `appRedirect('banco-conectado.html', 'ok=1')`. */
export const appRedirect = (page: string, query: string) =>
  new Response(null, { status: 302, headers: { Location: `${APP_URL}/${page}?${query}` } })

/** The id of the signed-in user whose session token is in `Authorization: Bearer …`, or null. */
export async function userFrom(req: Request): Promise<string | null> {
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return null
  const { data, error } = await admin.auth.getUser(token)
  return error || !data.user ? null : data.user.id
}

/** True when the request carries the server's cron secret in `x-cron-secret` (pg_cron and one-off admin calls). */
export const hasCronSecret = (req: Request, secret: string) => safeEqual(req.headers.get('x-cron-secret') ?? '', secret)
