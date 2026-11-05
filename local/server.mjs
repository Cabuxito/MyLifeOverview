// Local stand-in for the hosted Supabase API on http://127.0.0.1:54321:
//   /rest/v1/*       → PostgREST (real RLS and grants, JWT-switched roles), started as a child process
//   /auth/v1/*       → minimal email-OTP auth compatible with supabase-js (codes shown in /dev/inbox and the console)
//   /functions/v1/mail → made-up Gmail / Hotmail inboxes (local/fake-mail.mjs)
//   /functions/v1/*  → otherwise not emulated (web push needs the hosted Edge Function and a real device)
//   /storage/v1/*    → files on disk under local/storage-data (local/fake-storage.mjs)
//   npm run local:server
import { spawn } from 'node:child_process'
import { randomInt, randomUUID } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import http from 'node:http'
import { join } from 'node:path'
import pg from 'pg'
import { handleFakeMail } from './fake-mail.mjs'
import { handleStorage } from './fake-storage.mjs'
import {
  adminConnection,
  DB_HOST,
  DB_NAME,
  DB_PORT,
  GATEWAY_PORT,
  LOCAL_DIR,
  loadEnv,
  PG_BIN,
  POSTGREST_PORT,
  signJwt,
  verifyJwt,
} from './lib.mjs'

const env = loadEnv()
const secret = env.LOCAL_JWT_SECRET
const db = new pg.Pool({ ...adminConnection(env), max: 3 })

const ACCESS_TTL = 60 * 60
const REFRESH_TTL = 60 * 60 * 24 * 30
const OTP_TTL_MS = 60 * 60 * 1000

// ── PostgREST ─────────────────────────────────────────────────────────
const confPath = join(LOCAL_DIR, 'bin', 'postgrest.local.conf')
writeFileSync(
  confPath,
  [
    `db-uri = "postgres://mylife_authenticator:${env.LOCAL_DB_AUTHENTICATOR_PASSWORD}@${DB_HOST}:${DB_PORT}/${DB_NAME}"`,
    'db-schemas = "public"',
    'db-anon-role = "anon"',
    `jwt-secret = "${secret}"`,
    `server-host = "127.0.0.1"`,
    `server-port = ${POSTGREST_PORT}`,
    'log-level = "warn"',
  ].join('\n'),
)
const postgrest = spawn(join(LOCAL_DIR, 'bin', 'postgrest.exe'), [confPath], {
  env: { ...process.env, PATH: `${PG_BIN};${process.env.PATH}` },
  stdio: ['ignore', 'inherit', 'inherit'],
})
postgrest.on('exit', (code) => {
  console.error(`PostgREST terminó (código ${code}).`)
  process.exit(1)
})
const stop = () => {
  postgrest.kill()
  process.exit(0)
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)

// ── auth ──────────────────────────────────────────────────────────────
const codes = new Map() // email → { code, expires }
const inbox = [] // newest first, for /dev/inbox

const toUser = (row) => ({
  id: row.id,
  aud: 'authenticated',
  role: 'authenticated',
  email: row.email,
  email_confirmed_at: row.email_confirmed_at,
  confirmed_at: row.email_confirmed_at,
  last_sign_in_at: row.last_sign_in_at,
  phone: '',
  app_metadata: { provider: 'email', providers: ['email'] },
  user_metadata: row.raw_user_meta_data ?? {},
  identities: [],
  is_anonymous: false,
  created_at: row.created_at,
  updated_at: row.updated_at,
})

function session(row) {
  const now = Math.floor(Date.now() / 1000)
  const sessionId = randomUUID()
  const claims = { sub: row.id, email: row.email, role: 'authenticated', aud: 'authenticated', session_id: sessionId }
  return {
    access_token: signJwt({ ...claims, iat: now, exp: now + ACCESS_TTL, iss: 'mylife-local' }, secret),
    token_type: 'bearer',
    expires_in: ACCESS_TTL,
    expires_at: now + ACCESS_TTL,
    // Stateless refresh token: survives server restarts, rejected once expired.
    refresh_token: signJwt({ typ: 'refresh', sub: row.id, sid: sessionId, iat: now, exp: now + REFRESH_TTL }, secret),
    user: toUser(row),
  }
}

const authError = (res, status, error_code, msg) => send(res, status, { code: status, error_code, msg })

async function handleAuth(req, res, path, query) {
  if (req.method === 'POST' && path === '/otp') {
    const { email } = await readJson(req)
    const normalized = String(email ?? '').trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) return authError(res, 400, 'validation_failed', 'Invalid email')
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
    codes.set(normalized, { code, expires: Date.now() + OTP_TTL_MS })
    inbox.unshift({ email: normalized, code, at: new Date().toISOString() })
    inbox.length = Math.min(inbox.length, 20)
    console.log(`\n  ✉  Código para ${normalized}: ${code}   (también en http://127.0.0.1:${GATEWAY_PORT}/dev/inbox)\n`)
    return send(res, 200, {})
  }

  if (req.method === 'POST' && path === '/verify') {
    const { email, token } = await readJson(req)
    const normalized = String(email ?? '').trim().toLowerCase()
    const entry = codes.get(normalized)
    if (!entry || entry.expires < Date.now() || entry.code !== String(token)) {
      return authError(res, 403, 'otp_expired', 'Token has expired or is invalid')
    }
    codes.delete(normalized)
    const { rows } = await db.query(
      `insert into auth.users (email, aud, role, email_confirmed_at, last_sign_in_at)
       values ($1, 'authenticated', 'authenticated', now(), now())
       on conflict (email) do update set last_sign_in_at = now(), updated_at = now()
       returning *`,
      [normalized],
    )
    return send(res, 200, session(rows[0]))
  }

  if (req.method === 'POST' && path === '/token' && query.get('grant_type') === 'refresh_token') {
    const { refresh_token } = await readJson(req)
    const claims = verifyJwt(refresh_token, secret)
    if (!claims || claims.typ !== 'refresh') return authError(res, 400, 'refresh_token_not_found', 'Invalid Refresh Token')
    const { rows } = await db.query('select * from auth.users where id = $1', [claims.sub])
    if (!rows[0]) return authError(res, 400, 'user_not_found', 'User not found')
    return send(res, 200, session(rows[0]))
  }

  const bearer = req.headers.authorization?.replace(/^Bearer\s+/i, '')
  const claims = verifyJwt(bearer, secret)

  if (req.method === 'GET' && path === '/user') {
    if (!claims?.sub || claims.role !== 'authenticated') return authError(res, 401, 'no_authorization', 'Invalid JWT')
    const { rows } = await db.query('select * from auth.users where id = $1', [claims.sub])
    return rows[0] ? send(res, 200, toUser(rows[0])) : authError(res, 404, 'user_not_found', 'User not found')
  }

  if (req.method === 'POST' && path === '/logout') {
    res.writeHead(204, CORS)
    return res.end()
  }

  return authError(res, 404, 'not_found', `Not emulated locally: ${req.method} /auth/v1${path}`)
}

// ── gateway ───────────────────────────────────────────────────────────
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, apikey, content-type, x-client-info, prefer, range, accept-profile, content-profile, x-supabase-api-version, accept',
  'Access-Control-Expose-Headers': 'content-range, content-location, x-supabase-api-version',
}

function send(res, status, body) {
  res.writeHead(status, { ...CORS, 'Content-Type': 'application/json' })
  res.end(JSON.stringify(body))
}

function readJson(req) {
  return new Promise((resolve) => {
    let raw = ''
    req.on('data', (c) => (raw += c))
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {})
      } catch {
        resolve({})
      }
    })
  })
}

function proxyToPostgrest(req, res, path) {
  const headers = { ...req.headers, host: `127.0.0.1:${POSTGREST_PORT}` }
  const upstream = http.request(
    { host: '127.0.0.1', port: POSTGREST_PORT, method: req.method, path, headers },
    (up) => {
      // PostgREST sends its own CORS headers; drop them so ours are the only ones (duplicates fail in browsers).
      const upstreamHeaders = Object.fromEntries(
        Object.entries(up.headers).filter(([name]) => !name.startsWith('access-control-')),
      )
      res.writeHead(up.statusCode ?? 502, { ...upstreamHeaders, ...CORS })
      up.pipe(res)
    },
  )
  upstream.on('error', (err) => send(res, 502, { message: `PostgREST no responde: ${err.message}` }))
  req.pipe(upstream)
}

function inboxPage(res) {
  const rows = inbox
    .map((m) => `<tr><td>${m.at.slice(11, 19)}</td><td>${m.email.replace(/[<>&"]/g, '')}</td><td><b>${m.code}</b></td></tr>`)
    .join('')
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
  res.end(`<!doctype html><meta charset="utf-8"><title>MyLife · bandeja local</title>
<meta http-equiv="refresh" content="3">
<body style="font-family:system-ui;background:#07090d;color:#f2f5f9;padding:24px">
<h1>Bandeja local (códigos de acceso)</h1>
<table cellpadding="8"><tr><th align="left">Hora (UTC)</th><th align="left">Email</th><th align="left">Código</th></tr>${rows || '<tr><td colspan="3">Vacía</td></tr>'}</table>`)
}

// Only accept requests once PostgREST answers, so the app never sees a burst of 502s while it boots.
async function waitForPostgrest(timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const up = await new Promise((resolve) => {
      http
        .get({ host: '127.0.0.1', port: POSTGREST_PORT, path: '/' }, (r) => {
          r.resume()
          resolve(true)
        })
        .on('error', () => resolve(false))
    })
    if (up) return
    await new Promise((r) => setTimeout(r, 250))
  }
  throw new Error(`PostgREST no respondió en ${timeoutMs / 1000} s`)
}
await waitForPostgrest()

http
  .createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', `http://127.0.0.1:${GATEWAY_PORT}`)
      if (req.method === 'OPTIONS') {
        // supabase-js adds headers over time (x-retry-count, …): allow whatever the preflight asks for.
        const requested = req.headers['access-control-request-headers']
        res.writeHead(204, requested ? { ...CORS, 'Access-Control-Allow-Headers': requested } : CORS)
        return res.end()
      }
      if (url.pathname.startsWith('/rest/v1')) {
        return proxyToPostgrest(req, res, url.pathname.slice('/rest/v1'.length) + url.search || '/')
      }
      if (url.pathname.startsWith('/auth/v1')) {
        return await handleAuth(req, res, url.pathname.slice('/auth/v1'.length), url.searchParams)
      }
      if (url.pathname === '/functions/v1/mail' && req.method === 'POST') {
        const claims = verifyJwt(req.headers.authorization?.replace(/^Bearer\s+/i, ''), secret)
        if (!claims?.sub) return send(res, 401, { error: 'unauthorized' })
        const [status, body] = await handleFakeMail(db, claims.sub, await readJson(req))
        return send(res, status, body)
      }
      if (url.pathname.startsWith('/functions/v1')) {
        return send(res, 501, { error: 'functions_not_available_locally' })
      }
      if (url.pathname.startsWith('/storage/v1')) {
        const path = url.pathname.slice('/storage/v1'.length)
        return await handleStorage({ req, res, url, path, db, secret, send, cors: CORS })
      }
      if (url.pathname === '/dev/inbox') return inboxPage(res)
      return send(res, 404, { message: 'not found' })
    } catch (err) {
      console.error(err)
      return send(res, 500, { message: 'local gateway error' })
    }
  })
  .listen(GATEWAY_PORT, '127.0.0.1', () => {
    console.log(`MyLife local API en http://127.0.0.1:${GATEWAY_PORT}  (PostgREST en :${POSTGREST_PORT}, base ${DB_NAME})`)
    console.log(`Bandeja de códigos: http://127.0.0.1:${GATEWAY_PORT}/dev/inbox`)
    console.log('LOCAL_STACK_READY')
  })
