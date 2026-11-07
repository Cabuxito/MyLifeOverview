-- Boss trophies: every weekly boss beaten and claimed leaves a trophy that makes the hunter stronger for good.
--
-- * A trophy adds +5% to the stat that boss is weak to (game_bosses.weak_stat): beating the Sofa Sloth by training
--   makes Fuerza hit harder from then on.
-- * Bosses rotate, so the same one comes back: each win adds a star, up to 3 (+15%).
-- * Only claimed wins count (claim_boss_loot sets claimed_at), so undoing actions after the claim never takes a
--   trophy away.
-- * The bonus joins the stat bonus in private.hero_stats, so it reaches everything that reads it: boss damage, the
--   chest's rate and the dungeon's blow.
-- Mirrors src/features/hero/heroLogic.ts (TROPHY_MAX_STARS) and TrophiesCard.tsx.

-- One row per boss the hero has beaten and claimed: wins, the stat it boosts and the bonus.
create or replace function private.hero_trophies(p_user uuid)
returns table (boss_code text, wins integer, stat text, bonus_pct integer)
language sql
stable
security definer
set search_path = ''
as $$
  select b.code, count(*)::integer, b.weak_stat, 5 * least(count(*), 3)::integer
    from public.boss_encounters e
    join public.game_bosses b on b.code = e.boss_code
   where e.user_id = p_user and e.claimed_at is not null
   group by b.code, b.weak_stat
$$;

-- Same as in 20261107183108_hero_chest.sql, plus the trophies of that stat.
create or replace function private.hero_stats(p_user uuid)
returns table (stat text, xp integer, level integer, bonus_pct integer)
language sql
stable
security definer
set search_path = ''
as $$
  with trained as (
    select s.code, s.sort_order,
           coalesce((select sum(e.amount) from public.xp_events e
                      where e.user_id = p_user and e.source = any (s.sources)), 0)::integer as xp
      from public.game_stats s
  )
  select t.code,
         t.xp,
         public.level_for_xp(t.xp),
         5 * (public.level_for_xp(t.xp) - 1)
           + coalesce((select sum(i.bonus_pct * (5 + hi.upgrade_level) / 5) from public.heroes h
                         join public.game_items i on i.code in (h.weapon_code, h.armor_code, h.accessory_code)
                         join public.hero_items hi on hi.user_id = h.user_id and hi.item_code = i.code
                        where h.user_id = p_user and i.stat = t.code), 0)::integer
           + coalesce((select c.bonus_pct from public.heroes h
                         join public.game_classes c on c.code = h.class_code
                        where h.user_id = p_user and c.stat = t.code), 0)
           + coalesce((select sum(tr.bonus_pct) from private.hero_trophies(p_user) tr where tr.stat = t.code), 0)::integer
    from trained t
   order by t.sort_order
$$;

revoke execute on function private.hero_trophies(uuid) from public, anon, authenticated;

-- ───────────────────────── API ─────────────────────────
create or replace function public.hero_trophies()
returns table (boss_code text, wins integer, stat text, bonus_pct integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.heroes h where h.user_id = auth.uid()) then
    raise exception 'create a hero first' using errcode = 'P0002';
  end if;
  return query select * from private.hero_trophies(auth.uid());
end
$$;

revoke execute on function public.hero_trophies() from public, anon;
grant execute on function public.hero_trophies() to authenticated;
