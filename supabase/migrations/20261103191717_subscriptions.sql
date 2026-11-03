-- Phase 2c: subscriptions. Recurring charges found in the bank transactions are proposed to the user
-- ('suggested'), who confirms or dismisses them; manual ones can be added too. The server links each new
-- charge, keeps the next expected date and schedules a push reminder a few days before it (a one-off row
-- in public.reminders, so the existing push pipeline delivers it).

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  -- public.merchant_key of the charges; null = manual, not linked to the bank
  merchant_key text check (char_length(merchant_key) between 2 and 200),
  amount numeric(12, 2) not null check (amount > 0 and amount <= 1000000),
  currency text not null default 'DKK' check (currency ~ '^[A-Z]{3}$'),
  cycle text not null default 'monthly' check (cycle in ('monthly', 'yearly')),
  next_charge_date date not null,
  last_charge_date date,
  status text not null default 'active' check (status in ('suggested', 'active', 'dismissed')),
  -- days before the charge for the push reminder; null = no reminder
  remind_days_before smallint default 2 check (remind_days_before between 0 and 14),
  reminder_id uuid references public.reminders (id) on delete set null,
  -- the charge date the current reminder belongs to (one reminder per charge, even if the user deletes it)
  reminded_for date,
  created_at timestamptz not null default now()
);
create index subscriptions_user_idx on public.subscriptions (user_id);

create or replace function private.subscription_next(p_date date, p_cycle text)
returns date
language sql
immutable
set search_path = ''
as $$
  select (p_date + case p_cycle when 'yearly' then interval '1 year' else interval '1 month' end)::date
$$;

-- A new date, status or reminder setting needs a new reminder; the old one is dropped by the refresh.
create or replace function private.on_subscription_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.next_charge_date, new.status, new.remind_days_before)
     is distinct from (old.next_charge_date, old.status, old.remind_days_before) then
    new.reminded_for := null;
  end if;
  return new;
end
$$;

create trigger subscriptions_reschedule
  before update on public.subscriptions
  for each row execute function private.on_subscription_update();

create or replace function private.on_subscription_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.reminders where id = old.reminder_id;
  return old;
end
$$;

create trigger subscriptions_drop_reminder
  after delete on public.subscriptions
  for each row execute function private.on_subscription_delete();

-- Booked spending of one user (positive amounts) with its merchant key. Rent is not a subscription, and
-- transfers / income are not spending.
create or replace function private.subscription_charges(p_user uuid, p_since date)
returns table (booking_date date, amount numeric, mkey text, label text, in_subscriptions boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select t.booking_date, -t.amount, public.merchant_key(t.counterparty, t.description),
         left(coalesce(nullif(btrim(t.counterparty), ''), nullif(btrim(t.description), ''), 'Suscripción'), 60),
         coalesce(c.code = 'subscriptions', false)
    from public.transactions t
    left join public.categories c on c.id = t.category_id
   where t.user_id = p_user and t.status = 'booked' and t.amount < 0 and t.booking_date >= p_since
     and coalesce(c.kind, 'expense') = 'expense' and c.code is distinct from 'housing'
$$;

-- Idempotent upkeep of one user's subscriptions:
--   1. propose recurring charges: same merchant AND amount (one merchant such as Apple bills several
--      subscriptions), ≥3 charges (≥2 in the Suscripciones category or yearly) 25–35 days apart (monthly)
--      or 355–375 (yearly), the last one recent, and nothing similar (±15 %) known yet, dismissed included;
--   2. link new charges: each charge belongs to its merchant's subscription with the closest amount (±15 %);
--      it moves last/next charge date and follows price changes;
--   3. roll manual (unlinked) subscriptions forward once their date has passed;
--   4. keep one push reminder per upcoming charge.
create or replace function private.refresh_subscriptions(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tz text;
  v_today date;
  v_since date;
  r record;
  v_next date;
  v_fire timestamptz;
  v_days integer;
  v_reminder uuid;
begin
  select p.timezone into v_tz from public.profiles p where p.id = p_user;
  if not found then
    return;
  end if;
  v_today := (now() at time zone v_tz)::date;
  v_since := v_today - 400;

  -- 1. suggestions
  insert into public.subscriptions (user_id, name, merchant_key, amount, cycle, next_charge_date, last_charge_date, status)
  select p_user, g.label, g.mkey, g.amount, g.cycle, private.subscription_next(g.last_date, g.cycle), g.last_date, 'suggested'
    from (
      select s.*, case
               when s.min_gap between 25 and 35 and s.max_gap between 25 and 35 then 'monthly'
               when s.min_gap between 355 and 375 and s.max_gap between 355 and 375 then 'yearly'
             end as cycle
        from (
          select c.mkey, c.amount, max(c.label) as label, max(c.booking_date) as last_date, count(*) as n,
                 bool_or(c.in_subscriptions) as in_subscriptions, min(c.gap) as min_gap, max(c.gap) as max_gap
            from (
              select x.*, x.booking_date - lag(x.booking_date) over (partition by x.mkey, x.amount order by x.booking_date) as gap
                from private.subscription_charges(p_user, v_since) x
               where x.mkey is not null
            ) c
           group by c.mkey, c.amount
        ) s
    ) g
   where g.cycle is not null
     and (g.n >= 3 or (g.n >= 2 and (g.in_subscriptions or g.cycle = 'yearly')))
     and g.last_date >= v_today - case g.cycle when 'yearly' then 380 else 45 end
     and not exists (
       select 1 from public.subscriptions e
        where e.user_id = p_user and e.merchant_key = g.mkey and abs(e.amount - g.amount) <= e.amount * 0.15
     );

  -- 2. link charges (dismissed ones still claim their charges, so those never move another subscription)
  update public.subscriptions s
     set last_charge_date = m.booking_date,
         amount = m.amount,
         next_charge_date = private.subscription_next(m.booking_date, s.cycle)
    from (
      select distinct on (x.sub_id) x.sub_id, x.booking_date, x.amount
        from (
          select c.booking_date, c.amount,
                 (select e.id
                    from public.subscriptions e
                   where e.user_id = p_user and e.merchant_key = c.mkey and abs(c.amount - e.amount) <= e.amount * 0.15
                   order by abs(c.amount - e.amount), e.created_at, e.id
                   limit 1) as sub_id
            from private.subscription_charges(p_user, v_since) c
           where c.mkey is not null
        ) x
       where x.sub_id is not null
       order by x.sub_id, x.booking_date desc, x.amount desc
    ) m
   where s.id = m.sub_id and s.status <> 'dismissed'
     and (s.last_charge_date is null or m.booking_date > s.last_charge_date);

  -- 3. manual subscriptions roll forward on their own
  for r in
    select s.id, s.next_charge_date, s.cycle
      from public.subscriptions s
     where s.user_id = p_user and s.status = 'active' and s.merchant_key is null and s.next_charge_date < v_today
  loop
    v_next := r.next_charge_date;
    while v_next < v_today loop
      v_next := private.subscription_next(v_next, r.cycle);
    end loop;
    update public.subscriptions set next_charge_date = v_next where id = r.id;
  end loop;

  -- 4a. reminders that no longer match their subscription
  for r in
    select s.id, s.reminder_id
      from public.subscriptions s
     where s.user_id = p_user and s.reminder_id is not null
       and (s.status <> 'active' or s.remind_days_before is null or s.reminded_for is distinct from s.next_charge_date)
  loop
    delete from public.reminders where id = r.reminder_id;
    update public.subscriptions set reminder_id = null where id = r.id;
  end loop;

  -- 4b. one reminder per upcoming charge, at 10:00 local time `remind_days_before` days ahead
  for r in
    select s.id, s.name, s.amount, s.currency, s.next_charge_date, s.remind_days_before
      from public.subscriptions s
     where s.user_id = p_user and s.status = 'active' and s.remind_days_before is not null
       and s.reminded_for is distinct from s.next_charge_date and s.next_charge_date >= v_today
  loop
    v_fire := greatest(now() + interval '1 minute',
                       ((r.next_charge_date - r.remind_days_before) + time '10:00') at time zone v_tz);
    v_days := r.next_charge_date - (v_fire at time zone v_tz)::date;
    insert into public.reminders (user_id, title, body, url, kind, fire_at, timezone)
    values (
      p_user,
      'Cobro de ' || r.name,
      'Se cobran ' || replace(to_char(r.amount, 'FM999999990.00'), '.', ',')
        || case r.currency when 'DKK' then ' kr ' else ' ' || r.currency || ' ' end
        || case v_days when 0 then 'hoy' when 1 then 'mañana'
             else format('en %s días (%s)', v_days, to_char(r.next_charge_date, 'DD/MM')) end || '.',
      '/dinero/suscripciones', 'once', v_fire, v_tz
    )
    returning id into v_reminder;
    update public.subscriptions set reminder_id = v_reminder, reminded_for = r.next_charge_date where id = r.id;
  end loop;
end
$$;

-- New or changed bank rows (one statement per synced account) refresh their owners' subscriptions.
create or replace function private.on_transactions_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
begin
  for v_user in select distinct n.user_id from changed n loop
    perform private.refresh_subscriptions(v_user);
  end loop;
  return null;
end
$$;

create trigger transactions_subscriptions_insert
  after insert on public.transactions
  referencing new table as changed
  for each statement execute function private.on_transactions_changed();
create trigger transactions_subscriptions_update
  after update on public.transactions
  referencing new table as changed
  for each statement execute function private.on_transactions_changed();

-- Daily, for dates passing without new transactions (manual subscriptions, reminders).
create or replace function private.refresh_all_subscriptions()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
begin
  for v_user in
    select p.id from public.profiles p
     where exists (select 1 from public.subscriptions s where s.user_id = p.id)
        or exists (select 1 from public.bank_connections bc where bc.user_id = p.id)
  loop
    perform private.refresh_subscriptions(v_user);
  end loop;
end
$$;

select cron.schedule('mylife-subscriptions', '15 6 * * *', 'select private.refresh_all_subscriptions()');

-- The app calls this when the subscriptions screen opens and after each change.
create or replace function public.refresh_my_subscriptions()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    perform private.refresh_subscriptions(auth.uid());
  end if;
end
$$;

-- "Es una suscripción" on a transaction: reuses (and reactivates) the merchant's subscription with a close
-- amount, or creates one linked to the merchant. Returns its id.
create or replace function public.subscribe_transaction(p_transaction uuid, p_cycle text default 'monthly')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  t record;
  v_id uuid;
begin
  if p_cycle is null or p_cycle not in ('monthly', 'yearly') then
    raise exception 'invalid cycle' using errcode = 'check_violation';
  end if;
  select x.booking_date, -x.amount as amount, x.currency, public.merchant_key(x.counterparty, x.description) as mkey,
         left(coalesce(nullif(btrim(x.counterparty), ''), nullif(btrim(x.description), ''), 'Suscripción'), 60) as label
    into t
    from public.transactions x
   where x.id = p_transaction and x.user_id = v_user and x.amount < 0;
  if not found then
    raise exception 'transaction not found' using errcode = 'no_data_found';
  end if;

  select s.id into v_id
    from public.subscriptions s
   where s.user_id = v_user and s.merchant_key = t.mkey and abs(s.amount - t.amount) <= s.amount * 0.15
   order by abs(s.amount - t.amount), s.created_at
   limit 1;
  if v_id is null then
    insert into public.subscriptions (user_id, name, merchant_key, amount, currency, cycle, next_charge_date, last_charge_date)
    values (v_user, t.label, t.mkey, t.amount, t.currency, p_cycle, private.subscription_next(t.booking_date, p_cycle),
            t.booking_date)
    returning id into v_id;
  else
    update public.subscriptions s
       set status = 'active', cycle = p_cycle,
           next_charge_date = private.subscription_next(coalesce(greatest(s.last_charge_date, t.booking_date), t.booking_date), p_cycle)
     where s.id = v_id;
  end if;
  perform private.refresh_subscriptions(v_user);
  return v_id;
end
$$;

-- ───────────────────────── Privileges & RLS ─────────────────────────
revoke all on public.subscriptions from anon;
-- the charge tracking and reminder bookkeeping are server-only, so INSERT/UPDATE are granted per column
-- (Supabase grants them table-wide by default, which would override column grants)
revoke insert, update on public.subscriptions from authenticated;
grant select, delete on public.subscriptions to authenticated;
grant insert (id, name, amount, currency, cycle, next_charge_date, status, remind_days_before)
  on public.subscriptions to authenticated;
grant update (name, amount, cycle, next_charge_date, status, remind_days_before) on public.subscriptions to authenticated;

alter table public.subscriptions enable row level security;
create policy "subscriptions: own rows" on public.subscriptions
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke execute on function public.refresh_my_subscriptions(), public.subscribe_transaction(uuid, text) from public, anon;
grant execute on function public.refresh_my_subscriptions(), public.subscribe_transaction(uuid, text) to authenticated;
