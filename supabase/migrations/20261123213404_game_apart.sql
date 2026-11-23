-- The game lives apart from the day-to-day app: the hunter keeps growing from real activity on its own screen
-- (/cazador), but nothing about it reaches the daily notifications unless asked for.
--
-- * "Cofre lleno" push becomes opt-in: heroes.chest_push (off by default), switched on the hunter's chest card.
-- * The Sunday summary text drops its "⭐ +N XP" part. The summary jsonb still carries xp for the game.
-- Nothing is deleted: XP, bosses, chests and achievements keep working as before.

alter table public.heroes add column chest_push boolean not null default false;

grant update (chest_push) on public.heroes to authenticated;

-- Same as 20261107193144_chest_push.sql, only for hunters who turned the notice on.
create or replace function public.claim_full_chests(p_limit integer default 200)
returns table (user_id uuid, ready integer)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  return query
  with candidates as (
    select h.user_id, h.chest_opened_at
      from public.heroes h
      join public.profiles p on p.id = h.user_id
     where h.chest_push
       and h.chest_opened_at <= now() - interval '12 hours'
       and h.chest_notified_for is distinct from h.chest_opened_at
       and (now() at time zone p.timezone)::time >= time '08:00'
       and (now() at time zone p.timezone)::time < time '22:00'
     order by h.chest_opened_at
     limit p_limit
       for update of h skip locked
  ), full_chests as (
    -- full = the hunter still had energy when the 12 h ran out
    select c.user_id, c.chest_opened_at, ch.ready
      from candidates c
      cross join lateral private.hero_chest(c.user_id) ch
     where ch.energy_until >= c.chest_opened_at + interval '12 hours'
  ), marked as (
    update public.heroes h
       set chest_notified_for = f.chest_opened_at
      from full_chests f
     where h.user_id = f.user_id
    returning h.user_id
  )
  select f.user_id, f.ready from full_chests f join marked m on m.user_id = f.user_id;
end
$$;

revoke execute on function public.claim_full_chests(integer) from public, anon, authenticated;
grant execute on function public.claim_full_chests(integer) to service_role;

-- Same as 20261105185716_weekly_summary.sql without the XP part.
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
  return array_to_string(v_parts, ' · ');
end
$$;
