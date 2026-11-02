// Runs every supabase/tests/*_logic.sql against the local database. Each test is a DO block that raises
// "ALL_..._PASSED (rolled back)" when every assertion holds, so nothing is persisted.
//   npm run local:test-sql
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import pg from 'pg'
import { adminConnection, loadEnv, ROOT } from './lib.mjs'

const env = loadEnv()
const dir = join(ROOT, 'supabase', 'tests')
const files = readdirSync(dir).filter((f) => f.endsWith('_logic.sql')).sort()
let failed = 0

for (const file of files) {
  const db = new pg.Client(adminConnection(env))
  await db.connect()
  try {
    await db.query(readFileSync(join(dir, file), 'utf8'))
    console.log(`  ✗ ${file}: finished without the success marker`)
    failed++
  } catch (err) {
    if (/^ALL_[A-Z_]+_PASSED/.test(err.message)) console.log(`  ✓ ${file}: ${err.message}`)
    else {
      console.log(`  ✗ ${file}: ${err.message}`)
      failed++
    }
  } finally {
    await db.end()
  }
}

console.log(failed ? `${failed} de ${files.length} fallaron` : `LOCAL_SQL_TESTS_PASSED (${files.length} archivos)`)
process.exit(failed ? 1 : 0)
