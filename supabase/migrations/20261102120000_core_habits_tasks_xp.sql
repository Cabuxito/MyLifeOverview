-- Milestone 2: profiles, habits, habit logs, tasks, XP ledger and achievements.
-- XP is awarded only by triggers running in the `private` schema (not exposed through the Data API),
-- so clients can never write XP directly.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ───────────────────────── Levels ─────────────────────────
-- Reaching level n requires 50·(n-1)·n XP in total (0, 100, 300, 600, 1000, …).
-- Mirrors src/features/gamification/levels.ts.
create or replace function public.level_for_xp(xp integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select greatest(1, floor((1 + sqrt(1 + 4 * greatest(xp, 0) / 50.0)) / 2))::integer
$$;

-- ───────────────────────── Profiles ─────────────────────────
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 40),
  timezone text not null default 'Europe/Copenhagen',
  main_goal text check (char_length(main_goal) <= 120),
  xp_total integer not null default 0 check (xp_total >= 0),
  level integer not null default 1 check (level >= 1),
  created_at timestamptz not null default now()
);

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ───────────────────────── Habits ─────────────────────────
create table public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  icon text not null default '✅' check (char_length(icon) between 1 and 8),
  color text not null default 'lime' check (color in ('lime', 'cyan', 'pink', 'flame', 'violet')),
  -- ISO weekdays, 1 = Monday … 7 = Sunday
  days_of_week smallint[] not null default '{1,2,3,4,5,6,7}'
    check (cardinality(days_of_week) between 1 and 7 and days_of_week <@ '{1,2,3,4,5,6,7}'::smallint[]),
  target_per_day smallint not null default 1 check (target_per_day between 1 and 20),
  xp_reward smallint not null default 10 check (xp_reward between 1 and 50),
  sort_order integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
create index habits_user_active_idx on public.habits (user_id) where archived_at is null;

create table public.habit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  habit_id uuid not null references public.habits (id) on delete cascade,
  date date not null,
  count smallint not null default 1 check (count between 0 and 50),
  updated_at timestamptz not null default now(),
  unique (habit_id, date)
);
create index habit_logs_user_date_idx on public.habit_logs (user_id, date);

-- ───────────────────────── Tasks ─────────────────────────
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  notes text check (char_length(notes) <= 2000),
  due_date date,
  priority smallint not null default 2 check (priority between 1 and 3),
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index tasks_user_open_idx on public.tasks (user_id, due_date) where done_at is null;

-- ───────────────────────── XP ledger ─────────────────────────
create table public.xp_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  source text not null
    check (source in ('habit', 'habit_streak', 'task', 'workout', 'pr', 'health', 'achievement')),
  source_id text not null,
  amount integer not null check (amount > 0),
  created_at timestamptz not null default now(),
  unique (user_id, source, source_id)
);
create index xp_events_user_created_idx on public.xp_events (user_id, created_at desc);

create table public.achievements (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  code text not null check (code ~ '^[a-z0-9_]{1,40}$'),
  unlocked_at timestamptz not null default now(),
  primary key (user_id, code)
);

create or replace function private.award_xp(p_user uuid, p_source text, p_source_id text, p_amount integer)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.xp_events (user_id, source, source_id, amount)
  values (p_user, p_source, p_source_id, p_amount)
  on conflict (user_id, source, source_id) do nothing
$$;

create or replace function private.revoke_xp(p_user uuid, p_source text, p_source_id text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.xp_events where user_id = p_user and source = p_source and source_id = p_source_id
$$;

-- Keeps profiles.xp_total / level in sync with the ledger.
create or replace function private.apply_xp_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_delta integer;
begin
  if tg_op = 'INSERT' then
    v_user := new.user_id;
    v_delta := new.amount;
  else
    v_user := old.user_id;
    v_delta := -old.amount;
  end if;

  update public.profiles p
     set xp_total = greatest(0, p.xp_total + v_delta),
         level = public.level_for_xp(greatest(0, p.xp_total + v_delta))
   where p.id = v_user;
  return null;
end
$$;

create trigger xp_events_apply
  after insert or delete on public.xp_events
  for each row execute function private.apply_xp_event();

-- Consecutive scheduled days completed, ending at p_date. Unscheduled days neither count nor break the streak.
create or replace function private.habit_streak(p_habit uuid, p_date date)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_days smallint[];
  v_target smallint;
  v_day date := p_date;
  v_streak integer := 0;
  v_done boolean;
begin
  select days_of_week, target_per_day into v_days, v_target from public.habits where id = p_habit;
  if not found then
    return 0;
  end if;

  for i in 1..400 loop
    if extract(isodow from v_day)::smallint = any (v_days) then
      select coalesce(max(l.count), 0) >= v_target into v_done
        from public.habit_logs l
       where l.habit_id = p_habit and l.date = v_day;
      exit when not v_done;
      v_streak := v_streak + 1;
    end if;
    v_day := v_day - 1;
  end loop;
  return v_streak;
end
$$;

-- +xp_reward when a day's target is reached; +30 bonus on every 7th consecutive scheduled day.
-- Dropping back below the target revokes both (undo = delete the ledger rows).
create or replace function private.on_habit_log_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.habit_logs;
  v_habit public.habits;
  v_key text;
  v_was_done boolean := false;
  v_is_done boolean := false;
  v_streak integer;
begin
  if tg_op = 'DELETE' then
    v_row := old;
  else
    v_row := new;
  end if;

  select * into v_habit from public.habits where id = v_row.habit_id;
  if not found then
    return null; -- habit itself was deleted: earned XP stays
  end if;

  v_key := v_row.habit_id::text || ':' || v_row.date::text;
  if tg_op <> 'INSERT' then
    v_was_done := old.count >= v_habit.target_per_day;
  end if;
  if tg_op <> 'DELETE' then
    v_is_done := new.count >= v_habit.target_per_day;
  end if;

  if v_is_done and not v_was_done then
    perform private.award_xp(v_row.user_id, 'habit', v_key, v_habit.xp_reward);
    if extract(isodow from v_row.date)::smallint = any (v_habit.days_of_week) then
      v_streak := private.habit_streak(v_row.habit_id, v_row.date);
      if v_streak > 0 and v_streak % 7 = 0 then
        perform private.award_xp(v_row.user_id, 'habit_streak', v_key, 30);
      end if;
    end if;
  elsif v_was_done and not v_is_done then
    perform private.revoke_xp(v_row.user_id, 'habit', v_key);
    perform private.revoke_xp(v_row.user_id, 'habit_streak', v_key);
  end if;
  return null;
end
$$;

create trigger habit_logs_xp
  after insert or update of count or delete on public.habit_logs
  for each row execute function private.on_habit_log_change();

-- +5 / +10 / +15 XP for completing a low / normal / high priority task; un-completing revokes it.
create or replace function private.on_task_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.done_at is not null and (tg_op = 'INSERT' or old.done_at is null) then
    perform private.award_xp(new.user_id, 'task', new.id::text, 5 * new.priority);
  elsif tg_op = 'UPDATE' and new.done_at is null and old.done_at is not null then
    perform private.revoke_xp(new.user_id, 'task', new.id::text);
  end if;
  return null;
end
$$;

create trigger tasks_xp
  after insert or update of done_at on public.tasks
  for each row execute function private.on_task_change();

-- ───────────────────────── Privileges & RLS ─────────────────────────
revoke all on public.profiles, public.habits, public.habit_logs, public.tasks, public.xp_events, public.achievements
  from anon;

revoke insert, update, delete on public.profiles from authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, timezone, main_goal) on public.profiles to authenticated;

grant select, insert, update, delete on public.habits, public.habit_logs, public.tasks to authenticated;

revoke insert, update, delete on public.xp_events from authenticated;
grant select on public.xp_events to authenticated;

revoke update, delete on public.achievements from authenticated;
grant select, insert on public.achievements to authenticated;

alter table public.profiles enable row level security;
alter table public.habits enable row level security;
alter table public.habit_logs enable row level security;
alter table public.tasks enable row level security;
alter table public.xp_events enable row level security;
alter table public.achievements enable row level security;

create policy "profiles: read own" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "profiles: update own" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy "habits: own rows" on public.habits
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "habit_logs: own rows on own habits" on public.habit_logs
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.habits h where h.id = habit_id and h.user_id = (select auth.uid()))
  );

create policy "tasks: own rows" on public.tasks
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "xp_events: read own" on public.xp_events
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "achievements: read own" on public.achievements
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "achievements: unlock own" on public.achievements
  for insert to authenticated with check ((select auth.uid()) = user_id);
