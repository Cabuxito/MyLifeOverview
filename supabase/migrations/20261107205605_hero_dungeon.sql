-- Hero dungeon: endless stages the hunter fights through, on their own while hunting and by hand with blows earned
-- by real actions.
--
-- * The hunt is the chest's (20261107183108_hero_chest.sql): while the hunter has energy, up to 12 h per opening.
--   Every hunted hour also deals 6 blows in the dungeon, and opening the chest banks them, so the chest and the
--   dungeon stop together when the chest is full.
-- * A blow deals the hunter's power: 10 + the hero's total damage bonus / 10, so stats, class and upgrades all count.
-- * Every real action (an XP event of a life area, the same events that hit the boss and give energy) since the
--   dungeon opened gives 20 blows to deal by hand (dungeon_attack). Undoing the action takes its 20 back from the
--   blows still to come.
-- * Stage n has 50 × n HP and pays 5 × n shards (💠); every 10th stage is a guardian with double HP and double pay.
--   Cleared stages are paid with claim_dungeon_rewards(). Damage is never undone, so stages are never lost.
-- * Levels still only move with real life: the dungeon pays shards, never XP.
-- Mirrors src/features/hero/heroLogic.ts (dungeonProgress, stageHp, stageReward).

alter table public.heroes
  add column dungeon_started_at timestamptz not null default now(),
  add column dungeon_damage bigint not null default 0 check (dungeon_damage >= 0),
  add column dungeon_taps_used integer not null default 0 check (dungeon_taps_used >= 0),
  add column dungeon_claimed integer not null default 0 check (dungeon_claimed >= 0);

-- The current hunt: when the chest was last opened, until when the hunter has energy (null: no action yet) and the
-- seconds hunted since the opening, at most 12 h. Shared by the chest and the dungeon. No row without a hero.
create or replace function private.hero_hunt(p_user uuid)
returns table (opened_at timestamptz, energy_until timestamptz, hunted_seconds numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select h.chest_opened_at,
         en.until,
         case when en.until is null then 0
              else greatest(0, least(12 * 3600, extract(epoch from least(now(), en.until) - h.chest_opened_at)))
         end
    from public.heroes h
    cross join lateral (
      select max(e.created_at) + interval '24 hours' as until
        from public.xp_events e
       where e.user_id = p_user
         and exists (select 1 from public.game_stats s where e.source = any (s.sources))
    ) en
   where h.user_id = p_user
$$;

-- Same as in 20261107183108_hero_chest.sql, with the hunt read from private.hero_hunt.
create or replace function private.hero_chest(p_user uuid)
returns table (opened_at timestamptz, energy_until timestamptz, shards_per_hour integer, cap_hours integer,
               ready integer, shards integer)
language sql
stable
security definer
set search_path = ''
as $$
  select hu.opened_at,
         hu.energy_until,
         r.rate,
         12,
         floor(r.rate * hu.hunted_seconds / 3600)::integer,
         h.shards
    from private.hero_hunt(p_user) hu
    join public.heroes h on h.user_id = p_user
    cross join lateral (
      select 10 + coalesce(sum(st.bonus_pct), 0)::integer / 20 as rate from private.hero_stats(p_user) st
    ) r
$$;

-- Damage of one blow.
create or replace function private.hero_power(p_user uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select 10 + coalesce(sum(st.bonus_pct), 0)::integer / 10 from private.hero_stats(p_user) st
$$;

-- Damage dealt on its own during the current hunt, not banked yet: 6 blows per hunted hour.
create or replace function private.dungeon_idle_damage(p_user uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select floor(6 * private.hero_power(p_user) * hu.hunted_seconds / 3600)::bigint from private.hero_hunt(p_user) hu
$$;

create or replace function private.dungeon_stage_hp(p_stage integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case when p_stage % 10 = 0 then 100 * p_stage else 50 * p_stage end
$$;

create or replace function private.dungeon_stage_reward(p_stage integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case when p_stage % 10 = 0 then 10 * p_stage else 5 * p_stage end
$$;

-- The dungeon as of now: total damage (banked + this hunt's), stages cleared, the current stage's health, progress
-- and pay, stages already paid, shards waiting, the power of a blow, the blows dealt per hunted hour and the blows
-- left to deal by hand. No row without a hero.
create or replace function private.hero_dungeon(p_user uuid)
returns table (damage bigint, stages_cleared integer, stage integer, stage_hp integer, stage_damage integer,
               stage_reward integer, stages_claimed integer, claimable integer, power integer, idle_per_hour integer,
               taps_left integer, taps_used integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_hero public.heroes;
  v_power integer;
  v_damage bigint;
  v_rest bigint;
  v_cleared integer := 0;
  v_claimable integer := 0;
  v_earned integer;
begin
  select * into v_hero from public.heroes h where h.user_id = p_user;
  if not found then
    return;
  end if;
  v_power := private.hero_power(p_user);
  v_damage := v_hero.dungeon_damage + private.dungeon_idle_damage(p_user);

  v_rest := v_damage;
  while v_rest >= private.dungeon_stage_hp(v_cleared + 1) loop
    v_rest := v_rest - private.dungeon_stage_hp(v_cleared + 1);
    v_cleared := v_cleared + 1;
    if v_cleared > v_hero.dungeon_claimed then
      v_claimable := v_claimable + private.dungeon_stage_reward(v_cleared);
    end if;
  end loop;

  select 20 * count(*)::integer into v_earned
    from public.xp_events e
   where e.user_id = p_user
     and e.created_at >= v_hero.dungeon_started_at
     and exists (select 1 from public.game_stats s where e.source = any (s.sources));

  return query select
    v_damage,
    v_cleared,
    v_cleared + 1,
    private.dungeon_stage_hp(v_cleared + 1),
    v_rest::integer,
    private.dungeon_stage_reward(v_cleared + 1),
    v_hero.dungeon_claimed,
    v_claimable,
    v_power,
    6 * v_power,
    greatest(0, v_earned - v_hero.dungeon_taps_used),
    v_hero.dungeon_taps_used;
end
$$;

revoke execute on function private.hero_hunt(uuid), private.hero_power(uuid), private.dungeon_idle_damage(uuid),
  private.dungeon_stage_hp(integer), private.dungeon_stage_reward(integer), private.hero_dungeon(uuid)
  from public, anon, authenticated;

-- ───────────────────────── API ─────────────────────────
create or replace function public.hero_dungeon()
returns table (damage bigint, stages_cleared integer, stage integer, stage_hp integer, stage_damage integer,
               stage_reward integer, stages_claimed integer, claimable integer, power integer, idle_per_hour integer,
               taps_left integer, taps_used integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.heroes h where h.user_id = auth.uid()) then
    raise exception 'create a hero first' using errcode = 'P0002';
  end if;
  return query select * from private.hero_dungeon(auth.uid());
end
$$;

-- Deals p_taps blows by hand (the app sends a burst of taps at once) and returns the dungeon after them.
create or replace function public.dungeon_attack(p_taps integer)
returns table (damage bigint, stages_cleared integer, stage integer, stage_hp integer, stage_damage integer,
               stage_reward integer, stages_claimed integer, claimable integer, power integer, idle_per_hour integer,
               taps_left integer, taps_used integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dungeon record;
begin
  -- the lock makes two bursts (or two devices) spend the same blows only once
  perform 1 from public.heroes h where h.user_id = auth.uid() for update;
  if not found then
    raise exception 'create a hero first' using errcode = 'P0002';
  end if;
  select * into v_dungeon from private.hero_dungeon(auth.uid());
  if p_taps is null or p_taps < 1 or p_taps > v_dungeon.taps_left then
    raise exception 'cannot deal % blows (% left)', p_taps, v_dungeon.taps_left using errcode = '23514';
  end if;
  update public.heroes
     set dungeon_damage = dungeon_damage + p_taps * v_dungeon.power,
         dungeon_taps_used = dungeon_taps_used + p_taps
   where user_id = auth.uid();
  return query select * from private.hero_dungeon(auth.uid());
end
$$;

-- Pays every cleared stage not paid yet and returns the shards collected.
create or replace function public.claim_dungeon_rewards()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dungeon record;
begin
  -- the lock makes two taps (or two devices) pay the same stages only once
  perform 1 from public.heroes h where h.user_id = auth.uid() for update;
  if not found then
    raise exception 'create a hero first' using errcode = 'P0002';
  end if;
  select * into v_dungeon from private.hero_dungeon(auth.uid());
  if v_dungeon.claimable = 0 then
    raise exception 'no dungeon stages to claim' using errcode = '23514';
  end if;
  update public.heroes
     set shards = shards + v_dungeon.claimable, dungeon_claimed = v_dungeon.stages_cleared
   where user_id = auth.uid();
  return v_dungeon.claimable;
end
$$;

-- Same as in 20261107183108_hero_chest.sql, and it also banks the hunt's blows in the dungeon.
create or replace function public.open_hero_chest()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ready integer;
  v_idle bigint;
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
  v_idle := private.dungeon_idle_damage(auth.uid());
  update public.heroes
     set shards = shards + v_ready,
         dungeon_damage = dungeon_damage + v_idle,
         chest_opened_at = now()
   where user_id = auth.uid();
  return v_ready;
end
$$;

revoke execute on function public.hero_dungeon(), public.dungeon_attack(integer), public.claim_dungeon_rewards()
  from public, anon;
grant execute on function public.hero_dungeon(), public.dungeon_attack(integer), public.claim_dungeon_rewards()
  to authenticated;
