-- Milestone 5: reminders delivered as web push.
-- Postgres decides *when* (next_fire_at, timezone/DST aware); the `push` Edge Function only sends.
-- Secrets (VAPID private key, cron secret) are created server-side and live in private.app_config,
-- which only the service role can read through the functions below.

-- ───────────────────────── Server config ─────────────────────────
create table private.app_config (
  key text primary key,
  value text not null,
  created_at timestamptz not null default now()
);

insert into private.app_config (key, value)
values ('cron_secret', encode(extensions.gen_random_bytes(32), 'hex'));

create or replace function public.push_server_config()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb)
    from private.app_config
   where key in ('vapid_public_key', 'vapid_private_key', 'cron_secret')
$$;

-- First caller wins, so concurrent cold starts agree on one key pair.
create or replace function public.push_server_init_vapid(p_public text, p_private text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into private.app_config (key, value)
  values ('vapid_public_key', p_public), ('vapid_private_key', p_private)
  on conflict (key) do nothing
$$;

revoke execute on function public.push_server_config() from public, anon, authenticated;
revoke execute on function public.push_server_init_vapid(text, text) from public, anon, authenticated;
grant execute on function public.push_server_config() to service_role;
grant execute on function public.push_server_init_vapid(text, text) to service_role;

-- ───────────────────────── Push subscriptions ─────────────────────────
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) between 40 and 200),
  auth text not null check (char_length(auth) between 10 and 100),
  user_agent text check (char_length(user_agent) <= 300),
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

-- ───────────────────────── Reminders ─────────────────────────
create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  body text check (char_length(body) <= 200),
  url text not null default '/' check (url ~ '^/[A-Za-z0-9/?=&_-]*$' and char_length(url) <= 100),
  kind text not null check (kind in ('once', 'daily', 'weekly', 'monthly')),
  time_of_day time,
  days_of_week smallint[] not null default '{}' check (days_of_week <@ '{1,2,3,4,5,6,7}'::smallint[]),
  day_of_month smallint check (day_of_month between 1 and 31),
  fire_at timestamptz,
  timezone text not null default 'Europe/Copenhagen' check (char_length(timezone) <= 64),
  active boolean not null default true,
  next_fire_at timestamptz,
  last_fired_at timestamptz,
  created_at timestamptz not null default now(),
  check (
    (kind = 'once' and fire_at is not null)
    or (kind = 'daily' and time_of_day is not null)
    or (kind = 'weekly' and time_of_day is not null and cardinality(days_of_week) > 0)
    or (kind = 'monthly' and time_of_day is not null and day_of_month is not null)
  )
);
create index reminders_due_idx on public.reminders (next_fire_at) where active and next_fire_at is not null;

-- Next moment strictly after p_after when the reminder should fire, or null if never again.
-- Local wall-clock times are converted with the reminder's timezone, so DST shifts are handled.
-- Mirrors nextFireAt in src/features/reminders/schedule.ts.
create or replace function public.reminder_next_fire(
  p_kind text,
  p_time time,
  p_days smallint[],
  p_day_of_month smallint,
  p_fire_at timestamptz,
  p_timezone text,
  p_after timestamptz
)
returns timestamptz
language plpgsql
stable
set search_path = ''
as $$
declare
  v_today date := (p_after at time zone p_timezone)::date;
  v_candidate timestamptz;
  v_month date;
  v_day date;
begin
  if p_kind = 'once' then
    return case when p_fire_at > p_after then p_fire_at end;
  end if;

  if p_kind in ('daily', 'weekly') then
    for i in 0..8 loop
      v_day := v_today + i;
      continue when p_kind = 'weekly' and not (extract(isodow from v_day)::smallint = any (p_days));
      v_candidate := (v_day + p_time) at time zone p_timezone;
      if v_candidate > p_after then
        return v_candidate;
      end if;
    end loop;
    return null;
  end if;

  if p_kind = 'monthly' then
    for i in 0..13 loop
      v_month := (date_trunc('month', v_today) + make_interval(months => i))::date;
      -- clamp the 31st to the last day of shorter months
      v_day := v_month + (least(p_day_of_month, extract(day from (v_month + interval '1 month - 1 day'))::int) - 1);
      v_candidate := (v_day + p_time) at time zone p_timezone;
      if v_candidate > p_after then
        return v_candidate;
      end if;
    end loop;
  end if;
  return null;
end
$$;

create or replace function private.on_reminder_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'unknown timezone %', new.timezone using errcode = 'check_violation';
  end if;
  new.next_fire_at := case
    when new.active then public.reminder_next_fire(
      new.kind, new.time_of_day, new.days_of_week, new.day_of_month, new.fire_at, new.timezone, now())
  end;
  return new;
end
$$;

create trigger reminders_schedule
  before insert or update of kind, time_of_day, days_of_week, day_of_month, fire_at, timezone, active
  on public.reminders
  for each row execute function private.on_reminder_write();

-- Called by the Edge Function (service role) every minute: returns due reminders and advances them
-- in the same statement, so a reminder is claimed once even if two runs overlap.
create or replace function public.claim_due_reminders(p_limit integer default 200)
returns table (reminder_id uuid, user_id uuid, title text, body text, url text)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  return query
  with due as (
    select r.id
      from public.reminders r
     where r.active and r.next_fire_at is not null and r.next_fire_at <= now()
     order by r.next_fire_at
     limit p_limit
       for update skip locked
  ), advanced as (
    update public.reminders r
       set last_fired_at = now(),
           next_fire_at = public.reminder_next_fire(
             r.kind, r.time_of_day, r.days_of_week, r.day_of_month, r.fire_at, r.timezone, now()),
           active = r.kind <> 'once'
      from due
     where r.id = due.id
    returning r.id, r.user_id, r.title, r.body, r.url
  )
  select a.id, a.user_id, a.title, a.body, a.url from advanced a;
end
$$;

revoke execute on function public.claim_due_reminders(integer) from public, anon, authenticated;
grant execute on function public.claim_due_reminders(integer) to service_role;

-- ───────────────────────── Privileges & RLS ─────────────────────────
revoke all on public.push_subscriptions, public.reminders from anon;
grant select, insert, update, delete on public.push_subscriptions to authenticated;
-- Column-level UPDATE: the schedule bookkeeping (next_fire_at, last_fired_at) is server-only.
-- Supabase grants table-wide UPDATE by default, which would override column grants, so drop it first.
revoke update on public.reminders from authenticated;
grant select, insert, delete on public.reminders to authenticated;
grant update (title, body, url, kind, time_of_day, days_of_week, day_of_month, fire_at, timezone, active)
  on public.reminders to authenticated;

alter table public.push_subscriptions enable row level security;
alter table public.reminders enable row level security;

create policy "push_subscriptions: own rows" on public.push_subscriptions
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "reminders: own rows" on public.reminders
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
