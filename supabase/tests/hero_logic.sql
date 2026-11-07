-- Hero, weekly boss and loot regression test. Expected result: ERROR "ALL_HERO_TESTS_PASSED (rolled back)".
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  today date := (now() at time zone 'Europe/Copenhagen')::date;
  h uuid;
  w uuid;
  bench uuid;
  enc uuid;
  dmg int;
  n int;
  xp int;
  item text;
  item_rarity text;
  codes text[];
  failed boolean;
  err text;
begin
  -- throwaway users even where sign-ups are closed (see private.guard_signup)
  perform set_config('mylife.allow_signup', 'on', true);
  insert into auth.users (id, email, aud, role) values
    (a, 'a@test.invalid', 'authenticated', 'authenticated'),
    (b, 'b@test.invalid', 'authenticated', 'authenticated');
  select id into bench from public.exercises where name = 'Press banca' and user_id is null;

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  -- An action before the hero exists: no boss yet
  insert into public.habits (name) values ('Leer') returning id into h;
  insert into public.habit_logs (habit_id, date, count) values (h, today, 1);
  select count(*) into n from public.boss_hits;
  assert n = 0, 'no hits without a hero';

  failed := false;
  begin
    perform public.ensure_week_boss();
  exception when no_data_found then failed := true;
  end;
  assert failed, 'ensure_week_boss needs a hero';

  -- Level 1 cannot pick a level-10 avatar
  err := null;
  begin
    insert into public.heroes (name, avatar_code, aura_code) values ('Ana', 'avatar_robot', 'aura_lime');
  exception when check_violation then err := sqlerrm;
  end;
  assert err like 'avatar avatar_robot is locked%', format('locked avatar rejected, got %s', err);

  -- Creating the hero: starter sword equipped, this week's habit already hit the boss (disciplina L1, no gear: 10)
  insert into public.heroes (name, avatar_code, aura_code) values ('Ana', 'avatar_mage', 'aura_lime');
  assert (select weapon_code from public.heroes) = 'wooden_sword', 'starter sword equipped';
  assert (select count(*) from public.hero_items) = 1, 'starter sword owned';

  select id, damage into enc, dmg from public.boss_progress;
  assert (select g.tier from public.boss_encounters e join public.game_bosses g on g.code = e.boss_code) = 1,
    'level 1 meets a tier-1 boss';
  assert (select max_hp from public.boss_progress) = 250, 'tier-1 boss has 250 HP';
  assert dmg = 10, format('backfilled habit hit = 10, got %s', dmg);
  assert public.ensure_week_boss() = enc, 'one encounter per week';

  -- Tier 1 rotates by week number; pin the Sofa Sloth (weak to fuerza, +50%) so the numbers below are fixed.
  -- The backfilled habit (disciplina) is not a weakness of either tier-1 boss, so it stays 10.
  execute 'reset role';
  update public.boss_encounters set boss_code = 'sofa_sloth' where id = enc;
  execute 'set local role authenticated';

  -- Finished workout vs the Sloth: +50 XP, fuerza L1 + wooden sword 5% + weakness 50% -> round(77.5) = 78
  insert into public.workouts (name, started_at) values ('Pecho', now() - interval '1 hour') returning id into w;
  insert into public.workout_sets (workout_id, exercise_id, set_no, reps, weight_kg) values (w, bench, 1, 8, 80);
  update public.workouts set ended_at = now() where id = w;
  select damage into dmg from public.boss_progress;
  assert dmg = 88, format('workout hit 78 (weakness) on top of 10, got %s', dmg);

  -- Un-checking the habit removes its XP and its hit
  delete from public.habit_logs where habit_id = h;
  select damage into dmg from public.boss_progress;
  assert dmg = 78, format('undone habit undoes its hit, got %s', dmg);

  failed := false;
  begin
    perform public.claim_boss_loot(enc);
  exception when check_violation then failed := true;
  end;
  assert failed, 'cannot claim an undefeated boss';

  -- Class needs level 5; gear must be owned
  failed := false;
  begin
    update public.heroes set class_code = 'guerrero';
  exception when check_violation then failed := true;
  end;
  assert failed, 'class locked below level 5';

  failed := false;
  begin
    update public.heroes set weapon_code = 'titan_hammer';
  exception when check_violation then failed := true;
  end;
  assert failed, 'cannot equip an item not owned';

  -- 14 high-priority tasks (15 XP): enfoque L1 for the first 6 (15), L2 (+5%) from the 7th (round(15.75) = 16)
  for i in 1..14 loop
    insert into public.tasks (title, priority, done_at) values ('Tarea ' || i, 3, now());
  end loop;
  select damage into dmg from public.boss_progress;
  assert dmg = 78 + 6 * 15 + 8 * 16, format('tasks hit with growing enfoque bonus, got %s', dmg);

  select xp_total into xp from public.profiles;
  item := public.claim_boss_loot(enc);
  select rarity into item_rarity from public.game_items where code = item;
  assert item is not null and item <> 'wooden_sword', format('loot is a new item, got %s', item);
  assert item_rarity = 'common', format('tier-1 loot is common, got %s', item_rarity);
  assert (select count(*) from public.hero_items) = 2, 'loot added to the inventory';
  assert (select loot_item_code from public.boss_encounters where id = enc) = item, 'loot recorded on the encounter';
  assert (select xp_total from public.profiles) = xp + 50, 'tier-1 boss gives 50 XP';
  select damage into dmg from public.boss_progress;
  assert dmg = 78 + 6 * 15 + 8 * 16, 'boss XP does not hit the boss';

  failed := false;
  begin
    perform public.claim_boss_loot(enc);
  exception when unique_violation then failed := true;
  end;
  assert failed, 'loot is claimed once';

  -- Claiming the first boss unlocks its achievement (+50 XP, which does not hit the boss either)
  select array_agg(c) into codes from public.check_achievements() c;
  assert 'first_boss' = any (codes), format('first_boss unlocked, got %s', codes);
  select damage into dmg from public.boss_progress where id = enc;
  assert dmg = 78 + 6 * 15 + 8 * 16, 'achievement XP does not hit the boss';

  -- Clients cannot grant themselves items, hits or bosses
  failed := false;
  begin
    insert into public.hero_items (user_id, item_code) values (a, 'titan_hammer');
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'client cannot insert items';

  failed := false;
  begin
    update public.boss_encounters set max_hp = 1;
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'client cannot edit encounters';

  -- Slots: 50 + 210 + 50 = 310 XP is level 3, so armor is open and the accessory slot (level 6) is not;
  -- items only fit their own slot
  execute 'reset role';
  insert into public.hero_items (user_id, item_code) values (a, 'leather_vest'), (a, 'iron_quill'), (a, 'hourglass')
  on conflict do nothing;
  execute 'set local role authenticated';
  assert (select level from public.profiles) = 3, format('level 3, got %s', (select level from public.profiles));

  failed := false;
  begin
    update public.heroes set accessory_code = 'hourglass';
  exception when check_violation then failed := true;
  end;
  assert failed, 'accessory slot locked below level 6';

  failed := false;
  begin
    update public.heroes set armor_code = 'iron_quill';
  exception when check_violation then failed := true;
  end;
  assert failed, 'a weapon does not fit the armor slot';

  update public.heroes set armor_code = 'leather_vest';
  assert (select armor_code from public.heroes) = 'leather_vest', 'armor equips at level 3';

  -- Gear bonus is snapshotted per hit: enfoque L2 (5%) + iron quill (5%) -> round(16.5) = 17
  update public.heroes set weapon_code = 'iron_quill';
  insert into public.tasks (title, priority, done_at) values ('Con pluma', 3, now());
  assert (select damage from public.boss_hits order by created_at desc, xp_event_id desc limit 1) = 17,
    'equipped gear boosts the next hit';
  assert (select bonus_pct from public.hero_stats() where stat = 'enfoque') = 10, 'hero_stats reports the bonus';
  assert (select count(*) from public.hero_stats()) = 6, 'six stats';

  -- Sources added after the hero (people, savings goals) train their own stats too
  execute 'reset role';
  perform private.award_xp(a, 'contact', 'pablo:today', 10);
  execute 'set local role authenticated';
  assert (select stat || ':' || damage from public.boss_hits order by xp_event_id desc limit 1) = 'carisma:10',
    'a contact hits as carisma';

  -- Another user sees none of it, and meets a harder boss at level 3
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  assert (select count(*) from public.heroes) = 0, 'heroes are private';
  assert (select count(*) from public.boss_progress) = 0, 'bosses are private';
  assert (select count(*) from public.boss_hits) = 0, 'hits are private';
  assert (select count(*) from public.hero_items) = 0, 'items are private';

  execute 'reset role';
  perform private.award_xp(b, 'task', 'seed', 300);
  execute 'set local role authenticated';
  insert into public.heroes (name, avatar_code, aura_code) values ('Bo', 'avatar_elf', 'aura_cyan');
  assert (select g.tier from public.boss_encounters e join public.game_bosses g on g.code = e.boss_code) = 2,
    'level 3 meets a tier-2 boss';
  -- backfilled: 300 XP of enfoque at L3 (+10%) = 330
  assert (select damage from public.boss_progress) = 330, 'existing XP of the week hits the new boss';

  raise exception 'ALL_HERO_TESTS_PASSED (rolled back)';
end
$$;
