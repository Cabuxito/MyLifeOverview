-- Phase 2a: finances. Bank data (connections, accounts, transactions) is written only by the server
-- (the `bank` Edge Function with the service role); the app reads it, recategorizes transactions and
-- manages budgets. XP for staying within budget / saving is awarded server-side when a month closes.

-- ───────────────────────── Bank connections & accounts ─────────────────────────
create table public.bank_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  aspsp_name text not null check (char_length(aspsp_name) between 1 and 80),
  aspsp_country text not null check (aspsp_country ~ '^[A-Z]{2}$'),
  status text not null default 'active' check (status in ('active', 'expired', 'revoked', 'error')),
  valid_until timestamptz,
  connected_at timestamptz not null default now(),
  last_synced_at timestamptz,
  last_error text check (char_length(last_error) <= 300),
  created_at timestamptz not null default now()
);
create index bank_connections_user_idx on public.bank_connections (user_id);

-- The Enable Banking session id grants access to the bank data, so it never leaves the server.
create table private.bank_sessions (
  connection_id uuid primary key references public.bank_connections (id) on delete cascade,
  session_id text not null,
  updated_at timestamptz not null default now()
);

create table public.bank_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  connection_id uuid not null references public.bank_connections (id) on delete cascade,
  external_uid text not null unique check (char_length(external_uid) <= 200),
  name text check (char_length(name) <= 120),
  iban_last4 text check (iban_last4 ~ '^[0-9A-Z]{4}$'),
  currency text not null default 'DKK' check (currency ~ '^[A-Z]{3}$'),
  balance numeric(14, 2),
  balance_at timestamptz,
  created_at timestamptz not null default now()
);
create index bank_accounts_user_idx on public.bank_accounts (user_id);

-- ───────────────────────── Categories & rules ─────────────────────────
-- user_id null = built-in category / rule visible to everyone.
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users (id) on delete cascade,
  code text unique check (code ~ '^[a-z_]{1,30}$'),
  name text not null check (char_length(name) between 1 and 40),
  icon text not null default '📦' check (char_length(icon) between 1 and 8),
  kind text not null default 'expense' check (kind in ('expense', 'income', 'transfer')),
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  check ((user_id is null) = (code is not null))
);
create index categories_user_idx on public.categories (user_id);

insert into public.categories (code, name, icon, kind, sort_order) values
  ('groceries', 'Supermercado', '🛒', 'expense', 1),
  ('restaurants', 'Restaurantes', '🍽️', 'expense', 2),
  ('transport', 'Transporte', '🚆', 'expense', 3),
  ('housing', 'Vivienda', '🏠', 'expense', 4),
  ('bills', 'Facturas', '🧾', 'expense', 5),
  ('subscriptions', 'Suscripciones', '📺', 'expense', 6),
  ('leisure', 'Ocio', '🎉', 'expense', 7),
  ('health', 'Salud y deporte', '💪', 'expense', 8),
  ('shopping', 'Compras', '🛍️', 'expense', 9),
  ('travel', 'Viajes', '✈️', 'expense', 10),
  ('other', 'Otros', '📦', 'expense', 11),
  ('income', 'Ingresos', '💰', 'income', 12),
  ('transfers', 'Transferencias', '🔁', 'transfer', 13);

-- Lower-cases and turns every run of punctuation/spaces into one space, padded with spaces, so a rule
-- pattern matches whole words only ("bar" must not match "barber"). Mirrors normalizeText in
-- src/features/finance/financeLogic.ts.
create or replace function public.normalize_bank_text(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select ' ' || btrim(regexp_replace(lower(coalesce(p_text, '')), '[^a-z0-9æøåäöüé&'']+', ' ', 'g')) || ' '
$$;

-- normalize_bank_text without numbers and card/terminal noise words (still space-padded), so
-- "Dankort-nota NETTO 4521 København 02.11" becomes " netto københavn ".
create or replace function public.strip_bank_noise(p_text text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := regexp_replace(public.normalize_bank_text(p_text), '[0-9]+', ' ', 'g');
begin
  -- twice, because adjacent stop words share the separating space
  for i in 1..2 loop
    v := regexp_replace(v, ' (dankort|nota|visa|mc|mastercard|kortkøb|købt|dk) ', ' ', 'g');
  end loop;
  return ' ' || btrim(regexp_replace(v, ' +', ' ', 'g')) || ' ';
end
$$;

-- Short, stable key for "the same merchant": counterparty (or description) without noise, first three
-- words. Null when nothing meaningful is left.
create or replace function public.merchant_key(p_counterparty text, p_description text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(array_to_string((string_to_array(btrim(public.strip_bank_noise(
    coalesce(nullif(btrim(p_counterparty), ''), p_description))), ' '))[1:3], ' '), '')
$$;

create table public.category_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users (id) on delete cascade,
  pattern text not null check (char_length(pattern) between 2 and 60),
  category_id uuid not null references public.categories (id) on delete cascade,
  priority integer not null default 0,
  created_at timestamptz not null default now()
);
create unique index category_rules_builtin_idx on public.category_rules (pattern) where user_id is null;
create unique index category_rules_user_idx on public.category_rules (user_id, pattern) where user_id is not null;

create or replace function private.normalize_rule_pattern()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.pattern := btrim(public.normalize_bank_text(new.pattern));
  return new;
end
$$;

create trigger category_rules_normalize
  before insert or update of pattern on public.category_rules
  for each row execute function private.normalize_rule_pattern();

insert into public.category_rules (pattern, category_id)
select r.pattern, c.id
  from (values
    ('groceries', array['netto', 'føtex', 'foetex', 'rema 1000', 'lidl', 'bilka', 'coop', 'kvickly', 'superbrugsen',
                        'dagli''brugsen', 'brugsen', 'meny', 'irma', 'aldi', 'løvbjerg', 'spar', '7 eleven', 'nemlig']),
    ('restaurants', array['mcdonald''s', 'mcdonalds', 'burger king', 'sunset boulevard', 'joe & the juice', 'starbucks',
                          'espresso house', 'wolt', 'just eat', 'too good to go', 'restaurant', 'pizza', 'sushi',
                          'cafe', 'café', 'kebab', 'max burgers']),
    ('transport', array['dsb', 'rejsekort', 'movia', 'metroselskabet', 'circle k', 'q8', 'shell', 'uno x', 'ingo',
                        'f24', 'uber', 'taxa', 'taxi', 'bolt', 'easypark', 'parkering', 'brobizz', 'storebælt',
                        'donkey republic', 'lime']),
    ('housing', array['husleje', 'boligforening', 'boligselskab', 'andelsboligforening', 'ejendomsadministration']),
    ('bills', array['ørsted', 'andel energi', 'norlys', 'hofor', 'telia', 'yousee', 'telenor', 'tdc', 'cbb', 'oister',
                    'forsikring', 'tryg', 'topdanmark', 'alka', 'codan', 'gf forsikring', 'betalingsservice',
                    'dr licens']),
    ('subscriptions', array['netflix', 'spotify', 'hbo max', 'disney plus', 'disney+', 'viaplay', 'tv 2 play',
                            'apple com', 'icloud', 'youtube premium', 'amazon prime', 'openai', 'chatgpt', 'adobe',
                            'microsoft', 'playstation', 'xbox', 'steam', 'audible', 'storytel', 'mofibo']),
    ('leisure', array['nordisk film', 'biografer', 'cinemaxx', 'tivoli', 'ticketmaster', 'billetlugen', 'bowling']),
    ('health', array['fitness world', 'sats', 'puregym', 'fitness', 'apotek', 'apoteket', 'tandlæge', 'fysioterapi']),
    ('shopping', array['ikea', 'h&m', 'zara', 'elgiganten', 'power', 'magasin', 'normal', 'matas', 'søstrene grene',
                       'flying tiger', 'amazon', 'zalando', 'jysk', 'bauhaus', 'silvan', 'boozt', 'proshop']),
    ('travel', array['sas', 'norwegian', 'ryanair', 'easyjet', 'booking com', 'airbnb', 'hotel', 'hotels com',
                     'expedia', 'cph airport']),
    ('income', array['løn', 'lønoverførsel', 'salary', 'feriepenge', 'overskydende skat']),
    ('transfers', array['overførsel', 'egen konto', 'opsparing'])
  ) as g (code, patterns)
  cross join lateral unnest(g.patterns) as r (pattern)
  join public.categories c on c.code = g.code;

-- Best rule for a transaction: the user's own rules beat built-in ones, then priority, then the longest
-- (most specific) pattern. A pattern may match the plain text ("rema 1000") or the text without noise
-- (merchant keys such as "netto københavn"). Without a match: money in → Ingresos, money out → Otros.
create or replace function private.categorize(p_user uuid, p_counterparty text, p_description text, p_amount numeric)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  with h as (
    select public.normalize_bank_text(coalesce(p_counterparty, '') || ' ' || coalesce(p_description, ''))
           || public.strip_bank_noise(coalesce(p_counterparty, '') || ' ' || coalesce(p_description, '')) as text
  )
  select coalesce(
    (select r.category_id
       from public.category_rules r, h
      where (r.user_id is null or r.user_id = p_user)
        and position(' ' || r.pattern || ' ' in h.text) > 0
      order by (r.user_id is not null) desc, r.priority desc, char_length(r.pattern) desc
      limit 1),
    (select c.id from public.categories c where c.code = case when p_amount > 0 then 'income' else 'other' end)
  )
$$;

-- ───────────────────────── Transactions ─────────────────────────
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  account_id uuid not null references public.bank_accounts (id) on delete cascade,
  external_id text not null check (char_length(external_id) <= 200),
  booking_date date not null,
  amount numeric(14, 2) not null,
  currency text not null default 'DKK' check (currency ~ '^[A-Z]{3}$'),
  description text check (char_length(description) <= 500),
  counterparty text check (char_length(counterparty) <= 200),
  status text not null default 'booked' check (status in ('booked', 'pending')),
  category_id uuid references public.categories (id) on delete set null,
  category_source text not null default 'auto' check (category_source in ('auto', 'user')),
  created_at timestamptz not null default now(),
  unique (account_id, external_id)
);
create index transactions_user_date_idx on public.transactions (user_id, booking_date desc);

create or replace function private.on_transaction_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' and new.category_id is null then
    new.category_id := private.categorize(new.user_id, new.counterparty, new.description, new.amount);
    new.category_source := 'auto';
  elsif tg_op = 'UPDATE' and new.category_id is distinct from old.category_id then
    new.category_source := 'user';
  end if;
  -- the foreign key alone would accept another user's custom category
  if new.category_id is not null and not exists (
    select 1 from public.categories c where c.id = new.category_id and (c.user_id is null or c.user_id = new.user_id)
  ) then
    raise exception 'category not available' using errcode = 'check_violation';
  end if;
  return new;
end
$$;

create trigger transactions_categorize
  before insert or update of category_id on public.transactions
  for each row execute function private.on_transaction_write();

-- Recategorize one transaction; optionally remember it for the merchant (a user rule) and apply it to
-- the merchant's other auto-categorized transactions. Runs with the caller's privileges and RLS.
-- Returns how many other transactions were updated.
create or replace function public.set_transaction_category(p_transaction uuid, p_category uuid, p_apply_to_merchant boolean)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_key text;
  v_count integer := 0;
begin
  update public.transactions t
     set category_id = p_category
   where t.id = p_transaction and t.user_id = v_user
  returning public.merchant_key(t.counterparty, t.description) into v_key;
  if not found then
    raise exception 'transaction not found' using errcode = 'no_data_found';
  end if;

  if p_apply_to_merchant and v_key is not null and char_length(v_key) >= 2 then
    insert into public.category_rules (user_id, pattern, category_id, priority)
    values (v_user, v_key, p_category, 100)
    on conflict (user_id, pattern) where user_id is not null do update set category_id = excluded.category_id;

    update public.transactions t
       set category_id = p_category
     where t.user_id = v_user and t.id <> p_transaction and t.category_source = 'auto'
       and t.category_id is distinct from p_category
       and public.merchant_key(t.counterparty, t.description) = v_key;
    get diagnostics v_count = row_count;
  end if;
  return v_count;
end
$$;

-- ───────────────────────── Budgets ─────────────────────────
create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category_id uuid not null references public.categories (id) on delete cascade,
  monthly_amount numeric(12, 2) not null check (monthly_amount > 0 and monthly_amount <= 10000000),
  created_at timestamptz not null default now(),
  unique (user_id, category_id)
);

-- ───────────────────────── XP for budgets & saving ─────────────────────────
alter table public.xp_events drop constraint xp_events_source_check;
alter table public.xp_events add constraint xp_events_source_check
  check (source in ('habit', 'habit_streak', 'task', 'workout', 'pr', 'health', 'achievement', 'budget_month', 'savings_month'));

-- Closes one calendar month (p_month = its first day) for a user who had the bank connected all month:
-- +100 XP if spending in budgeted categories stayed within the sum of those budgets,
-- +50 XP if income exceeded spending (transfers between own accounts excluded). Idempotent.
-- Mirrors monthSummary / budgetProgress in src/features/finance/financeLogic.ts.
create or replace function private.close_finance_month(p_user uuid, p_month date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_start date := date_trunc('month', p_month)::date;
  v_end date := (date_trunc('month', p_month) + interval '1 month')::date;
  v_key text := to_char(date_trunc('month', p_month), 'YYYY-MM');
  v_tz text;
  v_budget numeric;
  v_spent numeric;
  v_net numeric;
begin
  select p.timezone into v_tz from public.profiles p where p.id = p_user;
  if not found or not exists (
    select 1 from public.bank_connections bc
     where bc.user_id = p_user and bc.connected_at <= (v_start::timestamp at time zone v_tz)
  ) then
    return;
  end if;

  select sum(b.monthly_amount) into v_budget from public.budgets b where b.user_id = p_user;
  if v_budget is not null then
    select coalesce(-sum(t.amount), 0) into v_spent
      from public.transactions t
      join public.budgets b on b.user_id = p_user and b.category_id = t.category_id
     where t.user_id = p_user and t.status = 'booked' and t.booking_date >= v_start and t.booking_date < v_end;
    if v_spent <= v_budget then
      perform private.award_xp(p_user, 'budget_month', v_key, 100);
    end if;
  end if;

  select coalesce(sum(t.amount), 0) into v_net
    from public.transactions t
    left join public.categories c on c.id = t.category_id
   where t.user_id = p_user and t.status = 'booked' and t.booking_date >= v_start and t.booking_date < v_end
     and coalesce(c.kind, 'expense') <> 'transfer';
  if v_net > 0 then
    perform private.award_xp(p_user, 'savings_month', v_key, 50);
  end if;
end
$$;

-- Run by pg_cron on the 1st: closes the month that just ended in each user's own timezone.
create or replace function private.close_finance_months()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  for r in
    select p.id, (date_trunc('month', now() at time zone p.timezone) - interval '1 month')::date as month
      from public.profiles p
     where exists (select 1 from public.bank_connections bc where bc.user_id = p.id)
  loop
    perform private.close_finance_month(r.id, r.month);
  end loop;
end
$$;

select cron.schedule('mylife-close-finance-month', '30 0 1 * *', 'select private.close_finance_months()');

-- ───────────────────────── Achievements ─────────────────────────
-- Same function as 20261102144804_achievements_fix plus the two finance achievements.
-- Codes and thresholds mirror src/features/gamification/achievements.ts.
create or replace function public.check_achievements()
returns setof text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_today date;
  v_level integer;
  v_workouts integer;
  v_tasks integer;
  v_best_streak integer;
  v_checkins integer := 0;
  v_budget_months integer;
  v_day date;
  v_earned text[] := '{}';
begin
  if v_user is null then
    return;
  end if;
  select p.level, (now() at time zone p.timezone)::date into v_level, v_today from public.profiles p where p.id = v_user;
  if not found then
    return;
  end if;

  select count(*) into v_workouts
    from public.workouts w
   where w.user_id = v_user and w.ended_at is not null
     and exists (select 1 from public.workout_sets s where s.workout_id = w.id);

  select count(*) into v_tasks from public.xp_events e where e.user_id = v_user and e.source = 'task';
  select count(*) into v_budget_months from public.xp_events e where e.user_id = v_user and e.source = 'budget_month';

  -- today may still be pending, so a streak alive through yesterday counts too
  select coalesce(max(greatest(private.habit_streak(h.id, v_today), private.habit_streak(h.id, v_today - 1))), 0)
    into v_best_streak
    from public.habits h
   where h.user_id = v_user and h.archived_at is null;

  v_day := v_today;
  if not exists (
    select 1 from public.health_logs l
     where l.user_id = v_user and l.date = v_day and l.sleep_hours is not null and l.mood is not null and l.energy is not null
  ) then
    v_day := v_today - 1;
  end if;
  while v_checkins < 400 and exists (
    select 1 from public.health_logs l
     where l.user_id = v_user and l.date = v_day and l.sleep_hours is not null and l.mood is not null and l.energy is not null
  ) loop
    v_checkins := v_checkins + 1;
    v_day := v_day - 1;
  end loop;

  if exists (select 1 from public.xp_events e where e.user_id = v_user and e.source = 'habit') then
    v_earned := array_append(v_earned, 'first_habit');
  end if;
  if v_best_streak >= 7 then v_earned := array_append(v_earned, 'streak_7'); end if;
  if v_best_streak >= 30 then v_earned := array_append(v_earned, 'streak_30'); end if;
  if v_workouts >= 1 then v_earned := array_append(v_earned, 'first_workout'); end if;
  if v_workouts >= 10 then v_earned := array_append(v_earned, 'workouts_10'); end if;
  if v_workouts >= 50 then v_earned := array_append(v_earned, 'workouts_50'); end if;
  if v_workouts >= 100 then v_earned := array_append(v_earned, 'workouts_100'); end if;
  if exists (select 1 from public.xp_events e where e.user_id = v_user and e.source = 'pr') then
    v_earned := array_append(v_earned, 'first_pr');
  end if;
  if v_checkins >= 7 then v_earned := array_append(v_earned, 'checkins_7'); end if;
  if v_checkins >= 30 then v_earned := array_append(v_earned, 'checkins_30'); end if;
  if v_tasks >= 25 then v_earned := array_append(v_earned, 'tasks_25'); end if;
  if v_level >= 5 then v_earned := array_append(v_earned, 'level_5'); end if;
  if v_level >= 10 then v_earned := array_append(v_earned, 'level_10'); end if;
  if v_level >= 25 then v_earned := array_append(v_earned, 'level_25'); end if;
  if exists (select 1 from public.bank_connections bc where bc.user_id = v_user) then
    v_earned := array_append(v_earned, 'bank_connected');
  end if;
  if v_budget_months >= 3 then v_earned := array_append(v_earned, 'budget_3'); end if;

  return query
  with inserted as (
    insert into public.achievements (user_id, code)
    select v_user, c from unnest(v_earned) as c
    on conflict (user_id, code) do nothing
    returning achievements.code
  )
  select i.code from inserted i;
end
$$;

-- ───────────────────────── Privileges & RLS ─────────────────────────
revoke all on public.bank_connections, public.bank_accounts, public.transactions, public.categories,
  public.category_rules, public.budgets from anon;

-- bank data: read-only for the app (written by the Edge Function with the service role)
revoke insert, update, delete on public.bank_connections, public.bank_accounts, public.transactions from authenticated;
grant select on public.bank_connections, public.bank_accounts, public.transactions to authenticated;
-- the only thing the app may change on a transaction is its category
grant update (category_id) on public.transactions to authenticated;

grant select, insert, update, delete on public.categories, public.category_rules, public.budgets to authenticated;

alter table public.bank_connections enable row level security;
alter table public.bank_accounts enable row level security;
alter table public.transactions enable row level security;
alter table public.categories enable row level security;
alter table public.category_rules enable row level security;
alter table public.budgets enable row level security;

create policy "bank_connections: read own" on public.bank_connections
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "bank_accounts: read own" on public.bank_accounts
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "transactions: read own" on public.transactions
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "transactions: recategorize own" on public.transactions
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "categories: read built-in and own" on public.categories
  for select to authenticated using (user_id is null or (select auth.uid()) = user_id);
create policy "categories: insert own" on public.categories
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "categories: update own" on public.categories
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "categories: delete own" on public.categories
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "category_rules: read built-in and own" on public.category_rules
  for select to authenticated using (user_id is null or (select auth.uid()) = user_id);
create policy "category_rules: insert own" on public.category_rules
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.categories c where c.id = category_id and (c.user_id is null or c.user_id = (select auth.uid())))
  );
create policy "category_rules: update own" on public.category_rules
  for update to authenticated using ((select auth.uid()) = user_id) with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.categories c where c.id = category_id and (c.user_id is null or c.user_id = (select auth.uid())))
  );
create policy "category_rules: delete own" on public.category_rules
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "budgets: own rows" on public.budgets
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.categories c where c.id = category_id and (c.user_id is null or c.user_id = (select auth.uid())))
  );
