-- Security hardening (review of 2026-11-05).
-- 1. Every server secret is encrypted at rest with Supabase Vault: the app config (cron secret, OAuth state
--    secrets, VAPID and Enable Banking keys), the mail OAuth tokens and the Enable Banking session ids.
--    The service-role functions keep their signatures, so the Edge Functions do not change.
-- 2. New sign-ups are refused once the owner's account exists: MyLife has a single user, and an open sign-up
--    would let a stranger's account receive mail or bank consent through a phished authorization link.

-- ───────────────────────── Vault helpers ─────────────────────────
create or replace function private.secret_read(p_id uuid)
returns text
language sql
stable
set search_path = ''
as $$
  select d.decrypted_secret from vault.decrypted_secrets d where d.id = p_id
$$;

-- Stores a value and returns its secret id: a new secret when p_id is null, else p_id is updated in place.
-- A null value removes the secret and returns null.
create or replace function private.secret_write(p_id uuid, p_value text)
returns uuid
language plpgsql
set search_path = ''
as $$
begin
  if p_value is null then
    if p_id is not null then
      delete from vault.secrets s where s.id = p_id;
    end if;
    return null;
  end if;
  if p_id is null then
    return vault.create_secret(p_value);
  end if;
  perform vault.update_secret(p_id, p_value);
  return p_id;
end
$$;

-- ───────────────────────── App config → Vault ─────────────────────────
-- Each key becomes the Vault secret named 'mylife/<key>'; private.app_config stays readable as a view, so the
-- functions and cron jobs that read it are unchanged.
do $$
declare
  r record;
begin
  for r in select c.key, c.value from private.app_config c loop
    perform vault.create_secret(r.value, 'mylife/' || r.key);
  end loop;
end
$$;
drop table private.app_config;

create view private.app_config as
  select substr(d.name, 8) as key, d.decrypted_secret as value
    from vault.decrypted_secrets d
   where d.name like 'mylife/%';
revoke all on private.app_config from public, anon, authenticated;

-- Sets one config key. Without p_overwrite an existing key is kept (first caller wins).
create or replace function private.config_set(p_key text, p_value text, p_overwrite boolean default true)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select s.id into v_id from vault.secrets s where s.name = 'mylife/' || p_key;
  if v_id is null then
    begin
      perform vault.create_secret(p_value, 'mylife/' || p_key);
      return;
    exception when unique_violation then
      -- a concurrent caller created it first
      select s.id into v_id from vault.secrets s where s.name = 'mylife/' || p_key;
    end;
  end if;
  if p_overwrite then
    perform vault.update_secret(v_id, p_value);
  end if;
end
$$;

create or replace function public.push_server_init_vapid(p_public text, p_private text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.config_set('vapid_public_key', p_public, false);
  perform private.config_set('vapid_private_key', p_private, false);
end
$$;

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
  perform private.config_set(p_key, p_value, p_overwrite);
end
$$;

-- ───────────────────────── Mail tokens → Vault ─────────────────────────
alter table private.mail_tokens add column refresh_secret uuid, add column access_secret uuid;
update private.mail_tokens
   set refresh_secret = vault.create_secret(refresh_token),
       access_secret = case when access_token is null then null else vault.create_secret(access_token) end;
alter table private.mail_tokens drop column refresh_token, drop column access_token;
alter table private.mail_tokens alter column refresh_secret set not null;

-- Runs when an account is forgotten or its user deleted (the auth admin role then fires it), hence definer.
create or replace function private.drop_mail_token_secrets()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from vault.secrets s where s.id in (old.refresh_secret, old.access_secret);
  return old;
end
$$;
create trigger drop_secrets after delete on private.mail_tokens
  for each row execute function private.drop_mail_token_secrets();

create or replace function public.mail_save_account(
  p_user uuid,
  p_provider text,
  p_email text,
  p_refresh_token text,
  p_access_token text,
  p_access_expires_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_account uuid;
  v_refresh uuid;
  v_access uuid;
begin
  insert into public.mail_accounts (user_id, provider, email)
  values (p_user, p_provider, lower(btrim(p_email)))
  on conflict (user_id, provider, email) do update set status = 'active', last_error = null, connected_at = now()
  returning id into v_account;

  select t.refresh_secret, t.access_secret into v_refresh, v_access
    from private.mail_tokens t
   where t.account_id = v_account
     for update;
  if found then
    update private.mail_tokens t
       set refresh_secret = private.secret_write(v_refresh, p_refresh_token),
           access_secret = private.secret_write(v_access, p_access_token),
           access_expires_at = p_access_expires_at, updated_at = now()
     where t.account_id = v_account;
  else
    insert into private.mail_tokens (account_id, refresh_secret, access_secret, access_expires_at)
    values (v_account, private.secret_write(null, p_refresh_token), private.secret_write(null, p_access_token),
            p_access_expires_at);
  end if;
  return v_account;
end
$$;

create or replace function public.mail_accounts_for_user(p_user uuid)
returns table (account_id uuid, provider text, email text, status text, refresh_token text, access_token text,
               access_expires_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.provider, a.email, a.status, private.secret_read(t.refresh_secret), private.secret_read(t.access_secret),
         t.access_expires_at
    from public.mail_accounts a
    join private.mail_tokens t on t.account_id = a.id
   where a.user_id = p_user
   order by a.connected_at
$$;

create or replace function public.mail_store_token(
  p_account uuid,
  p_access_token text,
  p_access_expires_at timestamptz,
  p_refresh_token text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update private.mail_tokens t
     set access_secret = private.secret_write(t.access_secret, p_access_token),
         refresh_secret = case when p_refresh_token is null then t.refresh_secret
                               else private.secret_write(t.refresh_secret, p_refresh_token) end,
         access_expires_at = p_access_expires_at, updated_at = now()
   where t.account_id = p_account;
  update public.mail_accounts set last_error = null where id = p_account and last_error is not null;
end
$$;

-- ───────────────────────── Bank sessions → Vault ─────────────────────────
alter table private.bank_sessions add column session_secret uuid;
update private.bank_sessions set session_secret = vault.create_secret(session_id);
alter table private.bank_sessions drop column session_id;
alter table private.bank_sessions alter column session_secret set not null;

create or replace function private.drop_bank_session_secret()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from vault.secrets s where s.id = old.session_secret;
  return old;
end
$$;
create trigger drop_secrets after delete on private.bank_sessions
  for each row execute function private.drop_bank_session_secret();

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
  v_secret uuid;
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

  select s.session_secret into v_secret from private.bank_sessions s where s.connection_id = v_connection for update;
  if found then
    update private.bank_sessions s
       set session_secret = private.secret_write(v_secret, p_session_id), updated_at = now()
     where s.connection_id = v_connection;
  else
    insert into private.bank_sessions (connection_id, session_secret)
    values (v_connection, private.secret_write(null, p_session_id));
  end if;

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

create or replace function public.bank_session_for_user(p_user uuid)
returns table (connection_id uuid, session_id text)
language sql
stable
security definer
set search_path = ''
as $$
  select bc.id, private.secret_read(s.session_secret)
    from public.bank_connections bc
    join private.bank_sessions s on s.connection_id = bc.id
   where bc.user_id = p_user
$$;

create or replace function public.bank_sync_targets(p_user uuid default null)
returns table (connection_id uuid, user_id uuid, session_id text, last_synced_at timestamptz, accounts jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select bc.id, bc.user_id, private.secret_read(s.session_secret), bc.last_synced_at,
         coalesce((select jsonb_agg(jsonb_build_object('id', ba.id, 'api_uid', ba.api_uid))
                     from public.bank_accounts ba
                    where ba.connection_id = bc.id and ba.api_uid is not null), '[]'::jsonb)
    from public.bank_connections bc
    join private.bank_sessions s on s.connection_id = bc.id
   where bc.status = 'active' and (bc.valid_until is null or bc.valid_until > now())
     and (p_user is null or bc.user_id = p_user)
$$;

-- ───────────────────────── Single user: close sign-ups ─────────────────────────
-- Set config 'signups_closed' = 'true' to refuse new users (Supabase Auth then answers "Database error saving
-- new user"). To let someone in again: delete from vault.secrets where name = 'mylife/signups_closed'.
-- SQL sessions (the regression tests' throwaway users) can opt out with set_config('mylife.allow_signup', 'on',
-- true); Supabase Auth and the app's API roles cannot set it.
create or replace function private.guard_signup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(current_setting('mylife.allow_signup', true), '') <> 'on'
     and exists (select 1 from private.app_config c where c.key = 'signups_closed' and c.value = 'true') then
    raise exception 'sign-ups are closed' using errcode = 'insufficient_privilege';
  end if;
  return new;
end
$$;
create trigger guard_signup before insert on auth.users
  for each row execute function private.guard_signup();

-- closed wherever the owner already exists (production); a fresh database stays open for its first user
do $$
begin
  if exists (select 1 from auth.users) then
    perform private.config_set('signups_closed', 'true');
  end if;
end
$$;

revoke execute on function private.secret_read(uuid), private.secret_write(uuid, text),
  private.config_set(text, text, boolean), private.drop_mail_token_secrets(), private.drop_bank_session_secret(),
  private.guard_signup()
  from public, anon, authenticated;
