// Shared helpers for the local development stack (see local/README.md).
import { createHmac, timingSafeEqual } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const LOCAL_DIR = dirname(fileURLToPath(import.meta.url))
export const ROOT = join(LOCAL_DIR, '..')
export const PG_BIN = 'C:\\Program Files\\PostgreSQL\\18\\bin'

export const DB_NAME = 'mylife_dev'
export const DB_HOST = '127.0.0.1'
export const DB_PORT = 5432
export const GATEWAY_PORT = 54321
export const POSTGREST_PORT = 54331

export function loadEnv() {
  const file = join(LOCAL_DIR, '.env')
  if (!existsSync(file)) {
    throw new Error('Falta local/.env. Ejecuta primero:  powershell -ExecutionPolicy Bypass -File local\\setup-db.ps1')
  }
  const env = {}
  for (const line of readFileSync(file, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const m = /^\s*([A-Z_]+)=(.*)$/.exec(line)
    if (m) env[m[1]] = m[2].trim()
  }
  for (const key of ['LOCAL_DB_ADMIN_PASSWORD', 'LOCAL_DB_AUTHENTICATOR_PASSWORD', 'LOCAL_JWT_SECRET']) {
    if (!env[key]) throw new Error(`local/.env no tiene ${key}. Vuelve a ejecutar local/setup-db.ps1`)
  }
  return env
}

export const adminConnection = (env, database = DB_NAME) => ({
  host: DB_HOST,
  port: DB_PORT,
  user: 'mylife_admin',
  password: env.LOCAL_DB_ADMIN_PASSWORD,
  database,
})

const b64url = (input) => Buffer.from(input).toString('base64url')

/** HS256 JWT, the format PostgREST and supabase-js expect. */
export function signJwt(payload, secret) {
  const head = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const body = b64url(JSON.stringify(payload))
  const sig = createHmac('sha256', secret).update(`${head}.${body}`).digest('base64url')
  return `${head}.${body}.${sig}`
}

export function verifyJwt(token, secret) {
  const parts = String(token ?? '').split('.')
  if (parts.length !== 3) return null
  const expected = createHmac('sha256', secret).update(`${parts[0]}.${parts[1]}`).digest()
  const given = Buffer.from(parts[2], 'base64url')
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'))
    if (typeof payload.exp === 'number' && payload.exp * 1000 < Date.now()) return null
    return payload
  } catch {
    return null
  }
}

const TEN_YEARS = 60 * 60 * 24 * 365 * 10

/** The local "publishable key": an anon-role JWT, like Supabase's legacy anon key. */
export function anonKey(env) {
  const iat = 1793577600 // fixed, so the key is stable across restarts
  return signJwt({ iss: 'mylife-local', role: 'anon', iat, exp: iat + TEN_YEARS }, env.LOCAL_JWT_SECRET)
}
