-- Mail regression test. Expected result: ERROR "ALL_MAIL_TESTS_PASSED (rolled back)".
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  gmail uuid;
  again uuid;
  outlook uuid;
  n int;
  t record;
  failed boolean;
  secrets uuid[];
begin
  -- throwaway users even where sign-ups are closed (see private.guard_signup)
  perform set_config('mylife.allow_signup', 'on', true);
  insert into auth.users (id, email, aud, role) values
    (a, 'a@test.invalid', 'authenticated', 'authenticated'),
    (b, 'b@test.invalid', 'authenticated', 'authenticated');

  -- server side (service role): the OAuth callback stores both of a's accounts
  gmail := public.mail_save_account(a, 'google', ' A.Person@Gmail.com ', 'g-refresh-1', 'g-access-1', now() + interval '1 hour');
  outlook := public.mail_save_account(a, 'microsoft', 'a@hotmail.com', 'm-refresh-1', 'm-access-1', now() + interval '1 hour');
  perform public.mail_save_account(b, 'google', 'b@gmail.com', 'b-refresh', 'b-access', now() + interval '1 hour');
  assert (select email from public.mail_accounts where id = gmail) = 'a.person@gmail.com', 'email normalized';

  -- token upkeep: Google keeps its refresh token, Microsoft rotates it
  perform public.mail_store_token(gmail, 'g-access-2', now() + interval '1 hour');
  perform public.mail_store_token(outlook, 'm-access-2', now() + interval '1 hour', 'm-refresh-2');
  select * into t from public.mail_accounts_for_user(a) where account_id = gmail;
  assert t.refresh_token = 'g-refresh-1' and t.access_token = 'g-access-2', 'null refresh keeps the old one';
  select * into t from public.mail_accounts_for_user(a) where account_id = outlook;
  assert t.refresh_token = 'm-refresh-2', 'rotated refresh token stored';
  select count(*) into n from public.mail_accounts_for_user(a);
  assert n = 2, 'tokens listed only for the given user';

  -- revoked at the provider → expired; reconnecting reactivates the same row
  perform public.mail_mark_expired(gmail, 'invalid_grant');
  assert (select status from public.mail_accounts where id = gmail) = 'expired', 'marked expired';
  again := public.mail_save_account(a, 'google', 'a.person@gmail.com', 'g-refresh-3', 'g-access-3', now() + interval '1 hour');
  assert again = gmail, 'reconnect reuses the account';
  select * into t from public.mail_accounts where id = gmail;
  assert t.status = 'active' and t.last_error is null, 'reconnect reactivates';
  assert (select private.secret_read(refresh_secret) from private.mail_tokens where account_id = gmail) = 'g-refresh-3',
    'new refresh token';
  assert (select count(*) from vault.secrets s join private.mail_tokens tk on s.id in (tk.refresh_secret, tk.access_secret)
           where tk.account_id = gmail) = 2, 'reconnect updates the Vault secrets in place';
  assert not exists (select 1 from information_schema.columns
                      where table_schema = 'private' and table_name = 'mail_tokens' and column_name like '%_token'),
    'no plain-text token columns';

  -- ── as user a ──
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  select count(*) into n from public.mail_accounts;
  assert n = 2, format('a sees only own accounts, saw %s', n);

  failed := false;
  begin
    perform 1 from private.mail_tokens;
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'tokens are not readable by the app';

  failed := false;
  begin
    perform public.mail_accounts_for_user(a);
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'the app cannot call the token functions';

  failed := false;
  begin
    perform public.mail_save_account(a, 'google', 'evil@gmail.com', 'x', 'x', now());
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'the app cannot store accounts itself';

  failed := false;
  begin
    insert into public.mail_accounts (user_id, provider, email) values (a, 'google', 'x@gmail.com');
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'no direct inserts';

  failed := false;
  begin
    update public.mail_accounts set status = 'active' where id = gmail;
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'no direct updates';

  failed := false;
  begin
    delete from public.mail_accounts where id = gmail;
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'no direct deletes';
  execute 'reset role';

  -- ── as user b ──
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.mail_accounts where user_id = a;
  assert n = 0, 'b cannot see a''s accounts';
  execute 'reset role';

  -- disconnect forgets the account and its tokens, Vault secrets included
  select array[tk.refresh_secret, tk.access_secret] into secrets from private.mail_tokens tk where tk.account_id = outlook;
  assert cardinality(secrets) = 2 and secrets[1] is not null, 'outlook has Vault secrets';
  perform public.mail_forget(outlook);
  assert not exists (select 1 from private.mail_tokens where account_id = outlook), 'tokens deleted with the account';
  assert not exists (select 1 from vault.secrets s where s.id = any (secrets)), 'Vault secrets deleted with the account';
  select count(*) into n from public.mail_accounts where user_id = a;
  assert n = 1, 'one account left';

  raise exception 'ALL_MAIL_TESTS_PASSED (rolled back)';
end
$$;
