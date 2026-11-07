-- Hero: a character that grows out of the XP ledger, fights one boss per week with every real action and collects gear.
--
-- * Stats are never stored. A stat is the lifetime XP of its life area (game_stats.sources), levelled with the same
--   curve as the profile (public.level_for_xp). Each stat level above 1 adds +5% damage in that area.
-- * Every XP event of a life area hits the boss of the current ISO week (user's timezone). The damage is
--   snapshotted in boss_hits with the gear and class the hero had at that moment, and the hit is deleted with its
--   XP event, so un-checking a habit also undoes the hit. Missing a habit never hurts: the boss simply survives.
-- * A defeated boss is claimed once (claim_boss_loot): a random unowned item of at least its loot rarity, plus XP.
-- * Catalogs (game_*) are plain data, so new bosses, items and cosmetics ship as migrations without app changes.
-- Mirrors src/features/hero/heroLogic.ts.

-- ───────────────────────── Catalogs ─────────────────────────
create table public.game_stats (
  code text primary key check (code ~ '^[a-z_]{1,24}$'),
  name text not null,
  icon text not null,
  description text not null,
  -- xp_events.source values that train this stat
  sources text[] not null,
  sort_order integer not null
);

create table public.game_slots (
  code text primary key check (code ~ '^[a-z_]{1,24}$'),
  name text not null,
  icon text not null,
  min_level integer not null check (min_level >= 1)
);

create table public.game_classes (
  code text primary key check (code ~ '^[a-z_]{1,24}$'),
  name text not null,
  icon text not null,
  description text not null,
  stat text not null references public.game_stats (code),
  bonus_pct integer not null check (bonus_pct > 0),
  min_level integer not null check (min_level >= 1)
);

create table public.game_items (
  code text primary key check (code ~ '^[a-z_]{1,32}$'),
  name text not null,
  icon text not null,
  slot text not null references public.game_slots (code),
  stat text not null references public.game_stats (code),
  rarity text not null check (rarity in ('common', 'rare', 'epic', 'legendary')),
  bonus_pct integer not null check (bonus_pct > 0)
);

create table public.game_bosses (
  code text primary key check (code ~ '^[a-z_]{1,32}$'),
  name text not null,
  icon text not null,
  tier integer not null check (tier >= 1),
  min_level integer not null check (min_level >= 1),
  max_hp integer not null check (max_hp > 0),
  loot_rarity text not null check (loot_rarity in ('common', 'rare', 'epic', 'legendary')),
  xp_reward integer not null check (xp_reward > 0)
);

create table public.game_cosmetics (
  code text primary key check (code ~ '^[a-z_]{1,32}$'),
  kind text not null check (kind in ('avatar', 'aura')),
  name text not null,
  -- avatar: an emoji; aura: a colour token the app knows (line, lime, cyan, pink, flame, violet, legend)
  value text not null,
  min_level integer not null check (min_level >= 1)
);

insert into public.game_stats (code, name, icon, description, sources, sort_order) values
  ('fuerza', 'Fuerza', '💪', 'Entrenos y récords personales', '{workout,pr}', 1),
  ('disciplina', 'Disciplina', '🔥', 'Hábitos cumplidos y rachas', '{habit,habit_streak}', 2),
  ('enfoque', 'Enfoque', '🎯', 'Tareas completadas', '{task}', 3),
  ('vitalidad', 'Vitalidad', '❤️', 'Check-ins de salud', '{health}', 4),
  ('fortuna', 'Fortuna', '🪙', 'Presupuesto, ahorro y metas de ahorro cumplidas', '{budget_month,savings_month,savings_goal}', 5),
  ('carisma', 'Carisma', '🤝', 'Contactos con tu gente', '{contact}', 6);

insert into public.game_slots (code, name, icon, min_level) values
  ('weapon', 'Arma', '🗡️', 1),
  ('armor', 'Armadura', '🛡️', 3),
  ('accessory', 'Accesorio', '💍', 6);

insert into public.game_classes (code, name, icon, description, stat, bonus_pct, min_level) values
  ('guerrero', 'Guerrero', '🪓', 'Golpea más fuerte con cada entreno y récord.', 'fuerza', 25, 5),
  ('monje', 'Monje', '🧘', 'Cada hábito cumplido pesa más.', 'disciplina', 25, 5),
  ('sabio', 'Sabio', '📜', 'Las tareas completadas hacen más daño.', 'enfoque', 25, 5),
  ('druida', 'Druida', '🌿', 'Tus check-ins de salud se convierten en golpes.', 'vitalidad', 25, 5),
  ('mercader', 'Mercader', '⚖️', 'Los meses de presupuesto y ahorro golpean el doble de duro.', 'fortuna', 25, 5);

-- common +5%, rare +10%, epic +20%, legendary +35%
insert into public.game_items (code, name, icon, slot, stat, rarity, bonus_pct) values
  ('wooden_sword', 'Espada de madera', '🗡️', 'weapon', 'fuerza', 'common', 5),
  ('jump_rope', 'Comba veloz', '🪢', 'weapon', 'vitalidad', 'common', 5),
  ('iron_quill', 'Pluma de hierro', '🖋️', 'weapon', 'enfoque', 'common', 5),
  ('steel_axe', 'Hacha de acero', '🪓', 'weapon', 'fuerza', 'rare', 10),
  ('routine_wand', 'Varita de la rutina', '🪄', 'weapon', 'disciplina', 'rare', 10),
  ('flame_blade', 'Espada flamígera', '⚔️', 'weapon', 'fuerza', 'epic', 20),
  ('golden_abacus', 'Ábaco dorado', '🧮', 'weapon', 'fortuna', 'epic', 20),
  ('titan_hammer', 'Martillo del titán', '🔨', 'weapon', 'fuerza', 'legendary', 35),
  ('leather_vest', 'Chaleco de cuero', '🦺', 'armor', 'vitalidad', 'common', 5),
  ('training_hoodie', 'Sudadera de entreno', '🧥', 'armor', 'fuerza', 'common', 5),
  ('iron_plate', 'Coraza de hierro', '🛡️', 'armor', 'disciplina', 'rare', 10),
  ('monk_robe', 'Túnica del monje', '🥋', 'armor', 'disciplina', 'rare', 10),
  ('dragon_scale', 'Escamas de dragón', '🐉', 'armor', 'vitalidad', 'epic', 20),
  ('dawn_aegis', 'Égida del amanecer', '✨', 'armor', 'disciplina', 'legendary', 35),
  ('lucky_coin', 'Moneda de la suerte', '🪙', 'accessory', 'fortuna', 'common', 5),
  ('hourglass', 'Reloj de arena', '⏳', 'accessory', 'enfoque', 'common', 5),
  ('focus_amulet', 'Amuleto del enfoque', '🧿', 'accessory', 'enfoque', 'rare', 10),
  ('piggy_ring', 'Anillo del ahorro', '🐷', 'accessory', 'fortuna', 'rare', 10),
  ('sleep_charm', 'Amuleto del buen sueño', '🌙', 'accessory', 'vitalidad', 'rare', 10),
  ('clarity_crown', 'Corona de la claridad', '👑', 'accessory', 'enfoque', 'epic', 20),
  ('phoenix_feather', 'Pluma de fénix', '🪶', 'accessory', 'vitalidad', 'legendary', 35),
  ('infinity_ring', 'Anillo infinito', '💎', 'accessory', 'fortuna', 'legendary', 35);

-- Two bosses per tier; the hero meets the highest tier their level unlocks.
insert into public.game_bosses (code, name, icon, tier, min_level, max_hp, loot_rarity, xp_reward) values
  ('sofa_sloth', 'Perezoso del Sofá', '🦥', 1, 1, 250, 'common', 50),
  ('procrastination_snail', 'Caracol de la Procrastinación', '🐌', 1, 1, 250, 'common', 50),
  ('tomorrow_ghost', 'Fantasma del «Mañana»', '👻', 2, 3, 400, 'common', 100),
  ('scroll_wolf', 'Lobo del Scroll Infinito', '🐺', 2, 3, 400, 'common', 100),
  ('insomnia_zombie', 'Zombi del Insomnio', '🧟', 3, 6, 600, 'rare', 150),
  ('anxiety_bat', 'Murciélago de la Ansiedad', '🦇', 3, 6, 600, 'rare', 150),
  ('chaos_ogre', 'Ogro del Desorden', '👹', 4, 10, 850, 'epic', 200),
  ('excuse_serpent', 'Serpiente de las Excusas', '🐍', 4, 10, 850, 'epic', 200),
  ('monotony_dragon', 'Dragón de la Monotonía', '🐲', 5, 15, 1150, 'epic', 250),
  ('stress_scorpion', 'Escorpión del Estrés', '🦂', 5, 15, 1150, 'epic', 250),
  ('apathy_king', 'Rey de la Apatía', '💀', 6, 25, 1500, 'legendary', 300),
  ('chaos_titan', 'Titán del Caos', '🌪️', 6, 25, 1500, 'legendary', 300);

insert into public.game_cosmetics (code, kind, name, value, min_level) values
  ('avatar_person', 'avatar', 'Aventurero', '🧑', 1),
  ('avatar_mage', 'avatar', 'Mago', '🧙', 1),
  ('avatar_ninja', 'avatar', 'Ninja', '🥷', 1),
  ('avatar_elf', 'avatar', 'Elfo', '🧝', 3),
  ('avatar_hero', 'avatar', 'Superhéroe', '🦸', 5),
  ('avatar_vampire', 'avatar', 'Vampiro', '🧛', 8),
  ('avatar_robot', 'avatar', 'Autómata', '🤖', 10),
  ('avatar_fairy', 'avatar', 'Hada', '🧚', 12),
  ('avatar_dragon', 'avatar', 'Dragón', '🐲', 15),
  ('avatar_genie', 'avatar', 'Genio', '🧞', 25),
  ('aura_none', 'aura', 'Sin aura', 'line', 1),
  ('aura_lime', 'aura', 'Lima', 'lime', 1),
  ('aura_cyan', 'aura', 'Cian', 'cyan', 3),
  ('aura_pink', 'aura', 'Rosa', 'pink', 5),
  ('aura_flame', 'aura', 'Llama', 'flame', 8),
  ('aura_violet', 'aura', 'Violeta', 'violet', 12),
  ('aura_legend', 'aura', 'Leyenda', 'legend', 20);

-- ───────────────────────── Hero state ─────────────────────────
create table public.heroes (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 24),
  avatar_code text not null references public.game_cosmetics (code),
  aura_code text not null references public.game_cosmetics (code),
  class_code text references public.game_classes (code),
  weapon_code text references public.game_items (code),
  armor_code text references public.game_items (code),
  accessory_code text references public.game_items (code),
  created_at timestamptz not null default now()
);

create table public.hero_items (
  user_id uuid not null references auth.users (id) on delete cascade,
  item_code text not null references public.game_items (code),
  acquired_at timestamptz not null default now(),
  primary key (user_id, item_code)
);

create table public.boss_encounters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- Monday of the ISO week, in the user's timezone
  week_start date not null,
  boss_code text not null references public.game_bosses (code),
  max_hp integer not null check (max_hp > 0),
  claimed_at timestamptz,
  loot_item_code text references public.game_items (code),
  unique (user_id, week_start)
);

create table public.boss_hits (
  xp_event_id bigint primary key references public.xp_events (id) on delete cascade,
  encounter_id uuid not null references public.boss_encounters (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  stat text not null references public.game_stats (code),
  damage integer not null check (damage > 0),
  created_at timestamptz not null default now()
);
create index boss_hits_encounter_idx on public.boss_hits (encounter_id);

-- Damage dealt so far to each of the caller's bosses.
create view public.boss_progress with (security_invoker = true) as
  select e.id, e.week_start, e.boss_code, e.max_hp, coalesce(sum(h.damage), 0)::integer as damage,
         e.claimed_at, e.loot_item_code
    from public.boss_encounters e
    left join public.boss_hits h on h.encounter_id = e.id
   group by e.id;

alter table public.xp_events drop constraint xp_events_source_check;
alter table public.xp_events add constraint xp_events_source_check
  check (source in ('habit', 'habit_streak', 'task', 'workout', 'pr', 'health', 'achievement', 'budget_month',
                    'savings_month', 'savings_goal', 'contact', 'boss'));

-- ───────────────────────── Rules ─────────────────────────
create or replace function private.rarity_rank(p_rarity text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select array_position(array['common', 'rare', 'epic', 'legendary'], p_rarity)
$$;

-- Lifetime XP per stat, its level, and the total damage bonus: +5% per stat level above 1, plus equipped gear,
-- plus the class bonus when the class trains that stat.
create or replace function private.hero_stats(p_user uuid)
returns table (stat text, xp integer, level integer, bonus_pct integer)
language sql
stable
security definer
set search_path = ''
as $$
  with trained as (
    select s.code, s.sort_order,
           coalesce((select sum(e.amount) from public.xp_events e
                      where e.user_id = p_user and e.source = any (s.sources)), 0)::integer as xp
      from public.game_stats s
  )
  select t.code,
         t.xp,
         public.level_for_xp(t.xp),
         5 * (public.level_for_xp(t.xp) - 1)
           + coalesce((select sum(i.bonus_pct) from public.heroes h
                         join public.game_items i on i.code in (h.weapon_code, h.armor_code, h.accessory_code)
                        where h.user_id = p_user and i.stat = t.code), 0)::integer
           + coalesce((select c.bonus_pct from public.heroes h
                         join public.game_classes c on c.code = h.class_code
                        where h.user_id = p_user and c.stat = t.code), 0)
    from trained t
   order by t.sort_order
$$;

-- The encounter for the user's current week; the first call of the week picks the boss:
-- highest tier the level unlocks, rotating between that tier's bosses by week number.
create or replace function private.ensure_encounter(p_user uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_week date;
  v_level integer;
  v_id uuid;
begin
  select date_trunc('week', now() at time zone p.timezone)::date, p.level into v_week, v_level
    from public.profiles p where p.id = p_user;
  if not found then
    raise exception 'profile % not found', p_user using errcode = 'P0002';
  end if;

  select e.id into v_id from public.boss_encounters e where e.user_id = p_user and e.week_start = v_week;
  if v_id is not null then
    return v_id;
  end if;

  insert into public.boss_encounters (user_id, week_start, boss_code, max_hp)
  select p_user, v_week, b.code, b.max_hp
    from (
      select b.code, b.max_hp, row_number() over (order by b.code) - 1 as idx, count(*) over () as n
        from public.game_bosses b
       where b.tier = (select max(x.tier) from public.game_bosses x where x.min_level <= v_level)
    ) b
   where b.idx = extract(week from v_week)::integer % b.n
  on conflict (user_id, week_start) do nothing;

  select e.id into v_id from public.boss_encounters e where e.user_id = p_user and e.week_start = v_week;
  return v_id;
end
$$;

-- One XP event → one hit on this week's boss, if the event trains a stat and the user has a hero.
create or replace function private.hit_boss(p_event public.xp_events)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_stat text;
  v_bonus integer;
begin
  select s.code into v_stat from public.game_stats s where p_event.source = any (s.sources);
  if v_stat is null or not exists (select 1 from public.heroes h where h.user_id = p_event.user_id) then
    return; -- achievements and boss rewards don't hit
  end if;
  select st.bonus_pct into v_bonus from private.hero_stats(p_event.user_id) st where st.stat = v_stat;

  insert into public.boss_hits (xp_event_id, encounter_id, user_id, stat, damage)
  values (p_event.id, private.ensure_encounter(p_event.user_id), p_event.user_id, v_stat,
          greatest(1, round(p_event.amount * (100 + v_bonus) / 100.0))::integer)
  on conflict (xp_event_id) do nothing;
end
$$;

create or replace function private.on_xp_event_hit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.hit_boss(new);
  return null;
end
$$;

-- Runs after xp_events_apply (triggers fire in name order), so the level that picks a new week's boss is current.
create trigger xp_events_boss_hit
  after insert on public.xp_events
  for each row execute function private.on_xp_event_hit();

-- Players can only pick what their level unlocks, and only equip owned items in unlocked slots of the right kind.
-- Each rule is checked when its column changes, so losing a level later never invalidates a saved hero.
create or replace function private.validate_hero()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_level integer;
  v_slot text;
  v_item text;
  v_old_item text;
begin
  select p.level into v_level from public.profiles p where p.id = new.user_id;

  if (tg_op = 'INSERT' or new.avatar_code is distinct from old.avatar_code) and not exists (
    select 1 from public.game_cosmetics c where c.code = new.avatar_code and c.kind = 'avatar' and c.min_level <= v_level
  ) then
    raise exception 'avatar % is locked or not an avatar', new.avatar_code using errcode = '23514';
  end if;

  if (tg_op = 'INSERT' or new.aura_code is distinct from old.aura_code) and not exists (
    select 1 from public.game_cosmetics c where c.code = new.aura_code and c.kind = 'aura' and c.min_level <= v_level
  ) then
    raise exception 'aura % is locked or not an aura', new.aura_code using errcode = '23514';
  end if;

  if new.class_code is not null and (tg_op = 'INSERT' or new.class_code is distinct from old.class_code) and not exists (
    select 1 from public.game_classes c where c.code = new.class_code and c.min_level <= v_level
  ) then
    raise exception 'class % is locked', new.class_code using errcode = '23514';
  end if;

  foreach v_slot in array array['weapon', 'armor', 'accessory'] loop
    v_item := case v_slot when 'weapon' then new.weapon_code when 'armor' then new.armor_code else new.accessory_code end;
    if tg_op = 'UPDATE' then
      v_old_item := case v_slot when 'weapon' then old.weapon_code when 'armor' then old.armor_code else old.accessory_code end;
    end if;
    if v_item is not null and (tg_op = 'INSERT' or v_item is distinct from v_old_item) and not exists (
      select 1
        from public.hero_items hi
        join public.game_items i on i.code = hi.item_code
        join public.game_slots s on s.code = i.slot
       where hi.user_id = new.user_id and hi.item_code = v_item and i.slot = v_slot and s.min_level <= v_level
    ) then
      raise exception 'cannot equip % as %', v_item, v_slot using errcode = '23514';
    end if;
  end loop;
  return new;
end
$$;

create trigger heroes_validate
  before insert or update on public.heroes
  for each row execute function private.validate_hero();

-- A new hero gets the starter sword equipped, and this week's actions so far already hit the first boss.
create or replace function private.on_hero_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.xp_events;
  v_week_start timestamptz;
begin
  insert into public.hero_items (user_id, item_code) values (new.user_id, 'wooden_sword');
  update public.heroes set weapon_code = 'wooden_sword' where user_id = new.user_id;

  select date_trunc('week', now() at time zone p.timezone) at time zone p.timezone into v_week_start
    from public.profiles p where p.id = new.user_id;
  for v_event in
    select * from public.xp_events e where e.user_id = new.user_id and e.created_at >= v_week_start order by e.id
  loop
    perform private.hit_boss(v_event);
  end loop;
  return null;
end
$$;

create trigger heroes_created
  after insert on public.heroes
  for each row execute function private.on_hero_created();

revoke execute on function private.rarity_rank(text), private.hero_stats(uuid), private.ensure_encounter(uuid),
  private.hit_boss(public.xp_events), private.on_xp_event_hit(), private.validate_hero(), private.on_hero_created()
  from public, anon, authenticated;

-- ───────────────────────── API ─────────────────────────
create or replace function public.hero_stats()
returns table (stat text, xp integer, level integer, bonus_pct integer)
language sql
stable
security definer
set search_path = ''
as $$
  select * from private.hero_stats(auth.uid())
$$;

-- Makes sure this week's boss exists and returns its encounter id. Needs a hero.
create or replace function public.ensure_week_boss()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.heroes h where h.user_id = auth.uid()) then
    raise exception 'create a hero first' using errcode = 'P0002';
  end if;
  return private.ensure_encounter(auth.uid());
end
$$;

-- Claims a defeated boss once: a random item the hero doesn't own yet, of the boss's loot rarity or the next one up
-- that still has unowned items, plus the boss's XP. Returns the item code (null when every item is owned).
create or replace function public.claim_boss_loot(p_encounter uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_enc public.boss_encounters;
  v_boss public.game_bosses;
  v_damage integer;
  v_item text;
begin
  select * into v_enc from public.boss_encounters e where e.id = p_encounter and e.user_id = auth.uid() for update;
  if not found then
    raise exception 'encounter not found' using errcode = 'P0002';
  end if;
  if v_enc.claimed_at is not null then
    raise exception 'loot already claimed' using errcode = '23505';
  end if;
  select coalesce(sum(h.damage), 0) into v_damage from public.boss_hits h where h.encounter_id = p_encounter;
  if v_damage < v_enc.max_hp then
    raise exception 'boss not defeated yet (% / %)', v_damage, v_enc.max_hp using errcode = '23514';
  end if;
  select * into v_boss from public.game_bosses b where b.code = v_enc.boss_code;

  select i.code into v_item
    from public.game_items i
   where private.rarity_rank(i.rarity) >= private.rarity_rank(v_boss.loot_rarity)
     and not exists (select 1 from public.hero_items hi where hi.user_id = v_enc.user_id and hi.item_code = i.code)
   order by private.rarity_rank(i.rarity), random()
   limit 1;

  if v_item is not null then
    insert into public.hero_items (user_id, item_code) values (v_enc.user_id, v_item);
  end if;
  update public.boss_encounters set claimed_at = now(), loot_item_code = v_item where id = p_encounter;
  perform private.award_xp(v_enc.user_id, 'boss', p_encounter::text, v_boss.xp_reward);
  return v_item;
end
$$;

-- ───────────────────────── Privileges & RLS ─────────────────────────
revoke all on public.game_stats, public.game_slots, public.game_classes, public.game_items, public.game_bosses,
  public.game_cosmetics, public.heroes, public.hero_items, public.boss_encounters, public.boss_hits,
  public.boss_progress
  from anon, authenticated;

grant select on public.game_stats, public.game_slots, public.game_classes, public.game_items, public.game_bosses,
  public.game_cosmetics, public.heroes, public.hero_items, public.boss_encounters, public.boss_hits,
  public.boss_progress
  to authenticated;
grant insert (name, avatar_code, aura_code) on public.heroes to authenticated;
grant update (name, avatar_code, aura_code, class_code, weapon_code, armor_code, accessory_code)
  on public.heroes to authenticated;

alter table public.game_stats enable row level security;
alter table public.game_slots enable row level security;
alter table public.game_classes enable row level security;
alter table public.game_items enable row level security;
alter table public.game_bosses enable row level security;
alter table public.game_cosmetics enable row level security;
alter table public.heroes enable row level security;
alter table public.hero_items enable row level security;
alter table public.boss_encounters enable row level security;
alter table public.boss_hits enable row level security;

create policy "game_stats: read" on public.game_stats for select to authenticated using (true);
create policy "game_slots: read" on public.game_slots for select to authenticated using (true);
create policy "game_classes: read" on public.game_classes for select to authenticated using (true);
create policy "game_items: read" on public.game_items for select to authenticated using (true);
create policy "game_bosses: read" on public.game_bosses for select to authenticated using (true);
create policy "game_cosmetics: read" on public.game_cosmetics for select to authenticated using (true);

create policy "heroes: read own" on public.heroes
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "heroes: create own" on public.heroes
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "heroes: update own" on public.heroes
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "hero_items: read own" on public.hero_items
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "boss_encounters: read own" on public.boss_encounters
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "boss_hits: read own" on public.boss_hits
  for select to authenticated using ((select auth.uid()) = user_id);

revoke execute on function public.hero_stats(), public.ensure_week_boss(), public.claim_boss_loot(uuid)
  from public, anon;
grant execute on function public.hero_stats(), public.ensure_week_boss(), public.claim_boss_loot(uuid)
  to authenticated;
