-- Finance regression test. Expected result: ERROR "ALL_FINANCE_TESTS_PASSED (rolled back)".
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  conn_a uuid;
  conn_b uuid;
  acc_a uuid;
  acc_b uuid;
  tx_netto1 uuid;
  tx_netto2 uuid;
  tx_new uuid;
  groceries uuid;
  shopping uuid;
  income uuid;
  custom_b uuid;
  last_month date := (date_trunc('month', now() at time zone 'Europe/Copenhagen') - interval '1 month')::date;
  n int;
  xp int;
  src text;
  failed boolean;
begin
  -- throwaway users even where sign-ups are closed (see private.guard_signup)
  perform set_config('mylife.allow_signup', 'on', true);
  insert into auth.users (id, email, aud, role) values
    (a, 'a@test.invalid', 'authenticated', 'authenticated'),
    (b, 'b@test.invalid', 'authenticated', 'authenticated');
  select id into groceries from public.categories where code = 'groceries';
  select id into shopping from public.categories where code = 'shopping';
  select id into income from public.categories where code = 'income';

  -- server side (service role / owner): connections connected two months ago, accounts, transactions
  insert into public.bank_connections (user_id, aspsp_name, aspsp_country, connected_at)
  values (a, 'Nordea', 'DK', now() - interval '70 days') returning id into conn_a;
  insert into public.bank_connections (user_id, aspsp_name, aspsp_country) values (b, 'Nordea', 'DK') returning id into conn_b;
  insert into private.bank_sessions (connection_id, session_secret) values (conn_a, private.secret_write(null, 'secret-session-a'));
  insert into public.bank_accounts (user_id, connection_id, external_uid, name, balance)
  values (a, conn_a, 'acc-a', 'Lønkonto', 12000) returning id into acc_a;
  insert into public.bank_accounts (user_id, connection_id, external_uid, name) values (b, conn_b, 'acc-b', 'Konto')
  returning id into acc_b;

  insert into public.transactions (user_id, account_id, external_id, booking_date, amount, description)
  values (a, acc_a, 't1', last_month + 2, -300, 'Dankort-nota NETTO 4521 København') returning id into tx_netto1;
  insert into public.transactions (user_id, account_id, external_id, booking_date, amount, description)
  values (a, acc_a, 't2', last_month + 9, -200, 'Dankort-nota NETTO 4521 København') returning id into tx_netto2;
  insert into public.transactions (user_id, account_id, external_id, booking_date, amount, description)
  values (a, acc_a, 't3', last_month + 1, 25000, 'Lønoverførsel ACME ApS');
  insert into public.transactions (user_id, account_id, external_id, booking_date, amount, description)
  values (a, acc_a, 't4', last_month + 5, -9000, 'Husleje november');
  insert into public.transactions (user_id, account_id, external_id, booking_date, amount, description)
  values (b, acc_b, 'tb', last_month + 3, -50, 'Netto');

  -- automatic categorization on insert
  assert (select category_id from public.transactions where id = tx_netto1) = groceries, 'Netto is groceries';
  assert (select category_id from public.transactions where external_id = 't3') = income, 'salary is income';
  assert (select category_source from public.transactions where id = tx_netto1) = 'auto', 'auto source';

  -- ── as user b: a custom category to try to misuse later ──
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.categories (name, icon) values ('Secreto de B', '🔒') returning id into custom_b;
  execute 'reset role';

  -- ── as user a ──
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  select count(*) into n from public.transactions;
  assert n = 4, format('a sees only own transactions, saw %s', n);
  select count(*) into n from public.bank_accounts;
  assert n = 1, 'a sees only own accounts';
  select count(*) into n from public.categories where user_id is not null;
  assert n = 0, 'a cannot see b''s custom categories';

  failed := false;
  begin
    perform 1 from private.bank_sessions;
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'bank session ids are not readable by the app';

  failed := false;
  begin
    insert into public.transactions (user_id, account_id, external_id, booking_date, amount)
    values (a, acc_a, 'fake', current_date, 1000000);
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'app cannot insert transactions';

  failed := false;
  begin
    update public.transactions set amount = 1 where id = tx_netto1;
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'app cannot change amounts';

  failed := false;
  begin
    insert into public.xp_events (user_id, source, source_id, amount) values (a, 'budget_month', 'x', 100);
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'app cannot write finance XP';

  failed := false;
  begin
    update public.transactions set category_id = custom_b where id = tx_netto1;
  exception when check_violation then failed := true;
  end;
  assert failed, 'cannot use another user''s category';

  -- manual recategorization marks the row as the user's choice
  update public.transactions set category_id = shopping where external_id = 't4';
  select category_source into src from public.transactions where external_id = 't4';
  assert src = 'user', 'manual change is source user';
  update public.transactions set category_id = (select id from public.categories where code = 'housing') where external_id = 't4';

  -- "apply to this merchant": other auto rows follow and a user rule is remembered
  n := public.set_transaction_category(tx_netto1, shopping, true);
  assert n = 1, format('one other Netto transaction updated, got %s', n);
  assert (select category_id from public.transactions where id = tx_netto2) = shopping, 'second Netto follows';
  assert exists (select 1 from public.category_rules where user_id = a and pattern = 'netto københavn' and category_id = shopping),
    'user rule stored';
  select count(*) into n from public.category_rules where user_id = b;
  assert n = 0, 'rules are per user';

  -- changing the merchant's category again moves the rows the rule moved, not rows pinned by hand
  update public.transactions set category_id = income where id = tx_netto1; -- pinned by hand ('user')
  n := public.set_transaction_category(tx_netto1, groceries, true);
  assert n = 1, format('rule-moved Netto row follows the new choice, got %s', n);
  assert (select category_id from public.transactions where id = tx_netto2) = groceries, 'second Netto follows again';
  assert (select category_source from public.transactions where id = tx_netto2) = 'rule', 'moved by the rule';
  update public.transactions set category_id = shopping where id = tx_netto2; -- now pinned by hand
  n := public.set_transaction_category(tx_netto1, shopping, true);
  assert n = 0, format('a row the user pinned by hand is left alone, got %s', n);

  failed := false;
  begin
    perform public.set_transaction_category(tx_netto1, custom_b, true);
  exception when check_violation then failed := true;
  end;
  assert failed, 'cannot remember another user''s category for a merchant';
  select count(*) into n from public.category_rules where user_id = a and category_id = custom_b;
  assert n = 0, 'no rule stored for a foreign category';

  failed := false;
  begin
    update public.transactions set category_source = 'rule' where id = tx_netto1;
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'app cannot set category_source itself';
  assert coalesce(current_setting('mylife.category_by_rule', true), 'off') <> 'on', 'rule flag is cleared afterwards';

  failed := false;
  begin
    perform public.set_transaction_category((select id from public.transactions limit 0), shopping, false);
  exception when no_data_found then failed := true;
  end;
  assert failed, 'unknown transaction is rejected';

  -- budgets: groceries + shopping 1000/month; last month: Netto 500 (shopping now) + rent outside budgets
  insert into public.budgets (category_id, monthly_amount) values (groceries, 600), (shopping, 400);

  failed := false;
  begin
    insert into public.budgets (category_id, monthly_amount) values (custom_b, 10);
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'cannot budget another user''s category';

  execute 'reset role';

  -- the server applies the user's rule to newly synced transactions
  insert into public.transactions (user_id, account_id, external_id, booking_date, amount, description)
  values (a, acc_a, 't5', last_month + 12, -100, 'Dankort-nota NETTO 4521 København 12.10') returning id into tx_new;
  assert (select category_id from public.transactions where id = tx_new) = shopping, 'user rule beats built-in';
  assert (select category_id from public.transactions where external_id = 'tb') = groceries, 'b unaffected by a''s rule';

  -- month close: budgeted spend 600 <= 1000 -> +100; net 25000 - 9600 > 0 -> +50; b connected this month -> nothing
  perform private.close_finance_month(a, last_month);
  perform private.close_finance_month(a, last_month); -- idempotent
  perform private.close_finance_month(b, last_month);
  select coalesce(sum(amount), 0) into xp from public.xp_events where user_id = a and source in ('budget_month', 'savings_month');
  assert xp = 150, format('budget +100 and savings +50 once, got %s', xp);
  select count(*) into n from public.xp_events where user_id = b;
  assert n = 0, 'no finance XP without a full connected month';

  -- over budget and spending more than earned -> no XP for the month before
  insert into public.transactions (user_id, account_id, external_id, booking_date, amount, description)
  values (a, acc_a, 't6', (last_month - interval '1 month')::date + 3, -2000, 'IKEA Gentofte');
  update public.bank_connections set connected_at = now() - interval '120 days' where id = conn_a;
  perform private.close_finance_month(a, (last_month - interval '1 month')::date);
  select coalesce(sum(amount), 0) into xp from public.xp_events where user_id = a and source in ('budget_month', 'savings_month');
  assert xp = 150, format('no XP for an over-budget, negative month, got %s', xp);

  -- achievements: bank_connected unlocks (+50)
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  assert exists (select 1 from public.check_achievements() c where c = 'bank_connected'), 'bank_connected unlocked';

  raise exception 'ALL_FINANCE_TESTS_PASSED (rolled back)';
end
$$;
