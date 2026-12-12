-- Age & gender groups (configurable per event) + Gujarati names / rules for residents
-- Committee defines groups such as "Boys 8–14", "Women 15+", "Seniors 50+" for each event and ticks
-- which groups may enter a category (or splits a game into one category per group).
alter table public.ev_seasons add column if not exists name_gu text;
alter table public.ev_seasons add column if not exists info_gu text;
alter table public.ev_items add column if not exists game_gu text;
alter table public.ev_items add column if not exists name_gu text;
alter table public.ev_items add column if not exists rules_gu text;
alter table public.ev_items add column if not exists group_ids uuid[] not null default '{}';

create table if not exists public.ev_groups (
  id        uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.ev_seasons(id) on delete cascade,
  name      text not null,
  name_gu   text,
  gender    text not null default 'any' check (gender in ('any','male','female')),
  age_min   int check (age_min is null or age_min between 0 and 120),
  age_max   int check (age_max is null or age_max between 0 and 120),
  sort      int not null default 0,
  check (age_min is null or age_max is null or age_min <= age_max)
);
create index if not exists ev_groups_season on public.ev_groups (season_id);
alter table public.ev_groups enable row level security;
create policy mod_all on public.ev_groups for all using ((select public.has_module('events'))) with check ((select public.has_module('events')));
create policy read_all on public.ev_groups for select to authenticated using (true);
grant select, insert, update, delete on public.ev_groups to authenticated;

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
      if exists (select 1 from public.ev_people p join public.ev_regs rr on rr.id = p.reg_id
                  where rr.item_id = i.id and rr.status <> 'cancelled' and lower(trim(p.name)) = lower(trim(x->>'name'))
                    and coalesce(nullif(trim(p.mobile), ''), p.parent_mobile) = coalesce(nullif(trim(x->>'mobile'), ''), x->>'parent_mobile')) then
        raise exception '% is already registered in this event', x->>'name';
      end if;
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

create or replace function public.ev_catalog() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('seasons', coalesce((select json_agg(json_build_object(
      'id', s.id, 'name', s.name, 'name_gu', s.name_gu, 'info', s.info, 'info_gu', s.info_gu, 'pay_upi', c.pay_upi, 'pay_name', c.pay_name, 'pay_note', c.pay_note,
      'open', s.reg_open and (s.reg_close_at is null or s.reg_close_at > now()), 'close_at', s.reg_close_at,
      'groups', (select coalesce(json_agg(json_build_object('id', g.id, 'name', g.name, 'name_gu', g.name_gu, 'gender', g.gender, 'age_min', g.age_min, 'age_max', g.age_max) order by g.sort, g.name), '[]') from public.ev_groups g where g.season_id = s.id),
      'venues', (select coalesce(json_agg(json_build_object('id', v.id, 'name', v.name, 'sessions', v.sessions) order by v.sort), '[]') from public.ev_venues v where v.season_id = s.id),
      'items', (select coalesce(json_agg(json_build_object('id', i.id, 'kind', i.kind, 'game', i.game, 'name', i.name, 'icon', i.icon, 'game_gu', i.game_gu, 'name_gu', i.name_gu, 'rules_gu', i.rules_gu, 'group_ids', i.group_ids, 'team_mode', i.team_mode,
                  'team_size', i.team_size, 'group_min', i.group_min, 'group_max', i.group_max, 'gender', i.gender, 'age_min', i.age_min, 'age_max', i.age_max,
                  'fee', i.fee, 'fee_per', i.fee_per, 'max_entries', i.max_entries, 'taken', public.ev_taken(i.id), 'slot_min', i.slot_min, 'format', i.format,
                  'venue_id', i.venue_id, 'rules', i.rules, 'perf_fields', i.perf_fields) order by i.kind desc, i.sort, i.game, i.name), '[]')
                from public.ev_items i where i.season_id = s.id and i.active)) order by s.created_at)
      from public.ev_seasons s left join public.pay_config c on c.id = 1 where s.active), '[]'::json),
    'profile', (select row_to_json(p) from public.ev_profiles p where p.user_id = auth.uid()))
$$;

-- starter groups (the committee can change them; they are not yet tied to any category)
insert into public.ev_groups (season_id, name, name_gu, gender, age_min, age_max, sort)
select s.id, g.name, g.name_gu, g.gender, g.age_min, g.age_max, g.sort from public.ev_seasons s
cross join (values ('Kids 8–14', 'બાળકો 8–14', 'any', 8, 14, 1), ('Boys 8–14', 'છોકરા 8–14', 'male', 8, 14, 2), ('Girls 8–14', 'છોકરી 8–14', 'female', 8, 14, 3),
                   ('Men 15+', 'પુરુષ 15+', 'male', 15, null, 4), ('Women 15+', 'મહિલા 15+', 'female', 15, null, 5), ('Open 15+', 'ઓપન 15+', 'any', 15, null, 6), ('Seniors 50+', 'વરિષ્ઠ 50+', 'any', 50, null, 7))
  as g(name, name_gu, gender, age_min, age_max, sort)
where s.name ilike '%sport%' and not exists (select 1 from public.ev_groups x where x.season_id = s.id);
insert into public.ev_groups (season_id, name, name_gu, gender, age_min, age_max, sort)
select s.id, g.name, g.name_gu, g.gender, g.age_min, g.age_max, g.sort from public.ev_seasons s
cross join (values ('Kids up to 12', 'બાળકો 12 સુધી', 'any', null, 12, 1), ('Teens 13–17', 'કિશોર 13–17', 'any', 13, 17, 2), ('Adults 18+', 'મોટા 18+', 'any', 18, null, 3))
  as g(name, name_gu, gender, age_min, age_max, sort)
where s.name ilike '%cultur%' and not exists (select 1 from public.ev_groups x where x.season_id = s.id);

-- Gujarati text for residents
update public.ev_seasons set name_gu = 'સ્પોર્ટ્સ ડે 2027 (23–24 જાન્યુઆરી)', info_gu = 'બંને દિવસ સવારે 7:00–12:00 અને સાંજે 5:00–8:00. ટીમવાળી રમતોની ટીમ કમિટી ડ્રો દ્વારા બનાવશે.' where name ilike 'Sports Day 2027%';
update public.ev_seasons set name_gu = 'પ્રજાસત્તાક દિન સાંસ્કૃતિક સંધ્યા (26 જાન્યુઆરી, સાંજે 7–10)', info_gu = 'રજીસ્ટ્રેશન બંધ થયા પછી દરેક પ્રસ્તુતિને સમય મળશે. તમારા ગીત / નૃત્ય / નાટકની વિગત પછીથી "મારા નામ" માં ઉમેરો.' where name ilike 'Republic Day Cultural%';
update public.ev_items set game_gu = 'બોક્સ ક્રિકેટ', rules_gu = 'સોસાયટી બોક્સ ક્રિકેટ નિયમો: દરેક ટીમમાં 8 ખેલાડી; 45 મિનિટની મેચ = દરેક ટીમને 6 ઓવર (ઓવરમાં 6 માન્ય બોલ); દરેક બોલર વધુમાં વધુ 1 ઓવર; અન્ડરઆર્મ / સાઇડ-આર્મ અમ્પાયર નક્કી કરશે; LBW નથી; એક ટપ્પા પછીનો કૅચ આઉટ નથી; નેટ / છત ઉપરથી બોલ = આઉટ (મેચ પહેલાં નક્કી મુજબ); વાઇડ અને નો-બોલ = 1 રન + ફરી બોલ; ટાઇ થાય તો એક સુપર ઓવર. 12 ટીમ, 3-3 ના 4 ગ્રુપ → ગ્રુપ વિજેતાઓ સેમિફાઇનલ અને ફાઇનલ રમશે.' where game = 'Box cricket';
update public.ev_items set game_gu = 'બેડમિન્ટન', rules_gu = 'BAI / BWF નિયમો, રેલી-પોઇન્ટ સ્કોરિંગ. લીગ રાઉન્ડ: 21 પોઇન્ટની એક ગેમ (2 પોઇન્ટની લીડ, વધુમાં વધુ 30). સેમિફાઇનલ અને ફાઇનલ: 21 પોઇન્ટની 3 માંથી 2 ગેમ. આયોજકો આપે તે શટલ.' where game = 'Badminton';
update public.ev_items set game_gu = 'ખો-ખો', rules_gu = 'ખો-ખો ફેડરેશન ઑફ ઇન્ડિયાના નિયમો (12 ની ટીમ, મેદાનમાં 9). સોસાયટી માટે ટૂંકું: દરેક ટીમ એક વાર પકડે અને એક વાર બચાવે, 6–7 મિનિટના વારા; વધુ પોઇન્ટવાળી ટીમ જીતે.' where game = 'Kho-kho';
update public.ev_items set game_gu = 'લંગડી', rules_gu = 'લંગડી ફેડરેશન ઑફ ઇન્ડિયા મુજબ, ટૂંકું: 12 ની ટીમ (+3 વધારાના); પકડનાર એક પગે કૂદે; બચાવનાર 3-3 માં આવે; 7 મિનિટના 2 વારા (દરેક ટીમ એક વાર પકડે); વધુ ખેલાડી આઉટ કરનાર ટીમ જીતે.' where game = 'Langdi';
update public.ev_items set game_gu = 'ટેબલ ટેનિસ', rules_gu = 'ટેબલ ટેનિસ ફેડરેશન ઑફ ઇન્ડિયા (ITTF) નિયમો: 11 પોઇન્ટની ગેમ, 2 પોઇન્ટની લીડ; 3 માંથી 2 ગેમ (સેમિફાઇનલ-ફાઇનલ 5 માંથી 3).' where game = 'Table tennis';
update public.ev_items set game_gu = 'કેરમ', rules_gu = 'ઑલ ઇન્ડિયા કેરમ ફેડરેશન / ICF નિયમો: 25 પોઇન્ટ અથવા 8 બોર્ડ, જે પહેલાં થાય; ક્વીન = 3 પોઇન્ટ (22 પોઇન્ટ સુધી જ); ડ્યૂ અને પેનલ્ટી ICF મુજબ.' where game = 'Carrom';
update public.ev_items set game_gu = 'ચેસ', rules_gu = 'AICF / FIDE રેપિડ નિયમો: 10 મિનિટ + દરેક ચાલના 5 સેકન્ડ; ટચ-મૂવ; સ્વિસ પદ્ધતિ (જીત 1, ડ્રો ½); ટાઇ થાય તો બુખોલ્ઝ.' where game = 'Chess';
update public.ev_items set game_gu = 'નાટક', rules_gu = 'પ્રવેશ અને બહાર નીકળવા સહિત વધુમાં વધુ 10 મિનિટ. તમારું મ્યુઝિક પેન ડ્રાઇવ / ફોનમાં એક દિવસ પહેલાં આપો.' where game = 'Drama';
update public.ev_items set game_gu = 'નૃત્ય', rules_gu = 'વધુમાં વધુ 3 મિનિટ.' where game = 'Dance';
update public.ev_items set game_gu = 'ગાયન', rules_gu = 'વધુમાં વધુ 3 મિનિટ.' where game = 'Singing';
update public.ev_items set game_gu = 'સંગીત (વાદ્ય)', rules_gu = 'વધુમાં વધુ 3 મિનિટ.' where game = 'Music (instrument)';
update public.ev_items set game_gu = 'મિમિક્રી', rules_gu = 'વધુમાં વધુ 3 મિનિટ.' where game = 'Mimicry';
update public.ev_items set name_gu = 'ઓપન (8 ની ટીમ, ડ્રો દ્વારા)' where name = 'Open (teams of 8, by draw)';
update public.ev_items set name_gu = 'ગ્રુપ' where name = 'Group';
update public.ev_items set name_gu = 'સોલો' where name = 'Solo';
update public.ev_items set name_gu = 'પુરુષ સિંગલ્સ' where name = 'Men singles';
update public.ev_items set name_gu = 'મહિલા સિંગલ્સ' where name = 'Women singles';
update public.ev_items set name_gu = 'બાળકો (15 વર્ષથી નીચે) સિંગલ્સ' where name = 'Kids (under 15) singles';
update public.ev_items set name_gu = 'મિક્સ ડબલ્સ (જોડી ડ્રો દ્વારા)' where name = 'Mixed doubles (pairs by draw)';
update public.ev_items set name_gu = 'ઓપન (12 ની ટીમ, ડ્રો દ્વારા)' where name = 'Open (teams of 12, by draw)';
update public.ev_items set name_gu = 'બાળકો 14 વર્ષથી નીચે (12 ની ટીમ, ડ્રો દ્વારા)' where name = 'Kids under 14 (teams of 12, by draw)';
update public.ev_items set name_gu = 'બાળકો 15 વર્ષથી નીચે' where name = 'Kids under 15';
update public.ev_items set name_gu = 'વરિષ્ઠ 50+' where name = 'Seniors 50+';
update public.ev_items set name_gu = 'સિંગલ્સ' where name = 'Singles';
update public.ev_items set name_gu = 'ડબલ્સ (જોડી ડ્રો દ્વારા)' where name = 'Doubles (pairs by draw)';
update public.ev_items set name_gu = 'ઓપન' where name = 'Open';
update public.ev_items set name_gu = 'બાળકો 14 વર્ષથી નીચે' where name = 'Kids under 14';
