-- Endless tower: once the week's boss falls, the rest of the week still counts. Every hit keeps landing on the week's
-- encounter (private.hit_boss never stops at 0 HP), so the damage past a boss's health is already in boss_hits; the
-- tower is that overflow, summed over every week, never reset.
--
-- * Floor n has 100 × n HP, so each floor takes longer than the last and the tower never ends.
-- * Clearing floor n is worth 50 × n shards (💠), claimed with claim_tower_rewards().
-- * Undoing an action undoes its hit and so its overflow: the tower can go down, but floors already claimed stay
--   claimed and pay nothing again when they are cleared once more.
-- The app (src/features/hero/TowerCard.tsx) only displays what hero_tower() returns.

alter table public.heroes
  add column tower_claimed integer not null default 0 check (tower_claimed >= 0);

-- The tower as of now: overflow damage, floors cleared, the current floor's health, progress and reward, floors
-- already paid and the shards waiting to be claimed. No row without a hero.
create or replace function private.hero_tower(p_user uuid)
returns table (damage integer, floors_cleared integer, floor_hp integer, floor_damage integer, floor_reward integer,
               floors_claimed integer, claimable integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_damage integer;
  v_rest integer;
  v_floors integer := 0;
  v_claimed integer;
begin
  select h.tower_claimed into v_claimed from public.heroes h where h.user_id = p_user;
  if not found then
    return;
  end if;

  select coalesce(sum(greatest(0, d.total - e.max_hp)), 0)::integer into v_damage
    from public.boss_encounters e
    cross join lateral (
      select coalesce(sum(bh.damage), 0)::integer as total from public.boss_hits bh where bh.encounter_id = e.id
    ) d
   where e.user_id = p_user;

  v_rest := v_damage;
  while v_rest >= 100 * (v_floors + 1) loop
    v_rest := v_rest - 100 * (v_floors + 1);
    v_floors := v_floors + 1;
  end loop;

  return query select
    v_damage,
    v_floors,
    100 * (v_floors + 1),
    v_rest,
    50 * (v_floors + 1),
    v_claimed,
    -- 50 × (claimed+1) + … + 50 × floors
    case when v_floors > v_claimed then 25 * (v_floors * (v_floors + 1) - v_claimed * (v_claimed + 1)) else 0 end;
end
$$;

revoke execute on function private.hero_tower(uuid) from public, anon, authenticated;

-- ───────────────────────── API ─────────────────────────
create or replace function public.hero_tower()
returns table (damage integer, floors_cleared integer, floor_hp integer, floor_damage integer, floor_reward integer,
               floors_claimed integer, claimable integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.heroes h where h.user_id = auth.uid()) then
    raise exception 'create a hero first' using errcode = 'P0002';
  end if;
  return query select * from private.hero_tower(auth.uid());
end
$$;

-- Pays every cleared floor not paid yet and returns the shards collected.
create or replace function public.claim_tower_rewards()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tower record;
begin
  -- the lock makes two taps (or two devices) pay the same floors only once
  perform 1 from public.heroes h where h.user_id = auth.uid() for update;
  if not found then
    raise exception 'create a hero first' using errcode = 'P0002';
  end if;
  select * into v_tower from private.hero_tower(auth.uid());
  if v_tower.claimable = 0 then
    raise exception 'no tower floors to claim' using errcode = '23514';
  end if;
  update public.heroes
     set shards = shards + v_tower.claimable, tower_claimed = v_tower.floors_cleared
   where user_id = auth.uid();
  return v_tower.claimable;
end
$$;

revoke execute on function public.hero_tower(), public.claim_tower_rewards() from public, anon;
grant execute on function public.hero_tower(), public.claim_tower_rewards() to authenticated;
