-- Phase 2b: the `bank` Edge Function (Enable Banking → Nordea DK). These service-role-only functions are
-- its whole interface to the private schema; the app never calls them.

alter table public.bank_accounts add column api_uid text check (char_length(api_uid) <= 200);
-- per user, so a joint account can be connected by both holders
alter table public.bank_accounts drop constraint bank_accounts_external_uid_key;
alter table public.bank_accounts add constraint bank_accounts_user_external_uid_key unique (user_id, external_uid);
comment on column public.bank_accounts.external_uid is
  'Stable account key: Enable Banking identification_hash (survives re-consent), else the account uid';
comment on column public.bank_accounts.api_uid is 'Account uid in the current Enable Banking session (used to fetch data)';
alter table public.bank_connections add column renewal_reminder_id uuid references public.reminders (id) on delete set null;

-- Signs the OAuth-style `state` of the bank redirect.
insert into private.app_config (key, value)
values ('bank_state_secret', encode(extensions.gen_random_bytes(32), 'hex'))
on conflict (key) do nothing;

create or replace function public.bank_server_config()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb)
    from private.app_config
   where key in ('eb_app_id', 'eb_private_key', 'eb_certificate', 'bank_state_secret', 'cron_secret')
$$;

-- Stores the Enable Banking key pair / application id. Keys are written once (first caller wins) unless
-- p_overwrite; only these three keys can be set.
create or replace function public.bank_server_set(p_key text, p_value text, p_overwrite boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_key not in ('eb_app_id', 'eb_private_key', 'eb_certificate') then
    raise exception 'key not allowed' using errcode = 'insufficient_privilege';
  end if;
  if p_overwrite then
    insert into private.app_config (key, value) values (p_key, p_value)
    on conflict (key) do update set value = excluded.value;
  else
    insert into private.app_config (key, value) values (p_key, p_value) on conflict (key) do nothing;
  end if;
end
$$;

-- After the bank redirect: creates or renews the user's connection (one per bank), stores the session and
-- upserts the accounts. p_accounts: [{ "external_uid", "api_uid", "name", "iban_last4", "currency" }].
create or replace function public.bank_save_session(
  p_user uuid,
  p_aspsp_name text,
  p_aspsp_country text,
  p_session_id text,
  p_valid_until timestamptz,
  p_accounts jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_connection uuid;
  a jsonb;
begin
  select bc.id into v_connection
    from public.bank_connections bc
   where bc.user_id = p_user and bc.aspsp_name = p_aspsp_name and bc.aspsp_country = p_aspsp_country
   order by bc.created_at
   limit 1;

  if v_connection is null then
    insert into public.bank_connections (user_id, aspsp_name, aspsp_country, valid_until)
    values (p_user, p_aspsp_name, p_aspsp_country, p_valid_until)
    returning id into v_connection;
  else
    update public.bank_connections
       set status = 'active', valid_until = p_valid_until, last_error = null, renewal_reminder_id = null
     where id = v_connection;
  end if;

  insert into private.bank_sessions (connection_id, session_id) values (v_connection, p_session_id)
  on conflict (connection_id) do update set session_id = excluded.session_id, updated_at = now();

  -- accounts from an earlier session no longer have a valid uid until the bank lists them again
  update public.bank_accounts set api_uid = null where connection_id = v_connection;
  for a in select * from jsonb_array_elements(p_accounts) loop
    insert into public.bank_accounts (user_id, connection_id, external_uid, api_uid, name, iban_last4, currency)
    values (p_user, v_connection, a ->> 'external_uid', a ->> 'api_uid', a ->> 'name', a ->> 'iban_last4',
            coalesce(a ->> 'currency', 'DKK'))
    on conflict (user_id, external_uid) do update
      set api_uid = excluded.api_uid, name = coalesce(excluded.name, bank_accounts.name),
          iban_last4 = coalesce(excluded.iban_last4, bank_accounts.iban_last4), currency = excluded.currency,
          connection_id = excluded.connection_id;
  end loop;
  return v_connection;
end
$$;

-- What to sync: active, unexpired connections (optionally one user's), with session and account uids.
create or replace function public.bank_sync_targets(p_user uuid default null)
returns table (connection_id uuid, user_id uuid, session_id text, last_synced_at timestamptz, accounts jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select bc.id, bc.user_id, s.session_id, bc.last_synced_at,
         coalesce((select jsonb_agg(jsonb_build_object('id', ba.id, 'api_uid', ba.api_uid))
                     from public.bank_accounts ba
                    where ba.connection_id = bc.id and ba.api_uid is not null), '[]'::jsonb)
    from public.bank_connections bc
    join private.bank_sessions s on s.connection_id = bc.id
   where bc.status = 'active' and (bc.valid_until is null or bc.valid_until > now())
     and (p_user is null or bc.user_id = p_user)
$$;

create or replace function public.bank_session_for_user(p_user uuid)
returns table (connection_id uuid, session_id text)
language sql
stable
security definer
set search_path = ''
as $$
  select bc.id, s.session_id
    from public.bank_connections bc
    join private.bank_sessions s on s.connection_id = bc.id
   where bc.user_id = p_user
$$;

-- Disconnect: forget the session, keep the history.
create or replace function public.bank_revoke(p_connection uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.bank_sessions where connection_id = p_connection;
  update public.bank_connections set status = 'revoked' where id = p_connection;
  update public.bank_accounts set api_uid = null where connection_id = p_connection;
$$;

-- Stores one account's fetched transactions. Upserts by external_id without touching the category,
-- and drops pending rows in the fetched window that the bank no longer reports (they were booked under
-- a new id or cancelled). p_rows: [{ external_id, booking_date, amount, currency, description,
-- counterparty, status }].
create or replace function public.bank_store_transactions(p_account uuid, p_date_from date, p_rows jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_written integer;
  v_removed integer;
begin
  select ba.user_id into v_user from public.bank_accounts ba where ba.id = p_account;
  if v_user is null then
    raise exception 'unknown account' using errcode = 'no_data_found';
  end if;

  insert into public.transactions (user_id, account_id, external_id, booking_date, amount, currency, description,
                                   counterparty, status)
  select v_user, p_account, r ->> 'external_id', (r ->> 'booking_date')::date, (r ->> 'amount')::numeric,
         coalesce(r ->> 'currency', 'DKK'), left(r ->> 'description', 500), left(r ->> 'counterparty', 200),
         coalesce(r ->> 'status', 'booked')
    -- overlapping pages can repeat a row, and one upsert may not touch the same row twice
    from (select distinct on (e ->> 'external_id') e as r from jsonb_array_elements(p_rows) e) d
  on conflict (account_id, external_id) do update
    set booking_date = excluded.booking_date, amount = excluded.amount, currency = excluded.currency,
        description = excluded.description, counterparty = excluded.counterparty, status = excluded.status
    where (transactions.booking_date, transactions.amount, transactions.description, transactions.counterparty,
           transactions.status)
          is distinct from (excluded.booking_date, excluded.amount, excluded.description, excluded.counterparty,
                            excluded.status);
  get diagnostics v_written = row_count;

  delete from public.transactions t
   where t.account_id = p_account and t.status = 'pending' and t.booking_date >= p_date_from
     and not exists (select 1 from jsonb_array_elements(p_rows) r where r ->> 'external_id' = t.external_id);
  get diagnostics v_removed = row_count;

  return jsonb_build_object('written', v_written, 'removed_pending', v_removed);
end
$$;

-- Daily: expire lapsed connections and, 7 days before the consent ends, remind the user through the
-- existing push reminders (a one-off reminder that opens /dinero).
create or replace function private.bank_consent_upkeep()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_reminder uuid;
begin
  update public.bank_connections set status = 'expired'
   where status = 'active' and valid_until is not null and valid_until <= now();

  for r in
    select bc.id, bc.user_id, bc.aspsp_name, bc.valid_until, p.timezone
      from public.bank_connections bc
      join public.profiles p on p.id = bc.user_id
     where bc.status = 'active' and bc.renewal_reminder_id is null
       and bc.valid_until is not null and bc.valid_until <= now() + interval '7 days'
  loop
    insert into public.reminders (user_id, title, body, url, kind, fire_at, timezone)
    values (r.user_id, 'Renueva la conexión con ' || r.aspsp_name,
            'El permiso para leer tus movimientos caduca pronto. Tarda un minuto con MitID.',
            '/dinero', 'once', greatest(now() + interval '1 minute',
              ((r.valid_until at time zone r.timezone)::date - 7 + time '10:00') at time zone r.timezone),
            r.timezone)
    returning id into v_reminder;
    update public.bank_connections set renewal_reminder_id = v_reminder where id = r.id;
  end loop;
end
$$;

revoke execute on function public.bank_server_config(), public.bank_server_set(text, text, boolean),
  public.bank_save_session(uuid, text, text, text, timestamptz, jsonb), public.bank_sync_targets(uuid),
  public.bank_session_for_user(uuid), public.bank_revoke(uuid), public.bank_store_transactions(uuid, date, jsonb)
  from public, anon, authenticated;
grant execute on function public.bank_server_config(), public.bank_server_set(text, text, boolean),
  public.bank_save_session(uuid, text, text, text, timestamptz, jsonb), public.bank_sync_targets(uuid),
  public.bank_session_for_user(uuid), public.bank_revoke(uuid), public.bank_store_transactions(uuid, date, jsonb)
  to service_role;

-- Background sync 4×/day (banks allow ~4 reads/day without the user present) and the daily consent upkeep.
create or replace function private.invoke_bank_cron()
returns bigint
language sql
security definer
set search_path = ''
as $$
  select net.http_post(
    url := 'https://mhpjzhwgpkbvpciwooka.supabase.co/functions/v1/bank',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select value from private.app_config where key = 'cron_secret')
    ),
    body := '{"action":"cron"}'::jsonb,
    timeout_milliseconds := 60000
  )
$$;

select cron.schedule('mylife-bank-sync', '0 5,11,17,22 * * *', 'select private.invoke_bank_cron()');
select cron.schedule('mylife-bank-consent', '0 7 * * *', 'select private.bank_consent_upkeep()');
