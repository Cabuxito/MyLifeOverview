-- Documents regression test. Expected result: ERROR "ALL_DOCUMENTS_TESTS_PASSED (rolled back)".
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  today date := (now() at time zone 'Europe/Copenhagen')::date;
  passport uuid;
  card uuid;
  rem uuid;
  r record;
  failed boolean;
begin
  -- throwaway users even where sign-ups are closed (see private.guard_signup)
  perform set_config('mylife.allow_signup', 'on', true);
  insert into auth.users (id, email, aud, role) values
    (a, 'a@test.invalid', 'authenticated', 'authenticated'),
    (b, 'b@test.invalid', 'authenticated', 'authenticated');

  assert exists (select 1 from storage.buckets where id = 'documents' and not public), 'private bucket';

  -- ── as user a, through the app's privileges ──
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  -- a passport expiring in 200 days: push 30 days before at 10:00
  insert into public.documents (name, kind, expires_on, file_path, file_name, file_type, file_size)
  values ('Pasaporte', 'id', today + 200, a || '/x/pasaporte.pdf', 'pasaporte.pdf', 'application/pdf', 120000)
  returning id into passport;
  select m.* into r from public.reminders m join public.documents d on d.reminder_id = m.id where d.id = passport;
  assert r.title = 'Tu «Pasaporte» caduca el ' || to_char(today + 200, 'DD/MM/YYYY'), 'title: ' || coalesce(r.title, 'none');
  assert r.body = 'Quedan 30 días: renuévalo a tiempo.', 'body';
  assert r.url = '/documentos?d=' || passport and r.kind = 'once', 'link and kind';
  assert (r.fire_at at time zone 'Europe/Copenhagen') = (today + 170) + time '10:00', 'fires 30 days before at 10:00';
  rem := r.id;

  -- a new date or lead time moves the reminder
  update public.documents set remind_days_before = 90 where id = passport;
  assert not exists (select 1 from public.reminders where id = rem), 'old reminder gone';
  assert (select (m.fire_at at time zone 'Europe/Copenhagen')::date from public.reminders m
            join public.documents d on d.reminder_id = m.id where d.id = passport) = today + 110, 'moved to 90 days before';

  -- no reminder when the moment has passed or there is no date
  insert into public.documents (name, expires_on) values ('Tarjeta sanitaria', today + 10) returning id into card;
  assert (select reminder_id is null from public.documents where id = card), 'too late for a 30-day reminder';
  update public.documents set remind_days_before = 7 where id = card;
  assert (select reminder_id is not null from public.documents where id = card), '7 days before still ahead';
  update public.documents set expires_on = null where id = card;
  assert (select reminder_id is null from public.documents where id = card), 'no date, no reminder';

  -- server-only and ownership rules
  failed := false;
  begin
    update public.documents set reminder_id = null where id = passport;
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'reminder_id is server-only';
  failed := false;
  begin
    insert into public.documents (name, file_path, file_name) values ('Ajeno', b || '/y/x.pdf', 'x.pdf');
  exception when check_violation then failed := true;
  end;
  assert failed, 'files only in the own folder';

  -- storage: own folder only
  insert into storage.objects (bucket_id, name, owner) values ('documents', a || '/x/pasaporte.pdf', a);
  failed := false;
  begin
    insert into storage.objects (bucket_id, name, owner) values ('documents', b || '/y/x.pdf', a);
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'cannot upload into someone else''s folder';
  execute 'reset role';

  -- deleting the document deletes its pending reminder
  select reminder_id into rem from public.documents where id = passport;
  delete from public.documents where id = passport;
  assert not exists (select 1 from public.reminders where id = rem), 'reminder deleted with the document';

  -- ── user b: isolation ──
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  assert (select count(*) from public.documents) = 0, 'b sees no documents of a';
  assert (select count(*) from storage.objects where bucket_id = 'documents') = 0, 'b sees no files of a';
  execute 'reset role';

  raise exception 'ALL_DOCUMENTS_TESTS_PASSED (rolled back)';
end
$$;
