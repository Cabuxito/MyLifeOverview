-- "Cofre lleno" push regression test. Expected result: ERROR "ALL_CHEST_PUSH_TESTS_PASSED (rolled back)".
-- Quiet hours depend on the clock, so each user gets a fixed-offset zone (Etc/GMT±N) where it is now midday or 3 am.
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  utc_hour int := extract(hour from now() at time zone 'UTC')::int;
  k int;
  day_zone text;
  night_zone text;
  h uuid;
  n int;
  c record;
  failed boolean;
begin
  -- Etc/GMT-N is UTC+N; offsets from −12 to +14 exist
  k := 12 - utc_hour;
  day_zone := 'Etc/GMT' || case when k >= 0 then '-' || k else '+' || (-k) end;
  k := (3 - utc_hour + 48) % 24;
  if k > 14 then k := k - 24; end if;
  night_zone := 'Etc/GMT' || case when k >= 0 then '-' || k else '+' || (-k) end;
  assert extract(hour from now() at time zone day_zone) = 12, format('%s is at midday', day_zone);
  assert extract(hour from now() at time zone night_zone) = 3, format('%s is at 3 am', night_zone);

  -- throwaway users even where sign-ups are closed (see private.guard_signup)
  perform set_config('mylife.allow_signup', 'on', true);
  insert into auth.users (id, email, aud, role) values
    (a, 'a@test.invalid', 'authenticated', 'authenticated'),
    (b, 'b@test.invalid', 'authenticated', 'authenticated');
  update public.profiles set timezone = day_zone where id = a;
  update public.profiles set timezone = night_zone where id = b;

  -- Clients cannot claim chests
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  failed := false;
  begin
    perform public.claim_full_chests();
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'claim_full_chests is server-only';

  insert into public.heroes (name, avatar_code, aura_code) values ('Ana', 'avatar_mage', 'aura_lime');
  insert into public.habits (name) values ('Leer') returning id into h;
  insert into public.habit_logs (habit_id, date, count) values (h, (now() at time zone day_zone)::date, 1);
  execute 'reset role';

  -- Off by default (the game lives apart): a full chest is not announced until the hunter turns the notice on
  assert not (select chest_push from public.heroes where user_id = a), 'chest_push starts off';
  update public.heroes set chest_opened_at = now() - interval '13 hours' where user_id = a;
  execute 'set local role service_role';
  select count(*) into n from public.claim_full_chests();
  execute 'reset role';
  assert n = 0, 'no push while chest_push is off';
  assert (select chest_notified_for from public.heroes where user_id = a) is null, 'nothing marked while off';
  execute 'set local role authenticated';
  update public.heroes set chest_push = true;
  execute 'reset role';
  assert (select chest_push from public.heroes where user_id = a), 'the hunter can turn the chest notice on';

  -- 11 h of hunting: not full yet
  update public.heroes set chest_opened_at = now() - interval '11 hours' where user_id = a;
  execute 'set local role service_role';
  select count(*) into n from public.claim_full_chests();
  execute 'reset role';
  assert n = 0, 'a chest still filling is not announced';

  -- 13 h, with energy for 24 h since the habit: full, announced once with its shards
  update public.heroes set chest_opened_at = now() - interval '13 hours' where user_id = a;
  execute 'set local role service_role';
  select * into c from public.claim_full_chests();
  select count(*) into n from public.claim_full_chests();
  execute 'reset role';
  assert c.user_id = a and c.ready = 120, format('full chest announced with 120 shards, got %s', c);
  assert n = 0, 'the same filling is announced once';

  -- Opening the chest arms the next announcement
  update public.heroes set chest_opened_at = now() - interval '12 hours' where user_id = a;
  execute 'set local role service_role';
  select count(*) into n from public.claim_full_chests();
  execute 'reset role';
  assert n = 1, 'a new filling is announced again';

  -- A chest stopped for lack of energy is not full: opened 20 h ago, last action 34 h ago → energy ran out 10 h ago,
  -- after 10 h of hunting, before the 12 h that fill it
  update public.xp_events set created_at = now() - interval '34 hours' where user_id = a;
  update public.heroes set chest_opened_at = now() - interval '20 hours' where user_id = a;
  execute 'set local role service_role';
  select count(*) into n from public.claim_full_chests();
  execute 'reset role';
  assert n = 0, 'an out-of-energy chest is not announced';

  -- Quiet hours: a full chest at 3 am local waits
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.heroes (name, avatar_code, aura_code) values ('Bo', 'avatar_mage', 'aura_lime');
  update public.heroes set chest_push = true;
  insert into public.habits (name) values ('Leer') returning id into h;
  insert into public.habit_logs (habit_id, date, count) values (h, (now() at time zone night_zone)::date, 1);
  execute 'reset role';
  update public.heroes set chest_opened_at = now() - interval '13 hours' where user_id = b;
  execute 'set local role service_role';
  select count(*) into n from public.claim_full_chests();
  execute 'reset role';
  assert n = 0, 'no push at 3 am';
  assert (select chest_notified_for from public.heroes where user_id = b) is null, 'the night chest stays pending';

  -- … and is announced once it is daytime there
  update public.profiles set timezone = day_zone where id = b;
  execute 'set local role service_role';
  select * into c from public.claim_full_chests();
  execute 'reset role';
  assert c.user_id = b, format('announced in the morning, got %s', c);

  -- Clients cannot fake the announcement bookkeeping
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  failed := false;
  begin
    update public.heroes set chest_notified_for = null;
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'client cannot reset chest_notified_for';
  execute 'reset role';

  raise exception 'ALL_CHEST_PUSH_TESTS_PASSED (rolled back)';
end
$$;
