-- Chairman, 24-Dec-2026
--  1. Module switches: the super admin can turn a module on or off for residents (Gate, Budget, EV, Hall, NOC, Daily help).
--     Off = residents do not see the tile or the screens; the committee keeps its admin screens; the guard app is unchanged.
--  2. Daily help & services (maids, cooks, electricians, plumbers …), built on the Gate module's staff list:
--     directory with a rate card per service; guards / members add, the committee approves; members link a person to
--     their flat with the services taken and, if paying above the rate, the amount and reason (committee only);
--     ratings (shown after 5); monthly attendance from gate entries; committee blacklist with a warning at the gate.
--     Pilot: E-903 only.

-- ---------- 1. module switches ----------
create table if not exists public.app_modules (
  key text primary key check (key in ('gate','accounts','evc','venue','noc','staff')),
  enabled boolean not null default true,
  updated_at timestamptz not null default now(), updated_by uuid, updated_by_name text
);
alter table public.app_modules enable row level security;
insert into public.app_modules (key) values ('gate'),('accounts'),('evc'),('venue'),('noc'),('staff') on conflict (key) do nothing;

create or replace function public.mod_on(p_key text) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select enabled from public.app_modules where key = p_key), true)
$$;
grant execute on function public.mod_on(text) to authenticated;

create or replace function public.app_modules_list() returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from public.admins where user_id = auth.uid()) then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return (select coalesce(json_agg(json_build_object('key', key, 'enabled', enabled, 'updated_at', updated_at, 'updated_by_name', updated_by_name) order by key), '[]') from public.app_modules);
end $$;
create or replace function public.app_module_set(p_key text, p_on boolean) returns json language plpgsql security definer set search_path = public as $$
begin
  if not coalesce((select is_super from public.admins where user_id = auth.uid()), false) then raise exception 'Only the super admin can turn modules on or off.' using hint = 'denied'; end if;
  if not exists (select 1 from public.app_modules where key = p_key) then raise exception 'Unknown module.' using hint = 'denied'; end if;
  update public.app_modules set enabled = p_on, updated_at = now(), updated_by = auth.uid(), updated_by_name = public.evc_my_name() where key = p_key;
  return public.app_modules_list();
end $$;
revoke all on function public.app_modules_list() from public, anon; grant execute on function public.app_modules_list() to authenticated;
revoke all on function public.app_module_set(text, boolean) from public, anon; grant execute on function public.app_module_set(text, boolean) to authenticated;

-- the residents' side of each module now also checks its switch
create or replace function public.vb_pilot() returns boolean language sql stable security definer set search_path = public as $$
  select public.mod_on('venue') and public.unit_pilot_ok((select pilot_flats from public.vb_config where id = 1))
$$;
create or replace function public.evc_pilot() returns boolean language sql stable security definer set search_path = public as $$
  select public.mod_on('evc') and public.unit_pilot_ok((select pilot_flats from public.evc_config where id = 1))
$$;
create or replace function public.noc_pilot() returns boolean language sql stable security definer set search_path = public as $$
  select public.mod_on('noc') and public.unit_pilot_ok((select pilot_flats from public.noc_config where id = 1))
$$;
create or replace function public.acc_can_see() returns boolean language sql stable security definer set search_path = public as $$
  select public.can_view('accounts') or (public.mod_on('accounts') and exists (select 1 from public.acc_my_units() k, public.acc_config c where c.id = 1 and k = any(c.pilot_flats)))
$$;
create or replace function public.gate_res_home() returns json
language plpgsql stable security definer set search_path = public as $$
declare l text[] := (select pilot_flats from public.gate_config where id = 1);
begin
  if not public.mod_on('gate') or not (public.unit_pilot_ok(l)
          or exists (select 1 from public.gate_members m where m.user_id = auth.uid() and m.status = 'approved' and public.acc_unit_key(m.block, m.flat) = any(l)
                       and exists (select 1 from public.acc_unit_users u where public.acc_unit_key(u.block, u.flat) = public.acc_unit_key(m.block, m.flat)))) then
    return json_build_object('pilot_ok', false);
  end if;
  return (public.gate_res_home_core()::jsonb || jsonb_build_object('pilot_ok', true))::json;
end $$;

-- ---------- 2. daily help & services ----------
create table if not exists public.staff_config (
  id int primary key default 1 check (id = 1),
  pilot_flats text[] not null default array['E-903'],
  min_ratings int not null default 5 check (min_ratings between 1 and 50),
  trades jsonb not null default '[
    {"k":"maid","name":"Maid","gu":"ઘરકામ","services":[["utensils","Utensils","month"],["sweep","Sweeping & mopping","month"],["clothes","Washing clothes","month"],["dusting","Dusting","month"]]},
    {"k":"cook","name":"Cook","gu":"રસોઈયા","services":[["meal1","One meal a day","month"],["meal2","Two meals a day","month"],["party","Party / function","job"]]},
    {"k":"nanny","name":"Nanny / caretaker","gu":"આયા / સંભાળ","services":[["day","Day care","month"],["elder","Elder care","month"]]},
    {"k":"driver","name":"Driver","gu":"ડ્રાઇવર","services":[["full","Full time","month"],["trip","Per trip","job"]]},
    {"k":"electrician","name":"Electrician","gu":"ઇલેક્ટ્રિશિયન","services":[["visit","Visit charge","visit"],["fan","Fan / light fitting","job"],["wiring","Wiring per point","job"]]},
    {"k":"plumber","name":"Plumber","gu":"પ્લમ્બર","services":[["visit","Visit charge","visit"],["tap","Tap / valve change","job"],["block","Drain blockage","job"]]},
    {"k":"carpenter","name":"Carpenter","gu":"સુથાર","services":[["visit","Visit charge","visit"],["hour","Per hour","hour"]]},
    {"k":"car_wash","name":"Car / bike wash","gu":"ગાડી ધોવા","services":[["car","Car – daily","month"],["bike","Bike – daily","month"]]},
    {"k":"other","name":"Other","gu":"અન્ય","services":[["visit","Visit charge","visit"]]}]'::jsonb,
  updated_at timestamptz not null default now(), updated_by uuid
);
alter table public.staff_config enable row level security;
insert into public.staff_config (id) values (1) on conflict (id) do nothing;

alter table public.gate_staff add column if not exists trades text[] not null default '{}';
alter table public.gate_staff add column if not exists status text not null default 'approved';
alter table public.gate_staff drop constraint if exists gate_staff_status_chk;
alter table public.gate_staff add constraint gate_staff_status_chk check (status in ('pending','approved','rejected'));
alter table public.gate_staff add column if not exists decided_by_name text;
alter table public.gate_staff add column if not exists decided_at timestamptz;
alter table public.gate_staff add column if not exists decision_note text;
alter table public.gate_staff add column if not exists blacklisted boolean not null default false;
alter table public.gate_staff add column if not exists bl_reason text;
alter table public.gate_staff add column if not exists bl_at timestamptz;
alter table public.gate_staff add column if not exists bl_by_name text;
alter table public.gate_staff add column if not exists note text;
alter table public.gate_staff add column if not exists added_by_name text;

-- a person added by a guard or a member waits for committee approval before showing in the directory
create or replace function public.staff_new_trg() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.has_module('staff') then new.status := 'pending'; end if;
  if new.added_by_name is null then new.added_by_name := public.evc_my_name(); end if;
  if coalesce(array_length(new.trades, 1), 0) = 0 then
    new.trades := array[coalesce((select x->>'k' from public.staff_config c, jsonb_array_elements(c.trades) x where c.id = 1 and lower(x->>'name') = lower(coalesce(new.kind, ''))), 'other')];
  end if;
  return new;
end $$;
revoke all on function public.staff_new_trg() from public, anon, authenticated;
drop trigger if exists staff_new on public.gate_staff;
create trigger staff_new before insert on public.gate_staff for each row execute function public.staff_new_trg();
-- people already on the gate list get a trade from their kind
update public.gate_staff s set trades = array[coalesce((select x->>'k' from public.staff_config c, jsonb_array_elements(c.trades) x where c.id = 1 and lower(x->>'name') = lower(s.kind)), 'other')]
 where coalesce(array_length(s.trades, 1), 0) = 0;

create table if not exists public.staff_rates (
  staff_id uuid not null references public.gate_staff(id) on delete cascade,
  key text not null check (key ~ '^[a-z0-9_]{1,24}$'),
  label text not null check (length(trim(label)) between 2 and 60),
  rate numeric(10,2) not null check (rate >= 0),
  unit text not null check (unit in ('month','visit','job','hour','day')),
  primary key (staff_id, key)
);
alter table public.staff_rates enable row level security;

alter table public.gate_staff_flats add column if not exists services text[] not null default '{}';
alter table public.gate_staff_flats add column if not exists paid numeric(10,2) check (paid is null or paid >= 0);
alter table public.gate_staff_flats add column if not exists above boolean not null default false;
alter table public.gate_staff_flats add column if not exists reason text check (reason is null or length(reason) <= 300);
alter table public.gate_staff_flats add column if not exists updated_at timestamptz;

create table if not exists public.staff_ratings (
  staff_id uuid not null references public.gate_staff(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  block text not null, flat text not null,
  stars int not null check (stars between 1 and 5),
  comment text check (comment is null or length(comment) <= 500),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  primary key (staff_id, user_id)
);
alter table public.staff_ratings enable row level security;

create table if not exists public.staff_log (
  id bigint generated always as identity primary key,
  staff_id uuid not null references public.gate_staff(id) on delete cascade,
  at timestamptz not null default now(), by uuid default auth.uid(), by_name text, action text not null, note text
);
alter table public.staff_log enable row level security;
create index if not exists staff_log_staff on public.staff_log (staff_id, at desc);

create or replace function public.staff_pilot() returns boolean language sql stable security definer set search_path = public as $$
  select public.mod_on('staff') and public.unit_pilot_ok((select pilot_flats from public.staff_config where id = 1))
$$;
revoke all on function public.staff_pilot() from public, anon, authenticated;

-- monthly attendance from gate entries: days present per month (India time), last 12 months
create or replace function public.staff_att(p_staff uuid) returns jsonb language sql stable security definer set search_path = public as $$
  with d as (select distinct (in_at at time zone 'Asia/Kolkata')::date dd from public.gate_visits where staff_id = p_staff and in_at is not null
              and in_at > (date_trunc('month', now() at time zone 'Asia/Kolkata') - interval '12 months') at time zone 'Asia/Kolkata'),
       first as (select min((in_at at time zone 'Asia/Kolkata')::date) f from public.gate_visits where staff_id = p_staff and in_at is not null),
       months as (select generate_series(greatest(date_trunc('month', (select f from first)), date_trunc('month', now() at time zone 'Asia/Kolkata') - interval '12 months'),
                                         date_trunc('month', now() at time zone 'Asia/Kolkata'), interval '1 month')::date m where (select f from first) is not null),
       per as (select m.m, (select count(*) from d where date_trunc('month', d.dd) = m.m)::int days, m.m = date_trunc('month', now() at time zone 'Asia/Kolkata')::date cur from months m),
       done as (select * from per where not cur)
  select jsonb_build_object(
    'months', (select coalesce(jsonb_agg(jsonb_build_object('m', m, 'days', days, 'current', cur) order by m), '[]') from per),
    'this_month', (select days from per where cur),
    'avg', (select round(avg(days), 1) from done),
    'best', (select jsonb_build_object('m', m, 'days', days) from done order by days desc, m desc limit 1),
    'weak', (select jsonb_build_object('m', m, 'days', days) from done order by days, m desc limit 1))
$$;
revoke all on function public.staff_att(uuid) from public, anon, authenticated;

-- one person as residents see it: no amounts, services or reasons of other flats – only where she works and fixed / higher rate
create or replace function public.staff_pub(s public.gate_staff, p_units text[]) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', s.id, 'name', s.name, 'kind', s.kind, 'trades', s.trades, 'photo_path', s.photo_path, 'mobile', s.mobile, 'code', case when exists (select 1 from public.gate_staff_flats f where f.staff_id = s.id and public.acc_unit_key(f.block, f.flat) = any(p_units)) then s.code end,
    'status', s.status, 'blacklisted', s.blacklisted,
    'rates', (select coalesce(jsonb_agg(jsonb_build_object('key', r.key, 'label', r.label, 'rate', r.rate, 'unit', r.unit) order by r.rate desc, r.label), '[]') from public.staff_rates r where r.staff_id = s.id),
    'n_ratings', (select count(*) from public.staff_ratings x where x.staff_id = s.id),
    'avg_rating', case when (select count(*) from public.staff_ratings x where x.staff_id = s.id) >= (select min_ratings from public.staff_config where id = 1)
                       then (select round(avg(stars), 1) from public.staff_ratings x where x.staff_id = s.id) end,
    'flats', (select coalesce(jsonb_agg(jsonb_build_object('unit', public.acc_unit_key(f.block, f.flat), 'above', f.above) order by f.block, f.flat), '[]') from public.gate_staff_flats f where f.staff_id = s.id),
    'att', public.staff_att(s.id),
    'mine', (select coalesce(jsonb_agg(jsonb_build_object('unit', public.acc_unit_key(f.block, f.flat), 'services', f.services, 'paid', f.paid, 'above', f.above, 'reason', f.reason)), '[]')
               from public.gate_staff_flats f where f.staff_id = s.id and public.acc_unit_key(f.block, f.flat) = any(p_units)),
    'my_rating', (select jsonb_build_object('stars', x.stars, 'comment', x.comment, 'updated_at', x.updated_at) from public.staff_ratings x where x.staff_id = s.id and x.user_id = auth.uid()),
    'reviews', (select coalesce(jsonb_agg(jsonb_build_object('stars', x.stars, 'comment', x.comment, 'at', x.updated_at) order by x.updated_at desc), '[]') from (select * from public.staff_ratings x where x.staff_id = s.id and nullif(trim(x.comment), '') is not null order by x.updated_at desc limit 20) x))
$$;
revoke all on function public.staff_pub(public.gate_staff, text[]) from public, anon, authenticated;

create or replace function public.staff_res_home() returns json language plpgsql stable security definer set search_path = public as $$
declare c public.staff_config; u text[];
begin
  if not public.staff_pilot() then return json_build_object('pilot_ok', false); end if;
  select * into c from public.staff_config where id = 1;
  u := array(select k from public.acc_my_units() k where k = any(c.pilot_flats));
  return json_build_object('pilot_ok', true, 'units', u, 'cfg', json_build_object('trades', c.trades, 'min_ratings', c.min_ratings),
    'staff', (select coalesce(json_agg(public.staff_pub(s, u) order by s.name), '[]') from public.gate_staff s
               where s.active and (s.status = 'approved' or exists (select 1 from public.gate_staff_flats f where f.staff_id = s.id and public.acc_unit_key(f.block, f.flat) = any(u))
                                   or (s.status = 'pending' and s.added_by = auth.uid()))));
end $$;

-- link a person to my flat, with the services taken; paying above the rate needs the amount and a reason
create or replace function public.staff_res_link(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare unit text := public.acc_unit_key(p->>'block', p->>'flat'); s public.gate_staff; sv text[]; tot numeric; paid numeric; ab boolean := false; rs text := nullif(trim(p->>'reason'), '');
begin
  if not public.staff_pilot() then raise exception 'Daily help is being tested with a few flats right now.' using hint = 'denied'; end if;
  if unit is null or unit not in (select k from public.acc_my_units() k where k = any(coalesce((select pilot_flats from public.staff_config where id = 1), '{}'::text[]))) then
    raise exception 'You can change daily help only for your own flat, as verified by the committee.' using hint = 'stUnit'; end if;
  select * into s from public.gate_staff where id = (p->>'staff_id')::uuid and active;
  if s.id is null then raise exception 'This person was not found.' using hint = 'regGone'; end if;
  if s.status = 'rejected' then raise exception 'The committee has not approved this person.' using hint = 'stRejected'; end if;
  sv := array(select distinct x from jsonb_array_elements_text(coalesce(p->'services', '[]')) x where exists (select 1 from public.staff_rates r where r.staff_id = s.id and r.key = x));
  if exists (select 1 from public.staff_rates r where r.staff_id = s.id) and coalesce(array_length(sv, 1), 0) = 0 then
    raise exception 'Please choose at least one service this person does for your flat.' using hint = 'stServices'; end if;
  tot := coalesce((select sum(rate) from public.staff_rates r where r.staff_id = s.id and r.key = any(sv) and r.unit = 'month'), 0);
  paid := nullif(p->>'paid', '')::numeric;
  if paid is not null and (paid < 0 or paid > 1000000) then raise exception 'Please check the amount you pay.' using hint = 'stPaid'; end if;
  if paid is not null and tot > 0 and paid > tot then
    ab := true;
    if rs is null or length(rs) < 5 then raise exception 'You pay ₹% against the society rate of ₹% a month. Please write the reason (at least 5 letters).', paid, tot using hint = 'stReason'; end if;
  end if;
  insert into public.gate_staff_flats (staff_id, block, flat, added_by, services, paid, above, reason, updated_at)
  values (s.id, split_part(unit, '-', 1), split_part(unit, '-', 2), auth.uid(), sv, paid, ab, case when ab then rs end, now())
  on conflict (staff_id, block, flat) do update set services = excluded.services, paid = excluded.paid, above = excluded.above, reason = excluded.reason, updated_at = now();
  insert into public.staff_log (staff_id, by_name, action, note) values (s.id, public.evc_my_name(), 'linked', unit || case when ab then ' (above rate)' else '' end);
  return json_build_object('ok', true, 'above', ab, 'rate_total', tot);
end $$;

create or replace function public.staff_res_unlink(p_staff uuid, p_block text, p_flat text) returns void language plpgsql security definer set search_path = public as $$
declare unit text := public.acc_unit_key(p_block, p_flat);
begin
  if not public.staff_pilot() or unit is null or unit not in (select public.acc_my_units()) then raise exception 'You can change daily help only for your own flat.' using hint = 'stUnit'; end if;
  delete from public.gate_staff_flats where staff_id = p_staff and public.acc_unit_key(block, flat) = unit;
  if found then insert into public.staff_log (staff_id, by_name, action, note) values (p_staff, public.evc_my_name(), 'unlinked', unit); end if;
end $$;

-- a member proposes a new person (waits for committee approval) and links her to the flat
create or replace function public.staff_res_add(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare unit text := public.acc_unit_key(p->>'block', p->>'flat'); s public.gate_staff; m text := regexp_replace(coalesce(p->>'mobile', ''), '^(\+?91)|[^0-9]', '', 'g'); tr text[];
begin
  if not public.staff_pilot() then raise exception 'Daily help is being tested with a few flats right now.' using hint = 'denied'; end if;
  if unit is null or unit not in (select k from public.acc_my_units() k where k = any(coalesce((select pilot_flats from public.staff_config where id = 1), '{}'::text[]))) then raise exception 'You can add daily help only for your own flat.' using hint = 'stUnit'; end if;
  if length(trim(coalesce(p->>'name', ''))) < 2 then raise exception 'Please enter the full name.' using hint = 'stName'; end if;
  if m !~ '^[6-9][0-9]{9}$' then raise exception 'Please enter a 10-digit mobile number starting with 6, 7, 8 or 9.' using hint = 'stMobile'; end if;
  tr := array(select distinct x from jsonb_array_elements_text(coalesce(p->'trades', '[]')) x where exists (select 1 from public.staff_config c, jsonb_array_elements(c.trades) t where c.id = 1 and t->>'k' = x));
  if coalesce(array_length(tr, 1), 0) = 0 then raise exception 'Please choose the work this person does.' using hint = 'stTrade'; end if;
  select * into s from public.gate_staff where right(regexp_replace(coalesce(mobile, ''), '\D', '', 'g'), 10) = m limit 1;
  if s.id is not null then
    if s.blacklisted then raise exception 'This person is not allowed in the society by the committee. Please contact the committee.' using hint = 'stBlack'; end if;
    return json_build_object('exists', true, 'id', s.id, 'name', s.name, 'status', s.status);
  end if;
  insert into public.gate_staff (name, mobile, kind, trades, code, added_by, note)
  values (trim(p->>'name'), m, coalesce((select t->>'name' from public.staff_config c, jsonb_array_elements(c.trades) t where c.id = 1 and t->>'k' = tr[1]), 'Maid'), tr, public.gate_new_code(), auth.uid(), nullif(trim(p->>'note'), ''))
  returning * into s;
  insert into public.gate_staff_flats (staff_id, block, flat, added_by, updated_at) values (s.id, split_part(unit, '-', 1), split_part(unit, '-', 2), auth.uid(), now()) on conflict do nothing;
  insert into public.staff_log (staff_id, by_name, action, note) values (s.id, public.evc_my_name(), 'proposed', unit);
  return json_build_object('exists', false, 'id', s.id, 'code', s.code, 'status', s.status);
end $$;

-- ratings: only a flat this person works for (now or before, by gate entries) can rate; change any time
create or replace function public.staff_rate(p_staff uuid, p_stars int, p_comment text) returns void language plpgsql security definer set search_path = public as $$
declare unit text;
begin
  if not public.staff_pilot() then raise exception 'Not allowed.' using hint = 'denied'; end if;
  if p_stars is null or p_stars not between 1 and 5 then raise exception 'Please choose 1 to 5 stars.' using hint = 'stStars'; end if;
  if length(coalesce(p_comment, '')) > 500 then raise exception 'Please keep the review under 500 letters.' using hint = 'stComment'; end if;
  select k into unit from public.acc_my_units() k
   where exists (select 1 from public.gate_staff_flats f where f.staff_id = p_staff and public.acc_unit_key(f.block, f.flat) = k)
      or exists (select 1 from public.gate_visits v where v.staff_id = p_staff and public.acc_unit_key(v.block, v.flat) = k) limit 1;
  if unit is null then raise exception 'You can rate only a person who works or worked for your flat.' using hint = 'stRateFlat'; end if;
  insert into public.staff_ratings (staff_id, user_id, block, flat, stars, comment) values (p_staff, auth.uid(), split_part(unit, '-', 1), split_part(unit, '-', 2), p_stars, nullif(trim(p_comment), ''))
  on conflict (staff_id, user_id) do update set stars = excluded.stars, comment = excluded.comment, updated_at = now();
end $$;

-- ---------- committee ----------
create or replace function public.staff_admin_home() returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_view('staff') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return json_build_object('server_now', now(), 'cfg', (select row_to_json(c) from public.staff_config c where id = 1), 'module_on', public.mod_on('staff'),
    'staff', (select coalesce(json_agg(to_jsonb(s) || jsonb_build_object(
        'rates', (select coalesce(jsonb_agg(jsonb_build_object('key', r.key, 'label', r.label, 'rate', r.rate, 'unit', r.unit) order by r.rate desc), '[]') from public.staff_rates r where r.staff_id = s.id),
        'flats', (select coalesce(jsonb_agg(jsonb_build_object('unit', public.acc_unit_key(f.block, f.flat), 'services', f.services, 'paid', f.paid, 'above', f.above, 'reason', f.reason,
                    'rate_total', (select coalesce(sum(r.rate), 0) from public.staff_rates r where r.staff_id = s.id and r.key = any(f.services) and r.unit = 'month'), 'since', f.created_at) order by f.block, f.flat), '[]')
                  from public.gate_staff_flats f where f.staff_id = s.id),
        'ratings', (select coalesce(jsonb_agg(jsonb_build_object('stars', x.stars, 'comment', x.comment, 'unit', public.acc_unit_key(x.block, x.flat), 'at', x.updated_at) order by x.updated_at desc), '[]') from public.staff_ratings x where x.staff_id = s.id),
        'avg_rating', (select round(avg(stars), 1) from public.staff_ratings x where x.staff_id = s.id),
        'att', public.staff_att(s.id),
        'inside', exists (select 1 from public.gate_visits v where v.staff_id = s.id and v.status = 'inside'),
        'log', (select coalesce(jsonb_agg(jsonb_build_object('at', l.at, 'by_name', l.by_name, 'action', l.action, 'note', l.note) order by l.at desc), '[]') from (select * from public.staff_log l where l.staff_id = s.id order by at desc limit 30) l))
      order by (s.status = 'pending') desc, s.name), '[]') from public.gate_staff s));
end $$;

create or replace function public.staff_admin_save(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare s public.gate_staff; m text := regexp_replace(coalesce(p->>'mobile', ''), '^(\+?91)|[^0-9]', '', 'g'); tr text[]; r jsonb; n int := 0;
begin
  if not public.has_module('staff') then raise exception 'Only the committee can edit daily help.' using hint = 'denied'; end if;
  if length(trim(coalesce(p->>'name', ''))) < 2 then raise exception 'Please enter the full name.' using hint = 'stName'; end if;
  if m <> '' and m !~ '^[6-9][0-9]{9}$' then raise exception 'Please enter a 10-digit mobile number starting with 6, 7, 8 or 9.' using hint = 'stMobile'; end if;
  tr := array(select distinct x from jsonb_array_elements_text(coalesce(p->'trades', '[]')) x where exists (select 1 from public.staff_config c, jsonb_array_elements(c.trades) t where c.id = 1 and t->>'k' = x));
  if coalesce(array_length(tr, 1), 0) = 0 then raise exception 'Please choose the work this person does.' using hint = 'stTrade'; end if;
  for r in select * from jsonb_array_elements(coalesce(p->'rates', '[]')) loop
    n := n + 1;
    if coalesce(r->>'key', '') !~ '^[a-z0-9_]{1,24}$' or length(trim(coalesce(r->>'label', ''))) < 2 then raise exception 'Rate line %: please give the service a name.', n using hint = 'stRate'; end if;
    if nullif(r->>'rate', '') is null or (r->>'rate')::numeric < 0 then raise exception 'Rate line % (%): please enter the rate in rupees (0 or more).', n, r->>'label' using hint = 'stRate'; end if;
    if coalesce(r->>'unit', '') not in ('month','visit','job','hour','day') then raise exception 'Rate line % (%): please choose per month, visit, job, hour or day.', n, r->>'label' using hint = 'stRate'; end if;
  end loop;
  if (select count(distinct x->>'key') from jsonb_array_elements(coalesce(p->'rates', '[]')) x) <> n then raise exception 'The same service is listed twice in the rate card.' using hint = 'stRate'; end if;
  if nullif(p->>'id', '') is null then
    if m <> '' and exists (select 1 from public.gate_staff where right(regexp_replace(coalesce(mobile, ''), '\D', '', 'g'), 10) = m) then raise exception 'A person with this mobile number is already registered.' using hint = 'stDup'; end if;
    insert into public.gate_staff (name, mobile, kind, trades, code, added_by, note, status, decided_by_name, decided_at)
    values (trim(p->>'name'), nullif(m, ''), coalesce((select t->>'name' from public.staff_config c, jsonb_array_elements(c.trades) t where c.id = 1 and t->>'k' = tr[1]), 'Maid'), tr, public.gate_new_code(), auth.uid(),
            nullif(trim(p->>'note'), ''), 'approved', public.evc_my_name(), now()) returning * into s;
    insert into public.staff_log (staff_id, by_name, action) values (s.id, public.evc_my_name(), 'registered');
  else
    select * into s from public.gate_staff where id = (p->>'id')::uuid for update;
    if s.id is null then raise exception 'Not found.' using hint = 'denied'; end if;
    if m <> '' and exists (select 1 from public.gate_staff where id <> s.id and right(regexp_replace(coalesce(mobile, ''), '\D', '', 'g'), 10) = m) then raise exception 'A person with this mobile number is already registered.' using hint = 'stDup'; end if;
    update public.gate_staff set name = trim(p->>'name'), mobile = nullif(m, ''), trades = tr, note = nullif(trim(p->>'note'), ''),
           kind = coalesce((select t->>'name' from public.staff_config c, jsonb_array_elements(c.trades) t where c.id = 1 and t->>'k' = tr[1]), kind),
           photo_path = coalesce(nullif(p->>'photo_path', ''), photo_path) where id = s.id returning * into s;
    insert into public.staff_log (staff_id, by_name, action) values (s.id, public.evc_my_name(), 'edited');
  end if;
  delete from public.staff_rates where staff_id = s.id;
  insert into public.staff_rates (staff_id, key, label, rate, unit) select s.id, x->>'key', trim(x->>'label'), (x->>'rate')::numeric, x->>'unit' from jsonb_array_elements(coalesce(p->'rates', '[]')) x;
  -- recheck "above the rate" for flats after a rate change
  update public.gate_staff_flats f set above = f.paid is not null and f.paid > (select coalesce(sum(r.rate), 0) from public.staff_rates r where r.staff_id = s.id and r.key = any(f.services) and r.unit = 'month')
                                                and (select coalesce(sum(r.rate), 0) from public.staff_rates r where r.staff_id = s.id and r.key = any(f.services) and r.unit = 'month') > 0
   where f.staff_id = s.id;
  return json_build_object('id', s.id, 'code', s.code);
end $$;

create or replace function public.staff_admin_decide(p_id uuid, p_decision text, p_note text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_module('staff') then raise exception 'Only the committee can approve.' using hint = 'denied'; end if;
  if p_decision not in ('approved','rejected') then raise exception 'Choose approve or reject.' using hint = 'denied'; end if;
  if p_decision = 'rejected' and length(trim(coalesce(p_note, ''))) < 5 then raise exception 'Please write the reason for rejecting (at least 5 letters).' using hint = 'stNote'; end if;
  update public.gate_staff set status = p_decision, decided_by_name = public.evc_my_name(), decided_at = now(), decision_note = nullif(trim(p_note), '') where id = p_id;
  if not found then raise exception 'Not found.' using hint = 'denied'; end if;
  insert into public.staff_log (staff_id, by_name, action, note) values (p_id, public.evc_my_name(), p_decision, nullif(trim(p_note), ''));
end $$;

create or replace function public.staff_admin_blacklist(p_id uuid, p_on boolean, p_reason text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_module('staff') then raise exception 'Only the committee can blacklist.' using hint = 'denied'; end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then raise exception 'Please write the reason (at least 5 letters). It is kept in the history.' using hint = 'stNote'; end if;
  update public.gate_staff set blacklisted = p_on, bl_reason = case when p_on then trim(p_reason) else bl_reason end, bl_at = case when p_on then now() else bl_at end,
         bl_by_name = case when p_on then public.evc_my_name() else bl_by_name end where id = p_id;
  if not found then raise exception 'Not found.' using hint = 'denied'; end if;
  insert into public.staff_log (staff_id, by_name, action, note) values (p_id, public.evc_my_name(), case when p_on then 'blacklisted' else 'blacklist removed' end, trim(p_reason));
end $$;

-- committee or guard: add / remove the flats a person works in
create or replace function public.staff_set_flat(p_staff uuid, p_unit text, p_add boolean) returns void language plpgsql security definer set search_path = public as $$
declare b text := upper(split_part(p_unit, '-', 1)); f text := split_part(p_unit, '-', 2);
begin
  if not (public.has_module('staff') or public.gate_is_guard()) then raise exception 'Only the committee or the gate guard can do this.' using hint = 'denied'; end if;
  if not exists (select 1 from public.gate_staff where id = p_staff) then raise exception 'Not found.' using hint = 'denied'; end if;
  if p_add then
    if not public.valid_flat(b, f) then raise exception 'Please check the flat number (e.g. E-903).' using hint = 'stUnitBad'; end if;
    insert into public.gate_staff_flats (staff_id, block, flat, added_by, updated_at) values (p_staff, b, f, auth.uid(), now()) on conflict do nothing;
  else
    delete from public.gate_staff_flats where staff_id = p_staff and public.acc_unit_key(block, flat) = public.acc_unit_key(b, f);
  end if;
  insert into public.staff_log (staff_id, by_name, action, note) values (p_staff, public.evc_my_name(), case when p_add then 'flat added' else 'flat removed' end, b || '-' || f);
end $$;

create or replace function public.staff_settings(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare c public.staff_config;
begin
  if not public.has_module('staff') then raise exception 'Only the committee can change these settings.' using hint = 'denied'; end if;
  if p ? 'min_ratings' and (p->>'min_ratings')::int not between 1 and 50 then raise exception 'Ratings needed must be 1 to 50.' using hint = 'stSet'; end if;
  if p ? 'trades' and (jsonb_typeof(p->'trades') <> 'array' or exists (select 1 from jsonb_array_elements(p->'trades') t where coalesce(t->>'k', '') !~ '^[a-z0-9_]{2,20}$' or length(trim(coalesce(t->>'name', ''))) < 2)) then
    raise exception 'Each type of work needs a short code and a name.' using hint = 'stSet'; end if;
  update public.staff_config set min_ratings = coalesce((p->>'min_ratings')::int, min_ratings), trades = coalesce(p->'trades', trades), updated_at = now(), updated_by = auth.uid() where id = 1 returning * into c;
  return row_to_json(c);
end $$;

-- the gate: warn the guard about a blacklisted or not-yet-approved person (entry stays the guard's decision, and is logged)
alter function public.gate_code(text, boolean, text, text, text) rename to gate_code_core;
revoke all on function public.gate_code_core(text, boolean, text, text, text) from public, anon, authenticated;
create or replace function public.gate_code(p_code text, p_use boolean, p_name text, p_vehicle text, p_photo text) returns json
language plpgsql security definer set search_path = public as $$
declare s public.gate_staff; r jsonb;
begin
  select * into s from public.gate_staff where code = trim(p_code) and active;
  r := public.gate_code_core(p_code, p_use, p_name, p_vehicle, p_photo)::jsonb;
  if s.id is not null then
    r := r || jsonb_build_object('staff_id', s.id, 'blacklisted', s.blacklisted, 'bl_reason', case when s.blacklisted then s.bl_reason end, 'pending', s.status = 'pending', 'rejected', s.status = 'rejected');
    if p_use and s.blacklisted and r->>'action' = 'in' then
      insert into public.staff_log (staff_id, by_name, action, note) values (s.id, public.evc_my_name(), 'entry while blacklisted', 'let in by the guard after the warning');
    end if;
  end if;
  return r::json;
end $$;

do $$ declare f text; begin
  foreach f in array array['staff_res_home()','staff_res_link(jsonb)','staff_res_unlink(uuid,text,text)','staff_res_add(jsonb)','staff_rate(uuid,int,text)','staff_admin_home()','staff_admin_save(jsonb)',
                           'staff_admin_decide(uuid,text,text)','staff_admin_blacklist(uuid,boolean,text)','staff_set_flat(uuid,text,boolean)','staff_settings(jsonb)','gate_code(text,boolean,text,text,text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- ---------- new person: government ID, live photo and current address are needed before the committee can approve ----------
-- Only the ID type, its last 4 characters and a picture of the ID are kept (never the full number). The ID picture is seen only by the committee and the person who added it.
alter table public.gate_staff add column if not exists address text check (address is null or length(address) <= 300);
alter table public.gate_staff add column if not exists id_type text;
alter table public.gate_staff drop constraint if exists gate_staff_idtype_chk;
alter table public.gate_staff add constraint gate_staff_idtype_chk check (id_type is null or id_type in ('aadhaar','pan','voter','dl','passport','other'));
alter table public.gate_staff add column if not exists id_last4 text check (id_last4 is null or id_last4 ~ '^[A-Z0-9]{4}$');
alter table public.gate_staff add column if not exists id_doc_path text;
alter table public.gate_staff add column if not exists photo_at timestamptz;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('staff', 'staff', false, 5242880, array['image/jpeg','image/png','image/webp','application/pdf']) on conflict (id) do nothing;
-- paths: photo/<uploader>/<file>  (live photo)   id/<uploader>/<file>  (government ID)
create or replace function public.staff_doc_ok(p_name text, p_write boolean) returns boolean language sql stable security definer set search_path = public as $$
  select case when p_write then split_part(p_name, '/', 1) in ('photo', 'id') and split_part(p_name, '/', 2) = auth.uid()::text
                               and (public.staff_pilot() or public.has_module('staff') or public.is_active_guard())
              else split_part(p_name, '/', 2) = auth.uid()::text or public.can_view('staff')
                   or (split_part(p_name, '/', 1) = 'photo' and (public.staff_pilot() or public.is_active_guard() or public.can_view('gate'))
                       and exists (select 1 from public.gate_staff s where s.photo_path = 'staff:' || p_name)) end
$$;
revoke all on function public.staff_doc_ok(text, boolean) from public, anon;
grant execute on function public.staff_doc_ok(text, boolean) to authenticated;
drop policy if exists staff_insert on storage.objects;
drop policy if exists staff_read on storage.objects;
create policy staff_insert on storage.objects for insert to authenticated with check (bucket_id = 'staff' and public.staff_doc_ok(name, true));
create policy staff_read on storage.objects for select to authenticated using (bucket_id = 'staff' and public.staff_doc_ok(name, false));

-- checks the ID, photo and address in p; returns the values to store. p_need: all three are required.
create or replace function public.staff_kyc(p jsonb, p_need boolean) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare t text := nullif(p->>'id_type', ''); n text := upper(regexp_replace(coalesce(p->>'id_number', ''), '[^A-Za-z0-9]', '', 'g'));
        a text := nullif(regexp_replace(trim(coalesce(p->>'address', '')), '\s+', ' ', 'g'), ''); ph text := nullif(p->>'photo_path', ''); d text := nullif(p->>'id_doc_path', ''); r jsonb := '{}';
begin
  if p_need or t is not null or n <> '' or d is not null then
    if t is null or t not in ('aadhaar','pan','voter','dl','passport','other') then raise exception 'Please choose the type of government ID.' using hint = 'stIdType'; end if;
    if (t = 'aadhaar' and n !~ '^[2-9][0-9]{11}$') then raise exception 'Aadhaar number must be 12 digits (it does not start with 0 or 1).' using hint = 'stIdNo'; end if;
    if (t = 'pan' and n !~ '^[A-Z]{5}[0-9]{4}[A-Z]$') then raise exception 'PAN must be 10 characters like ABCDE1234F.' using hint = 'stIdNo'; end if;
    if (t = 'voter' and n !~ '^[A-Z]{3}[0-9]{7}$') then raise exception 'Voter ID (EPIC) must be 3 letters and 7 digits, like ABC1234567.' using hint = 'stIdNo'; end if;
    if (t = 'dl' and n !~ '^[A-Z]{2}[0-9]{13}$') then raise exception 'Driving licence must be 2 letters and 13 digits, like GJ0120190012345.' using hint = 'stIdNo'; end if;
    if (t = 'passport' and n !~ '^[A-Z][0-9]{7}$') then raise exception 'Passport number must be 1 letter and 7 digits, like K1234567.' using hint = 'stIdNo'; end if;
    if (t = 'other' and n !~ '^[A-Z0-9]{6,20}$') then raise exception 'Please enter the ID number (6 to 20 letters or digits).' using hint = 'stIdNo'; end if;
    if d is null or split_part(d, '/', 1) <> 'id' or not exists (select 1 from storage.objects o where o.bucket_id = 'staff' and o.name = d) then
      raise exception 'Please add a clear photo of the government ID.' using hint = 'stIdDoc'; end if;
    r := r || jsonb_build_object('id_type', t, 'id_last4', right(n, 4), 'id_doc_path', d);
  end if;
  if p_need or a is not null then
    if a is null or length(a) < 15 then raise exception 'Please write the full current address – house / society, area and city (at least 15 letters).' using hint = 'stAddr'; end if;
    r := r || jsonb_build_object('address', left(a, 300));
  end if;
  if p_need or ph is not null then
    if ph is null or ph !~ '^staff:photo/' or not exists (select 1 from storage.objects o where o.bucket_id = 'staff' and o.name = substr(ph, 7)) then
      raise exception 'Please take a live photo of the person with the camera.' using hint = 'stPhoto'; end if;
    r := r || jsonb_build_object('photo_path', ph);
  end if;
  return r;
end $$;
revoke all on function public.staff_kyc(jsonb, boolean) from public, anon, authenticated;

create or replace function public.staff_kyc_missing(s public.gate_staff) returns text[] language sql immutable as $$
  select array_remove(array[case when s.id_type is null or s.id_doc_path is null then 'government ID' end,
                            case when s.photo_path is null or s.photo_path !~ '^staff:photo/' then 'live photo' end,
                            case when nullif(s.address, '') is null then 'current address' end], null)
$$;

create or replace function public.staff_res_add(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare unit text := public.acc_unit_key(p->>'block', p->>'flat'); s public.gate_staff; m text := regexp_replace(coalesce(p->>'mobile', ''), '^(\+?91)|[^0-9]', '', 'g'); tr text[]; kv jsonb;
begin
  if not public.staff_pilot() then raise exception 'Daily help is being tested with a few flats right now.' using hint = 'denied'; end if;
  if unit is null or unit not in (select k from public.acc_my_units() k where k = any(coalesce((select pilot_flats from public.staff_config where id = 1), '{}'::text[]))) then raise exception 'You can add daily help only for your own flat.' using hint = 'stUnit'; end if;
  if length(trim(coalesce(p->>'name', ''))) < 2 then raise exception 'Please enter the full name.' using hint = 'stName'; end if;
  if m !~ '^[6-9][0-9]{9}$' then raise exception 'Please enter a 10-digit mobile number starting with 6, 7, 8 or 9.' using hint = 'stMobile'; end if;
  tr := array(select distinct x from jsonb_array_elements_text(coalesce(p->'trades', '[]')) x where exists (select 1 from public.staff_config c, jsonb_array_elements(c.trades) t where c.id = 1 and t->>'k' = x));
  if coalesce(array_length(tr, 1), 0) = 0 then raise exception 'Please choose the work this person does.' using hint = 'stTrade'; end if;
  select * into s from public.gate_staff where right(regexp_replace(coalesce(mobile, ''), '\D', '', 'g'), 10) = m limit 1;
  if s.id is not null then
    if s.blacklisted then raise exception 'This person is not allowed in the society by the committee. Please contact the committee.' using hint = 'stBlack'; end if;
    return json_build_object('exists', true, 'id', s.id, 'name', s.name, 'status', s.status);
  end if;
  kv := public.staff_kyc(p, true);
  insert into public.gate_staff (name, mobile, kind, trades, code, added_by, note, address, id_type, id_last4, id_doc_path, photo_path, photo_at)
  values (trim(p->>'name'), m, coalesce((select t->>'name' from public.staff_config c, jsonb_array_elements(c.trades) t where c.id = 1 and t->>'k' = tr[1]), 'Maid'), tr, public.gate_new_code(), auth.uid(),
          nullif(trim(p->>'note'), ''), kv->>'address', kv->>'id_type', kv->>'id_last4', kv->>'id_doc_path', kv->>'photo_path', now())
  returning * into s;
  insert into public.gate_staff_flats (staff_id, block, flat, added_by, updated_at) values (s.id, split_part(unit, '-', 1), split_part(unit, '-', 2), auth.uid(), now()) on conflict do nothing;
  insert into public.staff_log (staff_id, by_name, action, note) values (s.id, public.evc_my_name(), 'proposed', unit || ' · ID, live photo and address given');
  return json_build_object('exists', false, 'id', s.id, 'code', s.code, 'status', s.status);
end $$;

-- the committee: registering a new person needs all three; editing can add or replace them
do $$ begin
  if not exists (select 1 from pg_proc where proname = 'staff_admin_save_core') then
    alter function public.staff_admin_save(jsonb) rename to staff_admin_save_core;
  end if;
end $$;
revoke all on function public.staff_admin_save_core(jsonb) from public, anon, authenticated;
create or replace function public.staff_admin_save(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare k jsonb; r json; isnew boolean := nullif(p->>'id', '') is null;
begin
  if not public.has_module('staff') then raise exception 'Only the committee can edit daily help.' using hint = 'denied'; end if;
  r := public.staff_admin_save_core(p - 'photo_path');   -- name, mobile, work and rates first (same messages as before)
  k := public.staff_kyc(p, isnew);
  update public.gate_staff set address = coalesce(k->>'address', address), id_type = coalesce(k->>'id_type', id_type), id_last4 = coalesce(k->>'id_last4', id_last4),
         id_doc_path = coalesce(k->>'id_doc_path', id_doc_path), photo_path = coalesce(k->>'photo_path', photo_path), photo_at = case when k ? 'photo_path' then now() else photo_at end
   where id = (r->>'id')::uuid;
  if k <> '{}' and not isnew then insert into public.staff_log (staff_id, by_name, action, note) values ((r->>'id')::uuid, public.evc_my_name(), 'identity updated', array_to_string(array(select jsonb_object_keys(k)), ', ')); end if;
  return r;
end $$;

create or replace function public.staff_admin_decide(p_id uuid, p_decision text, p_note text) returns void language plpgsql security definer set search_path = public as $$
declare s public.gate_staff; miss text[];
begin
  if not public.has_module('staff') then raise exception 'Only the committee can approve.' using hint = 'denied'; end if;
  if p_decision not in ('approved','rejected') then raise exception 'Choose approve or reject.' using hint = 'denied'; end if;
  if p_decision = 'rejected' and length(trim(coalesce(p_note, ''))) < 5 then raise exception 'Please write the reason for rejecting (at least 5 letters).' using hint = 'stNote'; end if;
  select * into s from public.gate_staff where id = p_id for update;
  if s.id is null then raise exception 'Not found.' using hint = 'denied'; end if;
  miss := public.staff_kyc_missing(s);
  if p_decision = 'approved' and cardinality(miss) > 0 then
    raise exception 'Cannot approve yet – missing: %. Open ✏️ Edit details to add them.', array_to_string(miss, ', ') using hint = 'stKyc'; end if;
  update public.gate_staff set status = p_decision, decided_by_name = public.evc_my_name(), decided_at = now(), decision_note = nullif(trim(p_note), '') where id = p_id;
  insert into public.staff_log (staff_id, by_name, action, note) values (p_id, public.evc_my_name(), p_decision, nullif(trim(p_note), ''));
end $$;

-- committee list: add what is missing for approval (ID number itself is never stored)
do $$ begin
  if not exists (select 1 from pg_proc where proname = 'staff_admin_home_core') then
    alter function public.staff_admin_home() rename to staff_admin_home_core;
  end if;
end $$;
revoke all on function public.staff_admin_home_core() from public, anon, authenticated;
create or replace function public.staff_admin_home() returns json language plpgsql stable security definer set search_path = public as $$
declare r jsonb := public.staff_admin_home_core()::jsonb;
begin
  return (r || jsonb_build_object('staff', (select coalesce(jsonb_agg(x || jsonb_build_object('kyc_missing', to_jsonb(public.staff_kyc_missing(s))) order by e.i), '[]')
                                             from jsonb_array_elements(r->'staff') with ordinality e(x, i) join public.gate_staff s on s.id = (x->>'id')::uuid)))::json;
end $$;
revoke all on function public.staff_admin_home() from public, anon;
grant execute on function public.staff_admin_home() to authenticated;
revoke all on function public.staff_admin_save(jsonb) from public, anon;
grant execute on function public.staff_admin_save(jsonb) to authenticated;
