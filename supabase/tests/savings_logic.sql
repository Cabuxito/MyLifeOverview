-- Savings goals regression test. Expected result: ERROR "ALL_SAVINGS_TESTS_PASSED (rolled back)".
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  conn uuid;
  acc uuid;
  conn_b uuid;
  acc_b uuid;
  japan uuid;
  cushion uuid;
  fresh uuid;
  c uuid;
  g_b uuid;
  failed boolean;
begin
  -- throwaway users even where sign-ups are closed (see private.guard_signup)
  perform set_config('mylife.allow_signup', 'on', true);
  insert into auth.users (id, email, aud, role) values
    (a, 'a@test.invalid', 'authenticated', 'authenticated'),
    (b, 'b@test.invalid', 'authenticated', 'authenticated');
  insert into public.bank_connections (user_id, aspsp_name, aspsp_country) values (a, 'Nordea', 'DK') returning id into conn;
  insert into public.bank_accounts (user_id, connection_id, external_uid, name, balance)
  values (a, conn, 'savings-acc-a', 'Opsparing', 10000) returning id into acc;
  insert into public.bank_connections (user_id, aspsp_name, aspsp_country) values (b, 'Nordea', 'DK') returning id into conn_b;
  insert into public.bank_accounts (user_id, connection_id, external_uid, balance)
  values (b, conn_b, 'savings-acc-b', 500) returning id into acc_b;

  -- ── as user a, through the app's privileges ──
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  -- manual goal: contributions add up, reaching the target gives +150 XP once
  insert into public.savings_goals (name, icon, target_amount, target_date) values ('Japón', '✈️', 1000, '2027-06-01')
  returning id into japan;
  insert into public.savings_contributions (goal_id, amount) values (japan, 400), (japan, 300);
  assert (select sum(amount) from public.savings_contributions where goal_id = japan) = 700, 'saved 700';
  assert (select achieved_at is null from public.savings_goals where id = japan), 'not reached yet';
  insert into public.savings_contributions (goal_id, amount, note) values (japan, 300, 'paga extra') returning id into c;
  assert (select achieved_at is not null from public.savings_goals where id = japan), 'reached at 1000';
  assert (select amount from public.xp_events where user_id = a and source = 'savings_goal' and source_id = japan::text) = 150,
    '+150 XP';

  -- taking money out keeps it reached; a higher target re-opens it, and reaching it again pays no new XP
  insert into public.savings_contributions (goal_id, amount) values (japan, -200);
  assert (select achieved_at is not null from public.savings_goals where id = japan), 'stays reached';
  update public.savings_goals set target_amount = 2000 where id = japan;
  assert (select achieved_at is null from public.savings_goals where id = japan), 'higher target re-opens';
  insert into public.savings_contributions (goal_id, amount) values (japan, 1200);
  assert (select achieved_at is not null from public.savings_goals where id = japan), 'reached again';
  assert (select count(*) from public.xp_events where user_id = a and source = 'savings_goal') = 1, 'XP only once per goal';
  update public.savings_goals set name = 'Japón 2027' where id = japan;

  -- account goal counting the whole balance: completed by a bank sync
  insert into public.savings_goals (name, target_amount, account_id) values ('Colchón', 12000, acc) returning id into cushion;
  assert (select achieved_at is null from public.savings_goals where id = cushion), '10000 of 12000';

  -- account goal counting only what is saved from today
  insert into public.savings_goals (name, target_amount, account_id, start_balance) values ('Desde hoy', 1000, acc, 10000)
  returning id into fresh;
  insert into public.savings_contributions (goal_id, amount) values (fresh, 200);

  -- the app cannot mark a goal as reached itself
  failed := false;
  begin
    update public.savings_goals set achieved_at = now() where id = cushion;
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'achieved_at is server-only (update)';
  failed := false;
  begin
    insert into public.savings_goals (name, target_amount, achieved_at) values ('Trampa', 1, now());
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'achieved_at is server-only (insert)';
  failed := false;
  begin
    update public.bank_accounts set balance = 999999 where id = acc;
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'the app cannot change balances';
  execute 'reset role';

  -- bank sync (service side) moves the balance: 12800 completes both account goals
  update public.bank_accounts set balance = 12800 where id = acc;
  assert private.savings_goal_saved(cushion) = 12800, 'whole balance counts';
  assert (select achieved_at is not null from public.savings_goals where id = cushion), 'cushion reached by the sync';
  assert private.savings_goal_saved(fresh) = 3000, 'growth since start + contributions: ' || private.savings_goal_saved(fresh);
  assert (select achieved_at is not null from public.savings_goals where id = fresh), 'fresh reached';
  assert (select count(*) from public.xp_events where user_id = a and source = 'savings_goal') = 3, 'three goals, three rewards';

  -- a balance below the start never counts as negative savings
  update public.bank_accounts set balance = 100 where id = acc;
  assert private.savings_goal_saved(fresh) = 200, 'only the contribution remains';

  -- ── user b: isolation ──
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  assert (select count(*) from public.savings_goals) = 0, 'b sees no goals of a';
  assert (select count(*) from public.savings_contributions) = 0, 'b sees no contributions of a';
  failed := false;
  begin
    insert into public.savings_contributions (goal_id, amount) values (japan, 50);
  exception when check_violation then failed := true;
  end;
  assert failed, 'b cannot pay into a''s goal';
  failed := false;
  begin
    insert into public.savings_goals (name, target_amount, account_id) values ('Ajena', 100, acc);
  exception when check_violation then failed := true;
  end;
  assert failed, 'b cannot link a''s account';
  insert into public.savings_goals (name, target_amount, account_id) values ('Mía', 100, acc_b) returning id into g_b;
  execute 'reset role';
  assert (select achieved_at is not null from public.savings_goals where id = g_b), 'b''s own account goal reached at once';
  assert (select count(*) from public.savings_goals where user_id = a) = 3, 'a still has three goals';

  -- deleting a goal removes its contributions
  delete from public.savings_goals where id = japan;
  assert not exists (select 1 from public.savings_contributions where goal_id = japan), 'contributions cascade';

  raise exception 'ALL_SAVINGS_TESTS_PASSED (rolled back)';
end
$$;
