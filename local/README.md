# Local development stack (no Docker)

Runs MyLife against your own PostgreSQL 18 instead of the hosted Supabase project.

| Piece | Local stand-in |
| --- | --- |
| Postgres + RLS | your PostgreSQL 18, database `mylife_dev` |
| Supabase platform bits (`auth` schema, `auth.uid()`, API roles, default grants) | `local/supabase-shim.sql` |
| REST API | official PostgREST binary (`local/bin/postgrest.exe`, not committed) |
| Auth (email OTP) | `local/server.mjs` — supabase-js compatible `/auth/v1` with codes shown in the console and at `/dev/inbox` |
| `pg_cron` / `pg_net` | recorded no-ops (no scheduled pushes locally) |
| Storage (document files) | `local/fake-storage.mjs` — upload / signed URL / remove, files under `local/storage-data/` (gitignored), same own-folder rule as the bucket policies |
| Edge Functions / web push | not emulated |

## One-time setup

1. Download PostgREST v16.5 for Windows from the official releases into `local/bin/` (`postgrest.exe`).
2. Run, and type your `postgres` superuser password when psql asks (it is not stored):

   ```powershell
   powershell -ExecutionPolicy Bypass -File local\setup-db.ps1
   ```

   It creates dev-only roles (`mylife_admin`, `mylife_authenticator`, `anon`, `authenticated`, `service_role`) with
   random passwords and writes them plus a JWT secret to `local/.env` (gitignored).

## Every day

```bash
npm run local:db             # recreate mylife_dev and apply all migrations; writes .env.development.local
npm run local:seed-finance   # fake Nordea connection, 2 accounts and ~90 days of transactions for demo@mylife.test
npm run local:test-sql       # run supabase/tests/*_logic.sql locally
npm run local:server         # API on http://127.0.0.1:54321 (keep running)
npm run dev                  # app on http://localhost:5173, talking to the local API
```

Log in with any email; the 6-digit code appears in the `local:server` console and at
http://127.0.0.1:54321/dev/inbox. Delete `.env.development.local` to point `npm run dev` back at the hosted project.

Stop `local:server` before `local:db`: PostgREST keeps connections open and the dev roles cannot close them.
Recreating the database also invalidates the browser session (new user ids), so sign in again afterwards.
