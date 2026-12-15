-- One entry per person in each category (also for own-group categories such as group dance).
-- ev_items.multi_entry = true lets the committee allow one person in several entries of the same category.
alter table public.ev_items add column if not exists multi_entry boolean not null default false;

create or replace function public.ev_register(p_item uuid, p_entry_name text, p_people jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare
  i public.ev_items; s public.ev_seasons; r public.ev_regs; x jsonb; n int; taken int; st text; v_age int; v_g text; cnt int := 0; fee numeric;
begin
  if auth.uid() is null then raise exception 'Please log in'; end if;
  select * into i from public.ev_items where id = p_item and active;
  if i.id is null then raise exception 'This event is not available'; end if;
  select * into s from public.ev_seasons where id = i.season_id;
  if not s.reg_open or (s.reg_close_at is not null and s.reg_close_at < now()) then raise exception 'Registration is closed'; end if;
  n := jsonb_array_length(coalesce(p_people, '[]'::jsonb));
  if n = 0 then raise exception 'Add at least one person'; end if;
  if i.team_mode = 'group_self' then
    if n < i.group_min or n > i.group_max then raise exception 'A group needs % to % members', i.group_min, i.group_max; end if;
    if nullif(trim(p_entry_name), '') is null and n > 1 then p_entry_name := null; end if;
  elsif n > 6 then raise exception 'Register at most 6 family members at a time';
  end if;
  -- check every person
  for x in select * from jsonb_array_elements(p_people) loop
    v_age := (x->>'age')::int; v_g := x->>'gender';
    if nullif(trim(x->>'name'), '') is null or nullif(trim(x->>'block'), '') is null then raise exception 'Name and block are needed for every person'; end if;
    if v_age is null or v_age < 2 or v_age > 110 then raise exception 'Age is needed for %', x->>'name'; end if;
    if v_g not in ('M','F','O') then raise exception 'Gender is needed for %', x->>'name'; end if;
    if v_age < 18 and nullif(trim(x->>'parent_mobile'), '') is null then raise exception 'Parent mobile is needed for % (under 18)', x->>'name'; end if;
    if v_age >= 18 and nullif(trim(x->>'mobile'), '') is null then raise exception 'Mobile is needed for %', x->>'name'; end if;
    -- age & gender groups chosen by the committee for this category (any one must fit)
    if coalesce(array_length(i.group_ids, 1), 0) > 0 and not exists (
         select 1 from public.ev_groups g where g.id = any(i.group_ids)
          and (g.gender = 'any' or (g.gender = 'male' and v_g = 'M') or (g.gender = 'female' and v_g = 'F'))
          and (g.age_min is null or v_age >= g.age_min) and (g.age_max is null or v_age <= g.age_max)) then
      raise exception '% does not fit the age / gender group of this category (%)', x->>'name',
        (select string_agg(g.name, ' / ' order by g.sort) from public.ev_groups g where g.id = any(i.group_ids));
    end if;
    if i.team_mode <> 'group_self' then
      if i.age_min is not null and v_age < i.age_min then raise exception '% is below the age limit (% years and above)', x->>'name', i.age_min; end if;
      if i.age_max is not null and v_age > i.age_max then raise exception '% is above the age limit (up to % years)', x->>'name', i.age_max; end if;
      if i.gender = 'male' and v_g <> 'M' then raise exception '% – this category is for boys / men', x->>'name'; end if;
      if i.gender = 'female' and v_g <> 'F' then raise exception '% – this category is for girls / women', x->>'name'; end if;
    end if;
    -- one entry per person in a category (unless the committee allows more, e.g. several groups)
    if not i.multi_entry and exists (select 1 from public.ev_people p join public.ev_regs rr on rr.id = p.reg_id
                  where rr.item_id = i.id and rr.status <> 'cancelled' and lower(trim(p.name)) = lower(trim(x->>'name'))
                    and coalesce(nullif(trim(p.mobile), ''), p.parent_mobile) = coalesce(nullif(trim(x->>'mobile'), ''), x->>'parent_mobile')) then
      raise exception '% is already registered in this event', x->>'name';
    end if;
  end loop;

  -- event-wide limits per person (same person = same name + mobile / parent mobile)
  if (select count(*) from (select distinct lower(trim(y->>'name')), coalesce(nullif(trim(y->>'mobile'), ''), y->>'parent_mobile') from jsonb_array_elements(p_people) y) d) < n then
    raise exception 'The same person is added twice';
  end if;
  for x in select * from jsonb_array_elements(p_people) loop
    if exists (select 1 from public.ev_person_items(i.season_id, x->>'name', coalesce(nullif(trim(x->>'mobile'), ''), x->>'parent_mobile')) e
                where e = any(coalesce(i.exclusive_ids, '{}'))
                   or i.id = any(coalesce((select o.exclusive_ids from public.ev_items o where o.id = e), '{}'))) then
      raise exception '% is already in %, so cannot also enter %', x->>'name',
        (select string_agg(o.game || ' – ' || o.name, ', ') from public.ev_items o
          where o.id in (select e from public.ev_person_items(i.season_id, x->>'name', coalesce(nullif(trim(x->>'mobile'), ''), x->>'parent_mobile')) e)
            and (o.id = any(coalesce(i.exclusive_ids, '{}')) or i.id = any(coalesce(o.exclusive_ids, '{}')))), i.game || ' – ' || i.name;
    end if;
    if i.kind = 'culture' and s.max_culture_items is not null and (
         select count(distinct e) from (select e from public.ev_person_items(i.season_id, x->>'name', coalesce(nullif(trim(x->>'mobile'), ''), x->>'parent_mobile')) e
                                         union select i.id) z
          where (select o.kind from public.ev_items o where o.id = z.e) = 'culture') > s.max_culture_items then
      raise exception '% can take part in at most % different cultural events', x->>'name', s.max_culture_items;
    end if;
  end loop;

  perform pg_advisory_xact_lock(hashtext(i.id::text));     -- one registration at a time per event (fair waitlist)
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
    -- each person is one entry (solo / to be drawn into teams)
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
