-- Endless tower regression test. Expected result: ERROR "ALL_HERO_TOWER_TESTS_PASSED (rolled back)".
-- The tower is the damage past each weekly boss's health. To get exact numbers the test sets max_hp below the damage
-- dealt, so overflow = damage − max_hp is whatever each step needs.
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  today date := (now() at time zone 'Europe/Copenhagen')::date;
  h uuid;
  enc uuid;
  enc2 uuid;
  dmg int;
  t record;
  failed boolean;
begin
  -- throwaway users even where sign-ups are closed (see private.guard_signup)
  perform set_config('mylife.allow_signup', 'on', true);
  insert into auth.users (id, email, aud, role) values
    (a, 'a@test.invalid', 'authenticated', 'authenticated'),
    (b, 'b@test.invalid', 'authenticated', 'authenticated');

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  failed := false;
  begin
    perform * from public.hero_tower();
  exception when no_data_found then failed := true;
  end;
  assert failed, 'hero_tower needs a hero';

  insert into public.heroes (name, avatar_code, aura_code) values ('Ana', 'avatar_mage', 'aura_lime');
  -- a big week of tasks, so max_hp can be set well below the damage
  execute 'reset role';
  perform private.award_xp(a, 'task', 'week1', 2000);
  execute 'set local role authenticated';
  select id, damage into enc, dmg from public.boss_progress;
  assert dmg > 1000, format('tasks hit this week''s boss, got %s', dmg);

  -- A boss still standing sends nothing up the tower
  execute 'reset role';
  update public.boss_encounters set max_hp = dmg + 1 where id = enc;
  execute 'set local role authenticated';
  select * into t from public.hero_tower();
  assert t.damage = 0 and t.floors_cleared = 0 and t.floor_hp = 100 and t.floor_damage = 0 and t.claimable = 0,
    format('empty tower, got %s', t);
  failed := false;
  begin
    perform public.claim_tower_rewards();
  exception when check_violation then failed := true;
  end;
  assert failed, 'nothing to claim yet';

  -- 250 past the boss: floor 1 (100) cleared, 150 of floor 2's 200
  execute 'reset role';
  update public.boss_encounters set max_hp = dmg - 250 where id = enc;
  execute 'set local role authenticated';
  select * into t from public.hero_tower();
  assert t.damage = 250 and t.floors_cleared = 1 and t.floor_hp = 200 and t.floor_damage = 150 and t.floor_reward = 100,
    format('one floor cleared, got %s', t);
  assert t.claimable = 50, format('floor 1 pays 50, got %s', t.claimable);

  -- 300 past it: floors 1 and 2 cleared (100 + 200), 50 + 100 to claim
  execute 'reset role';
  update public.boss_encounters set max_hp = dmg - 300 where id = enc;
  execute 'set local role authenticated';
  select * into t from public.hero_tower();
  assert t.floors_cleared = 2 and t.floor_hp = 300 and t.floor_damage = 0 and t.claimable = 150,
    format('two floors, got %s', t);

  assert public.claim_tower_rewards() = 150, 'claim pays floors 1 and 2';
  assert (select shards from public.hero_chest()) = 150, 'shards added';
  select * into t from public.hero_tower();
  assert t.floors_claimed = 2 and t.claimable = 0, format('claimed, got %s', t);
  failed := false;
  begin
    perform public.claim_tower_rewards();
  exception when check_violation then failed := true;
  end;
  assert failed, 'floors are paid once';

  -- New hits past the boss keep climbing: one more high-priority task adds its damage to the overflow
  insert into public.tasks (title, priority, done_at) values ('Una más', 3, now()) returning id into h;
  assert (select damage from public.hero_tower()) > 300, 'a hit after the boss fell climbs the tower';

  -- Undoing it climbs back down; claimed floors stay claimed and pay nothing when cleared again
  update public.tasks set done_at = null where id = h;
  assert (select damage from public.hero_tower()) = 300, 'undone hit leaves the tower';
  execute 'reset role';
  update public.boss_encounters set max_hp = (select damage from public.boss_progress where id = enc) where id = enc;
  execute 'set local role authenticated';
  select * into t from public.hero_tower();
  assert t.floors_cleared = 0 and t.floors_claimed = 2 and t.claimable = 0, format('tower dropped, got %s', t);
  execute 'reset role';
  update public.boss_encounters set max_hp = (select damage from public.boss_progress where id = enc) - 300 where id = enc;
  execute 'set local role authenticated';
  assert (select claimable from public.hero_tower()) = 0, 're-cleared floors do not pay twice';

  -- Floor 3 (300 HP) pays 150 once cleared: 600 overflow
  execute 'reset role';
  update public.boss_encounters set max_hp = (select damage from public.boss_progress where id = enc) - 600 where id = enc;
  execute 'set local role authenticated';
  select * into t from public.hero_tower();
  assert t.floors_cleared = 3 and t.floor_hp = 400 and t.claimable = 150, format('floor 3, got %s', t);

  -- The tower sums every week: move this encounter to last week, and next week's boss adds its own overflow
  execute 'reset role';
  update public.boss_encounters set week_start = week_start - 7 where id = enc;
  execute 'set local role authenticated';
  insert into public.habits (name) values ('Leer') returning id into h;
  insert into public.habit_logs (habit_id, date, count) values (h, today, 1);
  select id into enc2 from public.boss_progress where id <> enc;
  assert enc2 is not null, 'a new week''s boss';
  assert (select damage from public.hero_tower()) = 600, 'a standing boss adds nothing';
  execute 'reset role';
  perform private.award_xp(a, 'task', 'week2', 2000);
  execute 'set local role authenticated';
  execute 'reset role';
  update public.boss_encounters set max_hp = (select damage from public.boss_progress where id = enc2) - 400 where id = enc2;
  execute 'set local role authenticated';
  select * into t from public.hero_tower();
  -- 1000 = 100 + 200 + 300 + 400: four floors, the fourth (200) waiting with the third (150)
  assert t.damage = 1000 and t.floors_cleared = 4 and t.floor_hp = 500 and t.floor_damage = 0 and t.claimable = 350,
    format('two weeks of overflow, got %s', t);

  -- Clients cannot mark floors as paid
  failed := false;
  begin
    update public.heroes set tower_claimed = 0;
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'client cannot reset claimed floors';

  -- Another user sees none of it
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  failed := false;
  begin
    perform public.claim_tower_rewards();
  exception when no_data_found then failed := true;
  end;
  assert failed, 'no hero, no tower';

  raise exception 'ALL_HERO_TOWER_TESTS_PASSED (rolled back)';
end
$$;
