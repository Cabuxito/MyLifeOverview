-- Documents & expiry dates: passport, driving licence, insurance, warranties, contracts…
-- Optional file in the private Storage bucket "documents" under <user id>/<document id>/<file name>; a push
-- reminder at 10:00 the chosen number of days before it expires. Mirrors src/features/documents/documentsLogic.ts.

-- ───────────────────────── Storage ─────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 10485760,
        array['application/pdf', 'image/jpeg', 'image/png', 'image/heic', 'image/heif', 'image/webp'])
on conflict (id) do nothing;

-- Each user only reaches files in their own folder.
create policy "documents: read own files" on storage.objects
  for select to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "documents: upload own files" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "documents: update own files" on storage.objects
  for update to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "documents: delete own files" on storage.objects
  for delete to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ───────────────────────── Documents ─────────────────────────
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  kind text not null default 'other'
    check (kind in ('id', 'license', 'insurance', 'warranty', 'contract', 'health', 'vehicle', 'other')),
  expires_on date,
  remind_days_before smallint default 30 check (remind_days_before in (7, 14, 30, 60, 90)),
  notes text check (char_length(notes) <= 1000),
  file_path text check (char_length(file_path) <= 300),
  file_name text check (char_length(file_name) <= 200),
  file_type text check (char_length(file_type) <= 100),
  file_size integer check (file_size between 0 and 10485760),
  -- the pending push reminder, maintained by the server
  reminder_id uuid references public.reminders (id) on delete set null,
  created_at timestamptz not null default now(),
  check ((file_path is null) = (file_name is null))
);
create index documents_user_idx on public.documents (user_id);

-- A file must sit in the owner's own folder of the bucket.
create or replace function private.on_document_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.file_path is not null and split_part(new.file_path, '/', 1) <> new.user_id::text then
    raise exception 'file outside your folder' using errcode = 'check_violation';
  end if;
  return new;
end
$$;

create trigger documents_validate
  before insert or update on public.documents
  for each row execute function private.on_document_write();

-- (Re)creates the push reminder "Tu «Pasaporte» caduca el 12/03/2027" at 10:00 local, remind_days_before days ahead.
-- A reminder time that has already passed is not scheduled (the app shows it as expiring soon instead).
create or replace function private.schedule_document_reminder()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tz text;
  v_fire timestamptz;
  v_reminder uuid;
begin
  if tg_op = 'UPDATE' and old.reminder_id is not null then
    delete from public.reminders where id = old.reminder_id and active;
  end if;
  if new.expires_on is not null and new.remind_days_before is not null then
    select p.timezone into v_tz from public.profiles p where p.id = new.user_id;
    v_fire := ((new.expires_on - new.remind_days_before) + time '10:00') at time zone v_tz;
    if v_fire > now() then
      insert into public.reminders (user_id, title, body, url, kind, fire_at, timezone)
      values (new.user_id,
              left('Tu «' || new.name || '» caduca el ' || to_char(new.expires_on, 'DD/MM/YYYY'), 80),
              'Quedan ' || new.remind_days_before || ' días: renuévalo a tiempo.',
              '/documentos?d=' || new.id, 'once', v_fire, v_tz)
      returning id into v_reminder;
    end if;
  end if;
  update public.documents set reminder_id = v_reminder where id = new.id;
  return null;
end
$$;

create trigger documents_reminder
  after insert or update of name, expires_on, remind_days_before on public.documents
  for each row execute function private.schedule_document_reminder();

create or replace function private.after_document_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.reminders where id = old.reminder_id;
  return null;
end
$$;

create trigger documents_forget_reminder
  after delete on public.documents
  for each row execute function private.after_document_delete();

revoke execute on function private.on_document_write(), private.schedule_document_reminder(),
  private.after_document_delete() from public, anon, authenticated;

-- ───────────────────────── Privileges & RLS ─────────────────────────
-- reminder_id is server-only, so the app gets column-level INSERT/UPDATE on the editable columns.
revoke all on public.documents from anon;
revoke insert, update on public.documents from authenticated;
grant select, delete on public.documents to authenticated;
grant insert (id, name, kind, expires_on, remind_days_before, notes, file_path, file_name, file_type, file_size)
  on public.documents to authenticated;
grant update (name, kind, expires_on, remind_days_before, notes, file_path, file_name, file_type, file_size)
  on public.documents to authenticated;

alter table public.documents enable row level security;

create policy "documents: own rows" on public.documents
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
