-- People & birthdays regression test. Expected result: ERROR "ALL_PEOPLE_TESTS_PASSED (rolled back)".
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  today date := (now() at time zone 'Europe/Copenhagen')::date;
  ana uuid;
  pablo uuid;
  luis uuid;
  c1 uuid;
  c2 uuid;
  r record;
  n int;
  failed boolean;
begin
  -- throwaway users even where sign-ups are closed (see private.guard_signup)
  perform set_config('mylife.allow_signup', 'on', true);
  insert into auth.users (id, email, aud, role) values
    (a, 'a@test.invalid', 'authenticated', 'authenticated'),
    (b, 'b@test.invalid', 'authenticated', 'authenticated');

  -- 29 February falls on the 28th in other years
  assert private.birthday_in(2027, 2::smallint, 29::smallint) = '2027-02-28', 'leap birthday in a normal year';
  assert private.birthday_in(2028, 2::smallint, 29::smallint) = '2028-02-29', 'leap birthday in a leap year';

  -- ── as user a, through the app's privileges ──
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  insert into public.people (name, icon, circle, birth_month, birth_day, birth_year)
  values ('Ana', '👩', 'family', extract(month from today), extract(day from today), extract(year from today) - 30)
  returning id into ana;
  insert into public.people (name, birth_month, birth_day, contact_every_days)
  values ('Pablo', extract(month from today + 1), extract(day from today + 1), 30)
  returning id into pablo;
  insert into public.people (name, birth_month, birth_day)
  values ('Luis', extract(month from today + 10), extract(day from today + 10))
  returning id into luis;

  -- birthdays today and tomorrow get their push reminder at once
  select * into r from public.reminders where url = '/personas?p=' || ana;
  assert r.title = 'Hoy es el cumpleaños de Ana 🎉' and r.body = 'Cumple 30 años.', 'today: ' || coalesce(r.title, 'none');
  assert r.kind = 'once' and r.next_fire_at is not null, 'scheduled';
  select * into r from public.reminders where url = '/personas?p=' || pablo;
  assert r.title = 'Mañana es el cumpleaños de Pablo 🎂' and r.body is null, 'tomorrow: ' || coalesce(r.title, 'none');
  assert ((r.fire_at at time zone 'Europe/Copenhagen')::time = '19:00' or r.fire_at <= now() + interval '2 minutes'),
    'the evening before (or right away if it is later already)';
  assert not exists (select 1 from public.reminders where url = '/personas?p=' || luis), 'not 10 days ahead';

  -- invalid dates are refused
  failed := false;
  begin
    insert into public.people (name, birth_month, birth_day) values ('X', 2, 30);
  exception when check_violation then failed := true;
  end;
  assert failed, '30 February refused';
  failed := false;
  begin
    insert into public.people (name, birth_year) values ('X', 1990);
  exception when check_violation then failed := true;
  end;
  assert failed, 'a year needs a day and month';

  -- contacts: +10 XP once per person and day, taken back with the last one of that day
  insert into public.people_contacts (person_id, kind) values (pablo, 'call') returning id into c1;
  insert into public.people_contacts (person_id, kind, note) values (pablo, 'message', 'le felicité') returning id into c2;
  insert into public.people_contacts (person_id, kind, date) values (pablo, 'meet', current_date - 1);
  assert (select count(*) from public.xp_events where source = 'contact') = 2, 'one reward per person and day';
  assert (select sum(amount) from public.xp_events where source = 'contact') = 20, '+10 each';
  delete from public.people_contacts where id = c1;
  assert exists (select 1 from public.xp_events where source = 'contact' and source_id = pablo || ':' || current_date),
    'kept while another contact remains that day';
  delete from public.people_contacts where id = c2;
  assert not exists (select 1 from public.xp_events where source = 'contact' and source_id = pablo || ':' || current_date),
    'revoked with the last one';
  execute 'reset role';

  -- hourly upkeep does not duplicate; renaming moves the pending reminder but never repeats one
  perform private.people_birthday_upkeep();
  perform private.people_birthday_upkeep();
  select count(*) into n from public.reminders where url like '/personas?p=%' and user_id = a;
  assert n = 2, format('still two reminders, got %s', n);
  update public.people set name = 'Pablo M.' where id = pablo;
  assert (select title from public.reminders where url = '/personas?p=' || pablo and active) = 'Mañana es el cumpleaños de Pablo M. 🎂',
    'renamed';
  select count(*) into n from public.reminders where url = '/personas?p=' || pablo;
  assert n = 1, format('one reminder for Pablo, got %s', n);
  -- the birthday moved away: no more reminder
  update public.people set birth_month = extract(month from today + 40), birth_day = extract(day from today + 40) where id = pablo;
  assert not exists (select 1 from public.reminders where url = '/personas?p=' || pablo and active), 'moved birthday drops it';

  -- a reminder that already fired today is not sent again after a rename
  update public.reminders set active = false, last_fired_at = now() where url = '/personas?p=' || ana;
  update public.people set name = 'Ana María' where id = ana;
  assert (select count(*) from public.reminders where url = '/personas?p=' || ana) = 1, 'no second "hoy" reminder';

  -- deleting a person forgets their reminders and contacts
  delete from public.people where id = ana;
  assert not exists (select 1 from public.reminders where url = '/personas?p=' || ana), 'reminders gone';
  assert exists (select 1 from cron.job where jobname = 'mylife-people-birthdays'), 'hourly job registered';

  -- ── user b: isolation ──
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  assert (select count(*) from public.people) = 0, 'b sees no people of a';
  assert (select count(*) from public.people_contacts) = 0, 'b sees no contacts of a';
  failed := false;
  begin
    insert into public.people_contacts (person_id) values (luis);
  exception when check_violation then failed := true;
  end;
  assert failed, 'b cannot log a contact with a''s person';
  failed := false;
  begin
    perform private.people_birthday_upkeep();
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'the app cannot run the upkeep';
  execute 'reset role';

  raise exception 'ALL_PEOPLE_TESTS_PASSED (rolled back)';
end
$$;
