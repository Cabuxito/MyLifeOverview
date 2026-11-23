-- Apple Watch data (iOS Shortcut → ingest_health) regression test. Expected result: ERROR "ALL_WATCH_HEALTH_TESTS_PASSED (rolled back)".
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  tok text;
  res jsonb;
  today date;
  r record;
  n int;
  failed boolean;
begin
  -- throwaway users even where sign-ups are closed (see private.guard_signup)
  perform set_config('mylife.allow_signup', 'on', true);
  insert into auth.users (id, email, aud, role)
  values (a, 'a@test.invalid', 'authenticated', 'authenticated'),
         (b, 'b@test.invalid', 'authenticated', 'authenticated');
  update public.profiles set timezone = 'Pacific/Kiritimati' where id = a;  -- UTC+14: "today" differs from UTC
  today := (now() at time zone 'Pacific/Kiritimati')::date;

  -- Shortcut numbers: decimal comma or point, blanks and junk are null; sleep in hours, minutes or seconds
  assert private.health_number('7,5') = 7.5 and private.health_number(' 8432.0 ') = 8432, 'numbers with comma or point';
  assert private.health_number('') is null and private.health_number('abc') is null and private.health_number(null) is null,
    'blank or junk is null';
  assert private.sleep_hours_from(7.5) = 7.5 and private.sleep_hours_from(450) = 7.5 and private.sleep_hours_from(27000) = 7.5,
    'sleep in hours, minutes or seconds';
  assert private.sleep_hours_from(0) is null and private.sleep_hours_from(100000) is null, 'impossible sleep is null';

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  tok := public.rotate_steps_token();

  failed := false;
  begin
    perform public.ingest_health(tok, p_steps => '10');
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'ingest is for the Shortcut (anon) only';

  -- the Shortcut: anonymous, token only
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  execute 'set local role anon';

  res := public.ingest_health(tok, p_steps => '8432.0', p_sleep => '27000', p_resting_hr => '54', p_hrv_ms => '61,4',
                              p_active_kcal => '412');
  assert (res ->> 'date')::date = today, format('values land on today in the user timezone, got %s', res);
  assert (res ->> 'steps')::int = 8432 and (res ->> 'sleep_hours')::numeric = 7.5 and (res ->> 'sleep_source') = 'watch'
     and (res ->> 'resting_hr')::int = 54 and (res ->> 'hrv_ms')::int = 61 and (res ->> 'active_kcal')::int = 412,
    format('everything saved, got %s', res);

  -- a later sync with fewer or unusable values keeps what the day had
  res := public.ingest_health(tok, p_steps => '9120', p_resting_hr => '0', p_hrv_ms => '', p_active_kcal => 'abc');
  assert (res ->> 'steps')::int = 9120 and (res ->> 'resting_hr')::int = 54 and (res ->> 'hrv_ms')::int = 61
     and (res ->> 'active_kcal')::int = 412 and (res ->> 'sleep_hours')::numeric = 7.5, format('partial sync, got %s', res);

  -- the watch refreshes its own sleep
  res := public.ingest_health(tok, p_sleep => '7,8');
  assert (res ->> 'sleep_hours')::numeric = 7.8 and (res ->> 'sleep_source') = 'watch', format('watch sleep refreshed, got %s', res);

  failed := false;
  begin
    perform public.ingest_health(tok, p_resting_hr => '0', p_hrv_ms => '');
  exception when null_value_not_allowed then failed := true;
  end;
  assert failed, 'a sync with nothing usable is refused';

  failed := false;
  begin
    perform public.ingest_health('not-a-token', p_steps => '100');
  exception when invalid_authorization_specification then failed := true;
  end;
  assert failed, 'unknown token is refused';

  -- in the app: mood and energy complete the check-in with the watch's sleep
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  update public.health_logs set mood = 4, energy = 3 where date = today;
  select * into r from public.health_logs where date = today;
  assert r.sleep_source = 'watch', 'saving mood and energy keeps the watch as the sleep source';
  assert (select xp_total from public.profiles where id = a) = 10, 'watch sleep + mood + energy complete the check-in';

  -- the client cannot fake the source
  update public.health_logs set sleep_source = 'manual' where date = today;
  assert (select sleep_source from public.health_logs where date = today) = 'watch', 'sleep_source is not writable';

  -- sleep typed by hand wins over the watch from then on
  update public.health_logs set sleep_hours = 6 where date = today;
  assert (select sleep_source from public.health_logs where date = today) = 'manual', 'typed sleep is manual';
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  execute 'set local role anon';
  res := public.ingest_health(tok, p_sleep => '8', p_resting_hr => '56');
  assert (res ->> 'sleep_hours')::numeric = 6 and (res ->> 'sleep_source') = 'manual' and (res ->> 'resting_hr')::int = 56,
    format('the watch never overwrites typed sleep, got %s', res);

  -- clearing the typed sleep hands it back to the watch
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  update public.health_logs set sleep_hours = null where date = today;
  assert (select sleep_source from public.health_logs where date = today) is null, 'no sleep, no source';
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  execute 'set local role anon';
  res := public.ingest_health(tok, p_sleep => '480');
  assert (res ->> 'sleep_hours')::numeric = 8 and (res ->> 'sleep_source') = 'watch', format('watch fills it again, got %s', res);

  -- a new day typed by hand (the app inserts with whatever it sends) is manual
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.health_logs (date, sleep_hours, sleep_source) values (today - 1, 7, 'watch');
  assert (select sleep_source from public.health_logs where date = today - 1) = 'manual', 'inserted sleep is manual';

  -- quick capture ("dormí 6 horas") is typed sleep too
  execute 'reset role';
  perform private.capture_for(a, 'dormí 6 horas');
  assert (select sleep_hours from public.health_logs where user_id = a and date = today) = 6
     and (select sleep_source from public.health_logs where user_id = a and date = today) = 'manual', 'captured sleep is manual';

  -- B sees nothing of A
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.health_logs;
  assert n = 0, 'B cannot see A health';
  execute 'reset role';

  raise exception 'ALL_WATCH_HEALTH_TESTS_PASSED (rolled back)';
end
$$;
