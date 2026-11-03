// Fake Nordea data for the local demo user, so the finance screens can be built and tested without a bank:
// one connection (connected ~75 days ago), two accounts and ~90 days of Danish-looking transactions.
// Re-running replaces the previous fake data. The bank Edge Function is not emulated locally.
//   npm run local:seed-finance [email]
import pg from 'pg'
import { adminConnection, loadEnv } from './lib.mjs'

const email = (process.argv[2] ?? 'demo@mylife.test').toLowerCase()
const db = new pg.Client(adminConnection(loadEnv()))
await db.connect()

const { rows: users } = await db.query(
  `insert into auth.users (email, aud, role, email_confirmed_at) values ($1, 'authenticated', 'authenticated', now())
   on conflict (email) do update set email = excluded.email returning id`,
  [email],
)
const userId = users[0].id

await db.query('delete from public.subscriptions where user_id = $1', [userId])
await db.query('delete from public.bank_connections where user_id = $1', [userId])
const { rows: conns } = await db.query(
  `insert into public.bank_connections (user_id, aspsp_name, aspsp_country, valid_until, connected_at, last_synced_at)
   values ($1, 'Nordea', 'DK', now() + interval '105 days', now() - interval '75 days', now() - interval '2 hours')
   returning id`,
  [userId],
)
const connectionId = conns[0].id

const account = async (uid, name, last4, balance) =>
  (
    await db.query(
      `insert into public.bank_accounts (user_id, connection_id, external_uid, name, iban_last4, balance, balance_at)
       values ($1, $2, $3, $4, $5, $6, now() - interval '2 hours') returning id`,
      [userId, connectionId, `${uid}-${userId}`, name, last4, balance],
    )
  ).rows[0].id
const main = await account('demo-main', 'Lønkonto', '4821', 14382.55)
const savings = await account('demo-savings', 'Opsparing', '9930', 41250)

// Deterministic pseudo-random so every reset looks the same.
let seed = 7
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
const pick = (list) => list[Math.floor(rand() * list.length)]
const around = (base, spread) => -Math.round((base + (rand() - 0.5) * spread) * 100) / 100

const DAILY = [
  ['Dankort-nota NETTO 4521 København', 180, 160],
  ['Dankort-nota FØTEX Fisketorvet', 260, 220],
  ['Dankort-nota REMA 1000 Valby', 150, 120],
  ['Dankort-nota LIDL 2500', 120, 90],
  ['DSB App', 72, 40],
  ['Rejsekort Selvbetjening', 24, 8],
  ['Joe & The Juice', 65, 20],
  ['Wolt', 210, 120],
  ['Circle K 7032', 420, 200],
  ['MobilePay Mikkel', 150, 120],
  ['Matas Strøget', 189, 120],
  ['Too Good To Go', 39, 10],
]
const rows = []
const today = new Date()
const iso = (d) => d.toISOString().slice(0, 10)
for (let back = 89; back >= 0; back--) {
  const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - back, 12)
  const dom = day.getDate()
  if (dom === 1) {
    rows.push([main, iso(day), 28650, 'Lønoverførsel ACME ApS'])
    rows.push([main, iso(day), -9800, 'Husleje Boligforeningen 3B'])
    rows.push([main, iso(day), -3000, 'Overførsel til egen konto Opsparing'])
    rows.push([savings, iso(day), 3000, 'Overførsel fra egen konto Lønkonto'])
  }
  if (dom === 3) rows.push([main, iso(day), -114.99, 'NETFLIX.COM'])
  if (dom === 5) rows.push([main, iso(day), -129, 'Spotify AB'])
  if (dom === 6) rows.push([main, iso(day), -299, 'FITNESS WORLD'])
  if (dom === 8) rows.push([main, iso(day), -649.5, 'Betalingsservice Ørsted'])
  if (dom === 12) rows.push([main, iso(day), -199, 'Telia Danmark'])
  if (dom === 20) rows.push([main, iso(day), -1395, pick(['IKEA Gentofte', 'H&M Strøget', 'Elgiganten Fields'])])
  const purchases = rand() < 0.35 ? 0 : rand() < 0.7 ? 1 : 2
  for (let i = 0; i < purchases; i++) {
    const [text, base, spread] = pick(DAILY)
    rows.push([main, iso(day), around(base, spread), text])
  }
}

for (const [i, [accountId, date, amount, description]] of rows.entries()) {
  await db.query(
    `insert into public.transactions (user_id, account_id, external_id, booking_date, amount, description)
     values ($1, $2, $3, $4, $5, $6)`,
    [userId, accountId, `demo-${i}`, date, amount, description],
  )
}
await db.end()
console.log(`LOCAL_FINANCE_SEEDED: ${rows.length} movimientos para ${email}`)
