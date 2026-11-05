-- Bank sync regression test (server side of the `bank` Edge Function).
-- Expected result: ERROR "ALL_BANK_TESTS_PASSED (rolled back)".
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  conn uuid;
  conn2 uuid;
  acc uuid;
  n int;
  res jsonb;
  shopping uuid;
  failed boolean;
begin
  -- throwaway users even where sign-ups are closed (see private.guard_signup)
  perform set_config('mylife.allow_signup', 'on', true);
  insert into auth.users (id, email, aud, role) values
    (a, 'a@test.invalid', 'authenticated', 'authenticated'),
    (b, 'b@test.invalid', 'authenticated', 'authenticated');
  select id into shopping from public.categories where code = 'shopping';

  -- first consent: connection, session and two accounts
  conn := public.bank_save_session(a, 'Nordea', 'DK', 'session-1', now() + interval '180 days',
    '[{"external_uid":"hash-main","api_uid":"uid-1","name":"Lønkonto","iban_last4":"4821","currency":"DKK"},
      {"external_uid":"hash-save","api_uid":"uid-2","name":"Opsparing","iban_last4":"9930","currency":"DKK"}]');
  select count(*) into n from public.bank_accounts where connection_id = conn;
  assert n = 2, format('two accounts stored, got %s', n);
  assert (select private.secret_read(session_secret) from private.bank_sessions where connection_id = conn) = 'session-1', 'session stored';
  select id into acc from public.bank_accounts where external_uid = 'hash-main';

  -- the same account can belong to another user too (joint account), without touching a's row
  perform public.bank_save_session(b, 'Nordea', 'DK', 'session-b', now() + interval '180 days',
    '[{"external_uid":"hash-main","api_uid":"uid-b","name":"Fælles","currency":"DKK"}]');
  assert (select api_uid from public.bank_accounts where id = acc) = 'uid-1', 'a''s account untouched by b';

  -- transactions: booked + pending; the trigger categorizes them
  res := public.bank_store_transactions(acc, current_date - 30, jsonb_build_array(
    jsonb_build_object('external_id', 'e1', 'booking_date', current_date - 3, 'amount', -250.5,
                       'description', 'Dankort-nota NETTO 4521', 'status', 'booked'),
    jsonb_build_object('external_id', 'p1', 'booking_date', current_date - 1, 'amount', -99,
                       'description', 'Spotify', 'status', 'pending')));
  assert (res ->> 'written')::int = 2, format('two written, got %s', res);
  assert (select c.code from public.transactions t join public.categories c on c.id = t.category_id where t.external_id = 'e1') = 'groceries',
    'stored transactions are categorized';

  -- the user recategorizes e1; a re-sync with a corrected description must keep that choice
  update public.transactions set category_id = shopping where external_id = 'e1';
  res := public.bank_store_transactions(acc, current_date - 30, jsonb_build_array(
    jsonb_build_object('external_id', 'e1', 'booking_date', current_date - 3, 'amount', -250.5,
                       'description', 'Dankort-nota NETTO 4521 KBH', 'status', 'booked'),
    jsonb_build_object('external_id', 'b1', 'booking_date', current_date - 1, 'amount', -99,
                       'description', 'Spotify', 'status', 'booked')));
  assert (select category_id from public.transactions where external_id = 'e1') = shopping, 'user category survives sync';
  assert (select description from public.transactions where external_id = 'e1') = 'Dankort-nota NETTO 4521 KBH', 'details updated';
  assert (res ->> 'removed_pending')::int = 1, format('stale pending removed, got %s', res);
  assert not exists (select 1 from public.transactions where external_id = 'p1'), 'pending row gone';
  select count(*) into n from public.transactions where account_id = acc;
  assert n = 2, format('no duplicates after re-sync, got %s', n);

  -- unchanged rows are not rewritten
  res := public.bank_store_transactions(acc, current_date - 30, jsonb_build_array(
    jsonb_build_object('external_id', 'b1', 'booking_date', current_date - 1, 'amount', -99,
                       'description', 'Spotify', 'status', 'booked')));
  assert (res ->> 'written')::int = 0, format('identical row not rewritten, got %s', res);

  -- the same row twice in one batch (overlapping pages) is stored once
  res := public.bank_store_transactions(acc, current_date - 30, jsonb_build_array(
    jsonb_build_object('external_id', 'd1', 'booking_date', current_date, 'amount', -10, 'description', 'Kaffe', 'status', 'booked'),
    jsonb_build_object('external_id', 'd1', 'booking_date', current_date, 'amount', -10, 'description', 'Kaffe', 'status', 'booked')));
  select count(*) into n from public.transactions where account_id = acc and external_id = 'd1';
  assert n = 1, format('duplicate in batch stored once, got %s', n);

  -- renewal: same connection, new session, account uids refreshed, history kept
  conn2 := public.bank_save_session(a, 'Nordea', 'DK', 'session-2', now() + interval '180 days',
    '[{"external_uid":"hash-main","api_uid":"uid-1b","name":null,"currency":"DKK"}]');
  assert conn2 = conn, 'renewal reuses the connection';
  assert (select private.secret_read(session_secret) from private.bank_sessions where connection_id = conn) = 'session-2',
    'session replaced';
  assert (select s.session_id from public.bank_sync_targets(a) s) = 'session-2', 'sync targets get the decrypted session';
  assert (select name from public.bank_accounts where id = acc) = 'Lønkonto', 'name kept when the bank omits it';
  assert (select api_uid from public.bank_accounts where id = acc) = 'uid-1b', 'new uid';
  assert (select api_uid from public.bank_accounts where external_uid = 'hash-save' and user_id = a) is null,
    'account missing from the new consent is not synced';
  select count(*) into n from public.bank_sync_targets(a);
  assert n = 1, 'one sync target for a';
  assert (select jsonb_array_length(t.accounts) from public.bank_sync_targets(a) t) = 1, 'only accounts with a uid';

  -- consent upkeep: reminder 7 days before, once; lapsed connections expire
  update public.bank_connections set valid_until = now() + interval '5 days' where id = conn;
  perform private.bank_consent_upkeep();
  perform private.bank_consent_upkeep();
  select count(*) into n from public.reminders where user_id = a and url = '/dinero' and kind = 'once';
  assert n = 1, format('one renewal reminder, got %s', n);
  assert (select next_fire_at from public.reminders where user_id = a and url = '/dinero') > now(), 'reminder scheduled';
  update public.bank_connections set valid_until = now() - interval '1 minute' where id = conn;
  perform private.bank_consent_upkeep();
  assert (select status from public.bank_connections where id = conn) = 'expired', 'lapsed connection expires';
  select count(*) into n from public.bank_sync_targets(a);
  assert n = 0, 'expired connections are not synced';

  -- disconnect forgets the session, Vault secret included
  res := jsonb_build_object('secret', (select session_secret from private.bank_sessions where connection_id = conn));
  perform public.bank_revoke(conn);
  assert not exists (select 1 from vault.secrets where id = (res ->> 'secret')::uuid), 'Vault secret deleted';
  assert not exists (select 1 from private.bank_sessions where connection_id = conn), 'session deleted';
  assert (select status from public.bank_connections where id = conn) = 'revoked', 'revoked';

  failed := false;
  begin
    perform public.bank_server_set('cron_secret', 'x', true);
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'bank_server_set cannot overwrite other secrets';

  -- none of this is reachable by app users
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  failed := false;
  begin
    perform public.bank_server_config();
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'app cannot read bank config';
  failed := false;
  begin
    perform public.bank_store_transactions(acc, current_date, '[]');
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'app cannot store transactions';
  failed := false;
  begin
    perform public.bank_save_session(a, 'Nordea', 'DK', 'evil', now(), '[]');
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'app cannot save sessions';
  select count(*) into n from public.bank_connections;
  assert n = 1, 'a sees only own connection';

  raise exception 'ALL_BANK_TESTS_PASSED (rolled back)';
end
$$;
