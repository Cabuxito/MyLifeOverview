-- People that matter: birthdays (push the day before at 19:00 and on the day at 09:00) and "keep in touch"
-- cadences ("hace 5 semanas que no hablas con Pablo"). Logging a contact gives +10 XP, once per person and day.
-- Mirrors src/features/people/peopleLogic.ts.

alter table public.xp_events drop constraint xp_events_source_check;
alter table public.xp_events add constraint xp_events_source_check
  check (source in ('habit', 'habit_streak', 'task', 'workout', 'pr', 'health', 'achievement', 'budget_month',
                    'savings_month', 'savings_goal', 'contact'));

create table public.people (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  icon text not null default '🙂' check (char_length(icon) between 1 and 8),
  circle text not null default 'friends' check (circle in ('partner', 'family', 'friends', 'work', 'other')),
  birth_month smallint check (birth_month between 1 and 12),
  birth_day smallint check (birth_day between 1 and 31),
  birth_year smallint check (birth_year between 1900 and 2100),
  -- remind me when I have not talked to them for this many days (null = no nudge)
  contact_every_days smallint check (contact_every_days between 7 and 365),
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  check ((birth_month is null) = (birth_day is null)),
  check (birth_year is null or birth_month is not null),
  check (birth_day is null or birth_day <= (array[31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31])[birth_month])
);
create index people_user_idx on public.people (user_id);

create table public.people_contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  person_id uuid not null references public.people (id) on delete cascade,
  date date not null default current_date,
  kind text not null default 'other' check (kind in ('call', 'message', 'meet', 'other')),
  note text check (char_length(note) <= 200),
  created_at timestamptz not null default now()
);
create index people_contacts_person_idx on public.people_contacts (person_id, date desc);
create index people_contacts_user_idx on public.people_contacts (user_id, date desc);

-- The birthday in a given year; 29 February falls on the 28th in other years.
create or replace function private.birthday_in(p_year integer, p_month smallint, p_day smallint)
returns date
language sql
immutable
set search_path = ''
as $$
  select make_date(p_year, p_month,
    least(p_day, extract(day from (make_date(p_year, p_month, 1) + interval '1 month - 1 day'))::integer))
$$;

-- Creates (once) the push reminders for one person's birthday when it is today or tomorrow in the user's timezone.
create or replace function private.schedule_birthday(p_person uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_today date;
  v_day date;
  v_title text;
  v_body text;
  v_url text;
  v_at time;
begin
  select p.id, p.user_id, p.name, p.birth_month, p.birth_day, p.birth_year, pr.timezone into r
    from public.people p join public.profiles pr on pr.id = p.user_id
   where p.id = p_person and p.birth_month is not null;
  if not found then
    return;
  end if;
  v_today := (now() at time zone r.timezone)::date;
  v_url := '/personas?p=' || r.id;

  for i in 0..1 loop
    v_day := v_today + i;
    continue when private.birthday_in(extract(year from v_day)::integer, r.birth_month, r.birth_day) <> v_day;
    v_title := left(case when i = 0 then 'Hoy es el cumpleaños de ' || r.name || ' 🎉'
                         else 'Mañana es el cumpleaños de ' || r.name || ' 🎂' end, 80);
    v_body := case when r.birth_year is not null
                   then 'Cumple ' || (extract(year from v_day)::integer - r.birth_year) || ' años.' end;
    v_at := case when i = 0 then time '09:00' else time '19:00' end;
    -- once per person, day and kind ("Hoy…" / "Mañana…"), even if the name changed since
    continue when exists (
      select 1 from public.reminders m
       where m.user_id = r.user_id and m.url = v_url and left(m.title, 3) = left(v_title, 3)
         and (coalesce(m.fire_at, m.created_at) at time zone r.timezone)::date = v_today
    );
    insert into public.reminders (user_id, title, body, url, kind, fire_at, timezone)
    values (r.user_id, v_title, v_body, v_url, 'once',
            greatest(now() + interval '1 minute', (v_today + v_at) at time zone r.timezone), r.timezone);
  end loop;
end
$$;

-- Hourly (pg_cron): birthday reminders for everyone, and old fired ones cleaned up.
create or replace function private.people_birthday_upkeep()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_person uuid;
begin
  for v_person in select p.id from public.people p where p.birth_month is not null loop
    perform private.schedule_birthday(v_person);
  end loop;
  delete from public.reminders
   where url like '/personas?p=%' and kind = 'once' and not active and last_fired_at < now() - interval '30 days';
end
$$;

-- A new or changed birthday is scheduled right away (not at the next hourly run); a changed or removed
-- one drops its pending reminders first.
create or replace function private.after_person_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    delete from public.reminders where url = '/personas?p=' || new.id and active;
  end if;
  perform private.schedule_birthday(new.id);
  return null;
end
$$;

create trigger people_birthday
  after insert or update of name, birth_month, birth_day, birth_year on public.people
  for each row execute function private.after_person_write();

create or replace function private.after_person_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.reminders where url = '/personas?p=' || old.id;
  return null;
end
$$;

create trigger people_forget_reminders
  after delete on public.people
  for each row execute function private.after_person_delete();

-- Contacts: only with the user's own people; +10 XP once per person and day, taken back with the last one.
create or replace function private.on_contact_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.people p where p.id = new.person_id and p.user_id = new.user_id) then
    raise exception 'person not available' using errcode = 'check_violation';
  end if;
  return new;
end
$$;

create trigger people_contacts_validate
  before insert or update on public.people_contacts
  for each row execute function private.on_contact_write();

create or replace function private.after_contact_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') and not exists (
    select 1 from public.people_contacts c where c.person_id = old.person_id and c.date = old.date
  ) then
    perform private.revoke_xp(old.user_id, 'contact', old.person_id || ':' || old.date);
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    perform private.award_xp(new.user_id, 'contact', new.person_id || ':' || new.date, 10);
  end if;
  return null;
end
$$;

create trigger people_contacts_xp
  after insert or update or delete on public.people_contacts
  for each row execute function private.after_contact_write();

revoke execute on function private.birthday_in(integer, smallint, smallint), private.schedule_birthday(uuid),
  private.people_birthday_upkeep(), private.after_person_write(), private.after_person_delete(),
  private.on_contact_write(), private.after_contact_write() from public, anon, authenticated;

select cron.schedule('mylife-people-birthdays', '5 * * * *', 'select private.people_birthday_upkeep()');

-- ───────────────────────── Privileges & RLS ─────────────────────────
revoke all on public.people, public.people_contacts from anon;
grant select, insert, update, delete on public.people, public.people_contacts to authenticated;

alter table public.people enable row level security;
alter table public.people_contacts enable row level security;

create policy "people: own rows" on public.people
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "people_contacts: own rows" on public.people_contacts
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
