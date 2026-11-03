-- Milestone 4: one health check-in per user per day, +10 XP when it is complete
-- (sleep hours, mood and energy filled in; weight, water and steps are optional extras).

create table public.health_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  weight_kg numeric(5, 2) check (weight_kg between 20 and 400),
  sleep_hours numeric(3, 1) check (sleep_hours between 0 and 24),
  sleep_quality smallint check (sleep_quality between 1 and 5),
  water_glasses smallint check (water_glasses between 0 and 40),
  steps integer check (steps between 0 and 200000),
  mood smallint check (mood between 1 and 5),
  energy smallint check (energy between 1 and 5),
  note text check (char_length(note) <= 500),
  updated_at timestamptz not null default now(),
  unique (user_id, date)
);

-- Mirrors isCompleteCheckIn in src/features/health/healthLogic.ts.
create or replace function private.on_health_log_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.health_logs;
  v_complete boolean := false;
begin
  if tg_op = 'DELETE' then
    v_row := old;
  else
    v_row := new;
    v_complete := new.sleep_hours is not null and new.mood is not null and new.energy is not null;
  end if;

  if tg_op = 'UPDATE' and old.date <> new.date then
    perform private.revoke_xp(old.user_id, 'health', old.date::text);
  end if;

  if v_complete then
    perform private.award_xp(v_row.user_id, 'health', v_row.date::text, 10);
  else
    perform private.revoke_xp(v_row.user_id, 'health', v_row.date::text);
  end if;
  return null;
end
$$;

create trigger health_logs_xp
  after insert or update or delete on public.health_logs
  for each row execute function private.on_health_log_change();

revoke all on public.health_logs from anon;
grant select, insert, update, delete on public.health_logs to authenticated;
alter table public.health_logs enable row level security;

create policy "health_logs: own rows" on public.health_logs
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
