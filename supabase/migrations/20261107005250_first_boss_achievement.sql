-- Achievement for the first defeated boss of hero mode: unlocked once the user has claimed a boss's loot
-- (an xp_events row with source 'boss'). Same function as in 20261103161458_finance.sql plus that one rule.
-- Codes and thresholds mirror src/features/gamification/achievements.ts.
create or replace function public.check_achievements()
returns setof text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_today date;
  v_level integer;
  v_workouts integer;
  v_tasks integer;
  v_best_streak integer;
  v_checkins integer := 0;
  v_budget_months integer;
  v_day date;
  v_earned text[] := '{}';
begin
  if v_user is null then
    return;
  end if;
  select p.level, (now() at time zone p.timezone)::date into v_level, v_today from public.profiles p where p.id = v_user;
  if not found then
    return;
  end if;

  select count(*) into v_workouts
    from public.workouts w
   where w.user_id = v_user and w.ended_at is not null
     and exists (select 1 from public.workout_sets s where s.workout_id = w.id);

  select count(*) into v_tasks from public.xp_events e where e.user_id = v_user and e.source = 'task';
  select count(*) into v_budget_months from public.xp_events e where e.user_id = v_user and e.source = 'budget_month';

  -- today may still be pending, so a streak alive through yesterday counts too
  select coalesce(max(greatest(private.habit_streak(h.id, v_today), private.habit_streak(h.id, v_today - 1))), 0)
    into v_best_streak
    from public.habits h
   where h.user_id = v_user and h.archived_at is null;

  v_day := v_today;
  if not exists (
    select 1 from public.health_logs l
     where l.user_id = v_user and l.date = v_day and l.sleep_hours is not null and l.mood is not null and l.energy is not null
  ) then
    v_day := v_today - 1;
  end if;
  while v_checkins < 400 and exists (
    select 1 from public.health_logs l
     where l.user_id = v_user and l.date = v_day and l.sleep_hours is not null and l.mood is not null and l.energy is not null
  ) loop
    v_checkins := v_checkins + 1;
    v_day := v_day - 1;
  end loop;

  if exists (select 1 from public.xp_events e where e.user_id = v_user and e.source = 'habit') then
    v_earned := array_append(v_earned, 'first_habit');
  end if;
  if v_best_streak >= 7 then v_earned := array_append(v_earned, 'streak_7'); end if;
  if v_best_streak >= 30 then v_earned := array_append(v_earned, 'streak_30'); end if;
  if v_workouts >= 1 then v_earned := array_append(v_earned, 'first_workout'); end if;
  if v_workouts >= 10 then v_earned := array_append(v_earned, 'workouts_10'); end if;
  if v_workouts >= 50 then v_earned := array_append(v_earned, 'workouts_50'); end if;
  if v_workouts >= 100 then v_earned := array_append(v_earned, 'workouts_100'); end if;
  if exists (select 1 from public.xp_events e where e.user_id = v_user and e.source = 'pr') then
    v_earned := array_append(v_earned, 'first_pr');
  end if;
  if v_checkins >= 7 then v_earned := array_append(v_earned, 'checkins_7'); end if;
  if v_checkins >= 30 then v_earned := array_append(v_earned, 'checkins_30'); end if;
  if v_tasks >= 25 then v_earned := array_append(v_earned, 'tasks_25'); end if;
  if v_level >= 5 then v_earned := array_append(v_earned, 'level_5'); end if;
  if v_level >= 10 then v_earned := array_append(v_earned, 'level_10'); end if;
  if v_level >= 25 then v_earned := array_append(v_earned, 'level_25'); end if;
  if exists (select 1 from public.bank_connections bc where bc.user_id = v_user) then
    v_earned := array_append(v_earned, 'bank_connected');
  end if;
  if v_budget_months >= 3 then v_earned := array_append(v_earned, 'budget_3'); end if;
  if exists (select 1 from public.xp_events e where e.user_id = v_user and e.source = 'boss') then
    v_earned := array_append(v_earned, 'first_boss');
  end if;

  return query
  with inserted as (
    insert into public.achievements (user_id, code)
    select v_user, c from unnest(v_earned) as c
    on conflict (user_id, code) do nothing
    returning achievements.code
  )
  select i.code from inserted i;
end
$$;
