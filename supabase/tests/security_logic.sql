-- Security hardening regression test: server config in Vault and closed sign-ups.
-- Expected result: ERROR "ALL_SECURITY_TESTS_PASSED (rolled back)".
do $$
declare
  a uuid := gen_random_uuid();
  failed boolean;
begin
  -- config lives in Vault (encrypted on Supabase) and reads back through private.app_config
  assert not exists (select 1 from information_schema.tables
                      where table_schema = 'private' and table_name = 'app_config' and table_type = 'BASE TABLE'),
    'app_config is no longer a plain table';
  assert (select value from private.app_config where key = 'cron_secret') ~ '^[0-9a-f]{64}$', 'cron secret readable';
  assert exists (select 1 from vault.secrets where name = 'mylife/cron_secret'), 'cron secret stored in Vault';

  -- first caller wins unless overwriting
  perform private.config_set('test_key', 'one', false);
  perform private.config_set('test_key', 'two', false);
  assert (select value from private.app_config where key = 'test_key') = 'one', 'kept without overwrite';
  perform private.config_set('test_key', 'three');
  assert (select value from private.app_config where key = 'test_key') = 'three', 'overwritten';
  assert (select count(*) from vault.secrets where name = 'mylife/test_key') = 1, 'one secret per key';

  -- the Edge Function config functions still see their keys
  assert public.push_server_config() ? 'cron_secret', 'push config';
  assert public.bank_server_config() ? 'bank_state_secret', 'bank config';
  assert public.mail_server_config() ? 'mail_state_secret', 'mail config';

  -- closed sign-ups refuse new users; SQL sessions can opt out (that is how the other tests create users)
  perform private.config_set('signups_closed', 'true');
  perform set_config('mylife.allow_signup', 'off', true);
  failed := false;
  begin
    insert into auth.users (id, email, aud, role) values (a, 'stranger@test.invalid', 'authenticated', 'authenticated');
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'sign-up refused while closed';
  perform set_config('mylife.allow_signup', 'on', true);
  insert into auth.users (id, email, aud, role) values (a, 'a@test.invalid', 'authenticated', 'authenticated');
  perform private.config_set('signups_closed', 'false');
  perform set_config('mylife.allow_signup', 'off', true);
  insert into auth.users (id, email, aud, role)
  values (gen_random_uuid(), 'b@test.invalid', 'authenticated', 'authenticated');

  -- none of it is reachable by the app
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  failed := false;
  begin
    perform 1 from private.app_config;
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'config not readable by the app';
  failed := false;
  begin
    perform 1 from vault.decrypted_secrets;
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'Vault not readable by the app';
  failed := false;
  begin
    perform private.config_set('signups_closed', 'false');
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'the app cannot reopen sign-ups';
  execute 'reset role';

  raise exception 'ALL_SECURITY_TESTS_PASSED (rolled back)';
end
$$;
