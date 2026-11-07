-- "Cofre lleno" push: once a hero's chest stops filling because it is full (12 h of hunting, see
-- 20261107183108_hero_chest.sql), the `push` Edge Function sends one notification to their devices, through the same
-- every-minute cron as reminders.
--
-- * One notification per filling: chest_notified_for remembers which opening (chest_opened_at) was announced, so
--   opening the chest arms the next one.
-- * Quiet hours: only between 08:00 and 22:00 in the user's timezone. A chest that fills at night is announced at 8.
-- * A chest that stops for lack of energy is not full and is not announced.

alter table public.heroes add column chest_notified_for timestamptz;

-- Called by the Edge Function (service role) every minute: returns the full chests not announced yet and marks them
-- announced in the same statement, so a chest is announced once even if two runs overlap.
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
     where h.chest_opened_at <= now() - interval '12 hours'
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
