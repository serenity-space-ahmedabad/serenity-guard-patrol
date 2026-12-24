-- Chairman, 24-Dec-2026 — Phase 1 part e: committee shell (switch "cshell", starts OFF; only the logins on its list, first the super admin)
--  * Home page: "Needs your attention" (requests to approve, moves, overdue notice replies, daily help to approve, NOC / hall / EV applications,
--    patrol scans to check, visitors waiting) and key society numbers — each item only if the login may see that module.
--  * Ctrl K search: flats, people (name or last 4 digits of the mobile — numbers stay hidden), vehicles. Pages are searched in the browser.
--  * Flat profile (360°): overview, people, vehicles, dues, notices, requests & moves, bookings & NOC, daily help, gate, history — each tab by module.
-- Reads only; no data is changed by this migration.

alter table public.app_modules drop constraint if exists app_modules_key_check;
alter table public.app_modules add constraint app_modules_key_check check (key in ('gate','accounts','evc','venue','noc','staff','notices','residents','shell','cshell'));
insert into public.app_modules (key, enabled) values ('cshell', false) on conflict (key) do nothing;

create table if not exists public.cshell_config (
  id int primary key default 1 check (id = 1),
  users uuid[] not null default '{}',
  updated_at timestamptz, updated_by_name text
);
alter table public.cshell_config enable row level security;
-- first: the super admin(s) only
insert into public.cshell_config (id, users)
select 1, coalesce(array(select distinct a.user_id from public.acl_assign a join public.acl_roles r on r.id = a.role_id where r.is_super and a.revoked_at is null), '{}')
on conflict (id) do nothing;

create or replace function public.cshell_on() returns boolean language sql stable security definer set search_path = public as $$
  select public.mod_on('cshell') and public.is_admin() and exists (select 1 from public.cshell_config c where c.id = 1 and auth.uid() = any(c.users))
$$;
revoke all on function public.cshell_on() from public, anon, authenticated;

-- sees this module (the super-admin-only modules: Accounts, Gate, EV)
create or replace function public.cshell_sees(p_mod text) returns boolean language sql stable security definer set search_path = public as $$
  select case when p_mod in ('accounts','gate','evc') then public.is_super_admin() else public.can_view(p_mod) end
$$;
revoke all on function public.cshell_sees(text) from public, anon, authenticated;

create or replace function public.cshell_me() returns json language sql stable security definer set search_path = public as $$
  select json_build_object('on', public.cshell_on())
$$;

-- ---------- Home ----------
create or replace function public.cshell_home() returns json language plpgsql stable security definer set search_path = public as $$
declare today date := (now() at time zone 'Asia/Kolkata')::date; items jsonb := '[]'; nums jsonb := '[]'; n bigint; amt numeric; upm date;
begin
  if not public.cshell_on() then raise exception 'The new committee screen is not switched on for your login.' using hint = 'csOff'; end if;
  if public.cshell_sees('residents') then
    select count(*) into n from public.res_requests where stage = 'committee';
    items := items || jsonb_build_object('key','res_req','mod','residents','n',n,'urgent',n > 0,'go','rsJoin');
    select count(*) into n from public.res_moves where status = 'pending';
    items := items || jsonb_build_object('key','res_move','mod','residents','n',n,'urgent',n > 0,'go','rsMoves');
    select count(*) into n from public.res_moves where status = 'approved' and on_date = today;
    items := items || jsonb_build_object('key','res_move_today','mod','residents','n',n,'urgent',false,'go','rsMoves');
    select count(*) into n from public.res_tenancies where status = 'active' and end_on between today and today + 30;
    items := items || jsonb_build_object('key','res_ten','mod','residents','n',n,'urgent',false,'go','rsTen');
    select count(*) into n from public.res_people where status = 'active' and role is null;
    items := items || jsonb_build_object('key','res_role','mod','residents','n',n,'urgent',false,'go','rsFlats');
  end if;
  if public.cshell_sees('notices') then
    select count(*) into n from public.notices where status = 'sent' and reply_by < today;
    items := items || jsonb_build_object('key','ntc_over','mod','notices','n',n,'urgent',n > 0,'go','ntcList');
    select count(*) into n from public.notices where status = 'replied';
    items := items || jsonb_build_object('key','ntc_rep','mod','notices','n',n,'urgent',false,'go','ntcList');
  end if;
  if public.cshell_sees('staff') then
    select count(*) into n from public.gate_staff where status = 'pending';
    items := items || jsonb_build_object('key','stf_new','mod','staff','n',n,'urgent',n > 0,'go','stfDir');
  end if;
  if public.cshell_sees('noc') then
    select count(*) into n from public.noc_applications where status = 'submitted';
    items := items || jsonb_build_object('key','noc_new','mod','noc','n',n,'urgent',n > 0,'go','nocApps');
  end if;
  if public.cshell_sees('venue') then
    select count(*) into n from public.vb_bookings where status = 'submitted';
    items := items || jsonb_build_object('key','vb_new','mod','venue','n',n,'urgent',n > 0,'go','vbApps');
    select count(*) into n from public.vb_bookings where status = 'approved' and on_date = today;
    items := items || jsonb_build_object('key','vb_today','mod','venue','n',n,'urgent',false,'go','vbDash');
  end if;
  if public.cshell_sees('evc') then
    select count(*) into n from public.evc_chargers where status = 'submitted';
    items := items || jsonb_build_object('key','evc_new','mod','evc','n',n,'urgent',n > 0,'go','evcApps');
  end if;
  if public.cshell_sees('patrol') then
    select count(*) into n from public.scans where reviewed_at is null and (status = 'review' or flags && array['OLD_QR','UNKNOWN_QR']) and scanned_at > now() - interval '14 days';
    items := items || jsonb_build_object('key','pat_rev','mod','patrol','n',n,'urgent',n > 0,'go','review');
  end if;
  if public.cshell_sees('gate') then
    select count(*) into n from public.gate_visits where status = 'waiting' and created_at > now() - interval '2 hours';
    items := items || jsonb_build_object('key','gate_wait','mod','gate','n',n,'urgent',n > 0,'go','gateBoard');
  end if;

  -- key numbers
  nums := nums || jsonb_build_object('key','units','n',(select count(*) from public.society_flats where block <> 'SHOP'),'n2',(select count(*) from public.society_flats where block = 'SHOP'));
  if public.cshell_sees('residents') then
    nums := nums || jsonb_build_object('key','joined','n',(select count(*) from public.res_people where status = 'active' and user_id is not null),'n2',(select count(*) from public.res_people where status = 'not_joined'),'go','rsFlats');
    nums := nums || jsonb_build_object('key','rented','n',(select count(*) from public.society_flats where status = 'rented'),'go','rsFlats');
    nums := nums || jsonb_build_object('key','vehicles','n',(select count(*) from public.res_vehicles where active),'go','rsVeh');
  end if;
  if public.cshell_sees('accounts') then
    select max(u.month) into upm from public.acc_maint_uploads u where not u.replaced;
    if upm is not null then
      -- each unit's latest row (the same rule as the flat's own dues), added up
      select count(*) filter (where z.o > 0), coalesce(sum(z.o) filter (where z.o > 0), 0) into n, amt
        from (select distinct on (upper(trim(r.block)), ltrim(regexp_replace(r.flat, '^[A-Za-z]+[- ]?', ''), '0')) r.outstanding o
                from public.acc_maint_rows r join public.acc_maint_uploads u on u.id = r.upload_id and not u.replaced
               order by upper(trim(r.block)), ltrim(regexp_replace(r.flat, '^[A-Za-z]+[- ]?', ''), '0'), u.month desc, u.created_at desc) z;
      nums := nums || jsonb_build_object('key','dues','amt',amt,'n',n,'month',upm,'go','accMembers');
    end if;
  end if;
  if public.cshell_sees('gate') then
    nums := nums || jsonb_build_object('key','visitors','n',(select count(*) from public.gate_visits where (coalesce(in_at, created_at) at time zone 'Asia/Kolkata')::date = today and kind is distinct from 'staff' and staff_id is null),
                                       'n2',(select count(*) from public.gate_visits where status = 'inside'),'go','gateLog');
  end if;
  return json_build_object('server_now', now(), 'items', items, 'nums', nums,
    'name', (select coalesce(p.name, split_part(u.email, '@', 1)) from auth.users u left join public.ev_profiles p on p.user_id = u.id where u.id = auth.uid()));
end $$;

-- ---------- Ctrl K search ----------
create or replace function public.cshell_search(p_q text) returns json language plpgsql stable security definer set search_path = public as $$
declare q text := lower(trim(coalesce(p_q, ''))); qd text := regexp_replace(coalesce(p_q, ''), '\D', '', 'g'); qv text := upper(regexp_replace(coalesce(p_q, ''), '[^A-Za-z0-9]', '', 'g'));
        res boolean := public.cshell_sees('residents');
begin
  if not public.cshell_on() then raise exception 'The new committee screen is not switched on for your login.' using hint = 'csOff'; end if;
  if length(q) < 2 then raise exception 'Type at least 2 letters or digits – for example E-903, a name, the last 4 digits of a mobile, or a vehicle number.' using hint = 'csShort'; end if;
  if length(q) > 60 then raise exception 'Search is too long – use up to 60 letters.' using hint = 'csLong'; end if;
  return json_build_object(
    'units', (select coalesce(json_agg(x order by x->>'sort'), '[]') from (
        select json_build_object('unit', public.acc_unit_key(s.block, s.flat), 'type', public.res_type(s.bhk), 'status', s.status,
                 'owner', case when res then (select p.name from public.res_people p where p.block = s.block and p.flat = s.flat and p.role = 'owner' and p.status <> 'left' order by p.is_primary desc, p.created_at limit 1) end,
                 'sort', s.block || lpad(s.flat, 5, '0')) x
          from public.society_flats s
         where lower(public.acc_unit_key(s.block, s.flat)) like replace(replace(q, ' ', '-'), '/', '-') || '%'
            or (s.block || s.flat) ilike qv || '%'
         order by s.block, lpad(s.flat, 5, '0') limit 8) z),
    'people', case when res then (select coalesce(json_agg(json_build_object('id', p.id, 'name', p.name, 'unit', public.acc_unit_key(p.block, p.flat), 'role', p.role, 'status', p.status,
                     'joined', p.user_id is not null, 'mobile', public.acl_mask(p.mobile)) order by (p.status = 'left'), p.name), '[]')
          from (select * from public.res_people p
                 where p.name ilike '%' || q || '%' or (length(qd) = 4 and right(regexp_replace(coalesce(p.mobile, ''), '\D', '', 'g'), 4) = qd)
                 order by (p.status = 'left'), p.name limit 8) p) else '[]'::json end,
    'vehicles', case when res and length(qv) >= 3 then (select coalesce(json_agg(json_build_object('id', v.id, 'number', v.number, 'type', v.type, 'unit', public.acc_unit_key(v.block, v.flat), 'active', v.active,
                     'person', (select name from public.res_people p where p.id = v.person_id)) order by v.active desc, v.number), '[]')
          from (select * from public.res_vehicles v where upper(regexp_replace(v.number, '[^A-Za-z0-9]', '', 'g')) like '%' || qv || '%' order by v.active desc, v.number limit 8) v) else '[]'::json end);
end $$;

-- ---------- Flat profile (360°) ----------
create or replace function public.cshell_flat(p_unit text) returns json language plpgsql stable security definer set search_path = public as $$
declare k text := public.acc_unit_key(null, upper(trim(coalesce(p_unit, '')))); b text; f text; s public.society_flats; out jsonb;
begin
  if not public.cshell_on() then raise exception 'The new committee screen is not switched on for your login.' using hint = 'csOff'; end if;
  b := (public.res_split(k))[1]; f := (public.res_split(k))[2];
  select * into s from public.society_flats where block = b and flat = f;
  if k is null or s.block is null then raise exception 'Flat % is not in the society list. Write it like E-903 or SHOP-5.', coalesce(nullif(trim(p_unit), ''), '(empty)') using hint = 'csUnit'; end if;
  out := jsonb_build_object('unit', k, 'block', b, 'flat', f, 'type', public.res_type(s.bhk), 'status', s.status, 'note', s.note,
           'owner', public.notice_owner_name(b, f), 'can_edit_res', public.has_permission('residents', 'edit', b));
  if public.cshell_sees('residents') then
    out := out || jsonb_build_object('res', public.res_admin_flat(k)::jsonb - 'dues',
      'requests', (select coalesce(jsonb_agg(jsonb_build_object('name', r.name, 'role', r.role, 'relation', r.relation, 'stage', r.stage, 'at', r.created_at, 'decided_by_name', r.decided_by_name, 'reason', r.reason) order by r.created_at desc), '[]')
                   from (select * from public.res_requests r where r.block = b and r.flat = f order by created_at desc limit 20) r),
      'moves', (select coalesce(jsonb_agg(jsonb_build_object('kind', m.kind, 'on_date', m.on_date, 'slot', m.slot, 'status', m.status, 'names', m.names, 'by_name', m.by_name, 'reason', coalesce(m.override_reason, m.reason)) order by m.on_date desc), '[]')
                from (select * from public.res_moves m where m.block = b and m.flat = f order by on_date desc limit 20) m));
  end if;
  if public.cshell_sees('accounts') then
    out := out || jsonb_build_object('dues', public.notice_dues(b, f),
      'dues_hist', (select coalesce(jsonb_agg(jsonb_build_object('month', z.month, 'billed', z.billed, 'received', z.received, 'out', z.outstanding, 'days', z.overdue_days) order by z.month desc), '[]')
                    from (select u.month, r.billed, r.received, r.outstanding, r.overdue_days from public.acc_maint_rows r join public.acc_maint_uploads u on u.id = r.upload_id and not u.replaced
                           where upper(trim(r.block)) = b and ltrim(regexp_replace(r.flat, '^[A-Za-z]+[- ]?', ''), '0') = ltrim(f, '0') order by u.month desc limit 12) z));
  end if;
  if public.cshell_sees('notices') then
    out := out || jsonb_build_object('notices', (select coalesce(jsonb_agg(jsonb_build_object('out_no', n.out_no, 'subject', n.subject, 'status', n.status, 'reply_by', n.reply_by, 'at', n.created_at,
                 'amount_due', n.amount_due, 'read', exists (select 1 from public.notice_recipients x where x.notice_id = n.id and x.read_at is not null), 'facilities', n.facilities) order by n.created_at desc), '[]')
               from public.notices n where n.block = b and n.flat = f));
  end if;
  if public.cshell_sees('venue') then
    out := out || jsonb_build_object('halls', (select coalesce(jsonb_agg(jsonb_build_object('app_no', v.app_no, 'venue', coalesce(v.venue_name, v.venue_key), 'on_date', v.on_date, 'slot', v.slot, 'occasion', v.occasion, 'status', v.status, 'charge', v.charge) order by v.on_date desc), '[]')
               from (select * from public.vb_bookings v where v.block = b and v.flat = f order by on_date desc limit 20) v));
  end if;
  if public.cshell_sees('noc') then
    out := out || jsonb_build_object('nocs', (select coalesce(jsonb_agg(jsonb_build_object('app_no', x.app_no, 'txn', coalesce(x.txn_other, x.txn_type), 'in_name', x.in_name, 'status', x.status, 'at', x.created_at, 'issued_on', x.issued_on, 'valid_until', x.valid_until) order by x.created_at desc), '[]')
               from public.noc_applications x where x.block = b and x.flat = f));
  end if;
  if public.cshell_sees('evc') then
    out := out || jsonb_build_object('evs', (select coalesce(jsonb_agg(jsonb_build_object('app_no', x.app_no, 'vehicle', concat_ws(' ', x.vehicle_model, x.vehicle_no), 'charger', x.charger_type, 'status', x.status, 'at', x.created_at) order by x.created_at desc), '[]')
               from public.evc_chargers x where x.block = b and x.flat = f));
  end if;
  if public.cshell_sees('staff') then
    out := out || jsonb_build_object('help', (select coalesce(jsonb_agg(jsonb_build_object('name', g.name, 'kind', g.kind, 'status', g.status, 'active', g.active, 'mobile', public.acl_mask(g.mobile),
                 'stars', (select round(avg(r.stars)::numeric, 1) from public.staff_ratings r where r.staff_id = g.id), 'ratings', (select count(*) from public.staff_ratings r where r.staff_id = g.id)) order by g.name), '[]')
               from public.gate_staff_flats x join public.gate_staff g on g.id = x.staff_id where public.acc_unit_key(x.block, x.flat) = k));
  end if;
  if public.cshell_sees('gate') then
    out := out || jsonb_build_object('gate', (select coalesce(jsonb_agg(jsonb_build_object('kind', v.kind, 'name', v.name, 'mobile', public.acl_mask(v.mobile), 'status', v.status, 'in_at', v.in_at, 'out_at', v.out_at, 'at', v.created_at, 'via', v.via) order by v.created_at desc), '[]')
               from (select * from public.gate_visits v where public.acc_unit_key(v.block, v.flat) = k order by created_at desc limit 25) v),
      'members', (select coalesce(jsonb_agg(jsonb_build_object('name', m.name, 'role', m.role, 'status', m.status)), '[]') from public.gate_members m where m.block = b and m.flat = f));
  end if;
  out := out || jsonb_build_object('history', (select coalesce(jsonb_agg(h order by h->>'at' desc), '[]') from (
      select jsonb_build_object('at', l.at, 'by_name', l.by_name, 'action', l.action, 'note', l.note, 'mod', 'residents') h from public.res_log l where l.block = b and l.flat = f and public.cshell_sees('residents')
      union all select jsonb_build_object('at', l.at, 'by_name', l.by_name, 'action', l.action, 'note', l.note, 'mod', 'notices') from public.notice_log l where l.block = b and l.flat = f and public.cshell_sees('notices')
      order by 1 desc limit 60) z));
  return out;
end $$;

-- ---------- super admin: who gets the new committee screen ----------
create or replace function public.cshell_admin_cfg() returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_super_admin() then raise exception 'Only the super admin can see these settings.' using hint = 'denied'; end if;
  return json_build_object('updated_at', (select updated_at from public.cshell_config where id = 1), 'updated_by_name', (select updated_by_name from public.cshell_config where id = 1),
    'users', (select coalesce(json_agg(json_build_object('id', z.user_id, 'name', public.acl_user_name(z.user_id), 'email', (select email from auth.users where id = z.user_id),
                 'role', z.roles, 'on', exists (select 1 from public.cshell_config c where c.id = 1 and z.user_id = any(c.users))) order by public.acl_user_name(z.user_id)), '[]')
              from (select a.user_id, string_agg(distinct r.name, ', ') roles from public.acl_assign a join public.acl_roles r on r.id = a.role_id
                     where a.revoked_at is null and a.start_on <= public.acl_today() and (a.end_on is null or a.end_on >= public.acl_today()) group by a.user_id) z));
end $$;

create or replace function public.cshell_settings(p_users uuid[]) returns json language plpgsql security definer set search_path = public as $$
declare bad uuid;
begin
  if not public.is_super_admin() then raise exception 'Only the super admin can change these settings.' using hint = 'denied'; end if;
  select u into bad from unnest(coalesce(p_users, '{}')) u
   where not exists (select 1 from public.acl_assign a where a.user_id = u and a.revoked_at is null and a.start_on <= public.acl_today() and (a.end_on is null or a.end_on >= public.acl_today())) limit 1;
  if bad is not null then raise exception 'One of the ticked logins no longer has committee access. Refresh the page and try again.' using hint = 'csUser'; end if;
  update public.cshell_config set users = array(select distinct u from unnest(coalesce(p_users, '{}')) u), updated_at = now(), updated_by_name = public.acl_user_name(auth.uid()) where id = 1;
  return public.cshell_admin_cfg();
end $$;

do $$ declare f text; begin
  foreach f in array array['cshell_me()','cshell_home()','cshell_search(text)','cshell_flat(text)','cshell_admin_cfg()','cshell_settings(uuid[])'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
