-- Weekly summary (Monday–Sunday in the user's timezone): habits, tasks, gym, health, money and XP in one jsonb.
-- The app shows it at /resumen; a reminder that opens /resumen gets the summary as its notification text.

create or replace function private.weekly_summary_for(p_user uuid, p_week_start date, p_days integer default 7)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tz text;
  v_today date;
  v_start date;
  v_end date;
  v_last date;
  v_habits jsonb;
  v_tasks jsonb;
  v_gym jsonb;
  v_health jsonb;
  v_money jsonb;
  v_xp integer;
begin
  select p.timezone into v_tz from public.profiles p where p.id = p_user;
  if v_tz is null then
    return null;
  end if;
  v_today := (now() at time zone v_tz)::date;
  -- any day of the week works: snap back to its Monday
  v_start := p_week_start - (extract(isodow from p_week_start)::integer - 1);
  v_end := v_start + 6;
  -- only the first p_days days (to compare a week in progress with the same days of the previous one),
  -- and never days after today
  v_last := least(v_start + greatest(1, least(p_days, 7)) - 1, v_end, v_today);

  -- habits: scheduled days since the habit existed (and before it was archived) vs days that reached the target
  with days as (
    select d::date as day from generate_series(v_start, v_last, interval '1 day') d
  ), scheduled as (
    select h.id, h.target_per_day, days.day
      from public.habits h
      join days on extract(isodow from days.day)::smallint = any (h.days_of_week)
     where h.user_id = p_user
       and days.day >= (h.created_at at time zone v_tz)::date
       and (h.archived_at is null or days.day < (h.archived_at at time zone v_tz)::date)
  )
  select jsonb_build_object(
           'scheduled', count(*),
           'done', count(*) filter (where coalesce(l.count, 0) >= s.target_per_day))
    into v_habits
    from scheduled s
    left join public.habit_logs l on l.habit_id = s.id and l.date = s.day;

  select jsonb_build_object(
           'done', count(*) filter (where (t.done_at at time zone v_tz)::date between v_start and v_last),
           'overdue', count(*) filter (where t.done_at is null and t.due_date < v_today))
    into v_tasks
    from public.tasks t
   where t.user_id = p_user;

  with w as (
    select w.id, w.started_at, w.ended_at
      from public.workouts w
     where w.user_id = p_user
       and w.ended_at is not null
       and (w.started_at at time zone v_tz)::date between v_start and v_last
  )
  select jsonb_build_object(
           'workouts', (select count(*) from w),
           'minutes', (select coalesce(round(sum(extract(epoch from w.ended_at - w.started_at)) / 60), 0) from w),
           'sets', (select count(*) from public.workout_sets s join w on w.id = s.workout_id),
           'volume_kg', (select coalesce(round(sum(s.reps * s.weight_kg)), 0)
                           from public.workout_sets s join w on w.id = s.workout_id),
           'prs', (select count(*) from public.xp_events x
                    where x.user_id = p_user and x.source = 'pr'
                      and (x.created_at at time zone v_tz)::date between v_start and v_last))
    into v_gym;

  select jsonb_build_object(
           'check_ins', count(*) filter (where h.sleep_hours is not null and h.mood is not null and h.energy is not null),
           'sleep_avg', round(avg(h.sleep_hours), 1),
           'mood_avg', round(avg(h.mood), 1),
           'energy_avg', round(avg(h.energy), 1),
           'water_avg', round(avg(h.water_glasses), 1),
           'steps_avg', round(avg(h.steps)),
           'steps_total', sum(h.steps),
           'weight', (select h2.weight_kg from public.health_logs h2
                       where h2.user_id = p_user and h2.weight_kg is not null and h2.date between v_start and v_last
                       order by h2.date desc limit 1),
           'weight_before', (select h3.weight_kg from public.health_logs h3
                              where h3.user_id = p_user and h3.weight_kg is not null and h3.date < v_start
                              order by h3.date desc limit 1))
    into v_health
    from public.health_logs h
   where h.user_id = p_user and h.date between v_start and v_last;

  -- money: booked transactions, transfers between own accounts left out (same rule as monthSummary in the app)
  with tx as (
    select t.amount, coalesce(c.kind, 'expense') as kind, c.id as category_id,
           coalesce(c.name, 'Sin categoría') as name, coalesce(c.icon, '📦') as icon
      from public.transactions t
      left join public.categories c on c.id = t.category_id
     where t.user_id = p_user and t.status = 'booked' and t.booking_date between v_start and v_last
  ), by_category as (
    select tx.name, tx.icon, -sum(tx.amount) as spent
      from tx
     where tx.kind = 'expense'
     group by tx.category_id, tx.name, tx.icon
    having -sum(tx.amount) > 0
     order by spent desc
     limit 3
  )
  select jsonb_build_object(
           'connected', exists (select 1 from public.bank_connections b where b.user_id = p_user),
           'spent', (select coalesce(-sum(tx.amount), 0) from tx where tx.kind = 'expense'),
           'income', (select coalesce(sum(tx.amount), 0) from tx where tx.kind = 'income'),
           'top', (select coalesce(jsonb_agg(jsonb_build_object('name', b.name, 'icon', b.icon, 'spent', b.spent)
                                             order by b.spent desc), '[]'::jsonb)
                     from by_category b))
    into v_money;

  select coalesce(sum(x.amount), 0)::integer into v_xp
    from public.xp_events x
   where x.user_id = p_user and (x.created_at at time zone v_tz)::date between v_start and v_last;

  return jsonb_build_object(
    'week_start', v_start,
    'week_end', v_end,
    'days_counted', greatest(0, v_last - v_start + 1),
    'habits', v_habits,
    'tasks', v_tasks,
    'gym', v_gym,
    'health', v_health,
    'money', v_money,
    'xp', v_xp
  );
end
$$;

-- The caller's own summary for the week that contains p_week_start (default: this week), first p_days days only.
create or replace function public.weekly_summary(p_week_start date default null, p_days integer default 7)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  return private.weekly_summary_for(
    v_user,
    coalesce(p_week_start,
             (select (now() at time zone p.timezone)::date from public.profiles p where p.id = v_user)),
    p_days);
end
$$;

-- Whole number with dots as thousands separators, the way the app writes amounts (2.340).
create or replace function private.format_int(p_value numeric)
returns text
language sql
immutable
set search_path = ''
as $$
  select replace(to_char(round(p_value), 'FM999,999,999,990'), ',', '.')
$$;

-- One-line notification text. On a Monday it sums up the week that just ended; any other day, the current one.
create or replace function private.weekly_summary_text(p_user uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date;
  v_s jsonb;
  v_parts text[] := '{}';
  v_scheduled integer;
  v_spent numeric;
  v_sleep numeric;
begin
  select (now() at time zone p.timezone)::date into v_today from public.profiles p where p.id = p_user;
  if v_today is null then
    return null;
  end if;
  v_s := private.weekly_summary_for(
    p_user, case when extract(isodow from v_today) = 1 then v_today - 7 else v_today end);

  v_parts := v_parts || ('🏋️ ' || (v_s #>> '{gym,workouts}')
                         || case when (v_s #>> '{gym,workouts}')::integer = 1 then ' entreno' else ' entrenos' end);
  v_scheduled := (v_s #>> '{habits,scheduled}')::integer;
  if v_scheduled > 0 then
    v_parts := v_parts || ('✅ ' || round(100.0 * (v_s #>> '{habits,done}')::integer / v_scheduled) || ' % hábitos');
  end if;
  v_sleep := (v_s #>> '{health,sleep_avg}')::numeric;
  if v_sleep is not null then
    v_parts := v_parts || ('😴 ' || replace(v_sleep::text, '.', ',') || ' h');
  end if;
  if (v_s #>> '{money,connected}')::boolean then
    v_spent := (v_s #>> '{money,spent}')::numeric;
    v_parts := v_parts || ('💸 ' || private.format_int(v_spent) || ' kr');
  end if;
  v_parts := v_parts || ('⭐ +' || private.format_int((v_s ->> 'xp')::numeric) || ' XP');
  return array_to_string(v_parts, ' · ');
end
$$;

-- Same as before, except that a reminder opening /resumen carries the summary as its text.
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
  select a.id, a.user_id, a.title,
         case when a.url = '/resumen' then coalesce(private.weekly_summary_text(a.user_id), a.body) else a.body end,
         a.url
    from advanced a;
end
$$;

revoke execute on function private.weekly_summary_for(uuid, date, integer), private.weekly_summary_text(uuid),
  private.format_int(numeric) from public, anon, authenticated;
revoke execute on function public.weekly_summary(date, integer) from public, anon;
grant execute on function public.weekly_summary(date, integer) to authenticated;
