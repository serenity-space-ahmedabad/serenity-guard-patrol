-- Events: a "person" is the same name in the same block + flat.
--  * Same name in a different flat (with a different mobile) is a different person and is allowed.
--  * One entry per category, "cannot also enter" pairs and the max-cultural-events limit all use name + block + flat.
--  * Every person needs a real flat of the society.
--  * Clear error messages. Each error also carries a code in HINT ("code|arg|arg") so the app can show it in Gujarati.

create or replace function public.ev_pkey(p_name text, p_block text, p_flat text) returns text
language sql immutable as $$
  select lower(regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g')) || '|' || upper(trim(coalesce(p_block, ''))) || '|' || trim(coalesce(p_flat, ''))
$$;

drop function if exists public.ev_person_items(uuid, text, text);
create or replace function public.ev_person_items(p_season uuid, p_key text) returns setof uuid
language sql stable security definer set search_path = public as $$
  select distinct r.item_id from public.ev_people p join public.ev_regs r on r.id = p.reg_id join public.ev_items i on i.id = r.item_id
   where i.season_id = p_season and r.status <> 'cancelled' and public.ev_pkey(p.name, p.block, p.flat) = p_key
$$;
revoke all on function public.ev_person_items(uuid, text) from public, anon, authenticated;

create or replace function public.ev_err(p_msg text, p_code text, variadic p_args text[] default '{}') returns void
language plpgsql as $$
begin
  raise exception using message = p_msg, hint = p_code || case when cardinality(p_args) > 0 then '|' || array_to_string(p_args, '|', '') else '' end;
end $$;

create or replace function public.ev_register(p_item uuid, p_entry_name text, p_people jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare
  i public.ev_items; s public.ev_seasons; r public.ev_regs; x jsonb; n int; taken int; st text; v_age int; v_g text; cnt int := 0; fee numeric;
  v_name text; v_who text; v_key text; v_other text; v_list text; k int := 0;
begin
  if auth.uid() is null then perform public.ev_err('Please log in again to register.', 'login'); end if;
  select * into i from public.ev_items where id = p_item and active;
  if i.id is null then perform public.ev_err('This event is not open for registration any more.', 'notAvail'); end if;
  select * into s from public.ev_seasons where id = i.season_id;
  if not s.reg_open or (s.reg_close_at is not null and s.reg_close_at < now()) then perform public.ev_err('Registration for this event is closed.', 'closed'); end if;
  n := jsonb_array_length(coalesce(p_people, '[]'::jsonb));
  if n = 0 then perform public.ev_err('Please add at least one person.', 'addOne'); end if;
  if i.team_mode = 'group_self' then
    if n < i.group_min or n > i.group_max then
      perform public.ev_err(format('This needs %s to %s members. You have added %s.', i.group_min, i.group_max, n), 'groupSize', i.group_min::text, i.group_max::text, n::text);
    end if;
  elsif n > 6 then perform public.ev_err('Please register at most 6 family members at a time.', 'max6');
  end if;

  for x in select * from jsonb_array_elements(p_people) loop
    k := k + 1;
    v_name := trim(coalesce(x->>'name', '')); v_age := case when coalesce(x->>'age', '') ~ '^\d{1,3}$' then (x->>'age')::int end; v_g := x->>'gender';
    v_who := coalesce(nullif(v_name, ''), 'Person ' || k);
    if v_name = '' then perform public.ev_err(format('Please enter the name of person %s.', k), 'needName', k::text); end if;
    if nullif(trim(x->>'block'), '') is null then perform public.ev_err(format('Please select the block of %s.', v_who), 'needBlock', v_who); end if;
    if nullif(trim(x->>'flat'), '') is null then perform public.ev_err(format('Please select the flat number of %s.', v_who), 'needFlat', v_who); end if;
    if not public.valid_flat(x->>'block', x->>'flat') then
      perform public.ev_err(format('Flat %s-%s of %s does not exist in the society. Please check the block and flat number.', upper(trim(x->>'block')), trim(x->>'flat'), v_who),
                            'badFlat', v_who, upper(trim(x->>'block')) || '-' || trim(x->>'flat'));
    end if;
    if v_age is null or v_age < 2 or v_age > 110 then perform public.ev_err(format('Please enter the age of %s (in years).', v_who), 'needAge', v_who); end if;
    if v_g is null or v_g not in ('M','F','O') then perform public.ev_err(format('Please select the gender of %s.', v_who), 'needGender', v_who); end if;
    if v_age < 18 and coalesce(x->>'parent_mobile', '') !~ '^\s*(\+?91[\s-]?)?[6-9]\d{9}\s*$' then
      perform public.ev_err(format('Please add a 10-digit mobile number of a parent of %s (below 18 years) to continue.', v_who), 'needParentMob', v_who);
    end if;
    if v_age >= 18 and coalesce(x->>'mobile', '') !~ '^\s*(\+?91[\s-]?)?[6-9]\d{9}\s*$' then
      perform public.ev_err(format('Please add the 10-digit mobile number of %s to continue.', v_who), 'needMob', v_who);
    end if;
    if coalesce(array_length(i.group_ids, 1), 0) > 0 and not exists (
         select 1 from public.ev_groups g where g.id = any(i.group_ids)
          and (g.gender = 'any' or (g.gender = 'male' and v_g = 'M') or (g.gender = 'female' and v_g = 'F'))
          and (g.age_min is null or v_age >= g.age_min) and (g.age_max is null or v_age <= g.age_max)) then
      v_list := (select string_agg(g.name, ' / ' order by g.sort) from public.ev_groups g where g.id = any(i.group_ids));
      perform public.ev_err(format('%s cannot enter this category – it is only for %s.', v_who, v_list), 'notGroup', v_who, v_list);
    end if;
    if i.team_mode <> 'group_self' then
      if i.age_min is not null and v_age < i.age_min then perform public.ev_err(format('%s is %s years old. This category is for %s years and above.', v_who, v_age, i.age_min), 'tooYoung', v_who, v_age::text, i.age_min::text); end if;
      if i.age_max is not null and v_age > i.age_max then perform public.ev_err(format('%s is %s years old. This category is only up to %s years.', v_who, v_age, i.age_max), 'tooOld', v_who, v_age::text, i.age_max::text); end if;
      if i.gender = 'male' and v_g <> 'M' then perform public.ev_err(format('%s cannot enter – this category is only for boys / men.', v_who), 'onlyMale', v_who); end if;
      if i.gender = 'female' and v_g <> 'F' then perform public.ev_err(format('%s cannot enter – this category is only for girls / women.', v_who), 'onlyFemale', v_who); end if;
    end if;
  end loop;

  -- the same person twice in this form
  if (select count(distinct public.ev_pkey(y->>'name', y->>'block', y->>'flat')) from jsonb_array_elements(p_people) y) < n then
    perform public.ev_err('The same person (same name and flat) is added twice in this form. Please remove one.', 'twice');
  end if;

  for x in select * from jsonb_array_elements(p_people) loop
    v_key := public.ev_pkey(x->>'name', x->>'block', x->>'flat');
    v_who := trim(x->>'name') || ' (' || upper(trim(x->>'block')) || '-' || trim(x->>'flat') || ')';
    -- one entry per person per category
    if not i.multi_entry and exists (select 1 from public.ev_people p join public.ev_regs rr on rr.id = p.reg_id
                  where rr.item_id = i.id and rr.status <> 'cancelled' and public.ev_pkey(p.name, p.block, p.flat) = v_key) then
      perform public.ev_err(format('%s is already registered in %s. One person can register only once in this category.', v_who, i.game || ' – ' || i.name),
                            'already', v_who, i.id::text);
    end if;
    -- categories that exclude each other (e.g. group dance / solo dance)
    select string_agg(o.game || ' – ' || o.name, ', '), min(o.id::text) into v_other from public.ev_items o
     where o.id in (select e from public.ev_person_items(i.season_id, v_key) e)
       and (o.id = any(coalesce(i.exclusive_ids, '{}')) or i.id = any(coalesce(o.exclusive_ids, '{}')));
    if v_other is not null then
      v_list := (select string_agg(o.game || ' – ' || o.name, ', ') from public.ev_items o
                  where o.id in (select e from public.ev_person_items(i.season_id, v_key) e)
                    and (o.id = any(coalesce(i.exclusive_ids, '{}')) or i.id = any(coalesce(o.exclusive_ids, '{}'))));
      perform public.ev_err(format('%s is already registered in %s, so cannot also take part in %s.', v_who, v_list, i.game || ' – ' || i.name),
                            'excl', v_who, v_list, i.game || ' – ' || i.name);
    end if;
    -- at most N different cultural events per person
    if i.kind = 'culture' and s.max_culture_items is not null and (
         select count(distinct z.e) from (select e from public.ev_person_items(i.season_id, v_key) e union select i.id) z
          join public.ev_items o on o.id = z.e where o.kind = 'culture') > s.max_culture_items then
      v_list := (select string_agg(o.game || ' – ' || o.name, ', ') from public.ev_items o
                  where o.kind = 'culture' and o.id in (select e from public.ev_person_items(i.season_id, v_key) e));
      perform public.ev_err(format('%s is already in %s different cultural events (%s). One person can take part in at most %s.', v_who, s.max_culture_items, v_list, s.max_culture_items),
                            'maxCulture', v_who, s.max_culture_items::text, v_list);
    end if;
  end loop;

  perform pg_advisory_xact_lock(hashtext(i.id::text));
  taken := public.ev_taken(i.id);
  st := case when taken + (case when i.team_mode = 'group_self' then 1 else n end) <= i.max_entries then 'confirmed' else 'waitlist' end;
  fee := case when i.fee_per = 'entry' then i.fee else i.fee * n end;

  if i.team_mode = 'group_self' then
    insert into public.ev_regs (item_id, entry_name, status, fee_due) values (i.id, nullif(trim(p_entry_name), ''), st, fee) returning * into r;
    for x in select * from jsonb_array_elements(p_people) loop
      insert into public.ev_people (reg_id, name, mobile, age, gender, block, flat, parent_mobile, captain_wish, sort)
      values (r.id, trim(x->>'name'), nullif(trim(x->>'mobile'), ''), (x->>'age')::int, x->>'gender', upper(trim(x->>'block')), nullif(trim(x->>'flat'), ''),
              nullif(trim(x->>'parent_mobile'), ''), false, cnt);
      cnt := cnt + 1;
    end loop;
  else
    for x in select * from jsonb_array_elements(p_people) loop
      st := case when public.ev_taken(i.id) + 1 <= i.max_entries then 'confirmed' else 'waitlist' end;
      insert into public.ev_regs (item_id, status, fee_due) values (i.id, st, case when i.fee_per = 'entry' then i.fee else i.fee end) returning * into r;
      insert into public.ev_people (reg_id, name, mobile, age, gender, block, flat, parent_mobile, captain_wish)
      values (r.id, trim(x->>'name'), nullif(trim(x->>'mobile'), ''), (x->>'age')::int, x->>'gender', upper(trim(x->>'block')), nullif(trim(x->>'flat'), ''),
              nullif(trim(x->>'parent_mobile'), ''), coalesce((x->>'captain')::boolean, false) and i.team_mode = 'team_draw');
      cnt := cnt + 1;
    end loop;
  end if;
  return json_build_object('ok', true, 'status', st, 'fee', fee, 'count', cnt);
end $$;
revoke all on function public.ev_register(uuid, text, jsonb) from public, anon;
grant execute on function public.ev_register(uuid, text, jsonb) to authenticated;

-- before submitting: what each person in the form is already registered in (only for the people typed in – nothing about anyone else)
create or replace function public.ev_precheck(p_item uuid, p_people jsonb) returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('k', z.k, 'items', z.items)), '[]'::json) from (
    select x.k, (select coalesce(json_agg(e), '[]'::json) from public.ev_person_items(i.season_id, x.k) e) items
      from public.ev_items i,
           lateral (select distinct public.ev_pkey(y->>'name', y->>'block', y->>'flat') k from jsonb_array_elements(coalesce(p_people, '[]'::jsonb)) y
                     where nullif(trim(y->>'name'), '') is not null and nullif(trim(y->>'flat'), '') is not null limit 20) x
     where i.id = p_item and auth.uid() is not null) z
$$;
revoke all on function public.ev_precheck(uuid, jsonb) from public, anon;
grant execute on function public.ev_precheck(uuid, jsonb) to authenticated;

-- "My entries" shows each person's block-flat
do $mig$
declare d text := pg_get_functiondef('public.ev_my()'::regprocedure);
begin
  if position($a$'flat', p.flat$a$ in d) = 0 then
    d := replace(d, $a$'block', p.block, 'captain'$a$, $a$'block', p.block, 'flat', p.flat, 'captain'$a$);
    if position($a$'flat', p.flat$a$ in d) = 0 then raise exception 'ev_my text not found'; end if;
    execute d;
  end if;
end $mig$;
