-- Health check-in XP + RLS regression test. Expected result: ERROR "ALL_HEALTH_TESTS_PASSED (rolled back)".
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  xp int;
  n int;
  failed boolean;
begin
  -- throwaway users even where sign-ups are closed (see private.guard_signup)
  perform set_config('mylife.allow_signup', 'on', true);
  insert into auth.users (id, email, aud, role)
  values (a, 'a@test.invalid', 'authenticated', 'authenticated'),
         (b, 'b@test.invalid', 'authenticated', 'authenticated');

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  -- partial check-in (same shape as the app's upsert on (user_id, date))
  insert into public.health_logs (date, weight_kg, water_glasses) values ('2026-11-02', 82.4, 3)
  on conflict (user_id, date) do update set weight_kg = excluded.weight_kg, water_glasses = excluded.water_glasses;
  select xp_total into xp from public.profiles where id = a;
  assert xp = 0, format('incomplete check-in gives nothing, got %s', xp);

  insert into public.health_logs (date, sleep_hours, mood, energy) values ('2026-11-02', 7.5, 4, 3)
  on conflict (user_id, date) do update set sleep_hours = excluded.sleep_hours, mood = excluded.mood, energy = excluded.energy;
  select xp_total into xp from public.profiles where id = a;
  assert xp = 10, format('complete check-in +10, got %s', xp);
  assert (select weight_kg from public.health_logs where date = '2026-11-02') = 82.4, 'upsert keeps earlier fields';

  update public.health_logs set mood = 5 where date = '2026-11-02';
  select xp_total into xp from public.profiles where id = a;
  assert xp = 10, format('editing a complete check-in does not double XP, got %s', xp);

  update public.health_logs set energy = null where date = '2026-11-02';
  select xp_total into xp from public.profiles where id = a;
  assert xp = 0, format('becoming incomplete revokes, got %s', xp);

  failed := false;
  begin
    insert into public.health_logs (date, mood) values ('2026-11-03', 9);
  exception when check_violation then failed := true;
  end;
  assert failed, 'mood must be 1..5';

  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  select count(*) into n from public.health_logs;
  assert n = 0, 'B cannot see A check-ins';
  insert into public.health_logs (date, sleep_hours, mood, energy) values ('2026-11-02', 8, 3, 3);
  select count(*) into n from public.health_logs;
  assert n = 1, 'B has an independent check-in for the same date';

  raise exception 'ALL_HEALTH_TESTS_PASSED (rolled back)';
end
$$;
