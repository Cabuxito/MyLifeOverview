-- Meals & protein regression test. Expected result: ERROR "ALL_MEALS_TESTS_PASSED (rolled back)".
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  m1 uuid;
  m2 uuid;
  n int;
  failed boolean;
begin
  -- throwaway users even where sign-ups are closed (see private.guard_signup)
  perform set_config('mylife.allow_signup', 'on', true);
  insert into auth.users (id, email, aud, role) values
    (a, 'a@test.invalid', 'authenticated', 'authenticated'),
    (b, 'b@test.invalid', 'authenticated', 'authenticated');

  -- ── as user a, through the app's privileges ──
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  -- typed in: just a name and protein
  insert into public.meals (date, slot, name, protein_g) values (current_date, 'desayuno', 'Batido de proteína', 30)
  returning id into m1;
  -- a product: totals for 250 g plus its per-100 g values
  insert into public.meals (date, slot, name, brand, barcode, amount_g, kcal, protein_g, carbs_g, fat_g,
                            kcal_100g, protein_100g, carbs_100g, fat_100g)
  values (current_date, 'comida', 'Skyr natural', 'Arla', '5711953068881', 250, 157.5, 27.5, 10, 0.5, 63, 11, 4, 0.2)
  returning id into m2;
  assert (select user_id from public.meals where id = m2) = a, 'owner filled in from the session';
  assert (select sum(protein_g) from public.meals where date = current_date) = 57.5, 'protein adds up';

  update public.meals set amount_g = 150, protein_g = 16.5 where id = m2;
  assert (select protein_g from public.meals where id = m2) = 16.5, 'amount can change';

  failed := false;
  begin
    insert into public.meals (date, slot, name, kcal_100g) values (current_date, 'cena', 'X', 100);
  exception when check_violation then failed := true;
  end;
  assert failed, 'per-100 g values need an amount';
  failed := false;
  begin
    insert into public.meals (date, slot, name) values (current_date, 'merienda', 'X');
  exception when check_violation then failed := true;
  end;
  assert failed, 'unknown slot refused';
  failed := false;
  begin
    insert into public.meals (date, slot, name, barcode) values (current_date, 'cena', 'X', 'abc123');
  exception when check_violation then failed := true;
  end;
  assert failed, 'barcode must be digits';
  failed := false;
  begin
    insert into public.meals (date, slot, name) values (current_date, 'cena', '   ');
  exception when check_violation then failed := true;
  end;
  assert failed, 'blank name refused';
  failed := false;
  begin
    insert into public.meals (date, slot, name, amount_g, protein_100g) values (current_date, 'cena', 'X', 100, 120);
  exception when check_violation then failed := true;
  end;
  assert failed, 'more than 100 g of protein per 100 g refused';

  -- protein goal on the profile; XP and level stay out of reach
  update public.profiles set protein_goal_g = 140 where id = a;
  assert (select protein_goal_g from public.profiles where id = a) = 140, 'goal saved';
  failed := false;
  begin
    update public.profiles set protein_goal_g = 5 where id = a;
  exception when check_violation then failed := true;
  end;
  assert failed, 'goal below 20 g refused';
  failed := false;
  begin
    update public.profiles set xp_total = 99999 where id = a;
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'xp still not writable';
  execute 'reset role';

  -- ── user b: isolation ──
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  assert (select count(*) from public.meals) = 0, 'b sees no meals of a';
  update public.meals set protein_g = 0 where id = m1;
  get diagnostics n = row_count;
  assert n = 0, 'b cannot change a''s meal';
  delete from public.meals where id = m1;
  get diagnostics n = row_count;
  assert n = 0, 'b cannot delete a''s meal';
  failed := false;
  begin
    insert into public.meals (user_id, date, slot, name) values (a, current_date, 'cena', 'X');
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'b cannot write meals for a';
  update public.profiles set protein_goal_g = 200 where id = a;
  execute 'reset role';
  assert (select protein_goal_g from public.profiles where id = a) = 140, 'b cannot change a''s goal';

  -- ── anon: nothing ──
  execute 'set local role anon';
  failed := false;
  begin
    perform 1 from public.meals;
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'anon cannot read meals';
  execute 'reset role';

  raise exception 'ALL_MEALS_TESTS_PASSED (rolled back)';
end
$$;
