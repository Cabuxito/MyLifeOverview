-- Achievements regression test. Expected result: ERROR "ALL_ACHIEVEMENT_TESTS_PASSED (rolled back)".
do $$
declare
  a uuid := gen_random_uuid();
  h uuid;
  w uuid;
  bench uuid;
  today date := (now() at time zone 'Europe/Copenhagen')::date;
  codes text[];
  xp int;
  failed boolean;
begin
  -- throwaway users even where sign-ups are closed (see private.guard_signup)
  perform set_config('mylife.allow_signup', 'on', true);
  insert into auth.users (id, email, aud, role) values (a, 'a@test.invalid', 'authenticated', 'authenticated');
  select id into bench from public.exercises where name = 'Press banca' and user_id is null;

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  select array_agg(c) into codes from public.check_achievements() c;
  assert codes is null, format('nothing unlocked for a new user, got %s', codes);

  -- 7-day habit streak ending yesterday (today still pending) -> first_habit + streak_7
  insert into public.habits (name) values ('Leer') returning id into h;
  -- chronological, like real use: the day that completes 7 in a row earns the +30 bonus
  for i in reverse 7..1 loop
    insert into public.habit_logs (habit_id, date, count) values (h, today - i, 1);
  end loop;
  -- one finished workout with a set -> first_workout
  insert into public.workouts (name, started_at) values ('Pecho', now() - interval '1 hour') returning id into w;
  insert into public.workout_sets (workout_id, exercise_id, set_no, reps, weight_kg) values (w, bench, 1, 8, 80);
  update public.workouts set ended_at = now() where id = w;

  select array_agg(c order by c) into codes from public.check_achievements() c;
  assert codes = array['first_habit', 'first_workout', 'streak_7'],
    format('expected first_habit, first_workout, streak_7; got %s', codes);

  -- 7 habits x10 + 7-day bonus 30 + workout 50 + 3 achievements x50 = 300 -> level 3
  select xp_total into xp from public.profiles where id = a;
  assert xp = 300, format('achievement XP awarded, got %s', xp);

  select array_agg(c) into codes from public.check_achievements() c;
  assert codes is null, 'achievements unlock only once';

  failed := false;
  begin
    insert into public.achievements (code) values ('level_25');
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'client cannot insert achievements';

  raise exception 'ALL_ACHIEVEMENT_TESTS_PASSED (rolled back)';
end
$$;
