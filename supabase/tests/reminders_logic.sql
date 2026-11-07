-- Reminder scheduling + claiming + privileges. Expected result: ERROR "ALL_REMINDER_TESTS_PASSED (rolled back)".
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  tz text := 'Europe/Copenhagen';
  r_once uuid;
  r_daily uuid;
  n int;
  failed boolean;
  claimed int;
begin
  -- throwaway users even where sign-ups are closed (see private.guard_signup)
  perform set_config('mylife.allow_signup', 'on', true);
  -- ── schedule maths ──
  -- DST ends in Copenhagen on 2026-10-25: 08:00 local is 06:00Z before and 07:00Z after.
  assert public.reminder_next_fire('daily', '08:00', '{}', null, null, tz, '2026-10-24 06:00:00+00')
         = '2026-10-25 07:00:00+00', 'daily across DST end';
  assert public.reminder_next_fire('daily', '08:00', '{}', null, null, tz, '2026-10-24 05:59:00+00')
         = '2026-10-24 06:00:00+00', 'daily later today';
  -- weekly Mon+Wed 18:00, asked right at Monday 18:00 -> Wednesday
  assert public.reminder_next_fire('weekly', '18:00', '{1,3}', null, null, tz, '2026-11-02 17:00:00+00')
         = '2026-11-04 17:00:00+00', 'weekly skips to next scheduled day';
  -- monthly on the 31st clamps to the end of shorter months
  assert public.reminder_next_fire('monthly', '09:00', '{}', 31::smallint, null, tz, '2027-02-01 00:00:00+00')
         = '2027-02-28 08:00:00+00', 'monthly 31st in February';
  assert public.reminder_next_fire('monthly', '09:00', '{}', 31::smallint, null, tz, '2026-11-02 00:00:00+00')
         = '2026-11-30 08:00:00+00', 'monthly 31st in November';
  -- once: future returns itself, past returns null
  assert public.reminder_next_fire('once', null, '{}', null, '2030-01-01 10:00:00+00', tz, now())
         = '2030-01-01 10:00:00+00', 'once in future';
  assert public.reminder_next_fire('once', null, '{}', null, '2020-01-01 10:00:00+00', tz, now()) is null, 'once in past';
  -- non-existent local time (DST start 2027-03-28 02:30) still schedules
  assert public.reminder_next_fire('daily', '02:30', '{}', null, null, tz, '2027-03-27 12:00:00+00') is not null,
         'daily on DST start';

  -- ── rows & privileges ──
  insert into auth.users (id, email, aud, role)
  values (a, 'a@test.invalid', 'authenticated', 'authenticated'),
         (b, 'b@test.invalid', 'authenticated', 'authenticated');

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  insert into public.reminders (title, kind, fire_at, timezone) values ('Llamar', 'once', now() + interval '1 hour', tz)
  returning id into r_once;
  insert into public.reminders (title, kind, time_of_day, timezone, url) values ('Gym', 'daily', '18:00', tz, '/gym')
  returning id into r_daily;
  assert (select next_fire_at from public.reminders where id = r_daily) > now(), 'trigger schedules daily';

  failed := false;
  begin
    update public.reminders set next_fire_at = now() - interval '1 day' where id = r_daily;
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'client cannot move next_fire_at';

  failed := false;
  begin
    perform public.claim_due_reminders();
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'client cannot claim reminders';

  failed := false;
  begin
    perform public.push_server_config();
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'client cannot read push secrets';

  failed := false;
  begin
    insert into public.reminders (title, kind, time_of_day, timezone) values ('x', 'daily', '08:00', 'Mars/Olympus');
  exception when check_violation then failed := true;
  end;
  assert failed, 'unknown timezone rejected';

  failed := false;
  begin
    insert into public.reminders (title, kind, time_of_day, url) values ('x', 'daily', '08:00', 'https://evil.example');
  exception when check_violation then failed := true;
  end;
  assert failed, 'only in-app paths as url';

  update public.reminders set active = false where id = r_daily;
  assert (select next_fire_at from public.reminders where id = r_daily) is null, 'paused reminder has no next fire';
  update public.reminders set active = true where id = r_daily;

  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  select count(*) into n from public.reminders;
  assert n = 0, 'B cannot see A reminders';

  -- ── claiming (service role, as the Edge Function) ──
  execute 'reset role';
  update public.reminders set next_fire_at = now() - interval '1 minute' where id in (r_once, r_daily);
  execute 'set local role service_role';
  select count(*) into claimed from public.claim_due_reminders();
  assert claimed = 2, format('claims both due reminders, got %s', claimed);
  select count(*) into claimed from public.claim_due_reminders();
  assert claimed = 0, 'a reminder is claimed only once';
  execute 'reset role';
  assert (select not active and next_fire_at is null from public.reminders where id = r_once), 'once deactivates after firing';
  assert (select active and next_fire_at > now() and last_fired_at is not null from public.reminders where id = r_daily),
         'daily moves to its next occurrence';

  raise exception 'ALL_REMINDER_TESTS_PASSED (rolled back)';
end
$$;
