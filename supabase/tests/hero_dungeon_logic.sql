-- Hero dungeon regression test. Expected result: ERROR "ALL_HERO_DUNGEON_TESTS_PASSED (rolled back)".
-- now() is fixed inside the transaction, so the dungeon opened "now" and actions logged "now" line up exactly.
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  today date := (now() at time zone 'Europe/Copenhagen')::date;
  h uuid;
  d record;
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
    perform * from public.hero_dungeon();
  exception when no_data_found then failed := true;
  end;
  assert failed, 'hero_dungeon needs a hero';

  -- A new hero: stage 1 (50 HP, pays 5), wooden sword +5% → blows of 10 + 5 / 10 = 10, 60 per hunted hour
  insert into public.heroes (name, avatar_code, aura_code) values ('Ana', 'avatar_mage', 'aura_lime');
  select * into d from public.hero_dungeon();
  assert d.damage = 0 and d.stages_cleared = 0 and d.stage = 1 and d.stage_hp = 50 and d.stage_damage = 0
     and d.stage_reward = 5 and d.claimable = 0, format('fresh dungeon, got %s', d);
  assert d.power = 10 and d.idle_per_hour = 60, format('power 10, 60/h, got %s', d);
  assert d.taps_left = 0, 'no action yet: no blows';

  failed := false;
  begin
    perform public.dungeon_attack(1);
  exception when check_violation then failed := true;
  end;
  assert failed, 'no blows to deal';

  -- One real action: 20 blows, and 24 h of energy. The chest opened 5 h ago, so 5 h of hunting = 300 damage:
  -- stages 1, 2, 3 (50 + 100 + 150) cleared, stage 4 untouched, 5 + 10 + 15 = 30 shards waiting.
  execute 'reset role';
  update public.heroes set chest_opened_at = now() - interval '5 hours' where user_id = a;
  execute 'set local role authenticated';
  insert into public.habits (name) values ('Leer') returning id into h;
  insert into public.habit_logs (habit_id, date, count) values (h, today, 1);
  select * into d from public.hero_dungeon();
  assert d.taps_left = 20, format('an action gives 20 blows, got %s', d.taps_left);
  assert d.damage = 300 and d.stages_cleared = 3 and d.stage = 4 and d.stage_hp = 200 and d.stage_damage = 0
     and d.claimable = 30, format('5 h of hunting, got %s', d);

  failed := false;
  begin
    perform public.dungeon_attack(0);
  exception when check_violation then failed := true;
  end;
  assert failed, 'at least one blow';
  failed := false;
  begin
    perform public.dungeon_attack(21);
  exception when check_violation then failed := true;
  end;
  assert failed, 'no more blows than earned';

  -- 20 blows × 10 = 200: stage 4 cleared
  select * into d from public.dungeon_attack(20);
  assert d.damage = 500 and d.stages_cleared = 4 and d.stage = 5 and d.stage_damage = 0 and d.claimable = 50,
    format('attack clears stage 4, got %s', d);
  assert d.taps_left = 0 and d.taps_used = 20, format('blows spent, got %s', d);

  -- Opening the chest banks the hunt: same damage, now stored, and the next hunt starts at 0
  assert public.open_hero_chest() = 50, 'chest pays 5 h × 10/h';
  select * into d from public.hero_dungeon();
  assert d.damage = 500, format('the hunt stays after opening, got %s', d.damage);
  assert (select dungeon_damage from public.heroes) = 500, 'banked';

  -- Claiming pays the cleared stages once
  assert public.claim_dungeon_rewards() = 50, 'stages 1–4 pay 50';
  assert (select shards from public.hero_chest()) = 100, 'chest 50 + dungeon 50';
  select * into d from public.hero_dungeon();
  assert d.stages_claimed = 4 and d.claimable = 0, format('claimed, got %s', d);
  failed := false;
  begin
    perform public.claim_dungeon_rewards();
  exception when check_violation then failed := true;
  end;
  assert failed, 'stages are paid once';

  -- Every 10th stage is a guardian: stages 1–9 take 2250, stage 10 has 1000 HP and pays 100
  execute 'reset role';
  update public.heroes set dungeon_damage = 2250 where user_id = a;
  execute 'set local role authenticated';
  select * into d from public.hero_dungeon();
  assert d.stage = 10 and d.stage_hp = 1000 and d.stage_reward = 100, format('guardian, got %s', d);
  execute 'reset role';
  update public.heroes set dungeon_damage = 3250 where user_id = a;
  execute 'set local role authenticated';
  select * into d from public.hero_dungeon();
  -- stages 5–9 (25 + 30 + 35 + 40 + 45) + guardian 100
  assert d.stages_cleared = 10 and d.stage_hp = 550 and d.claimable = 275, format('guardian down, got %s', d);

  -- Undoing the action takes its blows back from the next ones: no farming by redoing it
  delete from public.habit_logs where habit_id = h;
  assert (select taps_left from public.hero_dungeon()) = 0, 'undo never goes below 0';
  insert into public.habit_logs (habit_id, date, count) values (h, today, 1);
  assert (select taps_left from public.hero_dungeon()) = 0, 'the redone action pays back the undone blows';

  -- Achievements and boss rewards are not real actions: no blows
  execute 'reset role';
  perform private.award_xp(a, 'achievement', 'first_habit', 50);
  execute 'set local role authenticated';
  assert (select taps_left from public.hero_dungeon()) = 0, 'achievement XP gives no blows';

  -- Clients cannot write the dungeon
  failed := false;
  begin
    update public.heroes set dungeon_damage = 999999;
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'client cannot set dungeon damage';
  failed := false;
  begin
    update public.heroes set dungeon_taps_used = 0;
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'client cannot refill blows';
  failed := false;
  begin
    update public.heroes set dungeon_claimed = 0;
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'client cannot unclaim stages';

  -- Another user without a hero reaches nothing
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  failed := false;
  begin
    perform public.dungeon_attack(1);
  exception when no_data_found then failed := true;
  end;
  assert failed, 'no hero, no attack';
  failed := false;
  begin
    perform public.claim_dungeon_rewards();
  exception when no_data_found then failed := true;
  end;
  assert failed, 'no hero, no rewards';

  raise exception 'ALL_HERO_DUNGEON_TESTS_PASSED (rolled back)';
end
$$;
