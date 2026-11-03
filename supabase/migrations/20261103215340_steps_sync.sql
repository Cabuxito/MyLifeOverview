-- Automatic steps. An iPhone web app cannot read Apple Health, so an iOS Shortcut reads today's step count
-- and posts it to public.ingest_steps with a per-user token. Only the token's SHA-256 is stored.

create table private.steps_tokens (
  user_id uuid primary key references auth.users (id) on delete cascade,
  token_hash bytea not null unique,
  created_at timestamptz not null default now(),
  last_sync_at timestamptz
);

-- New token for the caller (replaces the previous one). The plain token is only returned here, once.
create or replace function public.rotate_steps_token()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_token text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  insert into private.steps_tokens (user_id, token_hash)
  values (v_user, pg_catalog.sha256(convert_to(v_token, 'UTF8')))
  on conflict (user_id) do update set token_hash = excluded.token_hash, created_at = now(), last_sync_at = null;
  return v_token;
end
$$;

-- Whether the caller has a token and when the Shortcut last sent steps.
create or replace function public.steps_sync_status()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'connected', exists (select 1 from private.steps_tokens t where t.user_id = auth.uid()),
    'last_sync_at', (select t.last_sync_at from private.steps_tokens t where t.user_id = auth.uid())
  )
$$;

-- Called by the Shortcut (anon key + token). Sets today's steps in the user's own timezone.
-- p_steps is numeric because Shortcuts may serialize the sum as 8432.0.
create or replace function public.ingest_steps(p_token text, p_steps numeric)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_date date;
  v_steps integer := round(p_steps)::integer;
begin
  if v_steps is null then
    raise exception 'steps missing' using errcode = '22004';
  end if;
  update private.steps_tokens t
     set last_sync_at = now()
   where t.token_hash = pg_catalog.sha256(convert_to(coalesce(p_token, ''), 'UTF8'))
  returning t.user_id into v_user;
  if v_user is null then
    raise exception 'invalid steps token' using errcode = '28000';
  end if;

  select (now() at time zone p.timezone)::date into v_date from public.profiles p where p.id = v_user;

  insert into public.health_logs (user_id, date, steps, updated_at)
  values (v_user, v_date, v_steps, now())
  on conflict (user_id, date) do update set steps = excluded.steps, updated_at = excluded.updated_at;

  return jsonb_build_object('date', v_date, 'steps', v_steps);
end
$$;

revoke all on private.steps_tokens from public, anon, authenticated;
revoke execute on function public.rotate_steps_token(), public.steps_sync_status(), public.ingest_steps(text, numeric)
  from public, anon, authenticated;
grant execute on function public.rotate_steps_token(), public.steps_sync_status() to authenticated;
grant execute on function public.ingest_steps(text, numeric) to anon;
