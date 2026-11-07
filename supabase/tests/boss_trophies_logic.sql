-- Boss trophies regression test. Expected result: ERROR "ALL_BOSS_TROPHIES_TESTS_PASSED (rolled back)".
-- Past wins are seeded as encounters of earlier weeks; this week's is beaten for real (max_hp set to the damage dealt)
-- and claimed through claim_boss_loot.
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  enc uuid;
  wk date;
  fuerza int;
  enfoque int;
  power int;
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
    perform * from public.hero_trophies();
  exception when no_data_found then failed := true;
  end;
  assert failed, 'hero_trophies needs a hero';

  insert into public.heroes (name, avatar_code, aura_code) values ('Ana', 'avatar_mage', 'aura_lime');
  assert (select count(*) from public.hero_trophies()) = 0, 'a new hero has no trophies';

  -- This week's boss is the Sofa Sloth (weak to fuerza), beaten by a task but not claimed yet: no trophy
  execute 'reset role';
  perform private.award_xp(a, 'task', 'week1', 300);
  select id, week_start into enc, wk from public.boss_encounters where user_id = a;
  update public.boss_encounters
     set boss_code = 'sofa_sloth', max_hp = (select sum(damage) from public.boss_hits where encounter_id = enc)
   where id = enc;
  execute 'set local role authenticated';
  select bonus_pct into fuerza from public.hero_stats() where stat = 'fuerza';
  select bonus_pct into enfoque from public.hero_stats() where stat = 'enfoque';
  assert (select count(*) from public.hero_trophies()) = 0, 'a beaten boss counts once its loot is claimed';

  -- Claimed: one star, +5% fuerza, and nothing for the other stats
  perform public.claim_boss_loot(enc);
  select * into t from public.hero_trophies();
  assert t.boss_code = 'sofa_sloth' and t.wins = 1 and t.stat = 'fuerza' and t.bonus_pct = 5, format('first trophy, got %s', t);
  assert (select bonus_pct from public.hero_stats() where stat = 'fuerza') = fuerza + 5, 'the trophy boosts fuerza';
  assert (select bonus_pct from public.hero_stats() where stat = 'enfoque') = enfoque, 'other stats unchanged';

  -- Undoing the actions after the claim keeps the trophy
  execute 'reset role';
  delete from public.xp_events where user_id = a and source = 'task';
  execute 'set local role authenticated';
  assert (select wins from public.hero_trophies()) = 1, 'a claimed trophy stays';
  select d.power into power from public.hero_dungeon() d;

  -- The same boss beaten in earlier weeks: one star per win, capped at 3 (+15%)
  execute 'reset role';
  insert into public.boss_encounters (user_id, week_start, boss_code, max_hp, claimed_at) values
    (a, wk - 14, 'sofa_sloth', 250, now()),
    (a, wk - 28, 'sofa_sloth', 250, now());
  execute 'set local role authenticated';
  select * into t from public.hero_trophies();
  assert t.wins = 3 and t.bonus_pct = 15, format('three stars, got %s', t);
  execute 'reset role';
  insert into public.boss_encounters (user_id, week_start, boss_code, max_hp, claimed_at) values
    (a, wk - 42, 'sofa_sloth', 250, now());
  execute 'set local role authenticated';
  select * into t from public.hero_trophies();
  assert t.wins = 4 and t.bonus_pct = 15, format('capped at +15%%, got %s', t);

  -- A week never claimed (the boss escaped or its loot is waiting) gives nothing; another boss boosts its own stat
  execute 'reset role';
  insert into public.boss_encounters (user_id, week_start, boss_code, max_hp, claimed_at) values
    (a, wk - 7, 'procrastination_snail', 250, null),
    (a, wk - 21, 'procrastination_snail', 250, now());
  execute 'set local role authenticated';
  assert (select count(*) from public.hero_trophies()) = 2, 'two bosses with trophies';
  assert (select wins from public.hero_trophies() where boss_code = 'procrastination_snail') = 1, 'only the claimed week';
  assert (select bonus_pct from public.hero_stats() where stat = 'enfoque') = 5 * (
    (select level from public.hero_stats() where stat = 'enfoque') - 1) + 5, 'the snail boosts enfoque';

  -- The stronger stats reach the dungeon's blow (10 + total bonus / 10)
  assert (select d.power from public.hero_dungeon() d) = 10 + (select sum(bonus_pct) from public.hero_stats())::int / 10,
    'trophies feed the dungeon';
  -- +10% fuerza (stars 2 and 3) and +5% enfoque since then: 15 / 10 = 1 more per blow
  assert (select d.power from public.hero_dungeon() d) = power + 1, 'the blow got stronger';

  -- Clients cannot fake a win
  failed := false;
  begin
    update public.boss_encounters set claimed_at = now() where user_id = a;
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'client cannot mark a boss as claimed';
  failed := false;
  begin
    insert into public.boss_encounters (user_id, week_start, boss_code, max_hp, claimed_at)
    values (a, wk - 70, 'chaos_titan', 1, now());
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'client cannot insert a won encounter';

  -- Another user sees none of it
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  insert into public.heroes (name, avatar_code, aura_code) values ('Bo', 'avatar_mage', 'aura_lime');
  assert (select count(*) from public.hero_trophies()) = 0, 'trophies are private';

  raise exception 'ALL_BOSS_TROPHIES_TESTS_PASSED (rolled back)';
end
$$;
