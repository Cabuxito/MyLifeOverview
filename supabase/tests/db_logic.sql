-- XP triggers + RLS regression test. Expected result: ERROR "ALL_DB_TESTS_PASSED (rolled back)".
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  h uuid;
  t uuid;
  d date := date '2026-11-02';
  xp int;
  lvl int;
  n int;
  failed boolean;
begin
  -- throwaway users even where sign-ups are closed (see private.guard_signup)
  perform set_config('mylife.allow_signup', 'on', true);
  insert into auth.users (id, email, aud, role)
  values (a, 'a@test.invalid', 'authenticated', 'authenticated'),
         (b, 'b@test.invalid', 'authenticated', 'authenticated');
  assert (select count(*) from public.profiles where id in (a, b)) = 2, 'profiles auto-created';

  -- act as A
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  insert into public.habits (name) values ('Leer') returning id into h;
  insert into public.habit_logs (habit_id, date, count) values (h, d, 1);
  select xp_total into xp from public.profiles where id = a;
  assert xp = 10, format('habit done gives 10, got %s', xp);

  update public.habit_logs set count = 0 where habit_id = h and date = d;
  select xp_total into xp from public.profiles where id = a;
  assert xp = 0, format('undo revokes, got %s', xp);
  update public.habit_logs set count = 1 where habit_id = h and date = d;

  -- six earlier days, then re-complete today so it becomes day 7 of the streak
  for i in 1..6 loop
    insert into public.habit_logs (habit_id, date, count) values (h, d - i, 1);
  end loop;
  update public.habit_logs set count = 0 where habit_id = h and date = d;
  update public.habit_logs set count = 1 where habit_id = h and date = d;
  select xp_total, level into xp, lvl from public.profiles where id = a;
  assert xp = 100, format('7 days x10 + 30 streak bonus = 100, got %s', xp);
  assert lvl = 2, format('100 xp is level 2, got %s', lvl);

  insert into public.tasks (title, priority) values ('Pagar alquiler', 3) returning id into t;
  update public.tasks set done_at = now() where id = t;
  select xp_total into xp from public.profiles where id = a;
  assert xp = 115, format('high-priority task +15, got %s', xp);
  update public.tasks set done_at = null where id = t;
  select xp_total into xp from public.profiles where id = a;
  assert xp = 100, format('un-complete task revokes, got %s', xp);

  failed := false;
  begin
    insert into public.xp_events (user_id, source, source_id, amount) values (a, 'habit', 'cheat', 1000);
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'client cannot insert xp_events';

  failed := false;
  begin
    update public.profiles set xp_total = 999999 where id = a;
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'client cannot set xp_total';

  update public.profiles set display_name = 'Brian' where id = a;
  assert (select display_name from public.profiles where id = a) = 'Brian', 'can edit own display name';

  failed := false;
  begin
    perform private.award_xp(a, 'habit', 'cheat2', 1000);
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'client cannot call private functions';

  -- act as B
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  select count(*) into n from public.habits;
  assert n = 0, 'B cannot see A habits';
  select count(*) into n from public.xp_events;
  assert n = 0, 'B cannot see A xp';
  select count(*) into n from public.profiles;
  assert n = 1, 'B sees only own profile';

  failed := false;
  begin
    insert into public.habit_logs (habit_id, date, count) values (h, d - 30, 1);
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'B cannot log on A habit';

  execute 'reset role';
  assert public.level_for_xp(0) = 1 and public.level_for_xp(99) = 1 and public.level_for_xp(100) = 2
     and public.level_for_xp(299) = 2 and public.level_for_xp(300) = 3 and public.level_for_xp(1000) = 5
     and public.level_for_xp(-5) = 1, 'level thresholds';

  raise exception 'ALL_DB_TESTS_PASSED (rolled back)';
end
$$;
