-- Events: the same resident cannot enter the same game / event twice.
--  * A person = first name (titles like Dr / Mr / Mrs / Shri / Smt ignored, case and spaces ignored) + block + flat.
--    So "Binjal Shah", "binjal  shah" and "Binjal Biren Shah" of E-903 are the same person; a different flat is a different person.
--  * ev_seasons.one_per_game (default on): a person can be in only one category of a game (e.g. Singing Solo OR Singing Group).
--    Error code 'sameGame'. Categories marked multi_entry are not limited.

alter table public.ev_seasons add column if not exists one_per_game boolean not null default true;

create or replace function public.ev_pkey(p_name text, p_block text, p_flat text) returns text
language sql immutable as $$
  select coalesce(split_part(regexp_replace(
           regexp_replace(trim(regexp_replace(lower(replace(coalesce(p_name, ''), '''', '')), '[!-@\[-`{-~[:space:]]+', ' ', 'g')),
                          '^((dr|mr|mrs|ms|miss|shri|shree|smt|kumari|kum|master|er|adv|prof|ca) )+', ''),
           '\s+', ' ', 'g'), ' ', 1), '')
         || '|' || upper(trim(coalesce(p_block, ''))) || '|' || trim(coalesce(p_flat, ''))
$$;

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
    perform public.ev_err('The same person (same first name in the same flat) is added twice in this form. Please remove one.', 'twice');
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
    -- one category per game (e.g. Singing: Solo or Group, not both) – switchable per event
    if s.one_per_game and not i.multi_entry then
      v_list := (select string_agg(o.game || ' – ' || o.name, ', ') from public.ev_items o
                  where o.id <> i.id and lower(o.game) = lower(i.game) and o.id in (select e from public.ev_person_items(i.season_id, v_key) e));
      if v_list is not null then
        perform public.ev_err(format('%s is already registered in %s. One person can take part only once in each game / event.', v_who, v_list),
                              'sameGame', v_who, v_list);
      end if;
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

-- catalog: expose one_per_game to the app
create or replace function public.ev_catalog() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('seasons', coalesce((select json_agg(json_build_object(
      'id', s.id, 'name', s.name, 'name_gu', s.name_gu, 'info', s.info, 'info_gu', s.info_gu, 'pay_upi', c.pay_upi, 'pay_name', c.pay_name, 'pay_note', c.pay_note,
      'open', s.reg_open and (s.reg_close_at is null or s.reg_close_at > now()), 'close_at', s.reg_close_at,
      'details_by', s.details_by, 'reg_rules', s.reg_rules, 'reg_rules_gu', s.reg_rules_gu, 'max_culture_items', s.max_culture_items, 'one_per_game', s.one_per_game,
      'groups', (select coalesce(json_agg(json_build_object('id', g.id, 'name', g.name, 'name_gu', g.name_gu, 'gender', g.gender, 'age_min', g.age_min, 'age_max', g.age_max) order by g.sort, g.name), '[]') from public.ev_groups g where g.season_id = s.id),
      'venues', (select coalesce(json_agg(json_build_object('id', v.id, 'name', v.name, 'sessions', v.sessions) order by v.sort), '[]') from public.ev_venues v where v.season_id = s.id),
      'items', (select coalesce(json_agg(json_build_object('id', i.id, 'kind', i.kind, 'game', i.game, 'name', i.name, 'icon', i.icon, 'game_gu', i.game_gu, 'name_gu', i.name_gu, 'rules_gu', i.rules_gu, 'group_ids', i.group_ids, 'team_mode', i.team_mode,
                  'team_size', i.team_size, 'group_min', i.group_min, 'group_max', i.group_max, 'gender', i.gender, 'age_min', i.age_min, 'age_max', i.age_max,
                  'fee', i.fee, 'fee_per', i.fee_per, 'max_entries', i.max_entries, 'taken', public.ev_taken(i.id), 'slot_min', i.slot_min, 'format', i.format,
                  'venue_id', i.venue_id, 'rules', i.rules, 'perf_fields', i.perf_fields,
                  'exclusive_ids', i.exclusive_ids, 'multi_entry', i.multi_entry, 'reg_rules', i.reg_rules, 'reg_rules_gu', i.reg_rules_gu, 'cash_fee', i.cash_fee) order by i.kind desc, i.sort, i.game, i.name), '[]')
                from public.ev_items i where i.season_id = s.id and i.active)) order by s.created_at)
      from public.ev_seasons s left join public.pay_config c on c.id = 1 where s.active), '[]'::json),
    'profile', (select row_to_json(p) from public.ev_profiles p where p.user_id = auth.uid()))
$$;
