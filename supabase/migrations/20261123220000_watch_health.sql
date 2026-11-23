-- Apple Watch data through Apple Health. A web app cannot read Health, so the same iOS Shortcut that sends today's
-- steps (token in private.steps_tokens) now also sends last night's sleep, resting heart rate, heart rate variability
-- (HRV, SDNN) and active calories to public.ingest_health. ingest_steps keeps working for the steps-only Shortcut.
--
-- * Sleep goes into the check-in's own sleep_hours, so with the watch the check-in only needs mood and energy.
--   sleep_source remembers who wrote it: a value typed by hand (check-in or quick capture) is 'manual' and the watch
--   never overwrites it; the watch's own value is 'watch' and later syncs refresh it.
-- * Shortcuts are loose with numbers: every value arrives as text (a JSON number or a string, "7,5" or "7.5"), blanks
--   and out-of-range values (a day without samples often sends 0) are ignored, and the sleep total may come in hours,
--   minutes or seconds depending on how the Shortcut summed it.

alter table public.health_logs
  add column resting_hr smallint check (resting_hr between 25 and 220),
  add column hrv_ms smallint check (hrv_ms between 1 and 400),
  add column active_kcal smallint check (active_kcal between 0 and 10000),
  add column sleep_source text check (sleep_source in ('manual', 'watch'));

-- Everything typed so far was typed by hand.
update public.health_logs set sleep_source = 'manual' where sleep_hours is not null;

-- sleep_source is derived, never trusted from the client: 'watch' only inside ingest_health (which sets
-- mylife.health_source for its transaction), 'manual' for any other write that changes sleep_hours.
create or replace function private.health_log_sleep_source()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.sleep_hours is null then
    new.sleep_source := null;
  elsif tg_op = 'UPDATE' and new.sleep_hours is not distinct from old.sleep_hours then
    new.sleep_source := old.sleep_source;
  else
    new.sleep_source := case when current_setting('mylife.health_source', true) = 'watch' then 'watch' else 'manual' end;
  end if;
  return new;
end
$$;

create trigger health_logs_sleep_source
  before insert or update on public.health_logs
  for each row execute function private.health_log_sleep_source();

-- A number from a Shortcut, or null: accepts "7,5", "7.5", " 8432.0 "; anything else is null.
create or replace function private.health_number(p_value text)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select case when btrim(coalesce(p_value, '')) ~ '^-?[0-9]+([.,][0-9]+)?$'
              then replace(btrim(p_value), ',', '.')::numeric end
$$;

-- Sleep total in hours from hours (≤ 24), minutes (≤ 1440) or seconds (≤ 86400); null when empty or impossible.
create or replace function private.sleep_hours_from(p_value numeric)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select case
    when p_value is null or p_value <= 0 then null
    when p_value <= 24 then round(p_value, 1)
    when p_value <= 1440 then round(p_value / 60, 1)
    when p_value <= 86400 then round(p_value / 3600, 1)
  end
$$;

-- Called by the Shortcut (anon key + token). Every value is optional, at least one must be usable. Values land on
-- today in the user's timezone (last night's sleep belongs to the day you wake up). A value left out or unusable keeps
-- what the day already had.
create or replace function public.ingest_health(
  p_token text,
  p_steps text default null,
  p_sleep text default null,
  p_resting_hr text default null,
  p_hrv_ms text default null,
  p_active_kcal text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_date date;
  v_steps integer := round(private.health_number(p_steps))::integer;
  v_sleep numeric := private.sleep_hours_from(private.health_number(p_sleep));
  v_hr integer := round(private.health_number(p_resting_hr))::integer;
  v_hrv integer := round(private.health_number(p_hrv_ms))::integer;
  v_kcal integer := round(private.health_number(p_active_kcal))::integer;
  v_row public.health_logs;
begin
  if v_steps not between 0 and 200000 then v_steps := null; end if;
  if v_hr not between 25 and 220 then v_hr := null; end if;
  if v_hrv not between 1 and 400 then v_hrv := null; end if;
  if v_kcal not between 0 and 10000 then v_kcal := null; end if;
  if num_nonnulls(v_steps, v_sleep, v_hr, v_hrv, v_kcal) = 0 then
    raise exception 'no usable health values' using errcode = '22004';
  end if;

  update private.steps_tokens t
     set last_sync_at = now()
   where t.token_hash = pg_catalog.sha256(convert_to(coalesce(p_token, ''), 'UTF8'))
  returning t.user_id into v_user;
  if v_user is null then
    raise exception 'invalid health token' using errcode = '28000';
  end if;

  select (now() at time zone p.timezone)::date into v_date from public.profiles p where p.id = v_user;

  perform set_config('mylife.health_source', 'watch', true);
  insert into public.health_logs as h (user_id, date, steps, sleep_hours, resting_hr, hrv_ms, active_kcal, updated_at)
  values (v_user, v_date, v_steps, v_sleep, v_hr, v_hrv, v_kcal, now())
  on conflict (user_id, date) do update set
    steps = coalesce(excluded.steps, h.steps),
    sleep_hours = case when h.sleep_source = 'manual' then h.sleep_hours else coalesce(excluded.sleep_hours, h.sleep_hours) end,
    resting_hr = coalesce(excluded.resting_hr, h.resting_hr),
    hrv_ms = coalesce(excluded.hrv_ms, h.hrv_ms),
    active_kcal = coalesce(excluded.active_kcal, h.active_kcal),
    updated_at = excluded.updated_at
  returning * into v_row;
  perform set_config('mylife.health_source', '', true);

  return jsonb_build_object(
    'date', v_date,
    'steps', v_row.steps,
    'sleep_hours', v_row.sleep_hours,
    'sleep_source', v_row.sleep_source,
    'resting_hr', v_row.resting_hr,
    'hrv_ms', v_row.hrv_ms,
    'active_kcal', v_row.active_kcal
  );
end
$$;

revoke execute on function private.health_log_sleep_source(), private.health_number(text), private.sleep_hours_from(numeric)
  from public, anon, authenticated;
revoke execute on function public.ingest_health(text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.ingest_health(text, text, text, text, text, text) to anon;
