-- Society events: sports day + cultural night (fully configurable by the committee).
-- Residents log in with email, register themselves / their family / a group, and later add performance details.
-- Committee: configure games & categories, venues & timings, see the capacity plan, close registrations,
-- make teams by draw (captain wish considered), generate fixtures & time slots, enter results, export reports.

create table public.ev_seasons (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  reg_open    boolean not null default true,
  reg_close_at timestamptz,
  info        text,                     -- shown to residents (venue, contact, fee payment)
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

create table public.ev_venues (
  id         uuid primary key default gen_random_uuid(),
  season_id  uuid not null references public.ev_seasons(id) on delete cascade,
  name       text not null,
  units      integer not null default 1 check (units between 1 and 50),   -- tables / boards / courts used in parallel
  sessions   jsonb not null default '[]',   -- [{ "date":"2027-01-23", "start":"07:00", "end":"12:00" }, ...]
  sort       integer not null default 0
);
create index on public.ev_venues (season_id);

create table public.ev_items (
  id          uuid primary key default gen_random_uuid(),
  season_id   uuid not null references public.ev_seasons(id) on delete cascade,
  kind        text not null check (kind in ('sport','culture')),
  game        text not null,                       -- Table tennis / Dance ...
  name        text not null,                       -- category: Men singles / Solo ...
  icon        text not null default '🏅',
  team_mode   text not null default 'solo' check (team_mode in ('solo','pair_draw','team_draw','group_self')),
  team_size   integer not null default 1,          -- players per team / pair (draw modes)
  group_min   integer not null default 2,          -- group_self: members allowed
  group_max   integer not null default 10,
  gender      text not null default 'any' check (gender in ('any','male','female')),
  age_min     integer,
  age_max     integer,
  fee         numeric(8,2) not null default 0,
  fee_per     text not null default 'person' check (fee_per in ('person','entry')),
  max_entries integer not null default 16,         -- persons (solo / draw) or groups (group_self)
  slot_min    integer not null default 15,         -- match / performance minutes
  gap_min     integer not null default 5,          -- change-over / stage set-up minutes
  format      text not null default 'knockout' check (format in ('knockout','groups','swiss','league','slots')),
  group_size  integer not null default 3,
  rounds      integer not null default 4,          -- swiss rounds
  venue_id    uuid references public.ev_venues(id) on delete set null,
  rules       text,
  perf_fields jsonb not null default '[]',         -- details asked later, e.g. ["Team name","Song / theme"]
  sort        integer not null default 0,
  active      boolean not null default true
);
create index on public.ev_items (season_id);
create index on public.ev_items (venue_id);

-- the resident's own contact (filled once, re-used)
create table public.ev_profiles (
  user_id   uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  name      text not null,
  mobile    text not null,
  block     text not null,
  flat      text not null,
  updated_at timestamptz not null default now()
);

create table public.ev_regs (
  id          uuid primary key default gen_random_uuid(),
  item_id     uuid not null references public.ev_items(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade default auth.uid(),
  entry_name  text,                                -- group / team name (culture groups)
  status      text not null default 'confirmed' check (status in ('confirmed','waitlist','cancelled')),
  perf        jsonb not null default '{}',         -- performance details (later)
  fee_due     numeric(8,2) not null default 0,
  paid        boolean not null default false,
  paid_ref    text,
  admin_note  text,
  created_at  timestamptz not null default now(),
  cancelled_at timestamptz
);
create index on public.ev_regs (item_id);
create index on public.ev_regs (user_id);

create table public.ev_people (
  id            uuid primary key default gen_random_uuid(),
  reg_id        uuid not null references public.ev_regs(id) on delete cascade,
  name          text not null,
  mobile        text,
  age           integer not null check (age between 2 and 110),
  gender        text not null check (gender in ('M','F','O')),
  block         text not null,
  flat          text,
  parent_mobile text,
  captain_wish  boolean not null default false,
  sort          integer not null default 0,
  constraint mobile_or_parent check (nullif(trim(mobile), '') is not null or nullif(trim(parent_mobile), '') is not null),
  constraint child_parent check (age >= 18 or nullif(trim(parent_mobile), '') is not null)
);
create index on public.ev_people (reg_id);

create table public.ev_teams (
  id        uuid primary key default gen_random_uuid(),
  item_id   uuid not null references public.ev_items(id) on delete cascade,
  name      text not null,
  captain_id uuid references public.ev_people(id) on delete set null,
  sort      integer not null default 0
);
create index on public.ev_teams (item_id);
create table public.ev_team_members (
  team_id   uuid not null references public.ev_teams(id) on delete cascade,
  person_id uuid not null references public.ev_people(id) on delete cascade,
  primary key (team_id, person_id)
);
create index on public.ev_team_members (person_id);

-- fixtures (sports) and stage slots (culture)
create table public.ev_fixtures (
  id         uuid primary key default gen_random_uuid(),
  item_id    uuid not null references public.ev_items(id) on delete cascade,
  round      integer not null default 1,
  seq        integer not null default 0,
  label      text,                                  -- "Group A", "Semi-final 1", "Slot 4"
  a_ref      text,                                  -- 'T:<team>' | 'P:<person>' | 'R:<reg>' | 'W:<fixture>' | 'G:<item>:<group>' | null (bye)
  b_ref      text,
  venue_id   uuid references public.ev_venues(id) on delete set null,
  lane       integer not null default 1,
  starts_at  timestamptz,
  ends_at    timestamptz,
  winner     text check (winner in ('A','B','D')),
  score      text,
  group_no   integer
);
create index on public.ev_fixtures (item_id);
create index on public.ev_fixtures (venue_id);

-- ---------------------------------------------------------------------
-- Resident actions
-- ---------------------------------------------------------------------
-- units already taken in an item: persons (solo / draw) or groups (group_self)
create or replace function public.ev_taken(p_item uuid) returns integer
language sql stable security definer set search_path = public as $$
  select case when i.team_mode = 'group_self'
              then (select count(*) from public.ev_regs r where r.item_id = i.id and r.status = 'confirmed')
              else (select count(*) from public.ev_people p join public.ev_regs r on r.id = p.reg_id where r.item_id = i.id and r.status = 'confirmed') end::int
    from public.ev_items i where i.id = p_item
$$;

create or replace function public.ev_catalog() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('seasons', coalesce((select json_agg(json_build_object(
      'id', s.id, 'name', s.name, 'info', s.info, 'open', s.reg_open and (s.reg_close_at is null or s.reg_close_at > now()), 'close_at', s.reg_close_at,
      'venues', (select coalesce(json_agg(json_build_object('id', v.id, 'name', v.name, 'sessions', v.sessions) order by v.sort), '[]') from public.ev_venues v where v.season_id = s.id),
      'items', (select coalesce(json_agg(json_build_object('id', i.id, 'kind', i.kind, 'game', i.game, 'name', i.name, 'icon', i.icon, 'team_mode', i.team_mode,
                  'team_size', i.team_size, 'group_min', i.group_min, 'group_max', i.group_max, 'gender', i.gender, 'age_min', i.age_min, 'age_max', i.age_max,
                  'fee', i.fee, 'fee_per', i.fee_per, 'max_entries', i.max_entries, 'taken', public.ev_taken(i.id), 'slot_min', i.slot_min, 'format', i.format,
                  'venue_id', i.venue_id, 'rules', i.rules, 'perf_fields', i.perf_fields) order by i.kind desc, i.sort, i.game, i.name), '[]')
                from public.ev_items i where i.season_id = s.id and i.active)) order by s.created_at)
      from public.ev_seasons s where s.active), '[]'::json),
    'profile', (select row_to_json(p) from public.ev_profiles p where p.user_id = auth.uid()))
$$;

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

create or replace function public.ev_my() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('id', r.id, 'item_id', r.item_id, 'entry_name', r.entry_name, 'status', r.status, 'perf', r.perf,
      'fee_due', r.fee_due, 'paid', r.paid, 'created_at', r.created_at,
      'people', (select json_agg(json_build_object('name', p.name, 'age', p.age, 'gender', p.gender, 'block', p.block, 'captain', p.captain_wish) order by p.sort) from public.ev_people p where p.reg_id = r.id),
      'team', (select t.name from public.ev_team_members m join public.ev_teams t on t.id = m.team_id join public.ev_people p on p.id = m.person_id where p.reg_id = r.id limit 1),
      'slots', (select json_agg(json_build_object('starts_at', f.starts_at, 'label', f.label) order by f.starts_at) from public.ev_fixtures f
                 where f.starts_at is not null and (f.a_ref = 'R:' || r.id or f.b_ref = 'R:' || r.id
                   or f.a_ref in (select 'P:' || p.id from public.ev_people p where p.reg_id = r.id) or f.b_ref in (select 'P:' || p.id from public.ev_people p where p.reg_id = r.id)
                   or f.a_ref in (select 'T:' || m.team_id from public.ev_team_members m join public.ev_people p on p.id = m.person_id where p.reg_id = r.id)
                   or f.b_ref in (select 'T:' || m.team_id from public.ev_team_members m join public.ev_people p on p.id = m.person_id where p.reg_id = r.id))))
    order by r.created_at desc), '[]'::json)
  from public.ev_regs r where r.user_id = auth.uid()
$$;

create or replace function public.ev_save_perf(p_reg uuid, p_perf jsonb, p_entry_name text) returns json
language plpgsql security definer set search_path = public as $$
declare r public.ev_regs;
begin
  select * into r from public.ev_regs where id = p_reg and user_id = auth.uid() and status <> 'cancelled';
  if r.id is null then raise exception 'Registration not found'; end if;
  update public.ev_regs set perf = coalesce(p_perf, '{}'::jsonb), entry_name = coalesce(nullif(trim(p_entry_name), ''), entry_name) where id = r.id;
  return json_build_object('ok', true);
end $$;

-- cancel: the first waitlisted entry moves up automatically
create or replace function public.ev_cancel(p_reg uuid) returns json
language plpgsql security definer set search_path = public as $$
declare r public.ev_regs; i public.ev_items; w record;
begin
  select * into r from public.ev_regs where id = p_reg and (user_id = auth.uid() or public.has_module('events')) and status <> 'cancelled';
  if r.id is null then raise exception 'Registration not found'; end if;
  select * into i from public.ev_items where id = r.item_id;
  if r.status = 'confirmed' and exists (select 1 from public.ev_fixtures f where f.item_id = i.id) and not public.has_module('events') then
    raise exception 'Fixtures are already made – please contact the committee to withdraw';
  end if;
  perform pg_advisory_xact_lock(hashtext(i.id::text));
  update public.ev_regs set status = 'cancelled', cancelled_at = now() where id = r.id;
  for w in select rr.id, (select count(*) from public.ev_people p where p.reg_id = rr.id) n from public.ev_regs rr
            where rr.item_id = i.id and rr.status = 'waitlist' order by rr.created_at loop
    exit when public.ev_taken(i.id) + case when i.team_mode = 'group_self' then 1 else w.n end > i.max_entries;
    update public.ev_regs set status = 'confirmed' where id = w.id;
  end loop;
  return json_build_object('ok', true);
end $$;


-- display name of a fixture side (follows winners through the draw)
create or replace function public.ev_ref_name(p_ref text, depth int default 0) returns text
language plpgsql stable security definer set search_path = public as $$
declare k text := split_part(p_ref, ':', 1); v text := substr(p_ref, length(split_part(p_ref, ':', 1)) + 2); f public.ev_fixtures; o public.ev_fixtures; nm text;
begin
  if p_ref is null then return null; end if;
  if depth > 12 then return '?'; end if;
  if k = 'T' then return (select name from public.ev_teams where id = v::uuid); end if;
  if k = 'P' then return (select p.name || ' (' || p.block || ')' from public.ev_people p where p.id = v::uuid); end if;
  if k = 'R' then return (select coalesce(r.entry_name, (select string_agg(p.name, ', ' order by p.sort) from public.ev_people p where p.reg_id = r.id)) || coalesce(' (' || (select string_agg(distinct p.block, '/') from public.ev_people p where p.reg_id = r.id) || ')', '')
                          from public.ev_regs r where r.id = v::uuid); end if;
  if k = 'W' then
    select * into f from public.ev_fixtures where id = v::uuid;
    if f.winner = 'A' then return public.ev_ref_name(f.a_ref, depth + 1); end if;
    if f.winner = 'B' then return public.ev_ref_name(f.b_ref, depth + 1); end if;
    return 'Winner of ' || coalesce(f.label, 'match');
  end if;
  if k = 'G' then   -- G:<item>:<group>
    select * into o from public.ev_fixtures where item_id = split_part(v, ':', 1)::uuid and round = 0 and group_no = split_part(v, ':', 2)::int and a_ref is not null limit 1;
    if o.id is not null then return public.ev_ref_name(o.a_ref, depth + 1); end if;
    return 'Winner of group ' || chr(64 + split_part(v, ':', 2)::int);
  end if;
  return p_ref;
end $$;

-- published schedule for residents (names only, no contact details)
create or replace function public.ev_schedule() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('id', f.id, 'season_id', i.season_id, 'item', i.game || ' – ' || i.name, 'icon', i.icon, 'kind', i.kind,
      'venue', v.name, 'lane', f.lane, 'starts_at', f.starts_at, 'ends_at', f.ends_at, 'label', f.label, 'round', f.round,
      'a', public.ev_ref_name(f.a_ref), 'b', public.ev_ref_name(f.b_ref), 'winner', f.winner, 'score', f.score) order by f.starts_at, v.sort, f.lane), '[]'::json)
  from public.ev_fixtures f join public.ev_items i on i.id = f.item_id left join public.ev_venues v on v.id = f.venue_id
  where f.starts_at is not null and f.round > 0
$$;
create or replace function public.ev_ref_names(p_refs text[]) returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_object_agg(r, public.ev_ref_name(r)), '{}'::json) from unnest(p_refs) r
$$;
revoke all on function public.ev_ref_names(text[]) from public, anon, authenticated;
grant execute on function public.ev_ref_names(text[]) to authenticated;
revoke all on function public.ev_ref_name(text, int) from public, anon;
grant execute on function public.ev_ref_name(text, int), public.ev_schedule() to authenticated;
revoke all on function public.ev_schedule() from public, anon;
grant execute on function public.ev_schedule() to authenticated;

-- ---------------------------------------------------------------------
-- Security
-- ---------------------------------------------------------------------
alter table public.ev_seasons      enable row level security;
alter table public.ev_venues       enable row level security;
alter table public.ev_items        enable row level security;
alter table public.ev_profiles     enable row level security;
alter table public.ev_regs         enable row level security;
alter table public.ev_people       enable row level security;
alter table public.ev_teams        enable row level security;
alter table public.ev_team_members enable row level security;
alter table public.ev_fixtures     enable row level security;
create policy mod_all on public.ev_seasons      for all using ((select public.has_module('events'))) with check ((select public.has_module('events')));
create policy mod_all on public.ev_venues       for all using ((select public.has_module('events'))) with check ((select public.has_module('events')));
create policy mod_all on public.ev_items        for all using ((select public.has_module('events'))) with check ((select public.has_module('events')));
create policy mod_all on public.ev_regs         for all using ((select public.has_module('events'))) with check ((select public.has_module('events')));
create policy mod_all on public.ev_people       for all using ((select public.has_module('events'))) with check ((select public.has_module('events')));
create policy mod_all on public.ev_teams        for all using ((select public.has_module('events'))) with check ((select public.has_module('events')));
create policy mod_all on public.ev_team_members for all using ((select public.has_module('events'))) with check ((select public.has_module('events')));
create policy mod_all on public.ev_fixtures     for all using ((select public.has_module('events'))) with check ((select public.has_module('events')));
create policy own on public.ev_profiles for all using (user_id = (select auth.uid()) or (select public.has_module('events'))) with check (user_id = (select auth.uid()));

revoke all on function public.ev_taken(uuid) from public, anon, authenticated;
revoke all on function public.ev_catalog(), public.ev_register(uuid, text, jsonb), public.ev_my(), public.ev_save_perf(uuid, jsonb, text), public.ev_cancel(uuid) from public, anon;
grant execute on function public.ev_catalog(), public.ev_register(uuid, text, jsonb), public.ev_my(), public.ev_save_perf(uuid, jsonb, text), public.ev_cancel(uuid) to authenticated;

update public.admins set modules = array_append(modules, 'events') where is_super and not ('events' = any(modules));

-- ---------------------------------------------------------------------
-- Starting plan: Sports Day 23–24 Jan 2027, Cultural Night 26 Jan 2027 (all editable)
-- ---------------------------------------------------------------------
do $seed$
declare sp uuid; cu uuid; v_box uuid; v_bad uuid; v_ground uuid; v_tt uuid; v_car uuid; v_chess uuid; v_stage uuid;
  days jsonb := '[{"date":"2027-01-23","start":"07:00","end":"12:00"},{"date":"2027-01-23","start":"17:00","end":"20:00"},
                  {"date":"2027-01-24","start":"07:00","end":"12:00"},{"date":"2027-01-24","start":"17:00","end":"20:00"}]';
begin
  insert into public.ev_seasons (name, info) values ('Sports Day 2027 (23–24 Jan)', 'Morning 7:00–12:00 and evening 5:00–8:00 pm, both days. Teams for team games are made by the committee by draw.') returning id into sp;
  insert into public.ev_seasons (name, info) values ('Republic Day Cultural Night (26 Jan, 7–10 pm)', 'Each performance gets its time slot after registrations close. Please add your song / dance / drama details later in "My registrations".') returning id into cu;

  insert into public.ev_venues (season_id, name, units, sessions, sort) values (sp, 'Box cricket pitch', 1, days, 1) returning id into v_box;
  insert into public.ev_venues (season_id, name, units, sessions, sort) values (sp, 'Badminton court', 1, days, 2) returning id into v_bad;
  insert into public.ev_venues (season_id, name, units, sessions, sort) values (sp, 'Open ground (kho-kho / langdi)', 1, days, 3) returning id into v_ground;
  insert into public.ev_venues (season_id, name, units, sessions, sort) values (sp, 'Table tennis table', 1, days, 4) returning id into v_tt;
  insert into public.ev_venues (season_id, name, units, sessions, sort) values (sp, 'Carrom boards', 2, days, 5) returning id into v_car;
  insert into public.ev_venues (season_id, name, units, sessions, sort) values (sp, 'Chess boards', 6, days, 6) returning id into v_chess;
  insert into public.ev_venues (season_id, name, units, sessions, sort) values (cu, 'Main stage (7:10–9:30 pm; 7:00 opening, 9:30–10:00 prizes)', 1, '[{"date":"2027-01-26","start":"19:10","end":"21:30"}]', 1) returning id into v_stage;

  insert into public.ev_items (season_id, kind, game, name, icon, team_mode, team_size, gender, age_min, age_max, fee, fee_per, max_entries, slot_min, gap_min, format, group_size, rounds, venue_id, sort, rules) values
  (sp,'sport','Box cricket','Open (teams of 8, by draw)','🏏','team_draw',8,'any',14,null,100,'person',96,45,5,'groups',3,1,v_box,10,
   'Society box-cricket rules: 8 players a side; 45-minute match = 6 overs per side (6 legal balls an over); each bowler max 1 over; underarm/side-arm as decided by umpire; no LBW; one-bounce catch is not out; ball over the net/roof = out (as fixed before the match); wide & no-ball = 1 run + re-ball; tie = one super-over. 12 teams in 4 groups of 3 → group winners play semi-finals and final.'),
  (sp,'sport','Badminton','Men singles','🏸','solo',1,'male',15,null,0,'person',16,15,5,'knockout',3,1,v_bad,20,'BAI / BWF rules, rally-point scoring. League rounds: one game to 21 points (2-point lead, cap 30). Semi-final & final: best of 3 games to 21. Feather or nylon shuttle as provided.'),
  (sp,'sport','Badminton','Women singles','🏸','solo',1,'female',15,null,0,'person',8,15,5,'knockout',3,1,v_bad,21,'BAI / BWF rules, rally-point scoring. One game to 21; final best of 3.'),
  (sp,'sport','Badminton','Kids (under 15) singles','🏸','solo',1,'any',8,14,0,'person',8,12,3,'knockout',3,1,v_bad,22,'One game to 15 points (rally point). Final: one game to 21.'),
  (sp,'sport','Badminton','Mixed doubles (pairs by draw)','🏸','pair_draw',2,'any',15,null,0,'person',16,15,5,'knockout',3,1,v_bad,23,'Pairs made by draw (one man + one woman where possible). BAI / BWF doubles rules; one game to 21, final best of 3.'),
  (sp,'sport','Kho-kho','Open (teams of 12, by draw)','🏃','team_draw',12,'any',12,null,0,'person',48,16,6,'knockout',3,1,v_ground,30,
   'KKFI rules shortened for the society: team of 12, 9 on the field; one innings = one 7-minute chase turn + one 7-minute defence turn, 2-minute break; most points wins; tie → one more 3-minute turn each.'),
  (sp,'sport','Kho-kho','Kids under 14 (teams of 12, by draw)','🏃','team_draw',12,'any',7,13,0,'person',48,14,6,'knockout',3,1,v_ground,31,'As open kho-kho, 6-minute turns.'),
  (sp,'sport','Langdi','Open (teams of 12, by draw)','🦵','team_draw',12,'any',10,null,0,'person',48,18,6,'knockout',3,1,v_ground,35,
   'Langdi Federation of India style, shortened: 12 a side (+3 reserves allowed); chasers hop on one leg; defenders enter 3 at a time; 2 turns of 7 minutes (each team chases once) instead of 4×9; most defenders tagged wins.'),
  (sp,'sport','Table tennis','Men singles','🏓','solo',1,'male',15,null,0,'person',16,15,3,'knockout',3,1,v_tt,40,'TTFI / ITTF rules: games to 11 (2-point lead), 2 serves each, change ends each game. Best of 3 games; semi-final & final best of 5.'),
  (sp,'sport','Table tennis','Women singles','🏓','solo',1,'female',15,null,0,'person',8,15,3,'knockout',3,1,v_tt,41,'TTFI / ITTF rules: games to 11; best of 3, final best of 5.'),
  (sp,'sport','Table tennis','Kids under 15','🏓','solo',1,'any',8,14,0,'person',8,12,3,'knockout',3,1,v_tt,42,'Games to 11; best of 3.'),
  (sp,'sport','Table tennis','Seniors 50+','🏓','solo',1,'any',50,null,0,'person',8,15,3,'knockout',3,1,v_tt,43,'Games to 11; best of 3.'),
  (sp,'sport','Carrom','Singles','⚪','solo',1,'any',10,null,0,'person',16,25,5,'knockout',3,1,v_car,50,'All India Carrom Federation / ICF rules: game of 25 points or 8 boards, whichever first; queen = 3 points (only up to 22 points); due & penalty as per ICF.'),
  (sp,'sport','Carrom','Doubles (pairs by draw)','⚪','pair_draw',2,'any',10,null,0,'person',16,25,5,'knockout',3,1,v_car,51,'ICF doubles rules: 25 points or 8 boards; partners sit opposite.'),
  (sp,'sport','Chess','Open','♟️','solo',1,'any',12,null,0,'person',24,30,5,'swiss',3,5,v_chess,60,'AICF / FIDE rapid rules: 10 minutes + 5 seconds per move; touch-move; Swiss system 5 rounds (win 1, draw ½); ties broken by Buchholz.'),
  (sp,'sport','Chess','Kids under 14','♟️','solo',1,'any',6,13,0,'person',16,30,5,'swiss',3,4,v_chess,61,'AICF / FIDE rapid: 10 min + 5 sec; Swiss 4 rounds.');

  insert into public.ev_items (season_id, kind, game, name, icon, team_mode, group_min, group_max, max_entries, slot_min, gap_min, format, venue_id, sort, perf_fields, rules) values
  (cu,'culture','Drama','Group','🎭','group_self',3,15,3,10,3,'slots',v_stage,10,'["Drama name","Theme / message","Props or sound needed"]','Maximum 10 minutes including entry and exit. Bring your music on a pen drive / phone 1 day before.'),
  (cu,'culture','Dance','Group','💃','group_self',2,15,5,3,3,'slots',v_stage,20,'["Group name","Song","Music file (pen drive / phone)"]','Maximum 3 minutes. Song must be family-friendly.'),
  (cu,'culture','Dance','Solo','💃','group_self',1,1,2,3,3,'slots',v_stage,21,'["Song","Music file (pen drive / phone)"]','Maximum 3 minutes.'),
  (cu,'culture','Singing','Solo','🎤','group_self',1,1,3,3,3,'slots',v_stage,30,'["Song name","Karaoke track / live music"]','Maximum 3 minutes.'),
  (cu,'culture','Singing','Group','🎤','group_self',2,10,1,3,3,'slots',v_stage,31,'["Group name","Song name","Karaoke track / live music"]','Maximum 3 minutes.'),
  (cu,'culture','Music (instrument)','Solo','🎹','group_self',1,1,2,3,3,'slots',v_stage,40,'["Instrument","Piece / song"]','Maximum 3 minutes. Tell us about power / mic needs.'),
  (cu,'culture','Music (instrument)','Group','🥁','group_self',2,8,1,3,3,'slots',v_stage,41,'["Band name","Instruments","Piece / song"]','Maximum 3 minutes.'),
  (cu,'culture','Mimicry','Solo','🗣️','group_self',1,1,1,3,3,'slots',v_stage,50,'["Characters / topic"]','Maximum 3 minutes. No hurtful content.'),
  (cu,'culture','Mimicry','Group','🗣️','group_self',2,5,1,3,3,'slots',v_stage,51,'["Group name","Characters / topic"]','Maximum 3 minutes.');
end $seed$;

-- fees decided by the committee: ₹10 per person for every game and performance (box cricket ₹100)
update public.ev_items set fee = 10, fee_per = 'person' where game <> 'Box cricket';
-- minimum age 8 for box cricket and all kids' games (committee, 12 Dec 2026)
update public.ev_items set age_min = 8 where game = 'Box cricket' or (game in ('Chess','Kho-kho') and name like 'Kids%');
