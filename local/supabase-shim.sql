-- The parts of the Supabase platform our migrations rely on, recreated on plain PostgreSQL for local development.
-- Applied by local/db-reset.mjs before supabase/migrations/*.sql. Never used against the hosted project.

-- Extensions live in their own schema, as on Supabase (pgcrypto is a trusted extension, so the db owner can add it).
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- ── auth ──────────────────────────────────────────────────────────────
create schema if not exists auth;

create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  aud text,
  role text,
  email_confirmed_at timestamptz,
  last_sign_in_at timestamptz,
  raw_user_meta_data jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- PostgREST puts the verified JWT claims in request.jwt.claims; Supabase's helpers read them from there.
create or replace function auth.jwt() returns jsonb
language sql stable
as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
$$;

create or replace function auth.uid() returns uuid
language sql stable
as $$
  select nullif(coalesce(current_setting('request.jwt.claim.sub', true), auth.jwt() ->> 'sub'), '')::uuid
$$;

create or replace function auth.role() returns text
language sql stable
as $$
  select nullif(coalesce(current_setting('request.jwt.claim.role', true), auth.jwt() ->> 'role'), '')
$$;

grant usage on schema auth, extensions to anon, authenticated, service_role;
grant execute on all functions in schema auth to anon, authenticated, service_role;

-- ── Supabase's default privileges on public ───────────────────────────
-- New tables/functions are granted to the API roles by default; migrations then revoke what they must.
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;

-- ── pg_net / pg_cron stand-ins (not available on Windows builds) ──────
-- The reminders migration schedules a job that POSTs to the hosted Edge Function. Locally nothing runs on a
-- schedule: calls are only recorded (without headers, which carry the cron secret).
create schema if not exists net;
create table if not exists net.http_request_log (
  id bigserial primary key,
  url text not null,
  body jsonb,
  created timestamptz not null default now()
);
create or replace function net.http_post(
  url text,
  body jsonb default '{}'::jsonb,
  params jsonb default '{}'::jsonb,
  headers jsonb default '{}'::jsonb,
  timeout_milliseconds integer default 5000
) returns bigint
language sql
as $$
  insert into net.http_request_log (url, body) values (url, body) returning id
$$;

create schema if not exists cron;
create table if not exists cron.job (
  jobid bigserial primary key,
  jobname text unique not null,
  schedule text not null,
  command text not null
);
create or replace function cron.schedule(job_name text, schedule text, command text) returns bigint
language sql
as $$
  insert into cron.job (jobname, schedule, command) values (job_name, schedule, command)
  on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command
  returning jobid
$$;
