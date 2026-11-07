// Minimal stand-in for Supabase Storage (/storage/v1), enough for supabase-js upload / createSignedUrl / remove.
// Bytes are kept under local/storage-data/<bucket>/<path>; metadata rows go to storage.objects (see the shim).
// Access mirrors the "documents" policies: a signed-in user only reaches files whose first folder is their id.
import { createReadStream, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, normalize, sep } from 'node:path'
import { LOCAL_DIR, signJwt, verifyJwt } from './lib.mjs'

const ROOT = join(LOCAL_DIR, 'storage-data')

const storageError = (send, res, status, message) => send(res, status, { statusCode: String(status), error: 'Error', message })

function filePath(bucket, key) {
  const full = normalize(join(ROOT, bucket, key))
  if (!full.startsWith(ROOT + sep)) throw new Error('bad path')
  return full
}

const ownsKey = (claims, key) => Boolean(claims?.sub) && key.split('/')[0] === claims.sub

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

/** Handles /storage/v1/<path>. Returns true when it answered. */
export async function handleStorage({ req, res, url, path, db, secret, send, cors }) {
  const claims = verifyJwt(req.headers.authorization?.replace(/^Bearer\s+/i, ''), secret)
  const signed = path.match(/^\/object\/sign\/([^/]+)\/(.+)$/)

  // GET a signed URL: no session needed, the token is the permission
  if (req.method === 'GET' && signed) {
    const [, bucket, rawKey] = signed
    const key = decodeURIComponent(rawKey)
    const token = verifyJwt(url.searchParams.get('token') ?? '', secret)
    if (!token || token.url !== `${bucket}/${key}`) return storageError(send, res, 400, 'Invalid signature')
    const { rows } = await db.query('select metadata from storage.objects where bucket_id = $1 and name = $2', [bucket, key])
    const file = filePath(bucket, key)
    if (!rows[0] || !existsSync(file)) return storageError(send, res, 404, 'Object not found')
    res.writeHead(200, { ...cors, 'Content-Type': rows[0].metadata?.mimetype ?? 'application/octet-stream' })
    return createReadStream(file).pipe(res)
  }

  if (!claims?.sub) return storageError(send, res, 403, 'Invalid JWT')

  // POST /object/sign/<bucket>/<key>  { expiresIn }
  if (req.method === 'POST' && signed) {
    const [, bucket, rawKey] = signed
    const key = decodeURIComponent(rawKey)
    if (!ownsKey(claims, key)) return storageError(send, res, 400, 'Object not found')
    const { rows } = await db.query('select 1 from storage.objects where bucket_id = $1 and name = $2', [bucket, key])
    if (!rows[0]) return storageError(send, res, 400, 'Object not found')
    const body = JSON.parse((await readBody(req)).toString() || '{}')
    const now = Math.floor(Date.now() / 1000)
    const token = signJwt({ url: `${bucket}/${key}`, iat: now, exp: now + Number(body.expiresIn ?? 60) }, secret)
    return send(res, 200, { signedURL: `/object/sign/${bucket}/${encodeURIComponent(key).replace(/%2F/g, '/')}?token=${token}` })
  }

  // POST /object/<bucket>/<key>  (raw bytes; the app uploads ArrayBuffers)
  const object = path.match(/^\/object\/([^/]+)\/(.+)$/)
  if ((req.method === 'POST' || req.method === 'PUT') && object) {
    const [, bucket, rawKey] = object
    const key = decodeURIComponent(rawKey)
    if (!ownsKey(claims, key)) return storageError(send, res, 403, 'new row violates row-level security policy')
    const { rows: buckets } = await db.query('select * from storage.buckets where id = $1', [bucket])
    if (!buckets[0]) return storageError(send, res, 404, 'Bucket not found')
    const mimetype = String(req.headers['content-type'] ?? 'application/octet-stream').split(';')[0]
    if (buckets[0].allowed_mime_types && !buckets[0].allowed_mime_types.includes(mimetype)) {
      return storageError(send, res, 415, `mime type ${mimetype} is not supported`)
    }
    const bytes = await readBody(req)
    if (buckets[0].file_size_limit && bytes.length > Number(buckets[0].file_size_limit)) {
      return storageError(send, res, 413, 'The object exceeded the maximum allowed size')
    }
    const upsert = req.method === 'PUT' || req.headers['x-upsert'] === 'true'
    const { rows: existing } = await db.query('select id from storage.objects where bucket_id = $1 and name = $2', [bucket, key])
    if (existing[0] && !upsert) return storageError(send, res, 409, 'The resource already exists')
    const file = filePath(bucket, key)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, bytes)
    const { rows } = await db.query(
      `insert into storage.objects (bucket_id, name, owner, metadata) values ($1, $2, $3, $4)
       on conflict (bucket_id, name) do update set metadata = excluded.metadata, updated_at = now()
       returning id`,
      [bucket, key, claims.sub, { mimetype, size: bytes.length }],
    )
    return send(res, 200, { Id: rows[0].id, Key: `${bucket}/${key}` })
  }

  // DELETE /object/<bucket>  { prefixes: [...] }
  const bucketOnly = path.match(/^\/object\/([^/]+)$/)
  if (req.method === 'DELETE' && bucketOnly) {
    const bucket = bucketOnly[1]
    const { prefixes = [] } = JSON.parse((await readBody(req)).toString() || '{}')
    const removed = []
    for (const key of prefixes) {
      if (!ownsKey(claims, key)) continue
      const { rowCount } = await db.query('delete from storage.objects where bucket_id = $1 and name = $2', [bucket, key])
      if (rowCount) {
        rmSync(filePath(bucket, key), { force: true })
        removed.push({ name: key, bucket_id: bucket })
      }
    }
    return send(res, 200, removed)
  }

  return storageError(send, res, 404, `Not emulated locally: ${req.method} /storage/v1${path}`)
}
