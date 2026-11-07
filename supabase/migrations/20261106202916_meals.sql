-- Meals and protein. Food comes from Open Food Facts (barcode or search), from earlier entries, or is typed in.
-- Each row stores the totals for what was eaten; products also keep their per-100 g values so the amount can be
-- changed later. No XP: logging food is a tool here, not a goal.

create table public.meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  slot text not null check (slot in ('desayuno', 'comida', 'cena', 'picoteo')),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  brand text check (char_length(brand) <= 80),
  barcode text check (barcode ~ '^[0-9]{6,14}$'),
  amount_g numeric(6, 1) check (amount_g > 0 and amount_g <= 5000),
  kcal numeric(6, 1) check (kcal between 0 and 20000),
  protein_g numeric(5, 1) not null default 0 check (protein_g between 0 and 1000),
  carbs_g numeric(5, 1) check (carbs_g between 0 and 2000),
  fat_g numeric(5, 1) check (fat_g between 0 and 1000),
  kcal_100g numeric(5, 1) check (kcal_100g between 0 and 950),
  protein_100g numeric(4, 1) check (protein_100g between 0 and 100),
  carbs_100g numeric(4, 1) check (carbs_100g between 0 and 100),
  fat_100g numeric(4, 1) check (fat_100g between 0 and 100),
  created_at timestamptz not null default now(),
  -- per-100 g values only make sense together with an amount
  check (amount_g is not null or (kcal_100g is null and protein_100g is null and carbs_100g is null and fat_100g is null))
);

create index meals_user_date on public.meals (user_id, date);

revoke all on public.meals from anon;
grant select, insert, update, delete on public.meals to authenticated;
alter table public.meals enable row level security;

create policy "meals: own rows" on public.meals
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Daily protein target, set on the Comidas screen.
alter table public.profiles
  add column protein_goal_g smallint check (protein_goal_g between 20 and 400);

grant update (protein_goal_g) on public.profiles to authenticated;
