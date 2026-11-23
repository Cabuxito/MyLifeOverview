-- Weekly summary regression test. Expected result: ERROR "ALL_WEEKLY_TESTS_PASSED (rolled back)".
-- Uses last week (Monday–Sunday in Europe/Copenhagen), which is entirely in the past.
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  tz text := 'Europe/Copenhagen';
  today date := (now() at time zone 'Europe/Copenhagen')::date;
  ws date; -- last week's Monday
  h_daily uuid;
  h_new uuid;
  h_archived uuid;
  w uuid;
  bench uuid;
  conn uuid;
  acc uuid;
  transfers uuid;
  r uuid;
  s jsonb;
  txt text;
  failed boolean;
begin
  -- throwaway users even where sign-ups are closed (see private.guard_signup)
  perform set_config('mylife.allow_signup', 'on', true);
  insert into auth.users (id, email, aud, role) values
    (a, 'a@test.invalid', 'authenticated', 'authenticated'),
    (b, 'b@test.invalid', 'authenticated', 'authenticated');
  ws := today - (extract(isodow from today)::integer - 1) - 7;
  select id into bench from public.exercises where name = 'Press banca' and user_id is null;
  select id into transfers from public.categories where code = 'transfers';

  -- habits: daily since a month ago (7 scheduled days), Mondays-only created on Thursday (0), daily archived on Wednesday (2)
  insert into public.habits (user_id, name, created_at) values (a, 'Leer', now() - interval '30 days') returning id into h_daily;
  insert into public.habits (user_id, name, days_of_week, created_at)
  values (a, 'Lunes', '{1}', (ws + 3 + time '09:00') at time zone tz) returning id into h_new;
  insert into public.habits (user_id, name, created_at, archived_at)
  values (a, 'Viejo', now() - interval '30 days', (ws + 2 + time '09:00') at time zone tz) returning id into h_archived;
  insert into public.habit_logs (user_id, habit_id, date)
  select a, h_daily, ws + d from generate_series(0, 4) d;
  insert into public.habit_logs (user_id, habit_id, date) values (a, h_archived, ws);
  insert into public.habit_logs (user_id, habit_id, date) values (a, h_daily, ws - 1); -- the Sunday before: not counted

  -- tasks: one done last week, one done before it, one overdue
  insert into public.tasks (user_id, title, done_at) values (a, 'Hecha', (ws + 2 + time '18:00') at time zone tz);
  insert into public.tasks (user_id, title, done_at) values (a, 'Antes', (ws - 1 + time '18:00') at time zone tz);
  insert into public.tasks (user_id, title, due_date) values (a, 'Vencida', today - 1);

  -- gym: a finished 45-minute workout (4 sets, 1500 kg) and an unfinished one
  insert into public.workouts (user_id, name, started_at, ended_at)
  values (a, 'Pecho', (ws + 1 + time '10:00') at time zone tz, (ws + 1 + time '10:45') at time zone tz) returning id into w;
  insert into public.workout_sets (user_id, workout_id, exercise_id, set_no, reps, weight_kg) values
    (a, w, bench, 1, 10, 50), (a, w, bench, 2, 10, 50), (a, w, bench, 3, 10, 50), (a, w, bench, 4, 8, 0);
  insert into public.workouts (user_id, name, started_at) values (a, 'A medias', (ws + 3 + time '10:00') at time zone tz)
  returning id into w;
  insert into public.workout_sets (user_id, workout_id, exercise_id, set_no, reps, weight_kg) values (a, w, bench, 1, 5, 100);

  -- health: two days last week, an older weight to compare with
  insert into public.health_logs (user_id, date, sleep_hours, mood, energy, steps, weight_kg) values
    (a, ws + 1, 7, 4, 3, 8000, 80),
    (a, ws + 5, 8, 5, 4, 10000, 79.5),
    (a, ws - 3, null, null, null, null, 81);

  -- XP earned last week (ledger rows dated last week)
  insert into public.xp_events (user_id, source, source_id, amount, created_at) values
    (a, 'task', 'weekly-test-1', 25, (ws + 2 + time '12:00') at time zone tz),
    (a, 'pr', 'weekly-test-2', 15, (ws + 1 + time '10:30') at time zone tz),
    (a, 'task', 'weekly-test-3', 99, (ws - 1 + time '12:00') at time zone tz);

  -- money: groceries 500, rent 9000, salary 25000, a transfer and a pending charge left out, one from the week before
  insert into public.bank_connections (user_id, aspsp_name, aspsp_country) values (a, 'Nordea', 'DK') returning id into conn;
  insert into public.bank_accounts (user_id, connection_id, external_uid) values (a, conn, 'weekly-acc') returning id into acc;
  insert into public.transactions (user_id, account_id, external_id, booking_date, amount, description) values
    (a, acc, 'w1', ws, -300, 'Dankort-nota NETTO 4521 København'),
    (a, acc, 'w2', ws + 4, -200, 'Dankort-nota NETTO 4521 København'),
    (a, acc, 'w3', ws + 1, 25000, 'Lønoverførsel ACME ApS'),
    (a, acc, 'w4', ws + 2, -9000, 'Husleje november'),
    (a, acc, 'w5', ws - 2, -777, 'Dankort-nota NETTO 4521 København');
  insert into public.transactions (user_id, account_id, external_id, booking_date, amount, description, category_id)
  values (a, acc, 'w6', ws + 3, -5000, 'Til opsparing', transfers);
  insert into public.transactions (user_id, account_id, external_id, booking_date, amount, description, status)
  values (a, acc, 'w7', ws + 3, -60, 'Dankort-nota NETTO 4521 København', 'pending');

  s := private.weekly_summary_for(a, ws + 4); -- any day of the week snaps back to Monday
  assert (s ->> 'week_start')::date = ws and (s ->> 'week_end')::date = ws + 6, 'week bounds';
  assert (s ->> 'days_counted')::integer = 7, 'a past week counts all 7 days';
  assert (s #>> '{habits,scheduled}')::integer = 9, 'scheduled habit days: ' || (s #>> '{habits,scheduled}');
  assert (s #>> '{habits,done}')::integer = 6, 'done habit days: ' || (s #>> '{habits,done}');
  assert (s #>> '{tasks,done}')::integer = 1, 'tasks done';
  assert (s #>> '{tasks,overdue}')::integer = 1, 'tasks overdue';
  assert (s #>> '{gym,workouts}')::integer = 1, 'finished workouts only';
  assert (s #>> '{gym,minutes}')::integer = 45, 'workout minutes';
  assert (s #>> '{gym,sets}')::integer = 4, 'sets';
  assert (s #>> '{gym,volume_kg}')::numeric = 1500, 'volume';
  assert (s #>> '{gym,prs}')::integer = 1, 'records';
  assert (s #>> '{health,check_ins}')::integer = 2, 'complete check-ins';
  assert (s #>> '{health,sleep_avg}')::numeric = 7.5, 'sleep average';
  assert (s #>> '{health,mood_avg}')::numeric = 4.5, 'mood average';
  assert (s #>> '{health,steps_avg}')::numeric = 9000, 'steps average';
  assert (s #>> '{health,weight}')::numeric = 79.5, 'latest weight of the week';
  assert (s #>> '{health,weight_before}')::numeric = 81, 'weight before the week';
  assert (s #>> '{money,connected}')::boolean, 'bank connected';
  assert (s #>> '{money,spent}')::numeric = 9500, 'spent: ' || (s #>> '{money,spent}');
  assert (s #>> '{money,income}')::numeric = 25000, 'income';
  assert jsonb_array_length(s #> '{money,top}') = 2, 'top categories';
  assert (s #>> '{money,top,0,spent}')::numeric = 9000, 'biggest category first';
  assert (s ->> 'xp')::integer = 40, 'xp: ' || (s ->> 'xp');

  -- first days only (a week in progress is compared with the same days of the previous one)
  s := private.weekly_summary_for(a, ws, 3);
  assert (s ->> 'days_counted')::integer = 3, 'three days counted';
  assert (s #>> '{habits,scheduled}')::integer = 5 and (s #>> '{habits,done}')::integer = 4, 'habits Mon–Wed';
  assert (s #>> '{money,spent}')::numeric = 9300, 'spent Mon–Wed: ' || (s #>> '{money,spent}');
  assert (s #>> '{gym,workouts}')::integer = 1 and (s ->> 'xp')::integer = 40, 'gym and xp Mon–Wed';
  assert (s #>> '{health,check_ins}')::integer = 1, 'check-ins Mon–Wed';

  -- the current week only counts up to today
  s := private.weekly_summary_for(a, today);
  assert (s ->> 'days_counted')::integer = extract(isodow from today)::integer, 'current week counts up to today';
  assert private.format_int(1234567.4) = '1.234.567', 'thousands with dots';

  -- notification text, delivered through a reminder that opens /resumen
  txt := private.weekly_summary_text(a);
  assert txt like '🏋️ %' and txt not like '%XP%', 'summary text, without XP: ' || coalesce(txt, 'null');
  assert txt like '%kr%', 'money shown when a bank is connected';
  assert private.weekly_summary_text(b) not like '%kr%', 'no money line without a bank';
  insert into public.reminders (user_id, title, body, url, kind, time_of_day, days_of_week)
  values (a, 'Tu semana', 'texto fijo', '/resumen', 'weekly', '19:00', '{7}') returning id into r;
  update public.reminders set next_fire_at = now() - interval '1 minute' where id = r;
  select c.body into txt from public.claim_due_reminders(200) c where c.reminder_id = r;
  assert txt = private.weekly_summary_text(a), 'reminder carries the summary';
  update public.reminders set url = '/', next_fire_at = now() - interval '1 minute' where id = r;
  select c.body into txt from public.claim_due_reminders(200) c where c.reminder_id = r;
  assert txt = 'texto fijo', 'other reminders keep their text';

  -- as user b: own (empty) summary only, no access to the private helpers
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  s := public.weekly_summary(ws);
  assert (s #>> '{habits,scheduled}')::integer = 0 and (s #>> '{gym,workouts}')::integer = 0, 'b sees only b';
  assert not (s #>> '{money,connected}')::boolean, 'b has no bank';
  s := public.weekly_summary();
  assert (s ->> 'week_start')::date = ws + 7, 'default is this week';
  failed := false;
  begin
    perform private.weekly_summary_for(a, ws);
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'private summary not callable by the app';
  execute 'reset role';

  execute 'set local role anon';
  failed := false;
  begin
    perform public.weekly_summary(ws);
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'anon cannot read summaries';
  execute 'reset role';

  raise exception 'ALL_WEEKLY_TESTS_PASSED (rolled back)';
end
$$;
