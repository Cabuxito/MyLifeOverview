-- Boss weaknesses: each boss takes extra damage from one life area, so every week nudges towards something different
-- (the Sofa Sloth fears training, the Scroll Wolf fears real people…). The bonus is data (weak_bonus_pct) and adds to
-- the hero's own bonus for that stat. Mirrors src/features/hero/heroLogic.ts.

alter table public.game_bosses
  add column weak_stat text references public.game_stats (code),
  add column weak_bonus_pct integer check (weak_bonus_pct > 0);

update public.game_bosses b
   set weak_stat = w.stat, weak_bonus_pct = 50
  from (values
    ('sofa_sloth', 'fuerza'),
    ('procrastination_snail', 'enfoque'),
    ('tomorrow_ghost', 'disciplina'),
    ('scroll_wolf', 'carisma'),
    ('insomnia_zombie', 'vitalidad'),
    ('anxiety_bat', 'disciplina'),
    ('chaos_ogre', 'enfoque'),
    ('excuse_serpent', 'fuerza'),
    ('monotony_dragon', 'carisma'),
    ('stress_scorpion', 'vitalidad'),
    ('apathy_king', 'disciplina'),
    ('chaos_titan', 'fortuna')
  ) as w (code, stat)
 where b.code = w.code;

alter table public.game_bosses
  alter column weak_stat set not null,
  alter column weak_bonus_pct set not null;

-- Same as in 20261107004610_hero.sql, plus the weakness of the week's boss.
create or replace function private.hit_boss(p_event public.xp_events)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_stat text;
  v_bonus integer;
  v_encounter uuid;
  v_weak integer;
begin
  select s.code into v_stat from public.game_stats s where p_event.source = any (s.sources);
  if v_stat is null or not exists (select 1 from public.heroes h where h.user_id = p_event.user_id) then
    return; -- achievements and boss rewards don't hit
  end if;
  select st.bonus_pct into v_bonus from private.hero_stats(p_event.user_id) st where st.stat = v_stat;
  v_encounter := private.ensure_encounter(p_event.user_id);
  select case when b.weak_stat = v_stat then b.weak_bonus_pct else 0 end into v_weak
    from public.boss_encounters e
    join public.game_bosses b on b.code = e.boss_code
   where e.id = v_encounter;

  insert into public.boss_hits (xp_event_id, encounter_id, user_id, stat, damage)
  values (p_event.id, v_encounter, p_event.user_id, v_stat,
          greatest(1, round(p_event.amount * (100 + v_bonus + v_weak) / 100.0))::integer)
  on conflict (xp_event_id) do nothing;
end
$$;
