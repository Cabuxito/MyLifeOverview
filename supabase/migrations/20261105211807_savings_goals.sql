-- Savings goals: "Viaje a Japón 15.000 kr". Progress = manual contributions
-- + (optionally) what a linked bank account holds above a starting balance.
-- Reaching the target sets achieved_at and gives +150 XP once per goal (source 'savings_goal').
-- Mirrors goalSaved / goalProgress in src/features/finance/savingsLogic.ts.

alter table public.xp_events drop constraint xp_events_source_check;
alter table public.xp_events add constraint xp_events_source_check
  check (source in ('habit', 'habit_streak', 'task', 'workout', 'pr', 'health', 'achievement', 'budget_month',
                    'savings_month', 'savings_goal'));

create table public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  icon text not null default '🎯' check (char_length(icon) between 1 and 8),
  target_amount numeric(14, 2) not null check (target_amount > 0 and target_amount <= 100000000),
  target_date date,
  -- linked account: its balance above start_balance counts (start_balance 0 = the whole balance)
  account_id uuid references public.bank_accounts (id) on delete set null,
  start_balance numeric(14, 2) not null default 0,
  achieved_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
create index savings_goals_user_idx on public.savings_goals (user_id);
create index savings_goals_account_idx on public.savings_goals (account_id) where account_id is not null;

create table public.savings_contributions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id uuid not null references public.savings_goals (id) on delete cascade,
  -- negative = money taken back out of the goal
  amount numeric(14, 2) not null check (amount <> 0 and abs(amount) <= 100000000),
  date date not null default current_date,
  note text check (char_length(note) <= 100),
  created_at timestamptz not null default now()
);
create index savings_contributions_goal_idx on public.savings_contributions (goal_id);
create index savings_contributions_user_idx on public.savings_contributions (user_id, date desc);

-- Money saved towards a goal right now.
create or replace function private.savings_goal_saved(p_goal uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select sum(c.amount) from public.savings_contributions c where c.goal_id = g.id), 0)
         + coalesce((select greatest(0, a.balance - g.start_balance)
                       from public.bank_accounts a
                      where a.id = g.account_id and a.balance is not null), 0)
    from public.savings_goals g
   where g.id = p_goal
$$;

-- Marks the goal reached (+150 XP, once per goal) when the saved money covers the target.
-- A goal stays reached if the money later goes down; only raising the target re-opens it.
create or replace function private.check_savings_goal(p_goal uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_goal record;
begin
  select g.id, g.user_id, g.target_amount, g.achieved_at, g.archived_at into v_goal
    from public.savings_goals g where g.id = p_goal;
  if not found or v_goal.achieved_at is not null or v_goal.archived_at is not null then
    return;
  end if;
  if private.savings_goal_saved(p_goal) >= v_goal.target_amount then
    update public.savings_goals set achieved_at = now() where id = p_goal;
    perform private.award_xp(v_goal.user_id, 'savings_goal', p_goal::text, 150);
  end if;
end
$$;

-- Goals: the linked account must be the user's own; a new target re-opens the goal.
create or replace function private.on_savings_goal_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.account_id is not null and not exists (
    select 1 from public.bank_accounts a where a.id = new.account_id and a.user_id = new.user_id
  ) then
    raise exception 'account not available' using errcode = 'check_violation';
  end if;
  if tg_op = 'UPDATE' and new.target_amount is distinct from old.target_amount then
    new.achieved_at := null;
  end if;
  return new;
end
$$;

create trigger savings_goals_validate
  before insert or update on public.savings_goals
  for each row execute function private.on_savings_goal_write();

create or replace function private.after_savings_goal_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.check_savings_goal(new.id);
  return null;
end
$$;

create trigger savings_goals_check
  after insert or update of target_amount, account_id, start_balance, archived_at on public.savings_goals
  for each row execute function private.after_savings_goal_write();

-- Contributions: only into the user's own goals; every change re-checks the goal.
create or replace function private.on_savings_contribution_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.savings_goals g where g.id = new.goal_id and g.user_id = new.user_id) then
    raise exception 'goal not available' using errcode = 'check_violation';
  end if;
  return new;
end
$$;

create trigger savings_contributions_validate
  before insert or update on public.savings_contributions
  for each row execute function private.on_savings_contribution_write();

create or replace function private.after_savings_contribution_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op <> 'INSERT' then
    perform private.check_savings_goal(old.goal_id);
  end if;
  if tg_op <> 'DELETE' then
    perform private.check_savings_goal(new.goal_id);
  end if;
  return null;
end
$$;

create trigger savings_contributions_check
  after insert or update or delete on public.savings_contributions
  for each row execute function private.after_savings_contribution_write();

-- A bank sync that moves a linked account's balance can complete a goal.
create or replace function private.after_bank_balance_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_goal uuid;
begin
  for v_goal in select g.id from public.savings_goals g where g.account_id = new.id and g.achieved_at is null loop
    perform private.check_savings_goal(v_goal);
  end loop;
  return null;
end
$$;

create trigger bank_accounts_savings_goals
  after update of balance on public.bank_accounts
  for each row when (new.balance is distinct from old.balance)
  execute function private.after_bank_balance_change();

revoke execute on function private.savings_goal_saved(uuid), private.check_savings_goal(uuid),
  private.on_savings_goal_write(), private.after_savings_goal_write(), private.on_savings_contribution_write(),
  private.after_savings_contribution_write(), private.after_bank_balance_change() from public, anon, authenticated;

-- ───────────────────────── Privileges & RLS ─────────────────────────
-- achieved_at is server-only, so the app gets column-level INSERT/UPDATE on the editable columns.
revoke all on public.savings_goals, public.savings_contributions from anon;
revoke insert, update on public.savings_goals from authenticated;
grant select, delete on public.savings_goals to authenticated;
grant insert (id, name, icon, target_amount, target_date, account_id, start_balance)
  on public.savings_goals to authenticated;
grant update (name, icon, target_amount, target_date, account_id, start_balance, archived_at)
  on public.savings_goals to authenticated;
grant select, insert, update, delete on public.savings_contributions to authenticated;

alter table public.savings_goals enable row level security;
alter table public.savings_contributions enable row level security;

create policy "savings_goals: own rows" on public.savings_goals
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "savings_contributions: own rows" on public.savings_contributions
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
