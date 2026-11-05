-- Subscriptions regression test. Expected result: ERROR "ALL_SUBSCRIPTIONS_TESTS_PASSED (rolled back)".
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  conn_a uuid;
  conn_b uuid;
  acc_a uuid;
  acc_b uuid;
  tx_steam uuid;
  tx_b uuid;
  apple uuid;
  netflix uuid;
  gym uuid;
  steam uuid;
  reminder uuid;
  today date := (now() at time zone 'Europe/Copenhagen')::date;
  n int;
  s record;
  failed boolean;
begin
  -- throwaway users even where sign-ups are closed (see private.guard_signup)
  perform set_config('mylife.allow_signup', 'on', true);
  insert into auth.users (id, email, aud, role) values
    (a, 'a@test.invalid', 'authenticated', 'authenticated'),
    (b, 'b@test.invalid', 'authenticated', 'authenticated');

  insert into public.bank_connections (user_id, aspsp_name, aspsp_country) values (a, 'Nordea', 'DK') returning id into conn_a;
  insert into public.bank_connections (user_id, aspsp_name, aspsp_country) values (b, 'Nordea', 'DK') returning id into conn_b;
  insert into public.bank_accounts (user_id, connection_id, external_uid) values (a, conn_a, 'acc-a') returning id into acc_a;
  insert into public.bank_accounts (user_id, connection_id, external_uid) values (b, conn_b, 'acc-b') returning id into acc_b;

  -- server side: a's history arrives in one statement, as one account sync does
  insert into public.transactions (user_id, account_id, external_id, booking_date, amount, counterparty, description) values
    -- one merchant, several subscriptions: only the 179 kr one repeats monthly
    (a, acc_a, 'ap1', today - 68, -179, 'APPLE.COM/BILL', null),
    (a, acc_a, 'ap2', today - 38, -179, 'APPLE.COM/BILL', null),
    (a, acc_a, 'ap3', today - 8, -179, 'APPLE.COM/BILL', null),
    (a, acc_a, 'ap4', today - 60, -69, 'APPLE.COM/BILL', null),
    (a, acc_a, 'ap5', today - 20, -59, 'APPLE.COM/BILL', null),
    -- two charges are enough in the Suscripciones category
    (a, acc_a, 'nf1', today - 40, -114.99, null, 'NETFLIX.COM'),
    (a, acc_a, 'nf2', today - 10, -114.99, null, 'NETFLIX.COM'),
    -- not subscriptions: two equal coffees, rent, a transfer, monthly but irregular gaps, an old series
    (a, acc_a, 'cf1', today - 31, -45, null, 'Joe & The Juice'),
    (a, acc_a, 'cf2', today - 1, -45, null, 'Joe & The Juice'),
    (a, acc_a, 'rn1', today - 62, -9000, null, 'Husleje Boligforeningen'),
    (a, acc_a, 'rn2', today - 32, -9000, null, 'Husleje Boligforeningen'),
    (a, acc_a, 'rn3', today - 2, -9000, null, 'Husleje Boligforeningen'),
    (a, acc_a, 'tr1', today - 61, -500, null, 'Overførsel til egen konto'),
    (a, acc_a, 'tr2', today - 31, -500, null, 'Overførsel til egen konto'),
    (a, acc_a, 'tr3', today - 1, -500, null, 'Overførsel til egen konto'),
    (a, acc_a, 'gx1', today - 70, -99, null, 'Rema 1000 Valby'),
    (a, acc_a, 'gx2', today - 58, -99, null, 'Rema 1000 Valby'),
    (a, acc_a, 'gx3', today - 3, -99, null, 'Rema 1000 Valby'),
    (a, acc_a, 'ol1', today - 200, -49, null, 'Viaplay'),
    (a, acc_a, 'ol2', today - 170, -49, null, 'Viaplay'),
    (a, acc_a, 'ol3', today - 140, -49, null, 'Viaplay'),
    (a, acc_a, 'st1', today - 5, -311.46, 'PAYPAL *STEAM GAMES', null),
    -- one charge each, subscribed by hand below: two subscriptions of one merchant with nearby prices
    (a, acc_a, 'gp1', today - 15, -100, 'Google Play', null),
    (a, acc_a, 'gp2', today - 12, -120, 'Google Play', null);
  select id into tx_steam from public.transactions where external_id = 'st1';
  insert into public.transactions (user_id, account_id, external_id, booking_date, amount, description)
  values (b, acc_b, 'b1', today - 4, -129, 'Spotify AB') returning id into tx_b;

  -- the insert trigger proposed exactly Apple 179 and Netflix
  select count(*) into n from public.subscriptions where user_id = a;
  assert n = 2, format('two suggestions, got %s: %s', n,
    (select string_agg(name || ' ' || amount, ', ') from public.subscriptions where user_id = a));
  select * into s from public.subscriptions where user_id = a and amount = 179;
  apple := s.id;
  assert s.status = 'suggested' and s.cycle = 'monthly' and s.name = 'APPLE.COM/BILL', 'Apple 179 suggested monthly';
  assert s.last_charge_date = today - 8 and s.next_charge_date = ((today - 8) + interval '1 month')::date, 'Apple dates';
  assert s.reminder_id is null, 'no reminder for a suggestion';
  select id into netflix from public.subscriptions where user_id = a and amount = 114.99;
  assert netflix is not null, 'Netflix suggested from two charges in Suscripciones';

  -- ── as user b: isolation ──
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.subscriptions;
  assert n = 0, 'b does not see a''s subscriptions';
  update public.subscriptions set name = 'hacked' where id = apple;
  get diagnostics n = row_count;
  assert n = 0, 'b cannot change a''s subscription';
  failed := false;
  begin
    perform public.subscribe_transaction(tx_steam);
  exception when no_data_found then failed := true;
  end;
  assert failed, 'b cannot subscribe a''s transaction';
  execute 'reset role';

  -- ── as user a ──
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  update public.subscriptions set status = 'active' where id = apple;
  update public.subscriptions set status = 'dismissed' where id = netflix;
  perform public.refresh_my_subscriptions();
  perform public.refresh_my_subscriptions(); -- idempotent

  select count(*) into n from public.reminders where url = '/dinero/suscripciones';
  assert n = 1, format('one reminder for the active subscription, got %s', n);
  select r.* into s from public.reminders r join public.subscriptions x on x.reminder_id = r.id where x.id = apple;
  assert s.title = 'Cobro de APPLE.COM/BILL', format('reminder title: %s', s.title);
  assert s.body like 'Se cobran 179,00 kr en 2 días (%).', format('reminder body: %s', s.body);
  assert s.kind = 'once' and s.next_fire_at = (((today - 8) + interval '1 month')::date - 2 + time '10:00') at time zone 'Europe/Copenhagen',
    'reminder fires at 10:00 two days before the charge';
  assert (select reminded_for from public.subscriptions where id = apple) = ((today - 8) + interval '1 month')::date, 'reminded_for';

  -- server-only columns
  failed := false;
  begin
    update public.subscriptions set last_charge_date = today where id = apple;
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'last_charge_date is server-only';
  failed := false;
  begin
    insert into public.subscriptions (name, amount, next_charge_date, merchant_key) values ('x', 1, today, 'netflix com');
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'merchant_key is server-only';

  -- manual subscription: dated in the past, rolls forward and gets its reminder
  insert into public.subscriptions (name, amount, next_charge_date) values ('Gimnasio', 299, today - 3) returning id into gym;
  perform public.refresh_my_subscriptions();
  select * into s from public.subscriptions where id = gym;
  assert s.next_charge_date = ((today - 3) + interval '1 month')::date, format('manual rolled forward to %s', s.next_charge_date);
  assert s.reminder_id is not null, 'manual subscription reminded';

  -- the user deletes the reminder: not recreated for the same charge
  delete from public.reminders where id = s.reminder_id;
  perform public.refresh_my_subscriptions();
  assert (select reminder_id from public.subscriptions where id = gym) is null, 'deleted reminder stays deleted';

  -- changing the warning re-creates it; switching it off removes it
  update public.subscriptions set remind_days_before = 7 where id = gym;
  perform public.refresh_my_subscriptions();
  select reminder_id into reminder from public.subscriptions where id = gym;
  assert reminder is not null, 'new warning, new reminder';
  update public.subscriptions set remind_days_before = null where id = gym;
  perform public.refresh_my_subscriptions();
  assert not exists (select 1 from public.reminders where id = reminder), 'warning off removes the reminder';

  -- deleting a subscription deletes its pending reminder
  update public.subscriptions set remind_days_before = 1 where id = gym;
  perform public.refresh_my_subscriptions();
  select reminder_id into reminder from public.subscriptions where id = gym;
  delete from public.subscriptions where id = gym;
  assert not exists (select 1 from public.reminders where id = reminder), 'reminder deleted with its subscription';

  -- "Es una suscripción" on a transaction, twice: one linked subscription
  steam := public.subscribe_transaction(tx_steam);
  assert public.subscribe_transaction(tx_steam) = steam, 'subscribing again reuses it';
  select * into s from public.subscriptions where id = steam;
  assert s.status = 'active' and s.merchant_key is not null and s.amount = 311.46 and s.last_charge_date = today - 5,
    'subscription from a transaction';
  update public.subscriptions set status = 'dismissed' where id = steam;
  perform public.subscribe_transaction((select id from public.transactions where external_id = 'gp1'));
  perform public.subscribe_transaction((select id from public.transactions where external_id = 'gp2'));
  select count(*) into n from public.subscriptions where name = 'Google Play';
  assert n = 2, format('100 and 120 kr are two subscriptions, got %s', n);
  execute 'reset role';

  -- server: a new month — Apple raises its price 3 %, and a 59 kr charge must not move it
  insert into public.transactions (user_id, account_id, external_id, booking_date, amount, counterparty) values
    (a, acc_a, 'ap6', today, -185, 'APPLE.COM/BILL'),
    (a, acc_a, 'ap7', today, -59, 'APPLE.COM/BILL'),
    (a, acc_a, 'nf3', today, -114.99, 'NETFLIX.COM'),
    (a, acc_a, 'gp3', today, -112, 'Google Play');
  select * into s from public.subscriptions where id = apple;
  assert s.amount = 185 and s.last_charge_date = today and s.next_charge_date = (today + interval '1 month')::date,
    format('Apple follows the new charge: %s %s %s', s.amount, s.last_charge_date, s.next_charge_date);
  select count(*) into n from public.reminders where user_id = a and title = 'Cobro de APPLE.COM/BILL';
  assert n = 1, format('the old reminder is replaced, got %s', n);
  assert (select reminded_for from public.subscriptions where id = apple) = (today + interval '1 month')::date, 'reminder for the new date';
  select * into s from public.subscriptions where id = netflix;
  assert s.status = 'dismissed' and s.last_charge_date = today - 10, 'a dismissed subscription is left alone';
  -- 112 kr is within 15 % of both Google Play subscriptions and belongs to the closer one (120)
  assert (select last_charge_date from public.subscriptions where name = 'Google Play' and amount = 112) = today,
    'charge linked to the closest amount';
  assert (select last_charge_date from public.subscriptions where name = 'Google Play' and amount = 100) = today - 15,
    'the other subscription is untouched';
  select count(*) into n from public.subscriptions where user_id = a;
  assert n = 5, format('nothing re-suggested, got %s', n);

  raise exception 'ALL_SUBSCRIPTIONS_TESTS_PASSED (rolled back)';
end
$$;
