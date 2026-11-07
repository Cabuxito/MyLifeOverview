-- Hero chest and gear upgrades: the idle half of hero mode.
--
-- * While the hunter has energy they hunt on their own and fill a chest with shards (💠). Every real action (an XP
--   event of a life area, the same events that hit the boss) gives 24 h of energy, so the chest only fills for
--   someone who is living their routine. The chest holds at most 12 h of hunting and then stops, so opening it in
--   the morning and in the evening is the rhythm.
-- * Shards per hour = 10 + the hero's total damage bonus / 20: a stronger hunter fills it faster.
-- * Shards only buy gear upgrades (+1 … +5, costing 100 × the next level). Each level adds a fifth of the item's base
--   bonus, so +5 doubles it. Shards never turn into XP: the level stays a measure of real life.
-- Mirrors src/features/hero/heroLogic.ts (chestState, itemBonus, upgradeCost).

alter table public.heroes
  add column shards integer not null default 0 check (shards >= 0),
  add column chest_opened_at timestamptz not null default now();

alter table public.hero_items
  add column upgrade_level smallint not null default 0 check (upgrade_level between 0 and 5);

-- Upgraded bonuses (bonus_pct × (5 + level) / 5) stay whole numbers, here and in the app.
alter table public.game_items add constraint game_items_bonus_step check (bonus_pct % 5 = 0);

-- Same as in 20261107004610_hero.sql, with equipped items counting their upgrades: bonus_pct × (5 + level) / 5.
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
    from trained t
   order by t.sort_order
$$;

-- The chest as of now: when it was last opened, until when the hunter has energy (null: no action yet), the fill
-- rate, the cap, the shards ready to collect and the shards already owned. No row without a hero.
create or replace function private.hero_chest(p_user uuid)
returns table (opened_at timestamptz, energy_until timestamptz, shards_per_hour integer, cap_hours integer,
               ready integer, shards integer)
language sql
stable
security definer
set search_path = ''
as $$
  select h.chest_opened_at,
         en.until,
         r.rate,
         12,
         case when en.until is null then 0
              else floor(r.rate * greatest(0, least(12 * 3600,
                     extract(epoch from least(now(), en.until) - h.chest_opened_at))) / 3600)::integer
         end,
         h.shards
    from public.heroes h
    cross join lateral (
      select max(e.created_at) + interval '24 hours' as until
        from public.xp_events e
       where e.user_id = p_user
         and exists (select 1 from public.game_stats s where e.source = any (s.sources))
    ) en
    cross join lateral (
      select 10 + coalesce(sum(st.bonus_pct), 0)::integer / 20 as rate from private.hero_stats(p_user) st
    ) r
   where h.user_id = p_user
$$;

revoke execute on function private.hero_chest(uuid) from public, anon, authenticated;

-- ───────────────────────── API ─────────────────────────
create or replace function public.hero_chest()
returns table (opened_at timestamptz, energy_until timestamptz, shards_per_hour integer, cap_hours integer,
               ready integer, shards integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.heroes h where h.user_id = auth.uid()) then
    raise exception 'create a hero first' using errcode = 'P0002';
  end if;
  return query select * from private.hero_chest(auth.uid());
end
$$;

-- Collects the chest: its shards go to the hero and the next hunt starts now. Returns the shards collected.
create or replace function public.open_hero_chest()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ready integer;
begin
  -- the lock makes two taps (or two devices) collect the same hunt only once
  perform 1 from public.heroes h where h.user_id = auth.uid() for update;
  if not found then
    raise exception 'create a hero first' using errcode = 'P0002';
  end if;
  select c.ready into v_ready from private.hero_chest(auth.uid()) c;
  if v_ready = 0 then
    raise exception 'the chest is empty' using errcode = '23514';
  end if;
  update public.heroes set shards = shards + v_ready, chest_opened_at = now() where user_id = auth.uid();
  return v_ready;
end
$$;

-- Upgrades one owned item by a level, paying 100 × the new level in shards. Returns the new level.
create or replace function public.upgrade_hero_item(p_item text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_level integer;
  v_cost integer;
begin
  select hi.upgrade_level into v_level
    from public.hero_items hi where hi.user_id = auth.uid() and hi.item_code = p_item for update;
  if not found then
    raise exception 'item % not owned', p_item using errcode = 'P0002';
  end if;
  if v_level >= 5 then
    raise exception 'item % is already +5', p_item using errcode = '23514';
  end if;
  v_cost := 100 * (v_level + 1);
  update public.heroes set shards = shards - v_cost where user_id = auth.uid() and shards >= v_cost;
  if not found then
    raise exception 'not enough shards for % (needs %)', p_item, v_cost using errcode = '23514';
  end if;
  update public.hero_items set upgrade_level = v_level + 1 where user_id = auth.uid() and item_code = p_item;
  return v_level + 1;
end
$$;

revoke execute on function public.hero_chest(), public.open_hero_chest(), public.upgrade_hero_item(text)
  from public, anon;
grant execute on function public.hero_chest(), public.open_hero_chest(), public.upgrade_hero_item(text)
  to authenticated;
