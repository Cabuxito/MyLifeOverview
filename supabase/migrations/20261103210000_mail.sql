-- Phase 3: mail (Gmail + Hotmail/Outlook.com). Messages are never stored: the `mail` Edge Function reads
-- them live from Google / Microsoft. The database only knows which accounts are connected and, in the
-- private schema the app cannot reach, their OAuth tokens.

create table public.mail_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null check (provider in ('google', 'microsoft')),
  email text not null check (char_length(email) between 3 and 320),
  status text not null default 'active' check (status in ('active', 'expired')),
  last_error text check (char_length(last_error) <= 300),
  connected_at timestamptz not null default now(),
  unique (user_id, provider, email)
);
create index mail_accounts_user_idx on public.mail_accounts (user_id);

-- The refresh token reads and changes the mailbox, so it never leaves the server.
create table private.mail_tokens (
  account_id uuid primary key references public.mail_accounts (id) on delete cascade,
  refresh_token text not null,
  access_token text,
  access_expires_at timestamptz,
  updated_at timestamptz not null default now()
);

-- Signs the OAuth `state` of the Google / Microsoft redirect.
insert into private.app_config (key, value)
values ('mail_state_secret', encode(extensions.gen_random_bytes(32), 'hex'))
on conflict (key) do nothing;

create or replace function public.mail_server_config()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from private.app_config where key = 'mail_state_secret'
$$;

-- After the OAuth redirect: creates or reconnects the account and stores its tokens. Returns the account id.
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
begin
  insert into public.mail_accounts (user_id, provider, email)
  values (p_user, p_provider, lower(btrim(p_email)))
  on conflict (user_id, provider, email) do update set status = 'active', last_error = null, connected_at = now()
  returning id into v_account;

  insert into private.mail_tokens (account_id, refresh_token, access_token, access_expires_at)
  values (v_account, p_refresh_token, p_access_token, p_access_expires_at)
  on conflict (account_id) do update
    set refresh_token = excluded.refresh_token, access_token = excluded.access_token,
        access_expires_at = excluded.access_expires_at, updated_at = now();
  return v_account;
end
$$;

-- One user's accounts with their tokens (the Edge Function checks ownership with this list).
create or replace function public.mail_accounts_for_user(p_user uuid)
returns table (account_id uuid, provider text, email text, status text, refresh_token text, access_token text,
               access_expires_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.provider, a.email, a.status, t.refresh_token, t.access_token, t.access_expires_at
    from public.mail_accounts a
    join private.mail_tokens t on t.account_id = a.id
   where a.user_id = p_user
   order by a.connected_at
$$;

-- A refreshed access token; Microsoft also rotates the refresh token (null = keep the current one).
create or replace function public.mail_store_token(
  p_account uuid,
  p_access_token text,
  p_access_expires_at timestamptz,
  p_refresh_token text default null
)
returns void
language sql
security definer
set search_path = ''
as $$
  update private.mail_tokens
     set access_token = p_access_token, access_expires_at = p_access_expires_at,
         refresh_token = coalesce(p_refresh_token, refresh_token), updated_at = now()
   where account_id = p_account;
  update public.mail_accounts set last_error = null where id = p_account and last_error is not null;
$$;

-- The provider no longer accepts the refresh token (revoked, password changed…): the user has to reconnect.
create or replace function public.mail_mark_expired(p_account uuid, p_error text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.mail_accounts set status = 'expired', last_error = left(p_error, 300) where id = p_account;
$$;

-- Disconnect: forget the account and its tokens.
create or replace function public.mail_forget(p_account uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.mail_accounts where id = p_account;
$$;

revoke execute on function public.mail_server_config(),
  public.mail_save_account(uuid, text, text, text, text, timestamptz), public.mail_accounts_for_user(uuid),
  public.mail_store_token(uuid, text, timestamptz, text), public.mail_mark_expired(uuid, text),
  public.mail_forget(uuid)
  from public, anon, authenticated;
grant execute on function public.mail_server_config(),
  public.mail_save_account(uuid, text, text, text, text, timestamptz), public.mail_accounts_for_user(uuid),
  public.mail_store_token(uuid, text, timestamptz, text), public.mail_mark_expired(uuid, text),
  public.mail_forget(uuid)
  to service_role;

-- ───────────────────────── Privileges & RLS ─────────────────────────
-- read-only for the app: connecting and disconnecting go through the Edge Function
revoke all on public.mail_accounts from anon;
revoke insert, update, delete on public.mail_accounts from authenticated;
grant select on public.mail_accounts to authenticated;

alter table public.mail_accounts enable row level security;
create policy "mail_accounts: read own" on public.mail_accounts
  for select to authenticated using ((select auth.uid()) = user_id);
