// MyLife mail: Gmail (Google) and Hotmail/Outlook.com (Microsoft Graph). Messages are read live and never
// stored; only the accounts and their OAuth tokens are (tokens in the private schema).
//   POST { action: "connect", provider }                + user JWT → authorization URL (opened in Safari)
//   GET  /mail/callback?code&state                                 → stores the account, redirects to the app
//   POST { action: "inbox" }                            + user JWT → latest inbox messages of every account
//   POST { action: "message", account_id, message_id }  + user JWT → one message as plain text
//   POST { action: "mark_read", account_id, message_id, read }     → read / unread
//   POST { action: "archive", account_id, message_id }             → out of the inbox (never deleted)
//   POST { action: "disconnect", account_id }                      → revokes (Google) and forgets the account
// Client ids and secrets are Edge Function secrets: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, MS_CLIENT_ID,
// MS_CLIENT_SECRET. Without them a provider answers `provider_not_configured`.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'
import {
  authUrl,
  byNewest,
  gmailBodyText,
  graphBodyText,
  isValidMessageId,
  mapGmailMessage,
  mapGraphMessage,
  MICROSOFT_AUTHORITY,
  MICROSOFT_SCOPES,
  signState,
  verifyState,
  type GmailMessage,
  type GraphMessage,
  type MailItem,
  type Provider,
} from './lib.ts'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SECRET_KEY')!
const APP_URL = 'https://mylife-nine-lake.vercel.app'
const CALLBACK_URL = `${SUPABASE_URL}/functions/v1/mail/callback`
const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me'
const GRAPH = 'https://graph.microsoft.com/v1.0/me'
const PAGE_SIZE = 25

const CLIENTS: Record<Provider, { id?: string; secret?: string }> = {
  google: { id: Deno.env.get('GOOGLE_CLIENT_ID'), secret: Deno.env.get('GOOGLE_CLIENT_SECRET') },
  microsoft: { id: Deno.env.get('MS_CLIENT_ID'), secret: Deno.env.get('MS_CLIENT_SECRET') },
}
const configured = (p: Provider) => Boolean(CLIENTS[p].id && CLIENTS[p].secret)

const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
const redirect = (query: string) =>
  new Response(null, { status: 302, headers: { Location: `${APP_URL}/correo-conectado.html?${query}` } })

class MailError extends Error {
  constructor(readonly code: string, readonly status = 502) {
    super(code)
  }
}

async function stateSecret(): Promise<string> {
  const { data, error } = await admin.rpc('mail_server_config')
  if (error) throw error
  const secret = (data as { mail_state_secret?: string }).mail_state_secret
  if (!secret) throw new Error('mail config incomplete')
  return secret
}

async function userFrom(req: Request): Promise<string | null> {
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return null
  const { data, error } = await admin.auth.getUser(token)
  return error || !data.user ? null : data.user.id
}

// ───────────── tokens ─────────────
interface Account {
  account_id: string
  provider: Provider
  email: string
  status: string
  refresh_token: string
  access_token: string | null
  access_expires_at: string | null
}

async function accountsOf(userId: string): Promise<Account[]> {
  const { data, error } = await admin.rpc('mail_accounts_for_user', { p_user: userId })
  if (error) throw error
  return (data ?? []) as Account[]
}

async function accountOf(userId: string, accountId: unknown): Promise<Account> {
  const account = (await accountsOf(userId)).find((a) => a.account_id === accountId)
  if (!account) throw new MailError('account_not_found', 404)
  if (account.status !== 'active') throw new MailError('account_expired', 409)
  return account
}

interface TokenResponse {
  access_token?: string
  refresh_token?: string
  expires_in?: number
  error?: string
}

async function tokenRequest(provider: Provider, params: Record<string, string>): Promise<TokenResponse> {
  const { id, secret } = CLIENTS[provider]
  const url = provider === 'google' ? 'https://oauth2.googleapis.com/token' : `${MICROSOFT_AUTHORITY}/token`
  const body = new URLSearchParams({ client_id: id!, client_secret: secret!, ...params })
  if (provider === 'microsoft') body.set('scope', MICROSOFT_SCOPES.join(' '))
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body })
  const data = (await res.json().catch(() => ({}))) as TokenResponse
  if (!res.ok) return { error: data.error ?? `http_${res.status}` }
  return data
}

const expiresAt = (seconds: number | undefined) => new Date(Date.now() + (seconds ?? 3600) * 1000).toISOString()

/** A valid access token, refreshed when it has less than a minute left. */
async function accessToken(account: Account): Promise<string> {
  if (account.access_token && account.access_expires_at && Date.parse(account.access_expires_at) > Date.now() + 60_000) {
    return account.access_token
  }
  if (!configured(account.provider)) throw new MailError('provider_not_configured', 503)
  const t = await tokenRequest(account.provider, { grant_type: 'refresh_token', refresh_token: account.refresh_token })
  if (!t.access_token) {
    // invalid_grant: revoked, expired or the password changed — only a new consent fixes it
    if (t.error === 'invalid_grant') {
      await admin.rpc('mail_mark_expired', { p_account: account.account_id, p_error: t.error })
      throw new MailError('account_expired', 409)
    }
    throw new MailError('provider_error')
  }
  const { error } = await admin.rpc('mail_store_token', {
    p_account: account.account_id,
    p_access_token: t.access_token,
    p_access_expires_at: expiresAt(t.expires_in),
    p_refresh_token: t.refresh_token ?? null,
  })
  if (error) throw error
  account.access_token = t.access_token
  return t.access_token
}

async function api<T>(account: Account, url: string, init: RequestInit = {}, retried = false): Promise<T> {
  const token = await accessToken(account)
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', ...(init.headers ?? {}) },
  })
  if (res.status === 401) {
    // a cached token the provider no longer accepts: refresh once; a second refusal means access was revoked
    if (!retried) {
      account.access_expires_at = null
      return api<T>(account, url, init, true)
    }
    await admin.rpc('mail_mark_expired', { p_account: account.account_id, p_error: 'unauthorized' })
    throw new MailError('account_expired', 409)
  }
  if (res.status === 404) throw new MailError('message_not_found', 404)
  if (res.status === 429) throw new MailError('rate_limited', 429)
  if (!res.ok) throw new MailError('provider_error')
  return (res.status === 204 || res.status === 202 ? undefined : await res.json()) as T
}

// ───────────── connect / callback ─────────────
async function connect(userId: string, provider: unknown): Promise<Response> {
  if (provider !== 'google' && provider !== 'microsoft') return json({ error: 'invalid_provider' }, 400)
  if (!configured(provider)) return json({ error: 'provider_not_configured' }, 503)
  const state = await signState(userId, provider, await stateSecret())
  return json({ url: authUrl(provider, CLIENTS[provider].id!, CALLBACK_URL, state) })
}

async function callback(req: Request): Promise<Response> {
  const params = new URL(req.url).searchParams
  const state = await verifyState(params.get('state') ?? '', await stateSecret())
  if (!state) return redirect('error=state')
  const { userId, provider } = state
  if (params.get('error') || !params.get('code')) return redirect(`error=denied&provider=${provider}`)
  if (!configured(provider)) return redirect(`error=server&provider=${provider}`)
  try {
    const t = await tokenRequest(provider, {
      grant_type: 'authorization_code',
      code: params.get('code')!,
      redirect_uri: CALLBACK_URL,
    })
    if (!t.access_token || !t.refresh_token) throw new Error(`token exchange failed: ${t.error ?? 'no refresh token'}`)
    const email = await addressOf(provider, t.access_token)
    const { error } = await admin.rpc('mail_save_account', {
      p_user: userId,
      p_provider: provider,
      p_email: email,
      p_refresh_token: t.refresh_token,
      p_access_token: t.access_token,
      p_access_expires_at: expiresAt(t.expires_in),
    })
    if (error) throw error
    return redirect(`ok=1&provider=${provider}`)
  } catch (err) {
    console.error('mail callback failed', err)
    return redirect(`error=server&provider=${provider}`)
  }
}

async function addressOf(provider: Provider, token: string): Promise<string> {
  const headers = { Authorization: `Bearer ${token}` }
  if (provider === 'google') {
    const res = await fetch(`${GMAIL}/profile`, { headers })
    const { emailAddress } = (await res.json()) as { emailAddress?: string }
    if (!emailAddress) throw new Error('no Gmail address')
    return emailAddress
  }
  const res = await fetch(`${GRAPH}?$select=mail,userPrincipalName`, { headers })
  const me = (await res.json()) as { mail?: string | null; userPrincipalName?: string | null }
  const email = me.mail || me.userPrincipalName
  if (!email) throw new Error('no Microsoft address')
  return email
}

// ───────────── inbox ─────────────
interface AccountInbox {
  account_id: string
  unread: number | null
  error: string | null
}

async function gmailInbox(account: Account): Promise<{ unread: number; items: MailItem[] }> {
  const [list, label] = await Promise.all([
    api<{ messages?: Array<{ id: string }> }>(account, `${GMAIL}/messages?maxResults=${PAGE_SIZE}&labelIds=INBOX`),
    api<{ messagesUnread?: number }>(account, `${GMAIL}/labels/INBOX`),
  ])
  const meta = 'format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date'
  const messages = await Promise.all(
    (list.messages ?? []).map((m) => api<GmailMessage>(account, `${GMAIL}/messages/${encodeURIComponent(m.id)}?${meta}`)),
  )
  return { unread: label.messagesUnread ?? 0, items: messages.map((m) => mapGmailMessage(m, account.account_id, account.email)) }
}

async function outlookInbox(account: Account): Promise<{ unread: number; items: MailItem[] }> {
  const select = 'id,subject,from,receivedDateTime,isRead,bodyPreview,inferenceClassification,webLink'
  const [list, folder] = await Promise.all([
    api<{ value?: GraphMessage[] }>(
      account,
      `${GRAPH}/mailFolders/inbox/messages?$top=${PAGE_SIZE}&$select=${select}&$orderby=receivedDateTime%20desc`,
    ),
    api<{ unreadItemCount?: number }>(account, `${GRAPH}/mailFolders/inbox?$select=unreadItemCount`),
  ])
  return { unread: folder.unreadItemCount ?? 0, items: (list.value ?? []).map((m) => mapGraphMessage(m, account.account_id)) }
}

async function inbox(userId: string): Promise<Response> {
  const accounts = await accountsOf(userId)
  const results = await Promise.all(
    accounts.map(async (account): Promise<{ status: AccountInbox; items: MailItem[] }> => {
      if (account.status !== 'active') {
        return { status: { account_id: account.account_id, unread: null, error: 'account_expired' }, items: [] }
      }
      try {
        const { unread, items } = account.provider === 'google' ? await gmailInbox(account) : await outlookInbox(account)
        return { status: { account_id: account.account_id, unread, error: null }, items }
      } catch (err) {
        if (!(err instanceof MailError)) console.error('inbox failed', account.provider, err)
        return {
          status: { account_id: account.account_id, unread: null, error: err instanceof MailError ? err.code : 'internal_error' },
          items: [],
        }
      }
    }),
  )
  return json({
    accounts: results.map((r) => r.status),
    messages: results.flatMap((r) => r.items).sort(byNewest),
    fetched_at: new Date().toISOString(),
  })
}

// ───────────── one message ─────────────
async function message(userId: string, body: Body): Promise<Response> {
  if (!isValidMessageId(body.message_id)) return json({ error: 'invalid_message' }, 400)
  const account = await accountOf(userId, body.account_id)
  const id = encodeURIComponent(body.message_id)
  if (account.provider === 'google') {
    const m = await api<GmailMessage>(account, `${GMAIL}/messages/${id}?format=full`)
    return json({ ...mapGmailMessage(m, account.account_id, account.email), text: gmailBodyText(m.payload) })
  }
  const select = 'id,subject,from,receivedDateTime,isRead,bodyPreview,inferenceClassification,webLink,body'
  const m = await api<GraphMessage>(account, `${GRAPH}/messages/${id}?$select=${select}`, {
    headers: { Prefer: 'outlook.body-content-type="text"' },
  })
  return json({ ...mapGraphMessage(m, account.account_id), text: graphBodyText(m) })
}

async function markRead(userId: string, body: Body): Promise<Response> {
  if (!isValidMessageId(body.message_id)) return json({ error: 'invalid_message' }, 400)
  const account = await accountOf(userId, body.account_id)
  const id = encodeURIComponent(body.message_id)
  const read = body.read !== false
  if (account.provider === 'google') {
    await api(account, `${GMAIL}/messages/${id}/modify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(read ? { removeLabelIds: ['UNREAD'] } : { addLabelIds: ['UNREAD'] }),
    })
  } else {
    await api(account, `${GRAPH}/messages/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isRead: read }),
    })
  }
  return json({ ok: true })
}

async function archive(userId: string, body: Body): Promise<Response> {
  if (!isValidMessageId(body.message_id)) return json({ error: 'invalid_message' }, 400)
  const account = await accountOf(userId, body.account_id)
  const id = encodeURIComponent(body.message_id)
  if (account.provider === 'google') {
    // Gmail's "Archivar": only the INBOX label goes, the message stays in "Todos"
    await api(account, `${GMAIL}/messages/${id}/modify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ removeLabelIds: ['INBOX'] }),
    })
  } else {
    await api(account, `${GRAPH}/messages/${id}/move`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ destinationId: 'archive' }),
    })
  }
  return json({ ok: true })
}

async function disconnect(userId: string, accountId: unknown): Promise<Response> {
  const account = (await accountsOf(userId)).find((a) => a.account_id === accountId)
  if (!account) return json({ error: 'account_not_found' }, 404)
  if (account.provider === 'google') {
    // best effort: the account is forgotten here either way
    await fetch('https://oauth2.googleapis.com/revoke', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token: account.refresh_token }),
    }).catch((err) => console.error('google revoke failed', err))
  }
  const { error } = await admin.rpc('mail_forget', { p_account: account.account_id })
  if (error) throw error
  return json({ ok: true })
}

interface Body {
  action?: string
  provider?: unknown
  account_id?: unknown
  message_id?: unknown
  read?: unknown
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  try {
    if (req.method === 'GET' && new URL(req.url).pathname.endsWith('/callback')) return await callback(req)
    if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

    const userId = await userFrom(req)
    if (!userId) return json({ error: 'unauthorized' }, 401)
    const body = (await req.json().catch(() => ({}))) as Body
    switch (body.action) {
      case 'connect':
        return await connect(userId, body.provider)
      case 'inbox':
        return await inbox(userId)
      case 'message':
        return await message(userId, body)
      case 'mark_read':
        return await markRead(userId, body)
      case 'archive':
        return await archive(userId, body)
      case 'disconnect':
        return await disconnect(userId, body.account_id)
      default:
        return json({ error: 'unknown_action' }, 400)
    }
  } catch (err) {
    if (err instanceof MailError) return json({ error: err.code }, err.status)
    console.error(err)
    return json({ error: 'internal_error' }, 500)
  }
})
