-- Chairman, 24-Dec-2026 — Phase 1 part d: residents' app shell (pilot flats, switch "shell", starts OFF)
--  * Bottom bar Home · Gate · Pay · Bookings · More; Home "Needs you" card (visitor waiting, dues, unread notices,
--    approvals for my tenant / family), today's daily help in / out, quick actions (Pre-approve, Pay, Book).
--  * Notification inbox: every notification sent to a resident is also saved (module, time, read / unread), kept 90 days.
--    The per-module switch stops only the phone alert; Gate alerts (a visitor waiting) cannot be switched off.
--  * Profile: my flats, family, vehicles, emergency contacts (numbers hidden except my own), language, alerts per module.
--  * Everyone outside the pilot keeps today's home screen unchanged.

alter table public.app_modules drop constraint if exists app_modules_key_check;
alter table public.app_modules add constraint app_modules_key_check check (key in ('gate','accounts','evc','venue','noc','staff','notices','residents','shell'));
insert into public.app_modules (key, enabled) values ('shell', false) on conflict (key) do nothing;

create table if not exists public.shell_config (
  id int primary key default 1 check (id = 1),
  pilot_flats text[] not null default '{E-903}',
  retention_days int not null default 90 check (retention_days between 7 and 730),
  updated_at timestamptz, updated_by_name text
);
alter table public.shell_config enable row level security;
insert into public.shell_config (id) values (1) on conflict (id) do nothing;

-- ---------- inbox ----------
create table if not exists public.notif_inbox (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  at timestamptz not null default now(),
  module text not null, tag text, url text,
  title_en text, body_en text, title_gu text, body_gu text,
  read_at timestamptz
);
alter table public.notif_inbox enable row level security;
create index if not exists notif_inbox_user on public.notif_inbox (user_id, at desc);
create index if not exists notif_inbox_unread on public.notif_inbox (user_id) where read_at is null;

create table if not exists public.notif_prefs (
  user_id uuid not null references auth.users(id) on delete cascade,
  module text not null check (module in ('residents','notices','staff','roles','other')),
  push boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (user_id, module)
);
alter table public.notif_prefs enable row level security;

create or replace function public.notif_module(p_tag text) returns text language sql immutable as $$
  select case when p_tag like 'gate%' then 'gate' when p_tag like 'res-%' or p_tag like 'tenancy-%' then 'residents' when p_tag like 'notice-%' then 'notices'
              when p_tag like 'staff-%' then 'staff' when p_tag like 'acl-%' then 'roles' else 'other' end
$$;

-- who gets the phone alert: everyone, except people who switched this module off (Gate alerts always go)
create or replace function public.notif_targets(p_users uuid[], p_mod text) returns uuid[] language sql stable security definer set search_path = public as $$
  select case when p_mod = 'gate' then p_users
              else array(select u from unnest(p_users) u where not exists (select 1 from public.notif_prefs p where p.user_id = u and p.module = p_mod and not p.push)) end
$$;
revoke all on function public.notif_targets(uuid[], text) from public, anon, authenticated;

-- every notification to residents goes through here: saved to each person's inbox, then sent to phones
-- (except people who switched that module's alerts off; Gate alerts always go)
create or replace function public.gate_push(p_block text, p_flat text, p_users uuid[], p_title_en text, p_body_en text,
                                            p_title_gu text, p_body_gu text, p_tag text, p_url text, p_actions boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare v_url text; v_secret text; v_users uuid[]; v_push uuid[]; v_mod text := public.notif_module(p_tag);
begin
  v_users := coalesce(p_users, array(select user_id from public.gate_members where block = p_block and flat = p_flat and status = 'approved'));
  if coalesce(cardinality(v_users), 0) = 0 then return; end if;
  begin
    insert into public.notif_inbox (user_id, module, tag, url, title_en, body_en, title_gu, body_gu)
    select distinct u, v_mod, p_tag, p_url, p_title_en, p_body_en, coalesce(p_title_gu, p_title_en), coalesce(p_body_gu, p_body_en)
      from unnest(v_users) u where u is not null and exists (select 1 from auth.users x where x.id = u);
  exception when others then null;   -- the inbox never blocks a notification
  end;
  v_push := public.notif_targets(v_users, v_mod);
  if coalesce(cardinality(v_push), 0) = 0 then return; end if;
  select value into v_url from public.app_secrets where key = 'notify_url';
  select value into v_secret from public.app_secrets where key = 'notify_secret';
  if v_url is null or v_secret is null then return; end if;
  perform net.http_post(url := v_url,
    body := jsonb_build_object('kind', 'gate', 'users', to_jsonb(v_push), 'tag', p_tag, 'url', p_url, 'actions', p_actions,
             'msg', jsonb_build_object('en', jsonb_build_array(p_title_en, p_body_en), 'gu', jsonb_build_array(coalesce(p_title_gu, p_title_en), coalesce(p_body_gu, p_body_en)))),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-patrol-secret', v_secret));
exception when others then null;   -- a failed push never blocks the caller
end $$;
revoke all on function public.gate_push(text,text,uuid[],text,text,text,text,text,text,boolean) from public, anon, authenticated;

create or replace function public.notif_cleanup() returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from public.notif_inbox where at < now() - make_interval(days => (select retention_days from public.shell_config where id = 1));
  get diagnostics n = row_count; return n;
end $$;
revoke all on function public.notif_cleanup() from public, anon, authenticated;
do $$ begin perform cron.schedule('notif-cleanup', '40 21 * * *', 'select public.notif_cleanup()'); exception when others then null; end $$;   -- 03:10 India time

-- ---------- who gets the new layout, and what each flat may show ----------
-- my flats: approved person on the flat, the dues link, or the gate member list
create or replace function public.shell_my_units() returns table (unit text, block text, flat text, role text, is_primary boolean)
language sql stable security definer set search_path = public as $$
  with u as (
    select p.block, p.flat, p.role, p.is_primary from public.res_people p where p.user_id = auth.uid() and p.status = 'active' and p.role is not null
    union all select upper(a.block), a.flat, 'owner', false from public.acc_unit_users a where a.user_id = auth.uid()
    union all select g.block, g.flat, g.role, false from public.gate_members g where g.user_id = auth.uid() and g.status = 'approved')
  select public.acc_unit_key(block, flat), block, flat,
         (array_agg(role order by case role when 'owner' then 1 when 'tenant' then 2 else 3 end))[1], bool_or(is_primary)
    from u group by block, flat order by 1
$$;
revoke all on function public.shell_my_units() from public, anon, authenticated;

create or replace function public.shell_pilot() returns boolean language sql stable security definer set search_path = public as $$
  select public.mod_on('shell') and (exists (select 1 from public.shell_my_units() m, public.shell_config c where c.id = 1 and m.unit = any(c.pilot_flats))
    or exists (select 1 from public.res_people p, public.shell_config c where c.id = 1 and p.user_id = auth.uid() and p.status = 'active' and p.role is null
               and public.acc_unit_key(p.block, p.flat) = any(c.pilot_flats)))   -- a login on a pilot flat still waiting for its role
$$;
revoke all on function public.shell_pilot() from public, anon, authenticated;

create or replace function public.shell_mod_ok(p_mod text, p_unit text) returns boolean language sql stable security definer set search_path = public as $$
  select public.mod_on(p_mod) and p_unit = any(coalesce(case p_mod
           when 'gate' then (select pilot_flats from public.gate_config where id = 1)
           when 'notices' then (select pilot_flats from public.notice_config where id = 1)
           when 'residents' then (select pilot_flats from public.res_config where id = 1)
           when 'accounts' then (select pilot_flats from public.acc_config where id = 1)
           when 'staff' then (select pilot_flats from public.staff_config where id = 1) end, '{}'))
$$;
revoke all on function public.shell_mod_ok(text, text) from public, anon, authenticated;

-- ---------- home ----------
create or replace function public.shell_home() returns json language plpgsql stable security definer set search_path = public as $$
declare today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if not public.shell_pilot() then return json_build_object('pilot_ok', false); end if;
  return json_build_object('pilot_ok', true, 'server_now', now(),
    'units', (select coalesce(json_agg(json_build_object('unit', m.unit, 'role', m.role, 'primary', m.is_primary,
        'visitors', case when public.shell_mod_ok('gate', m.unit) then (select count(*) from public.gate_visits v where v.block = m.block and v.flat = m.flat and v.status = 'waiting' and v.created_at > now() - interval '2 hours') end,
        'dues', case when public.shell_mod_ok('accounts', m.unit) then (public.notice_dues(m.block, m.flat)->>'out')::numeric end,
        'dues_month', case when public.shell_mod_ok('accounts', m.unit) then public.notice_dues(m.block, m.flat)->>'month' end,
        'notices', case when public.shell_mod_ok('notices', m.unit) then (select count(*) from public.notices n join public.notice_recipients r on r.notice_id = n.id
                     where r.user_id = auth.uid() and r.read_at is null and n.status <> 'closed' and n.block = m.block and n.flat = m.flat) end,
        'approvals', case when public.shell_mod_ok('residents', m.unit) and m.role = 'owner' then (select count(*) from public.res_requests q where q.block = m.block and q.flat = m.flat and q.stage = 'owner' and q.user_id <> auth.uid()) end,
        'help', case when public.shell_mod_ok('gate', m.unit) or public.shell_mod_ok('staff', m.unit) then (select coalesce(json_agg(json_build_object('name', s.name, 'kind', s.kind,
                     'in_at', (select min(v.in_at) from public.gate_visits v where v.staff_id = s.id and (v.in_at at time zone 'Asia/Kolkata')::date = today),
                     'out_at', (select max(v.out_at) from public.gate_visits v where v.staff_id = s.id and (v.in_at at time zone 'Asia/Kolkata')::date = today),
                     'inside', exists (select 1 from public.gate_visits v where v.staff_id = s.id and v.status = 'inside')) order by s.name), '[]')
                   from public.gate_staff s join public.gate_staff_flats f on f.staff_id = s.id where f.block = m.block and f.flat = m.flat and s.active) end)), '[]')
              from public.shell_my_units() m),
    'role_needed', (select coalesce(json_agg(public.acc_unit_key(p.block, p.flat)), '[]') from public.res_people p
                     where p.user_id = auth.uid() and p.status = 'active' and p.role is null and public.shell_mod_ok('residents', public.acc_unit_key(p.block, p.flat))
                       and not exists (select 1 from public.res_requests q where q.user_id = auth.uid() and q.block = p.block and q.flat = p.flat and q.stage in ('owner','committee'))),
    'inbox_unread', (select count(*) from public.notif_inbox i where i.user_id = auth.uid() and i.read_at is null),
    'prefs', (select coalesce(json_object_agg(module, push), '{}') from public.notif_prefs where user_id = auth.uid()));
end $$;

-- ---------- inbox ----------
create or replace function public.inbox_list(p_module text default null, p_before bigint default null) returns json language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Please log in again.' using hint = 'login'; end if;
  return json_build_object(
    'items', (select coalesce(json_agg(json_build_object('id', i.id, 'at', i.at, 'module', i.module, 'tag', i.tag, 'url', i.url, 'title_en', i.title_en, 'body_en', i.body_en,
                'title_gu', i.title_gu, 'body_gu', i.body_gu, 'read', i.read_at is not null) order by i.id desc), '[]')
              from (select * from public.notif_inbox i where i.user_id = auth.uid() and (p_module is null or i.module = p_module) and (p_before is null or i.id < p_before)
                    order by i.id desc limit 50) i),
    'unread', (select coalesce(json_object_agg(module, n), '{}') from (select module, count(*) n from public.notif_inbox where user_id = auth.uid() and read_at is null group by module) z),
    'total', (select count(*) from public.notif_inbox where user_id = auth.uid() and (p_module is null or module = p_module)),
    'days', (select retention_days from public.shell_config where id = 1));
end $$;

create or replace function public.inbox_read(p_ids bigint[], p_module text default null) returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.notif_inbox set read_at = now() where user_id = auth.uid() and read_at is null
     and (case when p_ids is not null then id = any(p_ids) else (p_module is null or module = p_module) end);
  get diagnostics n = row_count; return n;
end $$;

create or replace function public.notif_pref_set(p_module text, p_push boolean) returns json language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Please log in again.' using hint = 'login'; end if;
  if p_module = 'gate' then raise exception 'Gate alerts (a visitor waiting at the gate) cannot be switched off.' using hint = 'shGate'; end if;
  if coalesce(p_module, '') not in ('residents','notices','staff','roles','other') then raise exception 'Unknown module.' using hint = 'shModule'; end if;
  insert into public.notif_prefs (user_id, module, push, updated_at) values (auth.uid(), p_module, coalesce(p_push, true), now())
  on conflict (user_id, module) do update set push = excluded.push, updated_at = now();
  return (select coalesce(json_object_agg(module, push), '{}') from public.notif_prefs where user_id = auth.uid());
end $$;

-- ---------- profile: my flats, family, vehicles, emergency contacts ----------
create or replace function public.shell_profile() returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.shell_pilot() then return json_build_object('pilot_ok', false); end if;
  return json_build_object('pilot_ok', true,
    'me', (select json_build_object('name', p.name, 'mobile', p.mobile, 'email', (select email from auth.users where id = auth.uid())) from public.ev_profiles p where p.user_id = auth.uid()),
    'units', (select coalesce(json_agg(json_build_object('unit', m.unit, 'role', m.role, 'primary', m.is_primary,
        'type', (select public.res_type(s.bhk) from public.society_flats s where s.block = m.block and s.flat = m.flat),
        'people', (select coalesce(json_agg(json_build_object('name', p.name, 'role', p.role, 'relation', p.relation, 'me', p.user_id = auth.uid(), 'joined', p.user_id is not null,
                     'mobile', case when p.user_id = auth.uid() then p.mobile else public.acl_mask(p.mobile) end) order by p.is_primary desc, p.role, p.name), '[]')
                   from public.res_people p where p.block = m.block and p.flat = m.flat and p.status <> 'left' and p.role is not null),
        'vehicles', (select coalesce(json_agg(json_build_object('number', v.number, 'type', v.type, 'sticker', v.sticker, 'slot', v.slot) order by v.created_at), '[]')
                     from public.res_vehicles v where v.block = m.block and v.flat = m.flat and v.active),
        'emergency', (select coalesce(json_agg(json_build_object('name', e.name, 'relation', e.relation, 'mobile', public.acl_mask(e.mobile)) order by e.ord), '[]')
                      from public.res_emergency e where e.block = m.block and e.flat = m.flat))), '[]')
              from public.shell_my_units() m),
    'prefs', (select coalesce(json_object_agg(module, push), '{}') from public.notif_prefs where user_id = auth.uid()));
end $$;

-- ---------- super admin: pilot list and how long the inbox keeps messages ----------
create or replace function public.shell_settings(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare c public.shell_config; bad text;
begin
  if not public.is_super_admin() then raise exception 'Only the super admin can change these settings.' using hint = 'denied'; end if;
  if p ? 'retention_days' and coalesce((p->>'retention_days')::int, 0) not between 7 and 730 then raise exception 'Keep messages between 7 and 730 days.' using hint = 'shDays'; end if;
  if p ? 'pilot_flats' then
    select x into bad from jsonb_array_elements_text(p->'pilot_flats') x where not public.res_unit_ok((public.res_split(upper(x)))[1], (public.res_split(upper(x)))[2]) limit 1;
    if bad is not null then raise exception 'Flat % is not in the society list.', bad using hint = 'shPilot'; end if;
  end if;
  update public.shell_config set retention_days = coalesce((p->>'retention_days')::int, retention_days),
         pilot_flats = case when p ? 'pilot_flats' then array(select distinct upper(trim(x)) from jsonb_array_elements_text(p->'pilot_flats') x) else pilot_flats end,
         updated_at = now(), updated_by_name = public.acl_user_name(auth.uid()) where id = 1 returning * into c;
  return to_json(c);
end $$;

create or replace function public.shell_admin_cfg() returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_super_admin() then raise exception 'Only the super admin can see these settings.' using hint = 'denied'; end if;
  return (select to_json(c) from public.shell_config c where id = 1);
end $$;

do $$ declare f text; begin
  foreach f in array array['shell_admin_cfg()','shell_home()','inbox_list(text,bigint)','inbox_read(bigint[],text)','notif_pref_set(text,boolean)','shell_profile()','shell_settings(jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
