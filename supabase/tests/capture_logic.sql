-- Quick capture regression test. Expected result: ERROR "ALL_CAPTURE_TESTS_PASSED (rolled back)".
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  today date := (now() at time zone 'Europe/Copenhagen')::date;
  friday date;
  leer uuid;
  flex uuid;
  r jsonb;
  t record;
  token text;
  old_token text;
  failed boolean;
begin
  -- throwaway users even where sign-ups are closed (see private.guard_signup)
  perform set_config('mylife.allow_signup', 'on', true);
  insert into auth.users (id, email, aud, role) values
    (a, 'a@test.invalid', 'authenticated', 'authenticated'),
    (b, 'b@test.invalid', 'authenticated', 'authenticated');
  friday := today + coalesce(nullif((5 - extract(isodow from today)::integer + 7) % 7, 0), 7);

  -- ── tasks ──
  r := private.capture_for(a, 'Comprar pan mañana');
  assert (r ->> 'ok')::boolean and r ->> 'kind' = 'task', 'task captured';
  assert r ->> 'message' = '📝 Tarea apuntada: Comprar pan · mañana', 'task message: ' || (r ->> 'message');
  select * into t from public.tasks where user_id = a and title = 'Comprar pan';
  assert t.due_date = today + 1 and t.priority = 2, 'due tomorrow, normal priority';

  perform private.capture_for(a, 'recuérdame que llame a Ana el viernes');
  assert (select due_date from public.tasks where user_id = a and title = 'Llame a Ana') = friday, 'next Friday';

  r := private.capture_for(a, 'Urgente: pagar el alquiler hoy.');
  select * into t from public.tasks where user_id = a and title = 'Pagar el alquiler';
  assert t.due_date = today and t.priority = 3, 'urgent, today';
  assert r ->> 'message' like '%· hoy · prioridad alta', 'urgent message: ' || (r ->> 'message');

  perform private.capture_for(a, 'tarea revisar el coche');
  assert (select due_date is null from public.tasks where user_id = a and title = 'Revisar el coche'), 'no date';
  perform private.capture_for(a, 'MAÑANA llamar');
  assert exists (select 1 from public.tasks where user_id = a and title = 'MAÑANA llamar'), 'a date in front is kept as text';

  -- ── water ──
  r := private.capture_for(a, 'Agua');
  assert r ->> 'kind' = 'water' and r ->> 'message' = '💧 Agua apuntada: 1 vaso hoy', 'one glass: ' || (r ->> 'message');
  perform private.capture_for(a, '2 vasos de agua');
  perform private.capture_for(a, 'bebí dos vasos de agua');
  r := private.capture_for(a, 'un vaso de agua.');
  assert r ->> 'message' = '💧 Agua apuntada: 6 vasos hoy', 'glasses add up: ' || (r ->> 'message');
  assert (select water_glasses from public.health_logs where user_id = a and date = today) = 6, 'water stored';

  -- ── weight, sleep, mood, energy ──
  r := private.capture_for(a, 'Peso 81,5');
  assert r ->> 'message' = '⚖️ Peso apuntado: 81,5 kg', 'weight message: ' || (r ->> 'message');
  r := private.capture_for(a, '80 kg');
  assert r ->> 'message' = '⚖️ Peso apuntado: 80 kg', 'whole weight message: ' || (r ->> 'message');
  assert (select weight_kg from public.health_logs where user_id = a and date = today) = 80, 'weight replaced';
  r := private.capture_for(a, 'peso 999');
  assert not (r ->> 'ok')::boolean, 'impossible weight refused';

  r := private.capture_for(a, 'Dormí siete horas y media');
  assert r ->> 'message' = '😴 Sueño apuntado: 7,5 h', 'sleep message: ' || (r ->> 'message');
  perform private.capture_for(a, 'Ánimo 4');
  perform private.capture_for(a, 'energía tres');
  select * into t from public.health_logs where user_id = a and date = today;
  assert t.sleep_hours = 7.5 and t.mood = 4 and t.energy = 3 and t.water_glasses = 6, 'health fields kept together';

  -- ── habits ──
  insert into public.habits (user_id, name) values (a, 'Leer 20 min') returning id into leer;
  insert into public.habits (user_id, name, target_per_day) values (a, 'Flexiones', 3) returning id into flex;
  r := private.capture_for(a, 'hecho leer');
  assert r ->> 'message' = '✅ «Leer 20 min» hecho hoy', 'habit done: ' || (r ->> 'message');
  r := private.capture_for(a, 'Hecho leer');
  assert r ->> 'message' = '✅ «Leer 20 min» ya estaba completo hoy', 'not counted twice: ' || (r ->> 'message');
  assert (select count from public.habit_logs where habit_id = leer and date = today) = 1, 'one log';
  r := private.capture_for(a, 'hice flexiones');
  assert r ->> 'message' = '✅ «Flexiones» 1 de 3 hoy', 'partial habit: ' || (r ->> 'message');
  r := private.capture_for(a, 'hecho yoga');
  assert not (r ->> 'ok')::boolean and r ->> 'message' like '%«yoga»%', 'unknown habit: ' || (r ->> 'message');

  -- ── note ──
  perform private.capture_for(a, 'nota: me siento genial');
  perform private.capture_for(a, 'Nota dormí poco');
  assert (select note from public.health_logs where user_id = a and date = today) = 'me siento genial · dormí poco', 'notes append';

  -- ── nothing / too long ──
  assert not (private.capture_for(a, '  ¿? ') ->> 'ok')::boolean, 'empty refused';
  assert not (private.capture_for(a, repeat('x', 301)) ->> 'ok')::boolean, 'too long refused';
  assert (select count(*) from public.tasks where user_id = a) = 5, 'only the five tasks were created';

  -- ── the Shortcut: token, anon, isolation ──
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  old_token := public.rotate_capture_token();
  token := public.rotate_capture_token();
  assert token ~ '^[0-9a-f]{64}$' and token <> old_token, 'fresh token';
  assert (public.capture_token_status() ->> 'connected')::boolean, 'status connected';
  r := public.capture('comprar leche');
  assert (r ->> 'ok')::boolean, 'capture from the app';
  execute 'reset role';
  assert exists (select 1 from public.tasks where user_id = a and title = 'Comprar leche'), 'app capture is for the caller';

  execute 'set local role anon';
  r := public.quick_capture(token, 'llamar al banco mañana');
  assert (r ->> 'ok')::boolean, 'shortcut capture';
  failed := false;
  begin
    perform public.quick_capture(old_token, 'x');
  exception when sqlstate '28000' then failed := true;
  end;
  assert failed, 'the previous token stops working';
  failed := false;
  begin
    perform public.capture('x');
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'anon cannot capture without a token';
  failed := false;
  begin
    perform public.rotate_capture_token();
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'anon cannot make tokens';
  execute 'reset role';
  assert exists (select 1 from public.tasks where user_id = a and title = 'Llamar al banco' and due_date = today + 1),
    'shortcut task belongs to the token owner';
  assert (select last_used_at is not null from private.capture_tokens where user_id = a), 'last use recorded';

  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  assert not (public.capture_token_status() ->> 'connected')::boolean, 'b has no token';
  perform public.capture('cosa de b');
  failed := false;
  begin
    perform private.capture_for(a, 'x');
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'the app cannot capture for someone else';
  execute 'reset role';
  assert exists (select 1 from public.tasks where user_id = b and title = 'Cosa de b'), 'b captures for b';
  assert (select count(*) from public.tasks where user_id = a) = 7, 'nothing landed on a';

  raise exception 'ALL_CAPTURE_TESTS_PASSED (rolled back)';
end
$$;
