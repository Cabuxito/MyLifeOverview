-- Fix: "remember for this merchant" marked the merchant's other transactions as the user's own choice,
-- so choosing a different category for the merchant later left them behind. Rows moved by a merchant
-- rule now get category_source 'rule' and follow the rule again; only a direct change of one row
-- ('user') pins it.

alter table public.transactions drop constraint transactions_category_source_check;
alter table public.transactions add constraint transactions_category_source_check
  check (category_source in ('auto', 'rule', 'user'));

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
    -- set_transaction_category flags its merchant-wide update for the rest of the transaction;
    -- any other category change is the user's own choice for that one row
    new.category_source := case when current_setting('mylife.category_by_rule', true) = 'on' then 'rule' else 'user' end;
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

-- Still security invoker: RLS and the column grant on category_id apply as before.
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

    perform set_config('mylife.category_by_rule', 'on', true);
    update public.transactions t
       set category_id = p_category
     where t.user_id = v_user and t.id <> p_transaction and t.category_source in ('auto', 'rule')
       and t.category_id is distinct from p_category
       and public.merchant_key(t.counterparty, t.description) = v_key;
    get diagnostics v_count = row_count;
    perform set_config('mylife.category_by_rule', 'off', true);
  end if;
  return v_count;
end
$$;
