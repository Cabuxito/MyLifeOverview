-- Quick capture: one line of text ("comprar pan mañana", "agua", "peso 81,5", "hecho leer"…) becomes a task,
-- a health entry, a habit check or a note. Two ways in:
--   * public.capture(p_text)               — the box on «Hoy» (signed in)
--   * public.quick_capture(p_token, p_text) — an iOS Shortcut / Siri ("Oye Siri, apunta en MyLife"), with a
--     per-user token like the steps Shortcut. Only the token's SHA-256 is stored.
-- Both return {ok, kind, message}; the message is what Siri says back.

create table private.capture_tokens (
  user_id uuid primary key references auth.users (id) on delete cascade,
  token_hash bytea not null unique,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
revoke all on private.capture_tokens from public, anon, authenticated;

-- lower case without accents, so "Mañana", "manana" and "MAÑANA" read the same (one character in, one out)
create or replace function private.fold(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select translate(lower(p_text), 'áàäâéèëêíìïîóòöôúùüûñç', 'aaaaeeeeiiiioooouuuunc')
$$;

-- "2" / "dos" / "un" → 2 / 2 / 1; null when it is not a small number (dictation often writes "siete", not "7")
create or replace function private.small_number(p_word text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case
    when p_word ~ '^\d{1,2}$' then p_word::integer
    when p_word in ('un', 'una', 'uno') then 1
    when p_word = 'dos' then 2
    when p_word = 'tres' then 3
    when p_word = 'cuatro' then 4
    when p_word = 'cinco' then 5
    when p_word = 'seis' then 6
    when p_word = 'siete' then 7
    when p_word = 'ocho' then 8
    when p_word = 'nueve' then 9
    when p_word = 'diez' then 10
    when p_word = 'once' then 11
    when p_word = 'doce' then 12
  end
$$;

-- 81.5 → "81,5"
create or replace function private.decimal_es(p_value numeric)
returns text
language sql
immutable
set search_path = ''
as $$
  select replace(case when p_value::text like '%.%' then regexp_replace(p_value::text, '\.?0+$', '') else p_value::text end, '.', ',')
$$;

create or replace function private.capture_for(p_user uuid, p_text text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_today date;
  v_text text := btrim(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g'), ' .!¡¿?');
  v_n text;
  m text[];
  v_cut integer;
  v_count integer;
  v_value numeric;
  v_due date;
  v_priority smallint := 2;
  v_habit record;
  v_done integer;
  v_title text;
  v_day integer;
begin
  select (now() at time zone p.timezone)::date into v_today from public.profiles p where p.id = p_user;
  if v_today is null then
    raise exception 'unknown user' using errcode = '28000';
  end if;
  if v_text = '' then
    return jsonb_build_object('ok', false, 'kind', 'empty', 'message', 'No he entendido nada. Prueba otra vez.');
  end if;
  if char_length(v_text) > 300 then
    return jsonb_build_object('ok', false, 'kind', 'too_long', 'message', 'Es demasiado largo: máximo 300 caracteres.');
  end if;
  v_n := private.fold(v_text);

  -- 💧 water: "agua", "2 vasos de agua", "un vaso de agua", "agua 3", "bebí dos vasos de agua"
  m := regexp_match(v_n, '^(?:bebi |he bebido )?(?:(\d{1,2}|un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez) )?(?:vasos? (?:de )?)?agua(?: (\d{1,2}))?$');
  if m is not null then
    v_count := coalesce(private.small_number(m[1]), private.small_number(m[2]), 1);
    if v_count < 1 or v_count > 20 then
      return jsonb_build_object('ok', false, 'kind', 'water', 'message', 'Eso son muchos vasos. Prueba con un número más pequeño.');
    end if;
    insert into public.health_logs as h (user_id, date, water_glasses, updated_at)
    values (p_user, v_today, least(40, v_count), now())
    on conflict (user_id, date) do update
      set water_glasses = least(40, coalesce(h.water_glasses, 0) + excluded.water_glasses), updated_at = now()
    returning h.water_glasses into v_count;
    return jsonb_build_object('ok', true, 'kind', 'water',
      'message', '💧 Agua apuntada: ' || v_count || case when v_count = 1 then ' vaso hoy' else ' vasos hoy' end);
  end if;

  -- ⚖️ weight: "peso 81,5", "peso: 81.5 kilos", "81,5 kg"
  m := regexp_match(v_n, '^(?:(?:mi )?peso(?: de hoy)?:? |me peso |pesaje:? )?(\d{2,3}(?:[.,]\d{1,2})?) ?(kg|kilos?|kilogramos?)?$');
  if m is not null and (m[2] is not null or v_n ~ '^(mi |me )?pes') then
    v_value := replace(m[1], ',', '.')::numeric;
    if v_value < 20 or v_value > 400 then
      return jsonb_build_object('ok', false, 'kind', 'weight', 'message', 'Ese peso no parece correcto.');
    end if;
    insert into public.health_logs as h (user_id, date, weight_kg, updated_at)
    values (p_user, v_today, v_value, now())
    on conflict (user_id, date) do update set weight_kg = excluded.weight_kg, updated_at = now();
    return jsonb_build_object('ok', true, 'kind', 'weight', 'message', '⚖️ Peso apuntado: ' || private.decimal_es(v_value) || ' kg');
  end if;

  -- 😴 sleep: "dormí 7 horas", "he dormido 6 horas y media", "sueño 7,5"
  m := regexp_match(v_n, '^(?:dormi|he dormido|sueno|horas de sueno):? (\d{1,2}(?:[.,]\d)?|un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce) ?(?:h|horas?)?( y media)?$');
  if m is not null then
    v_value := coalesce(private.small_number(m[1])::numeric, replace(m[1], ',', '.')::numeric)
               + case when m[2] is not null then 0.5 else 0 end;
    if v_value <= 0 or v_value > 24 then
      return jsonb_build_object('ok', false, 'kind', 'sleep', 'message', 'Esas horas de sueño no cuadran.');
    end if;
    insert into public.health_logs as h (user_id, date, sleep_hours, updated_at)
    values (p_user, v_today, v_value, now())
    on conflict (user_id, date) do update set sleep_hours = excluded.sleep_hours, updated_at = now();
    return jsonb_build_object('ok', true, 'kind', 'sleep', 'message', '😴 Sueño apuntado: ' || private.decimal_es(v_value) || ' h');
  end if;

  -- 🙂 mood / ⚡ energy from 1 to 5: "ánimo 4", "energía 3/5"
  m := regexp_match(v_n, '^(animo|humor|energia):? ([1-5]|uno|dos|tres|cuatro|cinco)(?: ?/ ?5| de 5)?$');
  if m is not null then
    m[2] := private.small_number(m[2])::text;
    if m[1] = 'energia' then
      insert into public.health_logs as h (user_id, date, energy, updated_at)
      values (p_user, v_today, m[2]::smallint, now())
      on conflict (user_id, date) do update set energy = excluded.energy, updated_at = now();
      return jsonb_build_object('ok', true, 'kind', 'energy', 'message', '⚡ Energía apuntada: ' || m[2] || '/5');
    end if;
    insert into public.health_logs as h (user_id, date, mood, updated_at)
    values (p_user, v_today, m[2]::smallint, now())
    on conflict (user_id, date) do update set mood = excluded.mood, updated_at = now();
    return jsonb_build_object('ok', true, 'kind', 'mood', 'message', '🙂 Ánimo apuntado: ' || m[2] || '/5');
  end if;

  -- ✅ habit: "hecho leer", "hice meditar", "hábito gimnasio"
  m := regexp_match(v_n, '^(?:hecho|hecha|hice|he hecho|completado|completada|habito):? (.+)$');
  if m is not null then
    select h.id, h.name, h.target_per_day into v_habit
      from public.habits h
     where h.user_id = p_user and h.archived_at is null
       and (private.fold(h.name) = m[1]
            or position(m[1] in private.fold(h.name)) > 0
            or position(private.fold(h.name) in m[1]) > 0)
     order by (private.fold(h.name) = m[1]) desc, char_length(h.name)
     limit 1;
    if not found then
      return jsonb_build_object('ok', false, 'kind', 'habit',
        'message', 'No encuentro ningún hábito que se llame «' || substr(v_text, char_length(v_text) - char_length(m[1]) + 1) || '».');
    end if;
    select coalesce(max(l.count), 0) into v_done from public.habit_logs l where l.habit_id = v_habit.id and l.date = v_today;
    if v_done >= v_habit.target_per_day then
      return jsonb_build_object('ok', true, 'kind', 'habit', 'message', '✅ «' || v_habit.name || '» ya estaba completo hoy');
    end if;
    insert into public.habit_logs as l (user_id, habit_id, date, count, updated_at)
    values (p_user, v_habit.id, v_today, 1, now())
    on conflict (habit_id, date) do update set count = l.count + 1, updated_at = now()
    returning l.count into v_done;
    return jsonb_build_object('ok', true, 'kind', 'habit', 'message',
      '✅ «' || v_habit.name || '» ' || case when v_done >= v_habit.target_per_day then 'hecho hoy'
                                             else v_done || ' de ' || v_habit.target_per_day || ' hoy' end);
  end if;

  -- 🗒️ note for today's check-in: "nota: hoy he estado muy bien"
  m := regexp_match(v_n, '^(?:nota|diario):? (.+)$');
  if m is not null then
    v_title := substr(v_text, char_length(v_text) - char_length(m[1]) + 1);
    insert into public.health_logs as h (user_id, date, note, updated_at)
    values (p_user, v_today, left(v_title, 500), now())
    on conflict (user_id, date) do update
      set note = left(case when coalesce(h.note, '') = '' then excluded.note else h.note || ' · ' || excluded.note end, 500),
          updated_at = now();
    return jsonb_build_object('ok', true, 'kind', 'note', 'message', '🗒️ Nota guardada en el check-in de hoy');
  end if;

  -- 📝 anything else is a task: "[tarea|recuérdame|apunta] [urgente] comprar pan [para] [hoy|mañana|el viernes]"
  v_cut := coalesce(char_length(substring(v_n from '^(?:tarea|recuerdame|recordar|apunta|apuntar|anade|anadir|pendiente)(?::? |: ?)(?:que )?')), 0);
  v_text := substr(v_text, v_cut + 1);
  v_n := substr(v_n, v_cut + 1);
  v_cut := coalesce(char_length(substring(v_n from '^(?:urgente|importante)(?::? |: ?)')), 0);
  if v_cut > 0 then
    v_priority := 3;
    v_text := substr(v_text, v_cut + 1);
    v_n := substr(v_n, v_cut + 1);
  end if;

  m := regexp_match(v_n, ' (?:para )?(pasado manana|manana|hoy)$');
  if m is not null then
    v_due := v_today + case m[1] when 'hoy' then 0 when 'manana' then 1 else 2 end;
  else
    m := regexp_match(v_n, ' (?:para )?el (lunes|martes|miercoles|jueves|viernes|sabado|domingo)$');
    if m is not null then
      v_day := array_position(array['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'], m[1]);
      v_due := v_today + coalesce(nullif((v_day - extract(isodow from v_today)::integer + 7) % 7, 0), 7);
    end if;
  end if;
  if v_due is not null then
    v_cut := char_length(substring(v_n from ' (?:para )?(?:el )?(?:pasado manana|manana|hoy|lunes|martes|miercoles|jueves|viernes|sabado|domingo)$'));
    v_text := left(v_text, char_length(v_text) - v_cut);
  end if;

  v_title := btrim(v_text, ' :,.');
  if v_title = '' then
    return jsonb_build_object('ok', false, 'kind', 'task', 'message', 'No he entendido la tarea. Prueba otra vez.');
  end if;
  v_title := upper(left(v_title, 1)) || substr(v_title, 2);
  insert into public.tasks (user_id, title, due_date, priority) values (p_user, left(v_title, 200), v_due, v_priority);
  return jsonb_build_object('ok', true, 'kind', 'task', 'message',
    '📝 Tarea apuntada: ' || v_title
    || case when v_due is null then ''
            when v_due = v_today then ' · hoy'
            when v_due = v_today + 1 then ' · mañana'
            else ' · ' || to_char(v_due, 'DD/MM') end
    || case when v_priority = 3 then ' · prioridad alta' else '' end);
end
$$;

-- From the box on «Hoy».
create or replace function public.capture(p_text text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  return private.capture_for(auth.uid(), p_text);
end
$$;

-- From the iOS Shortcut (anon key + token).
create or replace function public.quick_capture(p_token text, p_text text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid;
begin
  update private.capture_tokens t
     set last_used_at = now()
   where t.token_hash = pg_catalog.sha256(convert_to(coalesce(p_token, ''), 'UTF8'))
  returning t.user_id into v_user;
  if v_user is null then
    raise exception 'Clave de MyLife no válida: genera una nueva en MyLife → Perfil → Siri y Atajos.' using errcode = '28000';
  end if;
  return private.capture_for(v_user, p_text);
end
$$;

-- New token for the caller (replaces the previous one). The plain token is only returned here, once.
create or replace function public.rotate_capture_token()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_token text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  insert into private.capture_tokens (user_id, token_hash)
  values (v_user, pg_catalog.sha256(convert_to(v_token, 'UTF8')))
  on conflict (user_id) do update set token_hash = excluded.token_hash, created_at = now(), last_used_at = null;
  return v_token;
end
$$;

create or replace function public.capture_token_status()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'connected', exists (select 1 from private.capture_tokens t where t.user_id = auth.uid()),
    'last_used_at', (select t.last_used_at from private.capture_tokens t where t.user_id = auth.uid())
  )
$$;

revoke execute on function private.capture_for(uuid, text), private.fold(text), private.small_number(text),
  private.decimal_es(numeric) from public, anon, authenticated;
revoke execute on function public.capture(text), public.quick_capture(text, text), public.rotate_capture_token(),
  public.capture_token_status() from public, anon, authenticated;
grant execute on function public.capture(text), public.rotate_capture_token(), public.capture_token_status() to authenticated;
grant execute on function public.quick_capture(text, text) to anon;
