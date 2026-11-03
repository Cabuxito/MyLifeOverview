-- Milestone 3: exercise catalog, routines, workouts and sets, with server-side XP for
-- finished workouts (+50) and personal records (+25 per exercise per workout).

-- ───────────────────────── Exercises ─────────────────────────
-- user_id null = built-in catalog entry visible to everyone.
create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  muscle_group text not null
    check (muscle_group in ('pecho', 'espalda', 'piernas', 'gluteos', 'hombros', 'biceps', 'triceps', 'core', 'cardio', 'otros')),
  created_at timestamptz not null default now()
);
create unique index exercises_builtin_name_idx on public.exercises (name) where user_id is null;
create index exercises_user_idx on public.exercises (user_id);

insert into public.exercises (name, muscle_group) values
  ('Press banca', 'pecho'), ('Press inclinado con mancuernas', 'pecho'), ('Press banca inclinado', 'pecho'),
  ('Aperturas con mancuernas', 'pecho'), ('Fondos en paralelas', 'pecho'), ('Flexiones', 'pecho'),
  ('Cruce de poleas', 'pecho'),
  ('Dominadas', 'espalda'), ('Jalón al pecho', 'espalda'), ('Remo con barra', 'espalda'),
  ('Remo con mancuerna', 'espalda'), ('Remo en polea baja', 'espalda'), ('Peso muerto', 'espalda'),
  ('Pullover en polea', 'espalda'),
  ('Sentadilla', 'piernas'), ('Sentadilla frontal', 'piernas'), ('Prensa de piernas', 'piernas'),
  ('Zancadas', 'piernas'), ('Sentadilla búlgara', 'piernas'), ('Extensión de cuádriceps', 'piernas'),
  ('Curl femoral', 'piernas'), ('Peso muerto rumano', 'piernas'), ('Elevación de gemelos', 'piernas'),
  ('Hip thrust', 'gluteos'), ('Patada de glúteo en polea', 'gluteos'), ('Abducción de cadera', 'gluteos'),
  ('Press militar', 'hombros'), ('Press de hombros con mancuernas', 'hombros'), ('Elevaciones laterales', 'hombros'),
  ('Pájaros', 'hombros'), ('Face pull', 'hombros'),
  ('Curl con barra', 'biceps'), ('Curl con mancuernas', 'biceps'), ('Curl martillo', 'biceps'),
  ('Curl en polea', 'biceps'),
  ('Press francés', 'triceps'), ('Extensión de tríceps en polea', 'triceps'), ('Press cerrado', 'triceps'),
  ('Plancha', 'core'), ('Crunch', 'core'), ('Elevación de piernas colgado', 'core'), ('Rueda abdominal', 'core'),
  ('Cinta de correr', 'cardio'), ('Bicicleta estática', 'cardio'), ('Remo ergómetro', 'cardio'), ('Elíptica', 'cardio');

-- ───────────────────────── Routines ─────────────────────────
-- items: ordered [{ "exercise_id": uuid, "sets": int, "reps": int, "rest_seconds": int }]
create table public.routines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  days_of_week smallint[] not null default '{}' check (days_of_week <@ '{1,2,3,4,5,6,7}'::smallint[]),
  items jsonb not null default '[]' check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 40),
  sort_order integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
create index routines_user_idx on public.routines (user_id) where archived_at is null;

-- ───────────────────────── Workouts & sets ─────────────────────────
create table public.workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  routine_id uuid references public.routines (id) on delete set null,
  name text not null default 'Entreno' check (char_length(name) between 1 and 60),
  -- ordered exercises of the session (seeded from the routine, editable while training)
  exercise_ids uuid[] not null default '{}' check (cardinality(exercise_ids) <= 40),
  started_at timestamptz not null default now(),
  ended_at timestamptz check (ended_at is null or ended_at >= started_at),
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now()
);
create index workouts_user_started_idx on public.workouts (user_id, started_at desc);

create table public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workout_id uuid not null references public.workouts (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete cascade,
  set_no smallint not null check (set_no between 1 and 50),
  reps smallint not null check (reps between 0 and 500),
  weight_kg numeric(6, 2) not null default 0 check (weight_kg between 0 and 1000),
  created_at timestamptz not null default now(),
  unique (workout_id, exercise_id, set_no)
);
create index workout_sets_user_exercise_idx on public.workout_sets (user_id, exercise_id);
create index workout_sets_workout_idx on public.workout_sets (workout_id);

-- ───────────────────────── XP rules ─────────────────────────
-- Estimated 1RM (Epley). Mirrors src/features/gym/gymLogic.ts.
create or replace function public.estimated_1rm(weight_kg numeric, reps integer)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select case when reps <= 0 or weight_kg <= 0 then 0
              when reps = 1 then weight_kg
              else round(weight_kg * (1 + reps / 30.0), 2) end
$$;

-- +50 once a workout is finished with at least one logged set; reopening or emptying it revokes.
create or replace function private.sync_workout_xp(p_workout uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_workout public.workouts;
begin
  select * into v_workout from public.workouts where id = p_workout;
  if not found then
    return;
  end if;
  if v_workout.ended_at is not null and exists (select 1 from public.workout_sets s where s.workout_id = p_workout) then
    perform private.award_xp(v_workout.user_id, 'workout', p_workout::text, 50);
  else
    perform private.revoke_xp(v_workout.user_id, 'workout', p_workout::text);
  end if;
end
$$;

-- +25 when this workout's best estimated 1RM for an exercise beats every earlier workout.
-- The first time an exercise is ever logged is a baseline, not a record.
create or replace function private.sync_pr_xp(p_workout uuid, p_exercise uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_workout public.workouts;
  v_best_now numeric;
  v_best_before numeric;
  v_key text := p_workout::text || ':' || p_exercise::text;
begin
  select * into v_workout from public.workouts where id = p_workout;
  if not found then
    return;
  end if;

  select max(public.estimated_1rm(s.weight_kg, s.reps)) into v_best_now
    from public.workout_sets s
   where s.workout_id = p_workout and s.exercise_id = p_exercise;

  select max(public.estimated_1rm(s.weight_kg, s.reps)) into v_best_before
    from public.workout_sets s
    join public.workouts w on w.id = s.workout_id
   where s.user_id = v_workout.user_id
     and s.exercise_id = p_exercise
     and w.started_at < v_workout.started_at;

  if v_best_now > 0 and v_best_before > 0 and v_best_now > v_best_before then
    perform private.award_xp(v_workout.user_id, 'pr', v_key, 25);
  else
    perform private.revoke_xp(v_workout.user_id, 'pr', v_key);
  end if;
end
$$;

create or replace function private.on_workout_set_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform private.sync_pr_xp(old.workout_id, old.exercise_id);
    perform private.sync_workout_xp(old.workout_id);
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    perform private.sync_pr_xp(new.workout_id, new.exercise_id);
    perform private.sync_workout_xp(new.workout_id);
  end if;
  return null;
end
$$;

create trigger workout_sets_xp
  after insert or update or delete on public.workout_sets
  for each row execute function private.on_workout_set_change();

create or replace function private.on_workout_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    -- A deleted workout never happened: drop its workout and record XP.
    delete from public.xp_events
     where user_id = old.user_id
       and ((source = 'workout' and source_id = old.id::text) or (source = 'pr' and source_id like old.id::text || ':%'));
  else
    perform private.sync_workout_xp(new.id);
  end if;
  return null;
end
$$;

create trigger workouts_xp
  after insert or update of ended_at or delete on public.workouts
  for each row execute function private.on_workout_change();

-- ───────────────────────── Privileges & RLS ─────────────────────────
revoke all on public.exercises, public.routines, public.workouts, public.workout_sets from anon;
grant select, insert, update, delete on public.exercises, public.routines, public.workouts, public.workout_sets
  to authenticated;

alter table public.exercises enable row level security;
alter table public.routines enable row level security;
alter table public.workouts enable row level security;
alter table public.workout_sets enable row level security;

create policy "exercises: read catalog and own" on public.exercises
  for select to authenticated using (user_id is null or (select auth.uid()) = user_id);
create policy "exercises: write own" on public.exercises
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "exercises: update own" on public.exercises
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "exercises: delete own" on public.exercises
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "routines: own rows" on public.routines
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "workouts: own rows" on public.workouts
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (routine_id is null or exists (select 1 from public.routines r where r.id = routine_id and r.user_id = (select auth.uid())))
  );

create policy "workout_sets: own rows in own workouts" on public.workout_sets
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.workouts w where w.id = workout_id and w.user_id = (select auth.uid()))
    and exists (
      select 1 from public.exercises e
       where e.id = exercise_id and (e.user_id is null or e.user_id = (select auth.uid()))
    )
  );
