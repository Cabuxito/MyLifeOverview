-- Steps sync (iOS Shortcut → ingest_steps) regression test. Expected result: ERROR "ALL_STEPS_TESTS_PASSED (rolled back)".
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  tok text;
  old_tok text;
  res jsonb;
  today date;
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

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  assert (public.steps_sync_status() ->> 'connected')::boolean = false, 'no token yet';
  tok := public.rotate_steps_token();
  assert length(tok) = 64, 'token is 32 random bytes in hex';
  assert (public.steps_sync_status() ->> 'connected')::boolean, 'connected after rotating';
  assert public.steps_sync_status() ->> 'last_sync_at' is null, 'never synced';

  failed := false;
  begin
    perform 1 from private.steps_tokens;
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'authenticated cannot read token hashes';

  failed := false;
  begin
    perform public.ingest_steps(tok, 10);
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'ingest is for the Shortcut (anon) only';

  -- the Shortcut: anonymous, token only
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  execute 'set local role anon';

  res := public.ingest_steps(tok, 8432.0);
  assert (res ->> 'steps')::int = 8432 and (res ->> 'date')::date = today, format('ingest answers the saved day, got %s', res);
  res := public.ingest_steps(tok, 9120);
  assert (res ->> 'steps')::int = 9120, 'a later sync replaces the count';

  failed := false;
  begin
    perform public.ingest_steps('not-a-token', 100);
  exception when invalid_authorization_specification then failed := true;
  end;
  assert failed, 'unknown token is refused';

  failed := false;
  begin
    perform public.ingest_steps(tok, null);
  exception when null_value_not_allowed then failed := true;
  end;
  assert failed, 'missing steps are refused';

  failed := false;
  begin
    perform public.ingest_steps(tok, 300000);
  exception when check_violation then failed := true;
  end;
  assert failed, 'steps must be 0..200000';

  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  assert (select steps from public.health_logs where date = today) = 9120, 'A sees the synced steps';
  assert public.steps_sync_status() ->> 'last_sync_at' is not null, 'last sync recorded';
  assert (select xp_total from public.profiles where id = a) = 0, 'steps alone do not complete the check-in';

  -- a manual check-in on the same day keeps the synced steps (the app upserts only the fields it sends)
  insert into public.health_logs (date, sleep_hours, mood, energy) values (today, 7, 4, 4)
  on conflict (user_id, date) do update set sleep_hours = excluded.sleep_hours, mood = excluded.mood, energy = excluded.energy;
  assert (select steps from public.health_logs where date = today) = 9120, 'check-in keeps steps';

  old_tok := tok;
  tok := public.rotate_steps_token();
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  execute 'set local role anon';
  failed := false;
  begin
    perform public.ingest_steps(old_tok, 100);
  exception when invalid_authorization_specification then failed := true;
  end;
  assert failed, 'rotating revokes the old token';

  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.health_logs;
  assert n = 0, 'B cannot see A steps';
  assert (public.steps_sync_status() ->> 'connected')::boolean = false, 'B has no token';

  raise exception 'ALL_STEPS_TESTS_PASSED (rolled back)';
end
$$;
