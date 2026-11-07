-- Hero chest (idle hunting) and gear upgrades. Expected result: ERROR "ALL_HERO_CHEST_TESTS_PASSED (rolled back)".
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  today date := (now() at time zone 'Europe/Copenhagen')::date;
  h uuid;
  w uuid;
  bench uuid;
  enc uuid;
  n int;
  rate int;
  c record;
  failed boolean;
  err text;
begin
  -- throwaway users even where sign-ups are closed (see private.guard_signup)
  perform set_config('mylife.allow_signup', 'on', true);
  insert into auth.users (id, email, aud, role) values
    (a, 'a@test.invalid', 'authenticated', 'authenticated'),
    (b, 'b@test.invalid', 'authenticated', 'authenticated');
  select id into bench from public.exercises where name = 'Press banca' and user_id is null;

  -- Item bonuses step by 5, so upgraded bonuses stay whole numbers
  failed := false;
  begin
    insert into public.game_items (code, name, icon, slot, stat, rarity, bonus_pct)
    values ('odd_item', 'Raro', '❓', 'weapon', 'fuerza', 'common', 7);
  exception when check_violation then failed := true;
  end;
  assert failed, 'an item bonus that is not a multiple of 5 is rejected';

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  failed := false;
  begin
    perform * from public.hero_chest();
  exception when no_data_found then failed := true;
  end;
  assert failed, 'hero_chest needs a hero';

  -- A new hero with no action ever: no energy, nothing to collect, even after hours
  insert into public.heroes (name, avatar_code, aura_code) values ('Ana', 'avatar_mage', 'aura_lime');
  select * into c from public.hero_chest();
  assert c.energy_until is null, 'no action yet: no energy';
  assert c.ready = 0 and c.shards = 0 and c.cap_hours = 12, format('empty chest, got %s', c);
  -- wooden sword +5% is the whole bonus: 10 + 5 / 20 = 10 shards per hour
  assert c.shards_per_hour = 10, format('base rate 10/h, got %s', c.shards_per_hour);

  execute 'reset role';
  update public.heroes set chest_opened_at = now() - interval '5 hours' where user_id = a;
  execute 'set local role authenticated';
  assert (select ready from public.hero_chest()) = 0, 'no energy, no hunting';

  failed := false;
  begin
    perform public.open_hero_chest();
  exception when check_violation then failed := true;
  end;
  assert failed, 'an empty chest cannot be opened';

  -- One real action gives 24 h of energy: the 5 h since the chest was opened count
  insert into public.habits (name) values ('Leer') returning id into h;
  insert into public.habit_logs (habit_id, date, count) values (h, today, 1);
  select * into c from public.hero_chest();
  assert c.energy_until = now() + interval '24 hours', format('energy for 24 h, got %s', c.energy_until);
  assert c.ready = 50, format('5 h × 10/h = 50, got %s', c.ready);

  -- The chest holds at most 12 h
  execute 'reset role';
  update public.heroes set chest_opened_at = now() - interval '30 hours' where user_id = a;
  execute 'set local role authenticated';
  assert (select ready from public.hero_chest()) = 120, 'capped at 12 h × 10/h';

  -- Hunting stops when the energy runs out: last action 30 h ago → energy until 6 h ago; opened 10 h ago → 4 h
  execute 'reset role';
  update public.xp_events set created_at = now() - interval '30 hours' where user_id = a;
  update public.heroes set chest_opened_at = now() - interval '10 hours' where user_id = a;
  execute 'set local role authenticated';
  assert (select ready from public.hero_chest()) = 40, format('4 h of energy left = 40, got %s',
    (select ready from public.hero_chest()));

  -- Achievements and boss rewards are not real actions: they give no energy
  execute 'reset role';
  perform private.award_xp(a, 'achievement', 'first_habit', 50);
  execute 'set local role authenticated';
  assert (select energy_until from public.hero_chest()) = now() - interval '6 hours', 'achievement XP gives no energy';

  -- Opening collects the shards once and restarts the hunt
  assert public.open_hero_chest() = 40, 'open returns the shards collected';
  select * into c from public.hero_chest();
  assert c.shards = 40 and c.ready = 0 and c.opened_at = now(), format('collected and restarted, got %s', c);
  failed := false;
  begin
    perform public.open_hero_chest();
  exception when check_violation then failed := true;
  end;
  assert failed, 'the same hunt is collected once';

  -- Clients cannot write shards, the chest clock or upgrade levels
  failed := false;
  begin
    update public.heroes set shards = 9999;
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'client cannot set shards';

  failed := false;
  begin
    update public.heroes set chest_opened_at = now() - interval '12 hours';
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'client cannot rewind the chest';

  failed := false;
  begin
    update public.hero_items set upgrade_level = 5;
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'client cannot set upgrade levels';

  -- Upgrades: +1 costs 100, and shards must be enough
  err := null;
  begin
    perform public.upgrade_hero_item('wooden_sword');
  exception when check_violation then err := sqlerrm;
  end;
  assert err like 'not enough shards%', format('40 shards cannot pay 100, got %s', err);

  execute 'reset role';
  update public.heroes set shards = 250 where user_id = a;
  execute 'set local role authenticated';
  assert public.upgrade_hero_item('wooden_sword') = 1, 'sword +1';
  assert (select shards from public.hero_chest()) = 150, 'paid 100';
  assert (select upgrade_level from public.hero_items where item_code = 'wooden_sword') = 1, 'level stored';
  -- base 5% × (5 + 1) / 5 = 6%
  assert (select bonus_pct from public.hero_stats() where stat = 'fuerza') = 6, 'an upgrade raises the stat bonus';

  err := null;
  begin
    perform public.upgrade_hero_item('wooden_sword');
  exception when check_violation then err := sqlerrm;
  end;
  assert err like 'not enough shards%', format('+2 costs 200 > 150, got %s', err);
  assert (select upgrade_level from public.hero_items where item_code = 'wooden_sword') = 1, 'failed upgrade changes nothing';

  failed := false;
  begin
    perform public.upgrade_hero_item('titan_hammer');
  exception when no_data_found then failed := true;
  end;
  assert failed, 'cannot upgrade an item not owned';

  -- The upgraded bonus hits harder. Pin a boss weak to enfoque so the workout gets no weakness bonus:
  -- 50 XP × (100 + 6) / 100 = 53
  execute 'reset role';
  select id into enc from public.boss_encounters where user_id = a;
  update public.boss_encounters set boss_code = 'procrastination_snail' where id = enc;
  execute 'set local role authenticated';
  insert into public.workouts (name, started_at) values ('Pecho', now() - interval '1 hour') returning id into w;
  insert into public.workout_sets (workout_id, exercise_id, set_no, reps, weight_kg) values (w, bench, 1, 8, 80);
  update public.workouts set ended_at = now() where id = w;
  assert (select damage from public.boss_hits where stat = 'fuerza') = 53, 'workout hit uses the upgraded sword';

  -- +5 is the cap and doubles the base bonus
  execute 'reset role';
  update public.hero_items set upgrade_level = 5 where user_id = a and item_code = 'wooden_sword';
  update public.heroes set shards = 1000 where user_id = a;
  execute 'set local role authenticated';
  assert (select bonus_pct from public.hero_stats() where stat = 'fuerza') = 10, '+5 doubles 5% to 10%';
  err := null;
  begin
    perform public.upgrade_hero_item('wooden_sword');
  exception when check_violation then err := sqlerrm;
  end;
  assert err like '%already +5', format('+5 is the cap, got %s', err);

  -- Upgrading an owned item that is not equipped changes no stat
  execute 'reset role';
  insert into public.hero_items (user_id, item_code) values (a, 'iron_quill');
  execute 'set local role authenticated';
  assert public.upgrade_hero_item('iron_quill') = 1, 'unequipped item upgrades';
  assert (select bonus_pct from public.hero_stats() where stat = 'enfoque') = 0, 'unequipped gear adds nothing';

  -- The rate grows with the total bonus: 10 + sum / 20
  execute 'reset role';
  perform private.award_xp(a, 'task', 'seed', 5000);
  execute 'set local role authenticated';
  select sum(bonus_pct) into n from public.hero_stats();
  select shards_per_hour into rate from public.hero_chest();
  assert n >= 20 and rate = 10 + n / 20, format('rate %s for total bonus %s', rate, n);

  -- Another user sees nothing and cannot spend anyone's shards
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  assert (select count(*) from public.hero_items) = 0, 'items stay private';
  failed := false;
  begin
    perform public.upgrade_hero_item('wooden_sword');
  exception when no_data_found then failed := true;
  end;
  assert failed, 'cannot upgrade another user''s item';
  failed := false;
  begin
    perform public.open_hero_chest();
  exception when no_data_found then failed := true;
  end;
  assert failed, 'no hero, no chest';

  raise exception 'ALL_HERO_CHEST_TESTS_PASSED (rolled back)';
end
$$;
