-- Gym XP rules + RLS regression test. Expected result: ERROR "ALL_GYM_TESTS_PASSED (rolled back)".
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  bench uuid;
  squat uuid;
  w1 uuid;
  w2 uuid;
  w3 uuid;
  xp int;
  n int;
  failed boolean;
  own_ex uuid;
begin
  -- throwaway users even where sign-ups are closed (see private.guard_signup)
  perform set_config('mylife.allow_signup', 'on', true);
  insert into auth.users (id, email, aud, role)
  values (a, 'a@test.invalid', 'authenticated', 'authenticated'),
         (b, 'b@test.invalid', 'authenticated', 'authenticated');
  select id into bench from public.exercises where name = 'Press banca' and user_id is null;
  select id into squat from public.exercises where name = 'Sentadilla' and user_id is null;

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  select count(*) into n from public.exercises;
  assert n >= 40, format('catalog visible, got %s', n);

  -- Workout 1: baseline, finished -> +50, no PR (first time)
  insert into public.workouts (name, started_at) values ('Pecho', now() - interval '2 days') returning id into w1;
  insert into public.workout_sets (workout_id, exercise_id, set_no, reps, weight_kg) values (w1, bench, 1, 8, 80);
  select xp_total into xp from public.profiles where id = a;
  assert xp = 0, format('unfinished workout gives nothing, got %s', xp);
  update public.workouts set ended_at = started_at + interval '1 hour' where id = w1;
  select xp_total into xp from public.profiles where id = a;
  assert xp = 50, format('finished workout +50 and first log is no PR, got %s', xp);

  -- Workout 2: heavier bench -> PR +25, finished -> +50
  insert into public.workouts (name, started_at) values ('Pecho', now() - interval '1 day') returning id into w2;
  insert into public.workout_sets (workout_id, exercise_id, set_no, reps, weight_kg) values (w2, bench, 1, 8, 85);
  insert into public.workout_sets (workout_id, exercise_id, set_no, reps, weight_kg) values (w2, bench, 2, 8, 87.5);
  update public.workouts set ended_at = now() where id = w2;
  select xp_total into xp from public.profiles where id = a;
  assert xp = 125, format('PR once per exercise per workout (+25) and +50, got %s', xp);

  -- lowering the record set below the old best revokes the PR
  update public.workout_sets set weight_kg = 70 where workout_id = w2;
  select xp_total into xp from public.profiles where id = a;
  assert xp = 100, format('PR revoked when no longer a record, got %s', xp);
  update public.workout_sets set weight_kg = 90 where workout_id = w2 and set_no = 2;

  -- empty finished workout gives nothing; reopening revokes
  insert into public.workouts (name, started_at, ended_at) values ('Vacío', now(), now()) returning id into w3;
  select xp_total into xp from public.profiles where id = a;
  assert xp = 125, format('empty workout gives no XP, got %s', xp);
  update public.workouts set ended_at = null where id = w2;
  select xp_total into xp from public.profiles where id = a;
  assert xp = 75, format('reopened workout loses +50 but keeps PR, got %s', xp);
  update public.workouts set ended_at = now() where id = w2;

  -- deleting a workout drops its workout and PR XP
  delete from public.workouts where id = w2;
  select xp_total into xp from public.profiles where id = a;
  assert xp = 50, format('deleted workout revokes its XP, got %s', xp);

  -- epley
  assert public.estimated_1rm(100, 1) = 100 and public.estimated_1rm(100, 10) = 133.33
     and public.estimated_1rm(0, 10) = 0, 'estimated_1rm';

  -- own custom exercise
  insert into public.exercises (name, muscle_group, user_id) values ('Mi ejercicio', 'otros', a) returning id into own_ex;

  -- catalog is read-only for users
  failed := false;
  begin
    insert into public.exercises (name, muscle_group) values ('Hack', 'otros');
  exception when insufficient_privilege or not_null_violation then failed := true;
  end;
  assert failed, 'cannot add catalog (user_id null) exercises';
  update public.exercises set name = 'Hackeado' where id = bench;
  assert (select name from public.exercises where id = bench) = 'Press banca', 'cannot rename catalog exercises';

  -- B
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  select count(*) into n from public.workouts;
  assert n = 0, 'B cannot see A workouts';
  select count(*) into n from public.exercises where id = own_ex;
  assert n = 0, 'B cannot see A custom exercise';

  failed := false;
  begin
    insert into public.workout_sets (workout_id, exercise_id, set_no, reps, weight_kg) values (w1, squat, 1, 5, 100);
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'B cannot add sets to A workout';

  raise exception 'ALL_GYM_TESTS_PASSED (rolled back)';
end
$$;
