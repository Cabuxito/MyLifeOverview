# MyLife

A personal "life overview" Progressive Web App for iPhone: gym logging, daily health check-ins, habits and tasks, money, and push reminders. An optional hunter game grows from the same real activity on a screen of its own, out of the way of the daily screens.

Installed from Safari via **Share → Add to Home Screen**; runs full-screen, works offline and receives web push (iOS 16.4+).

## Stack

- Vite + React + TypeScript, React Router, Tailwind CSS v4
- `vite-plugin-pwa` (custom service worker in `src/sw.ts`: precache, offline navigation, push)
- TanStack Query with an IndexedDB-persisted cache (offline-first reads, queued writes)
- Supabase (email OTP auth, Postgres with RLS, Edge Functions + pg_cron for reminders)
- Vitest + Testing Library, oxlint
- Deployed on Vercel

## Getting started

```bash
npm install
cp .env.example .env.local   # fill in Supabase URL + publishable key
npm run dev
```

| Script | What it does |
| --- | --- |
| `npm run dev` | Dev server on http://localhost:5173 |
| `npm test` | Unit and component tests |
| `npm run lint` | oxlint |
| `npm run build` | Typecheck + production build (`dist/`) |
| `npm run verify:pwa` | Checks `dist/` is an installable iOS PWA (run after build) |
| `npm run generate-icons` | Regenerates PNG icons from `public/logo.svg` |

## Database

Migrations live in `supabase/migrations/`. XP is never written by the client: triggers in a `private`
schema (not exposed through the Data API) award and revoke rows in the `xp_events` ledger, and a trigger
on that ledger keeps `profiles.xp_total` / `level` in sync. `supabase/tests/db_logic.sql` checks the
XP rules and RLS isolation between two users and rolls everything back.

## Navigation

The tab bar holds the daily sections (Hoy, Gym, Hábitos, Salud, Dinero) and **Menú** (`/menu`), which lists every
screen grouped, with the game last under «Juego». The menu is built from the search index (`PAGES` in `src/features/search/searchLogic.ts`), and a test fails if a
screen is missing from it, so a new screen needs a `PAGES` entry and a menu group.

## Hero mode

`/cazador` (**Menú → Juego → Cazador**) turns the XP ledger into a hunter-themed RPG character (`supabase/migrations/20261107004610_hero.sql`). Stats are not stored:
each one is the lifetime XP of its life area (`game_stats.sources`: gym → Fuerza, habits → Disciplina, tasks → Enfoque,
check-ins → Vitalidad, finance months and savings goals → Fortuna, contacts → Carisma), levelled with the profile curve; each stat level adds +5% damage.
Every XP event hits the boss of the current ISO week (user timezone). The damage is snapshotted in `boss_hits` with the
gear and class of that moment and is deleted with its XP event, so undoing a habit undoes the hit. Missing a habit never
hurts. A defeated boss is claimed once with `claim_boss_loot` (an unowned item of at least its rarity, plus XP). Levels
unlock equipment slots, a class, harder boss tiers and cosmetics. Bosses, items, classes and cosmetics live in `game_*`
catalog tables, so new content ships as a migration. Original artwork generated with Higgsfield lives in `public/hero/`:
`bosses/`, `avatars/` (hunter portraits), `items/` and `classes/` (emblems), one `<code>.webp` per catalog row,
plus `gate.webp`, the chest (`chest.webp`, `chest_full.webp`) and the tower (`tower.webp`);
a test checks every boss, avatar, item and class seeded by the migration has its image, so new content needs its art. Portal and hunter ranks E→S map to boss tiers 1–6. The game stays on its own screen (`supabase/migrations/20261123213404_game_apart.sql` and the app around it): the daily screens use plain names and show no XP, hits or level-ups, while the level, the hunter titles (Despertado → Leyenda) and the achievements live on `/cazador`. `GameSync` keeps it current in the background (achievement checks and hero refreshes on every XP change). `supabase/tests/hero_logic.sql` covers damage, undo, loot, locks
and RLS.

The idle half (`supabase/migrations/20261107183108_hero_chest.sql`): while the hunter has energy they hunt on their own
and fill a chest with shards (💠). Every real action (an XP event of a life area) gives 24 h of energy; the chest holds
12 h of hunting and then stops, so opening it morning and evening is the rhythm. Shards per hour are 10 + the total damage
bonus / 20, and shards only buy gear upgrades (+1 … +5, 100 × the next level; +5 doubles an item's bonus). Shards never
become XP, so the level keeps measuring real life. Nothing ticks on the server: `hero_chest()` returns when the chest was
opened and until when the hunter has energy, the app fills the bar from that, and `open_hero_chest()` recomputes it.
`supabase/tests/hero_chest_logic.sql` covers energy, the cap, opening once, upgrades and RLS.
When the chest fills and the hunter switched the notice on (`heroes.chest_push`, off by default, on the chest card), the same
every-minute cron that sends reminders sends one "Cofre lleno" push
(`supabase/migrations/20261107193144_chest_push.sql`): `claim_full_chests()` returns full chests not announced yet and marks
them in the same statement, never between 22:00 and 08:00 in the user's timezone (a chest full at night is announced at 8).
A chest that stopped for lack of energy is not full and is not announced. `supabase/tests/chest_push_logic.sql` covers it.

The endless tower (`supabase/migrations/20261107192231_hero_tower.sql`): hits keep landing on a weekly boss after it
falls, so the damage past each boss's health is already in `boss_hits`. That overflow, summed over every week and never
reset, climbs a tower where floor *n* has 100 × *n* HP and pays 50 × *n* shards (`claim_tower_rewards()`). Undoing an
action can lower the tower; floors already paid are never paid again. `hero_tower()` does all the maths and the app only
displays it. `supabase/tests/hero_tower_logic.sql` covers overflow, floors, rewards, undo, several weeks and RLS.

The dungeon (`supabase/migrations/20261107205605_hero_dungeon.sql`): endless stages, each zone of 10 led by a portal
boss's art, stage *n* with 50 × *n* HP paying 5 × *n* shards and every 10th a guardian at double both. The hunter's blow
deals 10 + total bonus / 10. While hunting (the chest's hunt, so it stops when the chest is full) they deal 6 blows an
hour, banked when the chest is opened; by hand, every real action since the dungeon opened gives 20 blows to tap
(`dungeon_attack(n)`, and undoing the action takes them back from the next ones). The app shows taps at once and sends
them in bursts, recomputing stages with `dungeonProgress` (the same rules as `hero_dungeon()`); cleared stages are paid
with `claim_dungeon_rewards()`. `supabase/tests/hero_dungeon_logic.sql` covers idle and manual damage, guardians,
rewards, undo and RLS.

Boss trophies (`supabase/migrations/20261107211739_boss_trophies.sql`): every weekly boss beaten and claimed adds +5%
for good to the stat it is weak to, one star per win up to 3 (+15%). The bonus is part of `private.hero_stats`, so boss
damage, the chest's rate and the dungeon's blow all grow with it; claimed wins never go away. `hero_trophies()` feeds
the "Sala de trofeos" card. `supabase/tests/boss_trophies_logic.sql` covers stars, the cap, unclaimed weeks, undo and
RLS.

"Mientras no estabas": each device remembers when it last showed the hunter screen (`localStorage`, per user), and the
next visit replays the boss hits dealt since then, one by one, with the boss's health going down, then sums them up.

## Reminders and push

Postgres decides *when*: `public.reminder_next_fire` computes the next occurrence in the reminder's timezone
(DST-safe, the 31st clamps to short months) and `pg_cron` calls the `push` Edge Function every minute via
`pg_net`. The function claims due reminders atomically (`claim_due_reminders`) and sends encrypted web push.
The VAPID key pair and the cron secret are generated server-side and stored in `private.app_config`; only the
service role can read them. Push only goes to known push services. `supabase/tests/push_e2e.sql` runs the whole
pipeline against a sink endpoint.

## Steps from Apple Health

An installed iPhone web app cannot read Apple Health, so steps arrive through an iOS Shortcut named **MyLife Pasos**:
*Find Health Samples* (steps, today, grouped by day) → *Calculate Statistics* (sum) → *Get Contents of URL* POSTing
`{ "p_token", "p_steps" }` to `/rest/v1/rpc/ingest_steps` with the publishable key in the `apikey` header. The token is
generated in the app (**Salud → Pasos hoy → Conectar**); only its SHA-256 is stored, in `private.steps_tokens`.
`ingest_steps` writes `health_logs.steps` for today in the user's timezone. The **Actualizar** button runs the Shortcut via
`shortcuts://run-shortcut`; iOS only lets Shortcuts read Health while the iPhone is unlocked, so scheduled automations can miss
a run. `supabase/tests/steps_logic.sql` covers the token, the ingest and RLS.

With an Apple Watch the same Shortcut (same token) also posts last night's sleep, resting heart rate, HRV (SDNN) and active
calories to `/rest/v1/rpc/ingest_health` (`supabase/migrations/20261123220228_watch_health.sql`): `p_steps`, `p_sleep`,
`p_resting_hr`, `p_hrv_ms`, `p_active_kcal`, all optional. Every value arrives as text, so a JSON number, `"7,5"` and
`"7.5"` all work, while blanks and out-of-range values (a day without samples often sends 0) are ignored and keep what the day
had. Sleep may come in hours, minutes or seconds. Sleep lands in the check-in's own `sleep_hours`, and `sleep_source`
(`manual` / `watch`, set by a trigger, never by the client) makes a value typed by hand win: the watch never overwrites it.
The check-in form sends sleep only when it was edited there, so a stale form never wipes the watch's value.
**Cómo estás hoy** on Hoy (`src/features/health/readinessLogic.ts`) compares today's sleep, resting heart rate and HRV with
your own average of the previous 30 days (at least 7 days per metric). It suggests a hard, normal or easy day and stays hidden
without heart data. `supabase/tests/watch_health_logic.sql` covers parsing, partial syncs, the manual-wins rule and RLS.

## Pregúntale a tu vida (chat with Claude)

**Menú → Tu progreso → Pregúntale a tu vida** (`/preguntar`) answers questions about your own data with Claude
(`claude-opus-5-5`, adaptive thinking, effort `medium`). The app sends the conversation to the `ask` Edge Function
(`supabase/functions/ask`), which runs the Anthropic SDK tool runner with two read-only tools:

- `consultar_datos` reads one table with filters, a date range, an order and a limit, or groups rows and adds up columns
  server-side for totals. Only the tables and columns listed in `TABLES` (`supabase/functions/ask/lib.ts`) can be read: tasks,
  habits, gym, health, meals, money, people and documents (name, type and expiry only, never the files). Mail, reminders,
  the game and ids from other systems stay out.
- `resumen_semanal` calls `public.weekly_summary`.

Both run with the user's JWT, so RLS keeps every query to their own rows. The conversation lives only on the screen
(at most 10 questions) and nothing is stored. Today's date goes into the question, not the system prompt, so the prompt
cache holds. Each request logs its token usage (`ask usage`) in the function logs. The API key is the Edge Function secret
`ANTHROPIC_API_KEY`; without it the screen says the AI is not set up yet. No migration.

## Supabase auth setup

Login uses a typed 6-digit email code, not a magic link — an installed iOS PWA does not share storage with Safari, so a link would sign in Safari instead of the app. In the Supabase dashboard, **Authentication → Emails**, set the body of both **Confirm signup** (first login) and **Magic Link** (later logins) to show the code:

```html
<h2>Tu código de MyLife</h2>
<p style="font-size:28px;letter-spacing:6px"><b>{{ .Token }}</b></p>
<p>Caduca en 1 hora.</p>
```

## Roadmap

1. ✅ Scaffold, PWA shell, dark theme, tab bar, OTP login
2. ✅ Database schema, habits & tasks, XP/levels engine, Today dashboard
3. ✅ Gym: routines, live workout logging (offline), PRs, progress charts
4. ✅ Health check-in and charts
5. ✅ Reminders with scheduled web push
6. ✅ Achievements, animations, data export, polish

7. ✅ Hero mode: weekly boss, stats from real activity, loot and level unlocks

Later: finances via Danish open banking, Gmail/Calendar summary.
