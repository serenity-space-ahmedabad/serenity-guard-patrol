-- Chairman, 25-Dec-2026 — Phase 3: Helpdesk (complaints and service requests).
-- Decisions: SLA Urgent 8 h · High 48 h · Medium 72 h · Low 7 days; vendors get a WhatsApp link (no login);
-- "Me too" on common-area complaints within the same block (society-wide areas: everyone); pilot E-903 + committee, switch "helpdesk" starts OFF.
-- Ticket numbers SS/HD/2026-27/0001 (per financial year). Staff = our guard / housekeeping-supervisor logins; housekeeping workers through their supervisor.

alter table public.app_modules drop constraint if exists app_modules_key_check;
alter table public.app_modules add constraint app_modules_key_check check (key in ('gate','accounts','evc','venue','noc','staff','notices','residents','shell','cshell','board','docs','helpdesk'));
insert into public.app_modules (key, enabled) values ('helpdesk', false) on conflict (key) do nothing;

-- the role editor gets the Helpdesk module; built-in roles keep everything they had and get a sensible Helpdesk right
create or replace function public.acl_std() returns text[] language sql immutable as $$
  select array['residents','notices','helpdesk','staff','venue','noc','patrol','solar','plant','housekeeping','billing','events','scoring','mealpass']
$$;
update public.acl_roles set perms = perms || public.acl_p(array['helpdesk'], case id when 'chairman' then 'EAX' when 'secretary' then 'EAX' when 'helpdesk' then 'EAX'
       when 'block_rep' then 'EA' when 'facility' then 'E' when 'treasurer' then 'X' when 'auditor' then 'X' else '' end)
 where builtin and not is_super and id in ('chairman','secretary','helpdesk','block_rep','facility','treasurer','viewer','auditor') and not perms ? 'helpdesk';
update public.acl_roles set description = description || ' Helpdesk: full.' where id = 'helpdesk' and builtin and description not like '%Helpdesk:%';

-- ---------- settings ----------
create table if not exists public.hd_config (
  id int primary key default 1 check (id = 1),
  pilot_flats text[] not null default '{E-903}',
  pilot_all boolean not null default false,
  sla jsonb not null default '{"urgent":8,"high":48,"medium":72,"low":168}',
  levels jsonb not null default '["assignee","block_rep","secretary","chairman"]',   -- escalation matrix, up to 4 levels
  reopen_days int not null default 7 check (reopen_days between 1 and 60),
  block_defaulters boolean not null default false,
  defaulter_days int not null default 90 check (defaulter_days between 1 and 720),
  society_areas text[] not null default '{Main gate,Garden,Club house,Gym,Swimming pool,Parking,Compound wall,Water tank,STP,Other common area}',
  updated_at timestamptz, updated_by_name text
);
alter table public.hd_config enable row level security;
insert into public.hd_config (id) values (1) on conflict (id) do nothing;

create table if not exists public.hd_categories (
  id text primary key check (id ~ '^[a-z_]{2,30}$'),
  name text not null, name_gu text,
  icon text not null default '🛠️',
  dept text,                                         -- e.g. Maintenance, Housekeeping, Security
  subcats jsonb not null default '[]',               -- [{k, en, gu, safety}]
  assignee jsonb,                                    -- default {kind: staff|worker|vendor|member, id, name}
  priority text not null default 'medium' check (priority in ('low','medium','high','urgent')),
  sla jsonb,                                         -- optional override {urgent,high,medium,low}
  active boolean not null default true, sort int not null default 100,
  updated_at timestamptz, updated_by_name text
);
alter table public.hd_categories enable row level security;
insert into public.hd_categories (id, name, name_gu, icon, dept, priority, sort, subcats) values
 ('plumbing','Plumbing','પ્લમ્બિંગ','🚰','Maintenance','medium',1,'[{"k":"leak","en":"Water leakage","gu":"પાણી લીકેજ","safety":true},{"k":"tap","en":"Tap / flush","gu":"નળ / ફ્લશ"},{"k":"drain","en":"Drain blocked","gu":"ગટર જામ"},{"k":"other","en":"Other","gu":"અન્ય"}]'),
 ('electrical','Electrical','ઇલેક્ટ્રિકલ','💡','Maintenance','medium',2,'[{"k":"hazard","en":"Sparking / shock hazard","gu":"તણખા / કરંટનો ભય","safety":true},{"k":"light","en":"Common light not working","gu":"કોમન લાઇટ બંધ"},{"k":"meter","en":"Meter / MCB","gu":"મીટર / MCB"},{"k":"other","en":"Other","gu":"અન્ય"}]'),
 ('lift','Lift','લિફ્ટ','🛗','Maintenance','high',3,'[{"k":"stuck","en":"Lift stuck / person inside","gu":"લિફ્ટ અટકી / અંદર વ્યક્તિ","safety":true},{"k":"down","en":"Lift not working","gu":"લિફ્ટ બંધ","safety":true},{"k":"noise","en":"Noise / jerks","gu":"અવાજ / ઝટકા"},{"k":"other","en":"Other","gu":"અન્ય"}]'),
 ('housekeeping','Housekeeping','હાઉસકીપિંગ','🧹','Housekeeping','low',4,'[{"k":"clean","en":"Area not cleaned","gu":"સફાઈ થઈ નથી"},{"k":"garbage","en":"Garbage not collected","gu":"કચરો ઉપાડ્યો નથી"},{"k":"pest","en":"Pest / insects","gu":"જીવજંતુ"},{"k":"other","en":"Other","gu":"અન્ય"}]'),
 ('security','Security','સુરક્ષા','🛡️','Security','high',5,'[{"k":"guard","en":"Guard not at post","gu":"ગાર્ડ હાજર નથી"},{"k":"stranger","en":"Unknown person","gu":"અજાણી વ્યક્તિ"},{"k":"fire","en":"Fire / smoke","gu":"આગ / ધુમાડો","safety":true},{"k":"other","en":"Other","gu":"અન્ય"}]'),
 ('garden','Garden','બગીચો','🌳','Housekeeping','low',6,'[{"k":"trim","en":"Trimming / plants","gu":"છટણી / છોડ"},{"k":"water","en":"Watering","gu":"પાણી પીવડાવવું"},{"k":"other","en":"Other","gu":"અન્ય"}]'),
 ('parking','Parking','પાર્કિંગ','🚗','Security','medium',7,'[{"k":"wrong","en":"Wrong parking","gu":"ખોટું પાર્કિંગ"},{"k":"blocked","en":"My slot blocked","gu":"મારી જગ્યા રોકાઈ"},{"k":"other","en":"Other","gu":"અન્ય"}]'),
 ('water','Water supply','પાણી પુરવઠો','💧','Maintenance','high',8,'[{"k":"none","en":"No water","gu":"પાણી નથી"},{"k":"low","en":"Low pressure","gu":"ઓછું પ્રેશર"},{"k":"dirty","en":"Dirty water","gu":"ગંદું પાણી"},{"k":"leak","en":"Tank / pipe leakage","gu":"ટાંકી / પાઇપ લીકેજ","safety":true}]'),
 ('noise','Noise / neighbour','અવાજ / પડોશી','🔊','Committee','low',9,'[{"k":"noise","en":"Noise","gu":"અવાજ"},{"k":"seepage","en":"Seepage from neighbour","gu":"પડોશીથી ભેજ"},{"k":"other","en":"Other","gu":"અન્ય"}]'),
 ('common','Common area','કોમન વિસ્તાર','🏢','Maintenance','medium',10,'[{"k":"damage","en":"Damage / broken","gu":"નુકસાન / તૂટેલું"},{"k":"gym","en":"Gym / club house","gu":"જીમ / ક્લબ હાઉસ"},{"k":"other","en":"Other","gu":"અન્ય"}]'),
 ('other','Other','અન્ય','📝','Committee','low',11,'[{"k":"other","en":"Other","gu":"અન્ય"}]')
on conflict (id) do nothing;

create table if not exists public.hd_seq (fy text primary key, n int not null default 0);
alter table public.hd_seq enable row level security;

create table if not exists public.hd_tickets (
  id uuid primary key default gen_random_uuid(),
  no text unique,
  block text not null, flat text not null,                  -- the raiser's unit
  user_id uuid references auth.users(id) on delete set null, raised_by_name text,
  kind text not null check (kind in ('flat','common')),
  category text not null references public.hd_categories(id), subcat text,
  area_block text, floor text, area text, society_wide boolean not null default false,
  description text not null check (length(trim(description)) between 10 and 2000),
  media jsonb not null default '[]',                         -- [{path, type: image|video, name}]
  visit_pref text,
  priority text not null default 'medium' check (priority in ('low','medium','high','urgent')),
  safety boolean not null default false,
  status text not null default 'new' check (status in ('new','assigned','in_progress','on_hold','resolved','closed','cancelled')),
  hold_reason text, eta timestamptz,
  assignee jsonb, vendor_token text unique,
  sla_hours int not null default 72, due_at timestamptz, level int not null default 1, escalated_at timestamptz,
  before_photo text, after_photo text, resolution text,
  rating int check (rating between 1 and 5), rating_note text,
  metoo int not null default 0, reopened int not null default 0,
  bill_id uuid, task_ref text,
  created_at timestamptz not null default now(), assigned_at timestamptz, started_at timestamptz, resolved_at timestamptz, closed_at timestamptz,
  updated_at timestamptz
);
alter table public.hd_tickets enable row level security;
create index if not exists hd_tickets_open on public.hd_tickets (status, due_at);
create index if not exists hd_tickets_unit on public.hd_tickets (block, flat, created_at desc);
create index if not exists hd_tickets_area on public.hd_tickets (area_block, status) where kind = 'common';

create table if not exists public.hd_comments (
  id bigint generated always as identity primary key,
  ticket_id uuid not null references public.hd_tickets(id) on delete cascade,
  at timestamptz not null default now(), by uuid default auth.uid(), by_name text,
  who text not null check (who in ('resident','staff','committee','vendor','system')),
  body text not null check (length(body) between 1 and 1000), photo text, internal boolean not null default false
);
alter table public.hd_comments enable row level security;
create index if not exists hd_comments_t on public.hd_comments (ticket_id, at);

create table if not exists public.hd_metoo (
  ticket_id uuid not null references public.hd_tickets(id) on delete cascade, user_id uuid not null, unit text, at timestamptz not null default now(),
  primary key (ticket_id, user_id)
);
alter table public.hd_metoo enable row level security;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('helpdesk', 'helpdesk', false, 20971520, array['image/jpeg','image/png','image/webp','video/mp4','video/webm','video/quicktime']) on conflict (id) do nothing;

-- ---------- helpers ----------
create or replace function public.hd_pilot() returns boolean language sql stable security definer set search_path = public as $$
  select public.mod_on('helpdesk') and ((select pilot_all from public.hd_config where id = 1) or public.can_view('helpdesk')
    or exists (select 1 from public.shell_my_units() m, public.hd_config c where c.id = 1 and m.unit = any(c.pilot_flats)))
$$;
create or replace function public.hd_is_staff() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.guards where id = auth.uid() and active)
$$;
create or replace function public.hd_is_hk_sup() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.guards where id = auth.uid() and active and role in ('hk_supervisor','both'))
$$;
-- a ticket the current staff login works on: assigned to them, or to a housekeeping worker (supervisor acts for workers)
create or replace function public.hd_mine_staff(t public.hd_tickets) returns boolean language sql stable security definer set search_path = public as $$
  select (t.assignee->>'kind' = 'staff' and t.assignee->>'id' = auth.uid()::text) or (t.assignee->>'kind' = 'worker' and public.hd_is_hk_sup())
$$;
create or replace function public.hd_admin(p_action text, p_block text) returns boolean language sql stable security definer set search_path = public as $$
  select public.has_permission('helpdesk', p_action, p_block)
$$;
create or replace function public.hd_fy(p_at timestamptz default now()) returns text language sql stable as $$
  select to_char(d, 'YYYY') || '-' || to_char(d + interval '1 year', 'YY') from (select date_trunc('year', (p_at at time zone 'Asia/Kolkata') - interval '3 months')::date d) x
$$;
create or replace function public.hd_sla(p_cat text, p_priority text) returns int language sql stable security definer set search_path = public as $$
  select coalesce((select (c.sla->>p_priority)::int from public.hd_categories c where c.id = p_cat), (select (sla->>p_priority)::int from public.hd_config where id = 1), 72)
$$;
create or replace function public.hd_cat_name(p_cat text) returns text language sql stable security definer set search_path = public as $$
  select coalesce((select name from public.hd_categories where id = p_cat), p_cat)
$$;
create or replace function public.hd_sub_name(p_cat text, p_sub text) returns text language sql stable security definer set search_path = public as $$
  select (select s->>'en' from public.hd_categories c, jsonb_array_elements(c.subcats) s where c.id = p_cat and s->>'k' = p_sub limit 1)
$$;
-- who sits at an escalation level for a ticket
create or replace function public.hd_level_users(t public.hd_tickets, p_level int) returns uuid[] language sql stable security definer set search_path = public as $$
  select case coalesce((select levels->>(p_level - 1) from public.hd_config where id = 1), '')
    when 'assignee' then case when t.assignee->>'kind' in ('staff','member') then array[(t.assignee->>'id')::uuid]
                              when t.assignee->>'kind' = 'worker' then array(select id from public.guards where active and role in ('hk_supervisor','both')) else '{}'::uuid[] end
    when '' then '{}'::uuid[]
    else array(select distinct a.user_id from public.acl_assign a where a.role_id = (select levels->>(p_level - 1) from public.hd_config where id = 1)
                and a.revoked_at is null and a.start_on <= public.acl_today() and (a.end_on is null or a.end_on >= public.acl_today())
                and (a.block is null or a.block = coalesce(t.area_block, t.block))) end
$$;
create or replace function public.hd_push(t public.hd_tickets, p_users uuid[], p_title text, p_body text, p_title_gu text, p_body_gu text, p_url text default 'events.html?app=helpdesk') returns void
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(cardinality(p_users), 0) = 0 then return; end if;
  perform public.gate_push(t.block, t.flat, p_users, p_title, p_body, p_title_gu, p_body_gu, 'hd-' || t.id, p_url || case when p_url like '%?%' then '&' else '?' end || 'hd=' || t.id, false);
exception when others then null;
end $$;
create or replace function public.hd_unit_users(t public.hd_tickets) returns uuid[] language sql stable security definer set search_path = public as $$
  select array(select distinct user_id from public.res_people where block = t.block and flat = t.flat and status = 'active' and role is not null and user_id is not null)
$$;
create or replace function public.hd_log(p_id uuid, p_who text, p_body text, p_internal boolean default false, p_photo text default null) returns void language sql security definer set search_path = public as $$
  insert into public.hd_comments (ticket_id, by_name, who, body, internal, photo) values (p_id, coalesce(public.res_my_name(), 'System'), p_who, left(p_body, 1000), p_internal, p_photo)
$$;
-- notification inbox: Helpdesk alerts are their own module; never muted when a safety item escalates (tag hd-…)
do $$ declare s text; begin
  s := pg_get_functiondef('public.notif_module(text)'::regprocedure);
  if s not like '%hd-%' then
    s := replace(s, $a$when p_tag like 'staff-%' then 'staff'$a$, $a$when p_tag like 'staff-%' then 'staff' when p_tag like 'hd-%' then 'helpdesk'$a$);
    execute s;
  end if;
end $$;

-- the row the apps show
create or replace function public.hd_row(t public.hd_tickets, p_full boolean default false) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', t.id, 'no', t.no, 'unit', public.acc_unit_key(t.block, t.flat), 'block', t.block, 'flat', t.flat, 'kind', t.kind,
    'category', t.category, 'cat_name', public.hd_cat_name(t.category), 'subcat', t.subcat, 'sub_name', public.hd_sub_name(t.category, t.subcat),
    'area_block', t.area_block, 'floor', t.floor, 'area', t.area, 'society_wide', t.society_wide, 'description', t.description, 'media', t.media, 'visit_pref', t.visit_pref,
    'priority', t.priority, 'safety', t.safety, 'status', t.status, 'hold_reason', t.hold_reason, 'eta', t.eta,
    'assignee', case when t.assignee is null then null else jsonb_build_object('kind', t.assignee->>'kind', 'name', t.assignee->>'name') || case when p_full then jsonb_build_object('id', t.assignee->>'id') else '{}' end end,
    'sla_hours', t.sla_hours, 'due_at', t.due_at, 'level', t.level, 'overdue', t.status in ('new','assigned','in_progress','on_hold') and t.due_at < now(),
    'before_photo', t.before_photo, 'after_photo', t.after_photo, 'resolution', t.resolution, 'rating', t.rating, 'rating_note', t.rating_note,
    'metoo', t.metoo, 'reopened', t.reopened, 'raised_by', t.raised_by_name, 'created_at', t.created_at, 'resolved_at', t.resolved_at, 'closed_at', t.closed_at,
    'bill_id', t.bill_id, 'task_ref', t.task_ref)
$$;
create or replace function public.hd_thread(p_id uuid, p_internal boolean) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('at', c.at, 'by', c.by_name, 'who', c.who, 'body', c.body, 'photo', c.photo, 'internal', c.internal) order by c.at), '[]')
    from public.hd_comments c where c.ticket_id = p_id and (p_internal or not c.internal)
$$;
create or replace function public.hd_cats_json() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'name_gu', name_gu, 'icon', icon, 'dept', dept, 'subcats', subcats, 'priority', priority, 'sla', sla,
           'assignee', assignee, 'active', active, 'sort', sort) order by sort, name), '[]') from public.hd_categories
$$;

-- residents may see: their own flat's tickets, and open common-area tickets of their block (or society-wide)
create or replace function public.hd_can_see(t public.hd_tickets) returns boolean language sql stable security definer set search_path = public as $$
  select public.hd_admin('view', coalesce(t.area_block, t.block)) or public.hd_mine_staff(t)
      or exists (select 1 from public.shell_my_units() m where m.block = t.block and m.flat = t.flat)
      or (t.kind = 'common' and t.status not in ('cancelled') and (t.society_wide or exists (select 1 from public.shell_my_units() m where m.block = t.area_block)))
$$;

-- storage: path = <uid or 'vendor-'token>/<ticket or 'new'>/<file>
create or replace function public.hd_file_ok(p_name text, p_write boolean) returns boolean language sql stable security definer set search_path = public as $$
  select case when p_write then split_part(p_name, '/', 1) = auth.uid()::text and (public.hd_pilot() or public.hd_is_staff())
              else split_part(p_name, '/', 1) = auth.uid()::text
                   or exists (select 1 from public.hd_tickets t where (t.media @> jsonb_build_array(jsonb_build_object('path', p_name)) or t.before_photo = p_name or t.after_photo = p_name
                                 or exists (select 1 from public.hd_comments c where c.ticket_id = t.id and c.photo = p_name)) and public.hd_can_see(t)) end
$$;
revoke all on function public.hd_file_ok(text, boolean) from public, anon;
grant execute on function public.hd_file_ok(text, boolean) to authenticated;
drop policy if exists hd_insert on storage.objects;
drop policy if exists hd_read on storage.objects;
create policy hd_insert on storage.objects for insert to authenticated with check (bucket_id = 'helpdesk' and public.hd_file_ok(name, true));
create policy hd_read on storage.objects for select to authenticated using (bucket_id = 'helpdesk' and public.hd_file_ok(name, false));
-- vendors (no login): one after photo through their link, only while the ticket is open
create or replace function public.hd_vendor_file_ok(p_name text) returns boolean language sql stable security definer set search_path = public as $$
  select p_name ~ '^vendor-[A-Za-z0-9]{24,}/[0-9a-f-]{36}/[A-Za-z0-9._-]{1,80}$'
     and exists (select 1 from public.hd_tickets t where t.vendor_token = substr(split_part(p_name, '/', 1), 8) and t.id::text = split_part(p_name, '/', 2)
                  and t.status in ('assigned','in_progress','on_hold') and t.assignee->>'kind' = 'vendor')
$$;
revoke all on function public.hd_vendor_file_ok(text) from public;
grant execute on function public.hd_vendor_file_ok(text) to anon, authenticated;
drop policy if exists hd_vendor_insert on storage.objects;
create policy hd_vendor_insert on storage.objects for insert to anon with check (bucket_id = 'helpdesk' and public.hd_vendor_file_ok(name));

-- ---------- residents ----------
create or replace function public.hd_res_home() returns json language plpgsql stable security definer set search_path = public as $$
declare cfg public.hd_config;
begin
  if not public.hd_pilot() then return json_build_object('pilot_ok', false); end if;
  select * into cfg from public.hd_config where id = 1;
  return json_build_object('pilot_ok', true, 'server_now', now(),
    'cats', (select coalesce(jsonb_agg(c) filter (where (c->>'active')::boolean), '[]') from jsonb_array_elements(public.hd_cats_json()) c),
    'areas', cfg.society_areas, 'reopen_days', cfg.reopen_days,
    'units', (select coalesce(json_agg(json_build_object('unit', m.unit, 'block', m.block, 'flat', m.flat)), '[]') from public.shell_my_units() m),
    'mine', (select coalesce(jsonb_agg(public.hd_row(t) || jsonb_build_object('mine_raised', t.user_id = auth.uid(),
                 'thread', public.hd_thread(t.id, false)) order by (t.status in ('resolved','closed','cancelled')), t.created_at desc), '[]')
               from public.hd_tickets t where exists (select 1 from public.shell_my_units() m where m.block = t.block and m.flat = t.flat) and t.created_at > now() - interval '18 months'),
    'block', (select coalesce(jsonb_agg(public.hd_row(t) || jsonb_build_object('metoo_me', exists (select 1 from public.hd_metoo x where x.ticket_id = t.id and x.user_id = auth.uid()))
                 order by t.metoo desc, t.created_at desc), '[]')
               from public.hd_tickets t where t.kind = 'common' and t.status in ('new','assigned','in_progress','on_hold')
                and not exists (select 1 from public.shell_my_units() m where m.block = t.block and m.flat = t.flat)
                and (t.society_wide or exists (select 1 from public.shell_my_units() m where m.block = t.area_block))));
end $$;

create or replace function public.hd_raise(p jsonb) returns json language plpgsql security definer set search_path = public as $$
#variable_conflict use_variable
declare bad jsonb := '[]'; u text := upper(trim(coalesce(p->>'unit', ''))); b text; f text; cat public.hd_categories; sub jsonb; t public.hd_tickets;
        k text := p->>'kind'; pri text; fy text; n int; me text; m jsonb := coalesce(p->'media', '[]'); dues jsonb; cfg public.hd_config; safe boolean;
begin
  if not public.hd_pilot() then raise exception 'The helpdesk is being tested with a few flats right now. Please contact the committee.' using hint = 'hdPilot'; end if;
  select * into cfg from public.hd_config where id = 1;
  if u = '' and (select count(*) from public.shell_my_units()) = 1 then u := (select unit from public.shell_my_units() limit 1); end if;
  select m2.block, m2.flat into b, f from public.shell_my_units() m2 where m2.unit = u;
  if b is null then bad := bad || jsonb_build_array(jsonb_build_object('f', 'unit', 'm', 'Choose your flat. Only approved members of a flat can raise a complaint for it.')); end if;
  if coalesce(k, '') not in ('flat','common') then bad := bad || jsonb_build_array(jsonb_build_object('f', 'kind', 'm', 'Choose where the problem is: inside my flat, or a common area.')); end if;
  select * into cat from public.hd_categories where id = p->>'category' and active;
  if cat.id is null then bad := bad || jsonb_build_array(jsonb_build_object('f', 'category', 'm', 'Choose a category, e.g. Plumbing or Lift.'));
  else
    select s into sub from jsonb_array_elements(cat.subcats) s where s->>'k' = p->>'subcat';
    if sub is null then bad := bad || jsonb_build_array(jsonb_build_object('f', 'subcat', 'm', 'Choose what exactly is wrong (sub-category).')); end if;
  end if;
  if k = 'common' and coalesce(nullif(trim(p->>'area'), ''), '') = '' then bad := bad || jsonb_build_array(jsonb_build_object('f', 'area', 'm', 'Write where it is, e.g. "E block lift lobby, 5th floor" or choose a society area.')); end if;
  if k = 'common' and not coalesce((p->>'society_wide')::boolean, false) and coalesce(p->>'area_block', '') !~ '^[A-I]$' then
    bad := bad || jsonb_build_array(jsonb_build_object('f', 'area_block', 'm', 'Choose the block, or tick "whole society area" for places like the gate or garden.')); end if;
  if length(trim(coalesce(p->>'description', ''))) < 10 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'description', 'm', 'Describe the problem in a few words (at least 10 letters), so staff know what to bring.')); end if;
  if length(coalesce(p->>'description', '')) > 2000 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'description', 'm', 'Please keep it under 2,000 letters.')); end if;
  if jsonb_typeof(m) <> 'array' or jsonb_array_length(m) > 3
     or (select count(*) from jsonb_array_elements(m) x where x->>'type' = 'video') > 1
     or ((select count(*) from jsonb_array_elements(m) x where x->>'type' = 'video') = 1 and jsonb_array_length(m) > 1)
     or exists (select 1 from jsonb_array_elements(m) x where split_part(x->>'path', '/', 1) <> auth.uid()::text) then
    bad := bad || jsonb_build_array(jsonb_build_object('f', 'media', 'm', 'Add up to 3 photos, or one video of up to 30 seconds (not both).')); end if;
  if jsonb_array_length(bad) > 0 then raise exception 'Please correct the % field(s) marked in red.', jsonb_array_length(bad) using hint = 'bFields', detail = bad::text; end if;
  safe := coalesce((sub->>'safety')::boolean, false);
  -- optional: defaulters cannot raise new flat complaints, never for safety items
  if cfg.block_defaulters and k = 'flat' and not safe then
    dues := public.notice_dues(b, f);
    if coalesce((dues->>'out')::numeric, 0) > 0 and coalesce((dues->>'days')::int, 0) >= cfg.defaulter_days then
      raise exception 'New complaints inside the flat are paused while maintenance of ₹% is overdue. Safety problems (lift, fire, leakage, electrical hazard) can always be raised. Please contact the office.', (dues->>'out')
        using hint = 'hdDefaulter'; end if;
  end if;
  pri := case when safe then 'urgent' else cat.priority end;
  fy := public.hd_fy();
  insert into public.hd_seq as q (fy, n) values (fy, 1) on conflict on constraint hd_seq_pkey do update set n = q.n + 1 returning q.n into n;
  me := public.res_my_name();
  insert into public.hd_tickets (no, block, flat, user_id, raised_by_name, kind, category, subcat, area_block, floor, area, society_wide, description, media, visit_pref,
                                 priority, safety, sla_hours, due_at, assignee, status, assigned_at)
  values ('SS/HD/' || fy || '/' || lpad(n::text, 4, '0'), b, f, auth.uid(), me, k, cat.id, sub->>'k',
          case when k = 'common' and not coalesce((p->>'society_wide')::boolean, false) then p->>'area_block' when k = 'flat' then b end,
          nullif(trim(p->>'floor'), ''), case when k = 'common' then trim(p->>'area') end, k = 'common' and coalesce((p->>'society_wide')::boolean, false),
          trim(p->>'description'), m, case when k = 'flat' then nullif(trim(p->>'visit_pref'), '') end,
          pri, safe, public.hd_sla(cat.id, pri), now() + make_interval(hours => public.hd_sla(cat.id, pri)), cat.assignee,
          case when cat.assignee is not null then 'assigned' else 'new' end, case when cat.assignee is not null then now() end)
  returning * into t;
  perform public.hd_log(t.id, 'system', 'Raised by ' || coalesce(me, 'a resident') || case when cat.assignee is not null then ' · auto-assigned to ' || (cat.assignee->>'name') else '' end);
  -- alerts: assignee (level 1) and the helpdesk team; safety items go to the whole first two levels at once
  perform public.hd_push(t, public.hd_level_users(t, 1), case when safe then '🚨 ' else '🛠️ ' end || 'Complaint ' || t.no,
          format('%s – %s (%s)', public.hd_cat_name(t.category), coalesce(public.hd_sub_name(t.category, t.subcat), ''), coalesce(t.area, public.acc_unit_key(t.block, t.flat))),
          '🛠️ ફરિયાદ ' || t.no, format('%s (%s)', public.hd_cat_name(t.category), coalesce(t.area, public.acc_unit_key(t.block, t.flat))), 'index.html');
  perform public.hd_push(t, array(select distinct a.user_id from public.acl_assign a join public.acl_roles r on r.id = a.role_id
            where a.revoked_at is null and a.start_on <= public.acl_today() and (a.end_on is null or a.end_on >= public.acl_today())
              and (r.is_super or coalesce((r.perms->'helpdesk'->>'edit')::boolean, false)) and (not r.block_scoped or a.block = coalesce(t.area_block, t.block) or safe)),
          case when safe then '🚨 Safety complaint ' else '🛠️ New complaint ' end || t.no,
          format('%s · %s – %s', public.acc_unit_key(t.block, t.flat), public.hd_cat_name(t.category), coalesce(public.hd_sub_name(t.category, t.subcat), '')),
          '🛠️ નવી ફરિયાદ ' || t.no, format('%s · %s', public.acc_unit_key(t.block, t.flat), public.hd_cat_name(t.category)), 'admin.html');
  return json_build_object('id', t.id, 'no', t.no, 'status', t.status, 'due_at', t.due_at);
end $$;

create or replace function public.hd_metoo_toggle(p_id uuid) returns json language plpgsql security definer set search_path = public as $$
declare t public.hd_tickets; on_ boolean;
begin
  select * into t from public.hd_tickets where id = p_id;
  if t.id is null or t.kind <> 'common' or t.status not in ('new','assigned','in_progress','on_hold') or not public.hd_pilot() or not public.hd_can_see(t) then
    raise exception 'This complaint is closed or not in your block.' using hint = 'hdGone'; end if;
  if exists (select 1 from public.shell_my_units() m where m.block = t.block and m.flat = t.flat) then raise exception 'Your flat raised this complaint already.' using hint = 'hdOwn'; end if;
  if exists (select 1 from public.hd_metoo where ticket_id = p_id and user_id = auth.uid()) then delete from public.hd_metoo where ticket_id = p_id and user_id = auth.uid(); on_ := false;
  else insert into public.hd_metoo (ticket_id, user_id, unit) values (p_id, auth.uid(), (select unit from public.shell_my_units() limit 1)); on_ := true; end if;
  update public.hd_tickets set metoo = (select count(*) from public.hd_metoo where ticket_id = p_id) where id = p_id returning * into t;
  return json_build_object('on', on_, 'metoo', t.metoo);
end $$;

create or replace function public.hd_comment(p_id uuid, p_body text, p_photo text default null, p_internal boolean default false) returns json language plpgsql security definer set search_path = public as $$
declare t public.hd_tickets; who text;
begin
  select * into t from public.hd_tickets where id = p_id;
  if t.id is null then raise exception 'Complaint not found.' using hint = 'hdGone'; end if;
  if length(trim(coalesce(p_body, ''))) < 2 then raise exception 'Write a message first.' using hint = 'hdMsg'; end if;
  if length(p_body) > 1000 then raise exception 'Please keep the message under 1,000 letters.' using hint = 'hdMsg'; end if;
  if p_photo is not null and split_part(p_photo, '/', 1) <> auth.uid()::text then raise exception 'Photo not accepted.' using hint = 'hdMsg'; end if;
  who := case when public.hd_admin('edit', coalesce(t.area_block, t.block)) then 'committee' when public.hd_mine_staff(t) then 'staff'
              when exists (select 1 from public.shell_my_units() m where m.block = t.block and m.flat = t.flat) then 'resident' end;
  if who is null then raise exception 'Only the flat, the staff on it or the committee can write here.' using hint = 'denied'; end if;
  if t.status in ('closed','cancelled') and who = 'resident' then raise exception 'This complaint is closed. Raise a new one if the problem is back.' using hint = 'hdGone'; end if;
  insert into public.hd_comments (ticket_id, by_name, who, body, photo, internal) values (p_id, public.res_my_name(), who, trim(p_body), p_photo, p_internal and who = 'committee');
  update public.hd_tickets set updated_at = now() where id = p_id;
  if not (p_internal and who = 'committee') then
    if who = 'resident' then perform public.hd_push(t, public.hd_level_users(t, 1), '💬 ' || t.no, left(trim(p_body), 120), '💬 ' || t.no, left(trim(p_body), 120), 'index.html');
    else perform public.hd_push(t, array(select u from unnest(public.hd_unit_users(t)) u where u <> auth.uid()), '💬 Update on ' || t.no, left(trim(p_body), 120), '💬 ' || t.no || ' અપડેટ', left(trim(p_body), 120)); end if;
  end if;
  return json_build_object('ok', true);
end $$;

-- the flat confirms (rates) or reopens a resolved complaint
create or replace function public.hd_confirm(p_id uuid, p_ok boolean, p_rating int, p_note text) returns json language plpgsql security definer set search_path = public as $$
declare t public.hd_tickets; cfg public.hd_config;
begin
  select * into t from public.hd_tickets where id = p_id for update;
  select * into cfg from public.hd_config where id = 1;
  if t.id is null or not exists (select 1 from public.shell_my_units() m where m.block = t.block and m.flat = t.flat) then raise exception 'Only the flat that raised it can confirm it.' using hint = 'denied'; end if;
  if t.status <> 'resolved' then raise exception 'You can confirm or reopen only after the staff mark it resolved.' using hint = 'hdGone'; end if;
  if p_ok then
    if p_rating is null or p_rating not between 1 and 5 then raise exception 'Please choose 1 to 5 stars.' using hint = 'hdRating'; end if;
    update public.hd_tickets set status = 'closed', closed_at = now(), rating = p_rating, rating_note = nullif(trim(p_note), ''), updated_at = now() where id = p_id;
    perform public.hd_log(p_id, 'resident', format('Confirmed fixed · %s★%s', p_rating, coalesce(' – ' || nullif(trim(p_note), ''), '')));
    return json_build_object('status', 'closed');
  end if;
  if t.resolved_at < now() - make_interval(days => cfg.reopen_days) then raise exception 'It is more than % days since it was resolved. Please raise a new complaint.', cfg.reopen_days using hint = 'hdLate'; end if;
  if length(trim(coalesce(p_note, ''))) < 5 then raise exception 'Please write what is still wrong (at least 5 letters).' using hint = 'hdReason'; end if;
  update public.hd_tickets set status = case when assignee is null then 'new' else 'assigned' end, reopened = reopened + 1, resolved_at = null,
         due_at = now() + make_interval(hours => sla_hours), level = 1, escalated_at = null, updated_at = now() where id = p_id returning * into t;
  perform public.hd_log(p_id, 'resident', 'Reopened: ' || trim(p_note));
  perform public.hd_push(t, public.hd_level_users(t, 1), '↩️ Reopened ' || t.no, trim(p_note), '↩️ ફરી ખોલી ' || t.no, trim(p_note), 'index.html');
  return json_build_object('status', t.status);
end $$;

create or replace function public.hd_cancel(p_id uuid, p_reason text) returns json language plpgsql security definer set search_path = public as $$
declare t public.hd_tickets;
begin
  select * into t from public.hd_tickets where id = p_id for update;
  if t.id is null or not exists (select 1 from public.shell_my_units() m where m.block = t.block and m.flat = t.flat) then raise exception 'Only the flat that raised it can withdraw it.' using hint = 'denied'; end if;
  if t.status not in ('new','assigned') then raise exception 'Work has started; please write a message to the staff instead.' using hint = 'hdGone'; end if;
  update public.hd_tickets set status = 'cancelled', closed_at = now(), updated_at = now() where id = p_id;
  perform public.hd_log(p_id, 'resident', 'Withdrawn' || coalesce(': ' || nullif(trim(p_reason), ''), ''));
  return json_build_object('status', 'cancelled');
end $$;

-- ---------- staff (guard / housekeeping-supervisor app) ----------
create or replace function public.hd_staff_home() returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.hd_is_staff() or not public.mod_on('helpdesk') then return json_build_object('on', false); end if;
  return json_build_object('on', true, 'server_now', now(),
    'tickets', (select coalesce(jsonb_agg(public.hd_row(t) || jsonb_build_object('thread', public.hd_thread(t.id, false), 'for_worker', case when t.assignee->>'kind' = 'worker' then t.assignee->>'name' end)
                 order by (t.status = 'on_hold'), t.safety desc, t.due_at), '[]')
               from public.hd_tickets t where t.status in ('assigned','in_progress','on_hold') and public.hd_mine_staff(t)),
    'done_today', (select count(*) from public.hd_tickets t where public.hd_mine_staff(t) and t.resolved_at >= date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'));
end $$;

-- start / hold / resolve. Staff and vendors must add a before and an after photo to resolve; the committee may resolve with a note.
create or replace function public.hd_work(p_id uuid, p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare t public.hd_tickets; a text := p->>'action'; adm boolean; bad jsonb := '[]'; who text;
begin
  select * into t from public.hd_tickets where id = p_id for update;
  if t.id is null then raise exception 'Complaint not found.' using hint = 'hdGone'; end if;
  adm := public.hd_admin('edit', coalesce(t.area_block, t.block));
  if not (adm or public.hd_mine_staff(t)) then raise exception 'This complaint is not assigned to you.' using hint = 'denied'; end if;
  who := case when adm then 'committee' else 'staff' end;
  if t.status not in ('new','assigned','in_progress','on_hold') then raise exception 'This complaint is already %.', replace(t.status, '_', ' ') using hint = 'hdGone'; end if;
  if a = 'start' then
    update public.hd_tickets set status = 'in_progress', started_at = coalesce(started_at, now()), hold_reason = null,
           eta = coalesce((p->>'eta')::timestamptz, eta), before_photo = coalesce(nullif(p->>'before_photo', ''), before_photo), updated_at = now() where id = p_id returning * into t;
    perform public.hd_log(p_id, who, 'Work started' || coalesce(' · expected by ' || to_char(t.eta at time zone 'Asia/Kolkata', 'DD-Mon HH12:MI am'), ''));
    perform public.hd_push(t, public.hd_unit_users(t), '🔧 Work started on ' || t.no, coalesce('Expected by ' || to_char(t.eta at time zone 'Asia/Kolkata', 'DD-Mon HH12:MI am'), 'The staff are on it.'),
            '🔧 ' || t.no || ' પર કામ શરૂ', 'સ્ટાફ કામ કરે છે.');
  elsif a = 'hold' then
    if length(trim(coalesce(p->>'reason', ''))) < 5 then raise exception 'Please write why it is on hold (at least 5 letters), e.g. "waiting for spare part".' using hint = 'hdReason'; end if;
    update public.hd_tickets set status = 'on_hold', hold_reason = trim(p->>'reason'), eta = coalesce((p->>'eta')::timestamptz, eta), updated_at = now() where id = p_id returning * into t;
    perform public.hd_log(p_id, who, 'On hold: ' || t.hold_reason);
    perform public.hd_push(t, public.hd_unit_users(t), '⏸️ ' || t.no || ' on hold', t.hold_reason, '⏸️ ' || t.no || ' રોકાયેલ', t.hold_reason);
  elsif a = 'resolve' then
    if not adm then
      if coalesce(nullif(p->>'before_photo', ''), t.before_photo) is null then bad := bad || jsonb_build_array(jsonb_build_object('f', 'before_photo', 'm', 'Take a photo before the work.')); end if;
      if coalesce(p->>'after_photo', '') = '' then bad := bad || jsonb_build_array(jsonb_build_object('f', 'after_photo', 'm', 'Take a photo after the work.')); end if;
    end if;
    if length(trim(coalesce(p->>'note', ''))) < 3 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'note', 'm', 'Write what was done, e.g. "Washer replaced".')); end if;
    if jsonb_array_length(bad) > 0 then raise exception 'Please correct the % field(s) marked in red.', jsonb_array_length(bad) using hint = 'bFields', detail = bad::text; end if;
    update public.hd_tickets set status = 'resolved', resolved_at = now(), resolution = trim(p->>'note'), hold_reason = null,
           before_photo = coalesce(nullif(p->>'before_photo', ''), before_photo), after_photo = coalesce(nullif(p->>'after_photo', ''), after_photo), updated_at = now() where id = p_id returning * into t;
    perform public.hd_log(p_id, who, 'Resolved: ' || t.resolution);
    perform public.hd_push(t, public.hd_unit_users(t), '✅ ' || t.no || ' resolved', 'Please confirm it is fixed, or reopen it within ' || (select reopen_days from public.hd_config where id = 1) || ' days.',
            '✅ ' || t.no || ' ઉકેલાઈ', 'કૃપા કરીને ખાતરી કરો અથવા ફરી ખોલો.');
  else raise exception 'Unknown action.' using hint = 'hdAction'; end if;
  return json_build_object('status', t.status);
end $$;

-- ---------- committee ----------
create or replace function public.hd_assignees() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'staff', (select coalesce(jsonb_agg(jsonb_build_object('kind', 'staff', 'id', g.id, 'name', g.name, 'sub', case g.role when 'guard' then 'Guard' when 'hk_supervisor' then 'Housekeeping supervisor' else 'Guard + housekeeping' end) order by g.name), '[]')
                from public.guards g where g.active),
    'worker', (select coalesce(jsonb_agg(jsonb_build_object('kind', 'worker', 'id', w.id, 'name', w.name, 'sub', 'Housekeeping (through the supervisor)') order by w.sort, w.name), '[]')
                from public.hk_workers w where w.active),
    'vendor', (select coalesce(jsonb_agg(jsonb_build_object('kind', 'vendor', 'id', v.id, 'name', v.name, 'sub', 'Vendor · WhatsApp link', 'phone', v.phone is not null) order by v.name), '[]')
                from public.bill_vendors v where v.active),
    'member', (select coalesce(jsonb_agg(jsonb_build_object('kind', 'member', 'id', x.user_id, 'name', public.acl_user_name(x.user_id), 'sub', 'Committee') order by public.acl_user_name(x.user_id)), '[]')
                from (select distinct user_id from public.acl_assign where revoked_at is null and start_on <= public.acl_today() and (end_on is null or end_on >= public.acl_today())) x))
$$;

create or replace function public.hd_admin_home() returns json language plpgsql stable security definer set search_path = public as $$
declare fy_start timestamptz := (make_date(extract(year from (now() at time zone 'Asia/Kolkata') - interval '3 months')::int, 4, 1))::timestamp at time zone 'Asia/Kolkata';
begin
  if not public.can_view('helpdesk') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return json_build_object('server_now', now(), 'module_on', public.mod_on('helpdesk'), 'can_edit', public.has_permission('helpdesk', 'edit', null),
    'cfg', (select to_jsonb(c) from public.hd_config c where id = 1), 'cats', public.hd_cats_json(), 'assignees', public.hd_assignees(),
    'tickets', (select coalesce(jsonb_agg(public.hd_row(t, true) order by (t.status in ('resolved','closed','cancelled')), t.safety desc, t.due_at nulls last), '[]')
                  from public.hd_tickets t where public.hd_admin('view', coalesce(t.area_block, t.block)) and (t.status in ('new','assigned','in_progress','on_hold','resolved') or t.created_at > now() - interval '120 days')),
    'counts', (select json_build_object('open', count(*) filter (where status in ('new','assigned','in_progress','on_hold')),
                      'overdue', count(*) filter (where status in ('new','assigned','in_progress','on_hold') and due_at < now()),
                      'unassigned', count(*) filter (where status = 'new'), 'escalated', count(*) filter (where status in ('new','assigned','in_progress','on_hold') and level > 1),
                      'resolved_wait', count(*) filter (where status = 'resolved'),
                      'sla_pct', round(100.0 * count(*) filter (where resolved_at is not null and resolved_at <= created_at + make_interval(hours => sla_hours)) / nullif(count(*) filter (where resolved_at is not null), 0)),
                      'rating', round(avg(rating) filter (where rating is not null), 1))
                 from public.hd_tickets where created_at >= fy_start or status in ('new','assigned','in_progress','on_hold')));
end $$;

create or replace function public.hd_admin_get(p_id uuid) returns json language plpgsql stable security definer set search_path = public as $$
declare t public.hd_tickets;
begin
  select * into t from public.hd_tickets where id = p_id;
  if t.id is null or not public.hd_admin('view', coalesce(t.area_block, t.block)) then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return (public.hd_row(t, true) || jsonb_build_object('thread', public.hd_thread(t.id, true), 'vendor_link', t.vendor_token is not null,
     'metoo_units', (select coalesce(jsonb_agg(unit order by at), '[]') from public.hd_metoo where ticket_id = t.id),
     'dues', public.notice_dues(t.block, t.flat)->'out',
     'bill', (select jsonb_build_object('id', b.id, 'no', b.bill_no, 'status', b.status, 'vendor', (select name from public.bill_vendors v where v.id = b.vendor_id)) from public.bills b where b.id = t.bill_id)))::json;
end $$;

create or replace function public.hd_assign(p_id uuid, p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare t public.hd_tickets; asg jsonb := p->'assignee'; nm text; pri text := coalesce(p->>'priority', ''); changed text := '';
begin
  select * into t from public.hd_tickets where id = p_id for update;
  if t.id is null or not public.hd_admin('edit', coalesce(t.area_block, t.block)) then raise exception 'Only the helpdesk team can assign complaints.' using hint = 'denied'; end if;
  if t.status in ('resolved','closed','cancelled') then raise exception 'This complaint is already %.', t.status using hint = 'hdGone'; end if;
  if pri <> '' and pri not in ('low','medium','high','urgent') then raise exception 'Choose a priority.' using hint = 'hdPriority'; end if;
  if asg is not null and jsonb_typeof(asg) = 'object' then
    nm := case asg->>'kind'
      when 'staff' then (select name from public.guards where id::text = asg->>'id' and active)
      when 'worker' then (select name from public.hk_workers where id::text = asg->>'id' and active)
      when 'vendor' then (select name from public.bill_vendors where id::text = asg->>'id' and active)
      when 'member' then (select public.acl_user_name(user_id) from public.acl_assign where user_id::text = asg->>'id' and revoked_at is null limit 1) end;
    if nm is null then raise exception 'Choose who will work on it from the list.' using hint = 'hdAssignee'; end if;
    asg := jsonb_build_object('kind', asg->>'kind', 'id', asg->>'id', 'name', nm);
    if t.assignee is distinct from asg then changed := 'Assigned to ' || nm; end if;
  else asg := t.assignee; end if;
  if pri <> '' and pri <> t.priority then changed := concat_ws(' · ', nullif(changed, ''), 'Priority ' || pri); end if;
  update public.hd_tickets set assignee = asg, priority = coalesce(nullif(pri, ''), priority),
         sla_hours = case when pri <> '' and pri <> priority then public.hd_sla(category, pri) else sla_hours end,
         due_at = case when pri <> '' and pri <> priority then created_at + make_interval(hours => public.hd_sla(category, pri)) else due_at end,
         eta = coalesce((p->>'eta')::timestamptz, eta),
         status = case when asg is not null and status = 'new' then 'assigned' else status end, assigned_at = case when asg is not null then coalesce(assigned_at, now()) end,
         vendor_token = case when asg->>'kind' = 'vendor' then coalesce(vendor_token, encode(extensions.gen_random_bytes(18), 'hex')) else null end, updated_at = now()
   where id = p_id returning * into t;
  if changed <> '' then
    perform public.hd_log(p_id, 'committee', changed);
    if t.assignee->>'kind' <> 'vendor' then perform public.hd_push(t, public.hd_level_users(t, 1), '🛠️ Assigned to you: ' || t.no, format('%s – %s', public.hd_cat_name(t.category), coalesce(t.area, public.acc_unit_key(t.block, t.flat))),
              '🛠️ તમને સોંપાઈ: ' || t.no, public.hd_cat_name(t.category), 'index.html'); end if;
    perform public.hd_push(t, public.hd_unit_users(t), '👷 ' || t.no || ' assigned', 'Assigned to ' || (t.assignee->>'name'), '👷 ' || t.no || ' સોંપાઈ', t.assignee->>'name');
  end if;
  return public.hd_admin_get(p_id);
end $$;

-- WhatsApp text with the vendor's private link (the app opens wa.me with it)
create or replace function public.hd_vendor_msg(p_id uuid, p_base text) returns json language plpgsql security definer set search_path = public as $$
declare t public.hd_tickets; ph text;
begin
  select * into t from public.hd_tickets where id = p_id;
  if t.id is null or not public.hd_admin('edit', coalesce(t.area_block, t.block)) then raise exception 'Not allowed.' using hint = 'denied'; end if;
  if t.assignee->>'kind' <> 'vendor' or t.vendor_token is null then raise exception 'Assign a vendor first.' using hint = 'hdAssignee'; end if;
  select regexp_replace(coalesce(phone, ''), '\D', '', 'g') into ph from public.bill_vendors where id::text = t.assignee->>'id';
  perform public.hd_log(p_id, 'committee', 'WhatsApp link sent to ' || (t.assignee->>'name'), true);
  return json_build_object('phone', case when length(ph) = 10 then '91' || ph when length(ph) >= 11 then ph end,
    'text', format(E'Serenity Space – complaint %s\n%s – %s\nPlace: %s\n%s\n\nOpen to see photos and mark it done (after photo needed):\n%s',
                   t.no, public.hd_cat_name(t.category), coalesce(public.hd_sub_name(t.category, t.subcat), ''), coalesce(t.area, public.acc_unit_key(t.block, t.flat)) || coalesce(', floor ' || t.floor, ''),
                   left(t.description, 300), rtrim(p_base, '/') || '/hdv.html?t=' || t.vendor_token));
end $$;

-- vendor page (no login)
create or replace function public.hd_vendor_get(p_token text) returns json language sql stable security definer set search_path = public as $$
  select case when t.id is null then json_build_object('ok', false) else json_build_object('ok', true, 'id', t.id, 'no', t.no, 'cat', public.hd_cat_name(t.category), 'sub', public.hd_sub_name(t.category, t.subcat),
    'place', coalesce(t.area, public.acc_unit_key(t.block, t.flat)) || coalesce(', floor ' || t.floor, ''), 'description', t.description, 'visit_pref', t.visit_pref,
    'status', t.status, 'priority', t.priority, 'due_at', t.due_at, 'photos', jsonb_array_length(t.media), 'vendor', t.assignee->>'name',
    'society', coalesce((select society_name from public.app_config where id = 1), 'Serenity Space')) end
  from (select 1) x left join public.hd_tickets t on t.vendor_token = p_token and length(p_token) >= 24 and t.assignee->>'kind' = 'vendor' and t.status <> 'cancelled'
$$;
create or replace function public.hd_vendor_done(p_token text, p_note text, p_photo text) returns json language plpgsql security definer set search_path = public as $$
declare t public.hd_tickets;
begin
  select * into t from public.hd_tickets where vendor_token = p_token and length(p_token) >= 24 and assignee->>'kind' = 'vendor' for update;
  if t.id is null then raise exception 'This link is not valid any more. Please ask the society office.' using hint = 'hdGone'; end if;
  if t.status not in ('assigned','in_progress','on_hold') then raise exception 'This complaint is already %.', t.status using hint = 'hdGone'; end if;
  if coalesce(p_photo, '') !~ ('^vendor-' || p_token || '/' || t.id::text || '/') then raise exception 'Please add a photo after the work.' using hint = 'hdAfter'; end if;
  if length(trim(coalesce(p_note, ''))) < 3 then raise exception 'Please write what was done.' using hint = 'hdNote'; end if;
  update public.hd_tickets set status = 'resolved', resolved_at = now(), resolution = trim(p_note), after_photo = p_photo, started_at = coalesce(started_at, now()), updated_at = now() where id = t.id returning * into t;
  insert into public.hd_comments (ticket_id, by_name, who, body, photo) values (t.id, t.assignee->>'name', 'vendor', 'Resolved: ' || t.resolution, p_photo);
  perform public.hd_push(t, public.hd_unit_users(t), '✅ ' || t.no || ' resolved', 'Please confirm it is fixed, or reopen it.', '✅ ' || t.no || ' ઉકેલાઈ', 'કૃપા કરીને ખાતરી કરો.');
  return json_build_object('ok', true);
end $$;
create or replace function public.hd_vendor_sign(p_token text) returns json language sql stable security definer set search_path = public as $$
  select json_build_object('dir', 'vendor-' || p_token || '/' || t.id) from public.hd_tickets t where t.vendor_token = p_token and length(p_token) >= 24 and t.status in ('assigned','in_progress','on_hold')
$$;

create or replace function public.hd_link(p_id uuid, p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare t public.hd_tickets;
begin
  select * into t from public.hd_tickets where id = p_id for update;
  if t.id is null or not public.hd_admin('edit', coalesce(t.area_block, t.block)) then raise exception 'Not allowed.' using hint = 'denied'; end if;
  if p ? 'bill_id' then
    if p->>'bill_id' is not null and not exists (select 1 from public.bills where id::text = p->>'bill_id') then raise exception 'Bill not found.' using hint = 'hdBill'; end if;
    update public.hd_tickets set bill_id = (p->>'bill_id')::uuid, updated_at = now() where id = p_id;
    perform public.hd_log(p_id, 'committee', case when p->>'bill_id' is null then 'Vendor bill unlinked' else 'Vendor bill linked' end, true);
  end if;
  if p ? 'task_ref' then
    update public.hd_tickets set task_ref = nullif(trim(p->>'task_ref'), ''), updated_at = now() where id = p_id;
    perform public.hd_log(p_id, 'committee', 'Committee task: ' || coalesce(nullif(trim(p->>'task_ref'), ''), 'removed'), true);
  end if;
  return public.hd_admin_get(p_id);
end $$;

create or replace function public.hd_bills_pick() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'no', b.bill_no, 'month', b.bill_month, 'status', b.status, 'vendor', v.name) order by b.created_at desc), '[]')
    from (select * from public.bills order by created_at desc limit 200) b left join public.bill_vendors v on v.id = b.vendor_id
   where public.has_permission('helpdesk', 'edit', null)
$$;

create or replace function public.hd_cat_save(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare bad jsonb := '[]'; id_ text := lower(trim(coalesce(p->>'id', ''))); asg jsonb := p->'assignee'; s jsonb; k text;
begin
  if not public.has_permission('helpdesk', 'approve', null) then raise exception 'Only the helpdesk manager or the chairman can change categories.' using hint = 'denied'; end if;
  if id_ !~ '^[a-z_]{2,30}$' then bad := bad || jsonb_build_array(jsonb_build_object('f', 'id', 'm', 'Short code in small letters, e.g. "intercom".')); end if;
  if length(trim(coalesce(p->>'name', ''))) < 2 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'name', 'm', 'Write the category name.')); end if;
  if coalesce(p->>'priority', 'medium') not in ('low','medium','high','urgent') then bad := bad || jsonb_build_array(jsonb_build_object('f', 'priority', 'm', 'Choose a priority.')); end if;
  if jsonb_typeof(coalesce(p->'subcats', '[]')) <> 'array' or jsonb_array_length(coalesce(p->'subcats', '[]')) = 0 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'subcats', 'm', 'Add at least one sub-category.')); end if;
  for s in select * from jsonb_array_elements(coalesce(p->'subcats', '[]')) loop
    if length(trim(coalesce(s->>'en', ''))) < 2 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'subcats', 'm', 'Every sub-category needs an English name.')); exit; end if;
  end loop;
  if p ? 'sla' and p->'sla' is not null and jsonb_typeof(p->'sla') = 'object' then
    foreach k in array array['urgent','high','medium','low'] loop
      if coalesce((p->'sla'->>k)::int, 0) not between 1 and 720 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'sla', 'm', 'SLA hours must be between 1 and 720 for each priority.')); exit; end if;
    end loop;
  end if;
  if asg is not null and jsonb_typeof(asg) = 'object' and not exists (select 1 from jsonb_array_elements(public.hd_assignees()->(asg->>'kind')) x where x->>'id' = asg->>'id') then
    bad := bad || jsonb_build_array(jsonb_build_object('f', 'assignee', 'm', 'Choose the default person from the list.')); end if;
  if jsonb_array_length(bad) > 0 then raise exception 'Please correct the % field(s) marked in red.', jsonb_array_length(bad) using hint = 'bFields', detail = bad::text; end if;
  if asg is not null and jsonb_typeof(asg) = 'object' then
    asg := (select x from jsonb_array_elements(public.hd_assignees()->(asg->>'kind')) x where x->>'id' = asg->>'id');
    asg := jsonb_build_object('kind', asg->>'kind', 'id', asg->>'id', 'name', asg->>'name');
  else asg := null; end if;
  insert into public.hd_categories (id, name, name_gu, icon, dept, subcats, assignee, priority, sla, active, sort, updated_at, updated_by_name)
  values (id_, trim(p->>'name'), nullif(trim(p->>'name_gu'), ''), coalesce(nullif(p->>'icon', ''), '🛠️'), nullif(trim(p->>'dept'), ''),
          (select jsonb_agg(jsonb_build_object('k', coalesce(nullif(x->>'k', ''), 's' || o), 'en', trim(x->>'en'), 'gu', nullif(trim(x->>'gu'), ''), 'safety', coalesce((x->>'safety')::boolean, false)))
             from jsonb_array_elements(p->'subcats') with ordinality z(x, o)),
          asg, coalesce(p->>'priority', 'medium'), case when jsonb_typeof(p->'sla') = 'object' then p->'sla' end, coalesce((p->>'active')::boolean, true), coalesce((p->>'sort')::int, (select c0.sort from public.hd_categories c0 where c0.id = id_), (select max(sort) + 1 from public.hd_categories), 100), now(), public.res_my_name())
  on conflict (id) do update set name = excluded.name, name_gu = excluded.name_gu, icon = excluded.icon, dept = excluded.dept, subcats = excluded.subcats, assignee = excluded.assignee,
         priority = excluded.priority, sla = excluded.sla, active = excluded.active, sort = excluded.sort, updated_at = now(), updated_by_name = excluded.updated_by_name;
  return json_build_object('cats', public.hd_cats_json());
end $$;

create or replace function public.hd_settings(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare bad jsonb := '[]'; k text; x text; c public.hd_config;
begin
  if not public.is_super_admin() then raise exception 'Only the super admin can change helpdesk settings.' using hint = 'denied'; end if;
  if p ? 'sla' then foreach k in array array['urgent','high','medium','low'] loop
    if coalesce((p->'sla'->>k)::int, 0) not between 1 and 720 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'sla_' || k, 'm', 'Between 1 and 720 hours.')); end if; end loop; end if;
  if p ? 'levels' then
    if jsonb_typeof(p->'levels') <> 'array' or jsonb_array_length(p->'levels') not between 1 and 4 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'levels', 'm', 'Choose 1 to 4 escalation levels.'));
    else for x in select jsonb_array_elements_text(p->'levels') loop
      if x <> 'assignee' and not exists (select 1 from public.acl_roles where id = x) then bad := bad || jsonb_build_array(jsonb_build_object('f', 'levels', 'm', 'Each level is "the person assigned" or a committee role.')); exit; end if; end loop; end if;
  end if;
  if p ? 'reopen_days' and coalesce((p->>'reopen_days')::int, 0) not between 1 and 60 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'reopen_days', 'm', 'Between 1 and 60 days.')); end if;
  if p ? 'defaulter_days' and coalesce((p->>'defaulter_days')::int, 0) not between 1 and 720 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'defaulter_days', 'm', 'Between 1 and 720 days.')); end if;
  if p ? 'pilot_flats' then
    select y into x from jsonb_array_elements_text(p->'pilot_flats') y where not public.res_unit_ok((public.res_split(upper(y)))[1], (public.res_split(upper(y)))[2]) limit 1;
    if x is not null then bad := bad || jsonb_build_array(jsonb_build_object('f', 'pilot_flats', 'm', format('Flat %s is not in the society list. Write it like E-903.', x))); end if;
  end if;
  if jsonb_array_length(bad) > 0 then raise exception 'Please correct the % field(s) marked in red.', jsonb_array_length(bad) using hint = 'bFields', detail = bad::text; end if;
  update public.hd_config set sla = coalesce(case when p ? 'sla' then (select jsonb_object_agg(k2, (p->'sla'->>k2)::int) from unnest(array['urgent','high','medium','low']) k2) end, sla),
         levels = coalesce(p->'levels', levels), reopen_days = coalesce((p->>'reopen_days')::int, reopen_days),
         block_defaulters = coalesce((p->>'block_defaulters')::boolean, block_defaulters), defaulter_days = coalesce((p->>'defaulter_days')::int, defaulter_days),
         society_areas = case when p ? 'society_areas' then array(select distinct trim(y) from jsonb_array_elements_text(p->'society_areas') y where trim(y) <> '') else society_areas end,
         pilot_flats = case when p ? 'pilot_flats' then array(select distinct upper(trim(y)) from jsonb_array_elements_text(p->'pilot_flats') y) else pilot_flats end,
         pilot_all = coalesce((p->>'pilot_all')::boolean, pilot_all), updated_at = now(), updated_by_name = public.res_my_name()
   where id = 1 returning * into c;
  return to_json(c);
end $$;

-- reports for a date range (by raised date)
create or replace function public.hd_report(p_from date, p_to date) returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_view('helpdesk') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  if p_from is null or p_to is null or p_to < p_from then raise exception 'Choose a from and to date (to on or after from).' using hint = 'hdDates'; end if;
  return (with t as (select * from public.hd_tickets where (created_at at time zone 'Asia/Kolkata')::date between p_from and p_to and public.hd_admin('view', coalesce(area_block, block)) and status <> 'cancelled')
  select json_build_object('from', p_from, 'to', p_to,
    'total', (select count(*) from t), 'open', (select count(*) from t where status in ('new','assigned','in_progress','on_hold')),
    'sla_pct', (select round(100.0 * count(*) filter (where resolved_at <= created_at + make_interval(hours => sla_hours)) / nullif(count(*) filter (where resolved_at is not null), 0)) from t),
    'avg_hours', (select round(avg(extract(epoch from (resolved_at - created_at)) / 3600)::numeric, 1) from t where resolved_at is not null),
    'rating', (select round(avg(rating), 1) from t where rating is not null),
    'age', (select json_build_object('d0_1', count(*) filter (where created_at > now() - interval '1 day'), 'd1_3', count(*) filter (where created_at <= now() - interval '1 day' and created_at > now() - interval '3 days'),
                                     'd3_7', count(*) filter (where created_at <= now() - interval '3 days' and created_at > now() - interval '7 days'), 'd7', count(*) filter (where created_at <= now() - interval '7 days'))
              from t where status in ('new','assigned','in_progress','on_hold')),
    'by', json_build_object(
      'category', (select coalesce(json_agg(r order by r.n desc), '[]') from (select public.hd_cat_name(category) k, count(*) n, count(*) filter (where status in ('new','assigned','in_progress','on_hold')) open,
                      round(100.0 * count(*) filter (where resolved_at <= created_at + make_interval(hours => sla_hours)) / nullif(count(*) filter (where resolved_at is not null), 0)) sla,
                      round(avg(extract(epoch from (resolved_at - created_at)) / 3600)::numeric, 1) hrs, round(avg(rating), 1) rating from t group by 1) r),
      'block', (select coalesce(json_agg(r order by r.k), '[]') from (select coalesce(area_block, case when society_wide then 'Society' else block end) k, count(*) n,
                      count(*) filter (where status in ('new','assigned','in_progress','on_hold')) open,
                      round(100.0 * count(*) filter (where resolved_at <= created_at + make_interval(hours => sla_hours)) / nullif(count(*) filter (where resolved_at is not null), 0)) sla,
                      round(avg(extract(epoch from (resolved_at - created_at)) / 3600)::numeric, 1) hrs, round(avg(rating), 1) rating from t group by 1) r),
      'assignee', (select coalesce(json_agg(r order by r.n desc), '[]') from (select coalesce(assignee->>'name', 'Not assigned') k, count(*) n, count(*) filter (where status in ('new','assigned','in_progress','on_hold')) open,
                      round(100.0 * count(*) filter (where resolved_at <= created_at + make_interval(hours => sla_hours)) / nullif(count(*) filter (where resolved_at is not null), 0)) sla,
                      round(avg(extract(epoch from (resolved_at - created_at)) / 3600)::numeric, 1) hrs, round(avg(rating), 1) rating from t group by 1) r)),
    'rows', (select coalesce(json_agg(public.hd_row(x) order by x.created_at), '[]') from t x)));
end $$;

-- ---------- escalation (every 15 minutes) ----------
create or replace function public.hd_tick() returns int language plpgsql security definer set search_path = public as $$
declare t public.hd_tickets; n int := 0; maxl int := (select jsonb_array_length(levels) from public.hd_config where id = 1);
begin
  if not public.mod_on('helpdesk') then return 0; end if;
  for t in select * from public.hd_tickets where status in ('new','assigned','in_progress','on_hold') and due_at < now() and level < maxl
           and (escalated_at is null or escalated_at < now() - interval '1 hour') for update skip locked loop
    update public.hd_tickets set level = level + 1, escalated_at = now(), due_at = now() + make_interval(hours => greatest(2, sla_hours / 2)) where id = t.id returning * into t;
    insert into public.hd_comments (ticket_id, by_name, who, body) values (t.id, 'System', 'system', format('Time to fix crossed – escalated to level %s (%s)', t.level, (select replace(levels->>(t.level - 1), '_', ' ') from public.hd_config where id = 1)));
    perform public.hd_push(t, public.hd_level_users(t, t.level), '⏫ Escalated: ' || t.no, format('%s · %s – open %s h', public.acc_unit_key(t.block, t.flat), public.hd_cat_name(t.category), round(extract(epoch from (now() - t.created_at)) / 3600)),
            '⏫ ' || t.no || ' આગળ મોકલી', public.hd_cat_name(t.category), 'admin.html');
    n := n + 1;
  end loop;
  return n;
end $$;
do $$ begin perform cron.schedule('hd-tick', '*/15 * * * *', 'select public.hd_tick()'); exception when others then null; end $$;

-- ---------- committee home and resident shell numbers ----------
do $$ begin
  if to_regprocedure('public.cshell_home__raw2()') is null then alter function public.cshell_home() rename to cshell_home__raw2; end if;
end $$;
revoke all on function public.cshell_home__raw2() from public, anon, authenticated;
create or replace function public.cshell_home() returns json language plpgsql stable security definer set search_path = public as $$
declare h jsonb := public.cshell_home__raw2()::jsonb;
begin
  if public.cshell_sees('helpdesk') and public.mod_on('helpdesk') then
    h := jsonb_set(h, '{nums}', coalesce(h->'nums', '[]') || jsonb_build_array((select jsonb_build_object('key', 'helpdesk',
      'open', count(*) filter (where status in ('new','assigned','in_progress','on_hold')),
      'overdue', count(*) filter (where status in ('new','assigned','in_progress','on_hold') and due_at < now()),
      'unassigned', count(*) filter (where status = 'new'),
      'sla_pct', round(100.0 * count(*) filter (where resolved_at <= created_at + make_interval(hours => sla_hours)) / nullif(count(*) filter (where resolved_at is not null), 0)), 'go', 'hdList')
      from public.hd_tickets where public.hd_admin('view', coalesce(area_block, block)) and (created_at > now() - interval '90 days' or status in ('new','assigned','in_progress','on_hold')))));
  end if;
  return h::json;
end $$;

do $$ declare f text; begin
  foreach f in array array['hd_res_home()','hd_raise(jsonb)','hd_metoo_toggle(uuid)','hd_comment(uuid,text,text,boolean)','hd_confirm(uuid,boolean,integer,text)','hd_cancel(uuid,text)',
                           'hd_staff_home()','hd_work(uuid,jsonb)','hd_admin_home()','hd_admin_get(uuid)','hd_assign(uuid,jsonb)','hd_vendor_msg(uuid,text)','hd_link(uuid,jsonb)',
                           'hd_bills_pick()','hd_cat_save(jsonb)','hd_settings(jsonb)','hd_report(date,date)','cshell_home()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['hd_vendor_get(text)','hd_vendor_done(text,text,text)','hd_vendor_sign(text)'] loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
  foreach f in array array['hd_pilot()','hd_is_staff()','hd_is_hk_sup()','hd_mine_staff(public.hd_tickets)','hd_admin(text,text)','hd_sla(text,text)','hd_level_users(public.hd_tickets,integer)',
                           'hd_push(public.hd_tickets,uuid[],text,text,text,text,text)','hd_unit_users(public.hd_tickets)','hd_log(uuid,text,text,boolean,text)','hd_row(public.hd_tickets,boolean)',
                           'hd_thread(uuid,boolean)','hd_cats_json()','hd_can_see(public.hd_tickets)','hd_assignees()','hd_tick()','hd_cat_name(text)','hd_sub_name(text,text)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;
