-- =====================================================================
-- Gate: visitors, pre-approved passes, daily help (staff) – MyGate-style
--   * Residents join their flat (gate_members); an admin or an approved member of the same flat approves.
--   * Guard enters a visitor → every approved member of the flat gets a push → Approve / Deny / Leave at gate.
--     No answer → guard calls the flat (numbers from gate_flat_contacts) and records the answer.
--   * Residents pre-approve: quick (once), group (limit), frequent (long passcode), private (silent),
--     delivery / cab / visiting help. Each pass has a 6-digit code the guard types or scans.
--   * Daily help: one profile, linked to many flats, 6-digit code, guard marks in / out (attendance).
--   * Everything is configurable in gate_config (one row per society).
-- =====================================================================

-- ---------- settings ----------
create table if not exists public.gate_config (
  id int primary key default 1 check (id = 1),
  photo_guest text not null default 'optional' check (photo_guest in ('required','optional','off')),
  photo_delivery text not null default 'off' check (photo_delivery in ('required','optional','off')),
  photo_staff text not null default 'optional' check (photo_staff in ('required','optional','off')),
  overstay_hours numeric not null default 3,
  call_after_sec int not null default 60,
  wait_expire_min int not null default 30,
  allow_leave_at_gate boolean not null default true,
  notify_staff_entry boolean not null default true,
  resident_can_add_staff boolean not null default true,
  members_need_approval boolean not null default true,
  delivery_companies text[] not null default array['Swiggy','Zomato','Amazon','Flipkart','Zepto','Blinkit','BigBasket','Dunzo','Courier','Other'],
  cab_companies text[] not null default array['Ola','Uber','Rapido','Auto','Other'],
  help_categories text[] not null default array['Home repair','Appliance repair','Internet repair','Beautician','Tutor','Others'],
  staff_kinds text[] not null default array['Maid','Cook','Driver','Nanny','Cleaner','Car wash','Other'],
  updated_at timestamptz not null default now()
);
insert into public.gate_config (id) values (1) on conflict do nothing;

-- ---------- people of a flat ----------
create table if not exists public.gate_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  block text not null, flat text not null,
  name text not null, mobile text,
  role text not null default 'family' check (role in ('owner','tenant','family')),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  decided_by uuid, decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists gate_members_flat on public.gate_members (block, flat) where status = 'approved';

create table if not exists public.gate_res_push (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique, p256dh text not null, auth text not null,
  lang text not null default 'en', updated_at timestamptz not null default now()
);

-- ---------- daily help ----------
create table if not exists public.gate_staff (
  id uuid primary key default gen_random_uuid(),
  name text not null, mobile text, kind text not null default 'Maid',
  photo_path text, code text not null unique, active boolean not null default true,
  added_by uuid, added_by_guard boolean not null default false, created_at timestamptz not null default now()
);
create table if not exists public.gate_staff_flats (
  staff_id uuid not null references public.gate_staff(id) on delete cascade,
  block text not null, flat text not null, added_by uuid, created_at timestamptz not null default now(),
  primary key (staff_id, block, flat)
);

-- ---------- pre-approved passes ----------
create table if not exists public.gate_passes (
  id uuid primary key default gen_random_uuid(),
  code text not null, kind text not null check (kind in ('guest','group','frequent','delivery','cab','help')),
  block text not null, flat text not null, created_by uuid not null,
  name text, mobile text, company text, category text, note text,
  valid_from timestamptz not null default now(), valid_to timestamptz not null,
  max_uses int, used int not null default 0,
  private boolean not null default false,
  active boolean not null default true, created_at timestamptz not null default now()
);
create index if not exists gate_passes_code on public.gate_passes (code) where active;
create index if not exists gate_passes_flat on public.gate_passes (block, flat);

-- ---------- every entry at the gate ----------
create table if not exists public.gate_visits (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('guest','delivery','cab','help','staff','other')),
  name text, mobile text, company text, vehicle text, purpose text, photo_path text,
  block text not null, flat text not null,
  status text not null default 'waiting' check (status in ('waiting','approved','denied','inside','left','expired','at_gate')),
  via text check (via in ('app','call','pass','guard','staff')),
  decided_by uuid, decided_name text, decided_at timestamptz,
  pass_id uuid references public.gate_passes(id) on delete set null,
  staff_id uuid references public.gate_staff(id) on delete set null,
  guard_id uuid, private boolean not null default false,
  in_at timestamptz, out_at timestamptz, note text,
  created_at timestamptz not null default now()
);
create index if not exists gate_visits_flat on public.gate_visits (block, flat, created_at desc);
create index if not exists gate_visits_open on public.gate_visits (status) where status in ('waiting','approved','inside');
create index if not exists gate_visits_staff on public.gate_visits (staff_id, created_at desc);

-- ---------- security ----------
alter table public.gate_config enable row level security;
alter table public.gate_members enable row level security;
alter table public.gate_res_push enable row level security;
alter table public.gate_staff enable row level security;
alter table public.gate_staff_flats enable row level security;
alter table public.gate_passes enable row level security;
alter table public.gate_visits enable row level security;
do $$ declare t text; begin
  foreach t in array array['gate_config','gate_members','gate_staff','gate_staff_flats','gate_passes','gate_visits'] loop
    execute format('create policy mod_all on public.%I for all to authenticated using ((select public.has_module(''gate''))) with check ((select public.has_module(''gate'')))', t);
    execute format('create policy view_gate on public.%I for select to authenticated using ((select public.can_view(''gate'')))', t);
  end loop;
end $$;
create policy read_cfg on public.gate_config for select to authenticated using (true);
create policy own_row on public.gate_members for select to authenticated using (user_id = (select auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gate', 'gate', false, 5242880, array['image/jpeg','image/png','image/webp']) on conflict (id) do nothing;
create policy gate_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'gate' and (public.is_active_guard() or public.has_module('gate') or exists (select 1 from public.gate_members m where m.user_id = auth.uid() and m.status = 'approved')));
create policy gate_read on storage.objects for select to authenticated
  using (bucket_id = 'gate' and (public.can_view('gate') or public.is_active_guard()
         or exists (select 1 from public.gate_members m where m.user_id = auth.uid() and m.status = 'approved'
                    and (storage.foldername(name))[1] in (m.block || '-' || m.flat, 'staff'))));

-- ---------- helpers ----------
create or replace function public.gate_me() returns public.gate_members
language sql stable security definer set search_path = public as
$$ select * from public.gate_members where user_id = auth.uid() and status = 'approved' $$;

create or replace function public.gate_is_guard() returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.guards where id = auth.uid() and active and role in ('guard','both')) or public.has_module('gate') $$;

create or replace function public.gate_new_code() returns text
language plpgsql volatile security definer set search_path = public as $$
declare c text;
begin
  loop
    c := lpad((floor(random() * 900000) + 100000)::int::text, 6, '0');
    exit when not exists (select 1 from public.gate_passes where code = c and active and valid_to > now())
          and not exists (select 1 from public.gate_staff where code = c);
  end loop;
  return c;
end $$;

-- push to every approved member of a flat (or a list of users); text in English + Gujarati
create or replace function public.gate_push(p_block text, p_flat text, p_users uuid[], p_title_en text, p_body_en text,
                                            p_title_gu text, p_body_gu text, p_tag text, p_url text, p_actions boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare v_url text; v_secret text; v_users uuid[];
begin
  select value into v_url from public.app_secrets where key = 'notify_url';
  select value into v_secret from public.app_secrets where key = 'notify_secret';
  if v_url is null or v_secret is null then return; end if;
  v_users := coalesce(p_users, array(select user_id from public.gate_members where block = p_block and flat = p_flat and status = 'approved'));
  if coalesce(cardinality(v_users), 0) = 0 then return; end if;
  perform net.http_post(url := v_url,
    body := jsonb_build_object('kind', 'gate', 'users', to_jsonb(v_users), 'tag', p_tag, 'url', p_url, 'actions', p_actions,
             'msg', jsonb_build_object('en', jsonb_build_array(p_title_en, p_body_en), 'gu', jsonb_build_array(coalesce(p_title_gu, p_title_en), coalesce(p_body_gu, p_body_en)))),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-patrol-secret', v_secret));
exception when others then null;   -- a failed push never blocks the gate
end $$;

create or replace function public.gate_kind_txt(k text, lang text) returns text language sql immutable as $$
  select case lang when 'gu' then case k when 'guest' then 'મહેમાન' when 'delivery' then 'ડિલિવરી' when 'cab' then 'કેબ' when 'help' then 'સર્વિસ / રિપેર' when 'staff' then 'ઘરકામ સ્ટાફ' else 'મુલાકાતી' end
         else case k when 'guest' then 'Guest' when 'delivery' then 'Delivery' when 'cab' then 'Cab' when 'help' then 'Visiting help' when 'staff' then 'Daily help' else 'Visitor' end end
$$;

-- ---------- residents: join a flat ----------
create or replace function public.gate_join(p_block text, p_flat text, p_role text) returns json
language plpgsql security definer set search_path = public as $$
declare p public.ev_profiles; cfg public.gate_config; st text; m public.gate_members;
begin
  if auth.uid() is null then perform public.ev_err('Please log in again.', 'login'); end if;
  select * into p from public.ev_profiles where user_id = auth.uid();
  if p.user_id is null then perform public.ev_err('Please fill in your profile first.', 'gNoProfile'); end if;
  if not public.valid_flat(p_block, p_flat) then perform public.ev_err('This flat does not exist in the society.', 'badFlat', '', upper(p_block) || '-' || p_flat); end if;
  select * into cfg from public.gate_config where id = 1;
  select * into m from public.gate_members where user_id = auth.uid();
  if m.user_id is not null and m.status = 'approved' and m.block = upper(p_block) and m.flat = p_flat then return json_build_object('status', 'approved'); end if;
  -- the committee approves (MyGate "New users"); once a flat has an approved member, that member can approve family too
  st := case when not cfg.members_need_approval then 'approved' else 'pending' end;
  insert into public.gate_members (user_id, block, flat, name, mobile, role, status)
  values (auth.uid(), upper(p_block), p_flat, p.name, p.mobile, coalesce(nullif(p_role, ''), 'family'), st)
  on conflict (user_id) do update set block = excluded.block, flat = excluded.flat, name = excluded.name, mobile = excluded.mobile,
     role = excluded.role, status = excluded.status, decided_by = null, decided_at = null, created_at = now();
  if st = 'pending' then
    perform public.gate_push(upper(p_block), p_flat, null, '👤 New member request', p.name || ' wants to join ' || upper(p_block) || '-' || p_flat || ' in the gate app. Open to approve.',
                             '👤 નવા સભ્યની વિનંતી', p.name || ' ' || upper(p_block) || '-' || p_flat || ' માં જોડાવા માંગે છે. મંજૂર કરવા ખોલો.', 'gate-member', 'events.html?gate=home');
  end if;
  return json_build_object('status', st);
end $$;

-- an approved member of the same flat (or an admin) approves / rejects / removes a member
create or replace function public.gate_member_decide(p_user uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
declare me public.gate_members; m public.gate_members;
begin
  select * into m from public.gate_members where user_id = p_user;
  if m.user_id is null then perform public.ev_err('Member not found.', 'regGone'); end if;
  me := public.gate_me();
  if not public.has_module('gate') and not (me.user_id is not null and me.block = m.block and me.flat = m.flat) then
    perform public.ev_err('Only a member of this flat or the committee can do this.', 'denied');
  end if;
  if p_status = 'removed' then delete from public.gate_members where user_id = p_user; return; end if;
  if p_status not in ('approved','rejected') then perform public.ev_err('Not allowed.', 'denied'); end if;
  update public.gate_members set status = p_status, decided_by = auth.uid(), decided_at = now() where user_id = p_user;
end $$;

create or replace function public.gate_save_push(p_endpoint text, p_p256dh text, p_auth text, p_lang text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  insert into public.gate_res_push (user_id, endpoint, p256dh, auth, lang) values (auth.uid(), p_endpoint, p_p256dh, p_auth, coalesce(nullif(p_lang, ''), 'en'))
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, lang = excluded.lang, updated_at = now();
end $$;

-- ---------- residents: home data ----------
create or replace function public.gate_res_home() returns json
language plpgsql stable security definer set search_path = public as $$
declare m public.gate_members; me_row public.gate_members;
begin
  select * into me_row from public.gate_members where user_id = auth.uid();
  m := public.gate_me();
  if m.user_id is null then
    return json_build_object('member', row_to_json(me_row), 'cfg', (select row_to_json(c) from public.gate_config c where id = 1));
  end if;
  return json_build_object(
    'member', row_to_json(m), 'cfg', (select row_to_json(c) from public.gate_config c where id = 1), 'server_now', now(),
    'members', (select coalesce(json_agg(json_build_object('user_id', x.user_id, 'name', x.name, 'mobile', x.mobile, 'role', x.role, 'status', x.status, 'me', x.user_id = auth.uid()) order by x.status desc, x.created_at), '[]')
                from public.gate_members x where x.block = m.block and x.flat = m.flat and x.status in ('approved','pending')),
    'waiting', (select coalesce(json_agg(row_to_json(v) order by v.created_at desc), '[]') from public.gate_visits v
                where v.block = m.block and v.flat = m.flat and v.status = 'waiting' and v.created_at > now() - interval '2 hours'),
    'today', (select coalesce(json_agg(json_build_object('id', v.id, 'kind', v.kind, 'name', v.name, 'company', v.company, 'status', v.status, 'via', v.via,
                 'decided_name', v.decided_name, 'in_at', v.in_at, 'out_at', v.out_at, 'created_at', v.created_at, 'staff_id', v.staff_id, 'photo_path', v.photo_path, 'mobile', v.mobile, 'vehicle', v.vehicle, 'purpose', v.purpose) order by v.created_at desc), '[]')
              from public.gate_visits v where v.block = m.block and v.flat = m.flat and v.created_at > now() - interval '7 days'),
    'passes', (select coalesce(json_agg(row_to_json(p) order by p.created_at desc), '[]') from public.gate_passes p
               where p.block = m.block and p.flat = m.flat and p.active and p.valid_to > now()),
    'staff', (select coalesce(json_agg(json_build_object('id', s.id, 'name', s.name, 'mobile', s.mobile, 'kind', s.kind, 'photo_path', s.photo_path, 'code', s.code, 'active', s.active,
                 'flats', (select count(*) from public.gate_staff_flats f2 where f2.staff_id = s.id),
                 'inside', exists (select 1 from public.gate_visits v where v.staff_id = s.id and v.status = 'inside'),
                 'days', (select count(distinct (v.in_at at time zone 'Asia/Kolkata')::date) from public.gate_visits v where v.staff_id = s.id and v.in_at > date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'),
                 'last_in', (select max(v.in_at) from public.gate_visits v where v.staff_id = s.id)) order by s.name), '[]')
              from public.gate_staff s join public.gate_staff_flats f on f.staff_id = s.id where f.block = m.block and f.flat = m.flat));
end $$;

-- resident answers a waiting request
create or replace function public.gate_decide(p_visit uuid, p_decision text) returns json
language plpgsql security definer set search_path = public as $$
declare m public.gate_members; v public.gate_visits; st text;
begin
  m := public.gate_me();
  select * into v from public.gate_visits where id = p_visit for update;
  if v.id is null then perform public.ev_err('This request was not found.', 'regGone'); end if;
  if m.user_id is null or m.block <> v.block or m.flat <> v.flat then perform public.ev_err('Only a member of this flat can answer.', 'denied'); end if;
  if v.status <> 'waiting' then
    return json_build_object('ok', false, 'status', v.status, 'by', v.decided_name);   -- someone else already answered
  end if;
  st := case p_decision when 'approve' then 'approved' when 'deny' then 'denied' when 'leave' then 'at_gate' end;
  if st is null then perform public.ev_err('Not allowed.', 'denied'); end if;
  update public.gate_visits set status = st, via = 'app', decided_by = auth.uid(), decided_name = m.name, decided_at = now() where id = v.id;
  return json_build_object('ok', true, 'status', st);
end $$;

-- resident creates a pre-approval (returns the 6-digit code)
create or replace function public.gate_create_pass(p_kind text, p_name text, p_mobile text, p_company text, p_category text,
                                                   p_from timestamptz, p_hours numeric, p_days int, p_max_uses int, p_private boolean, p_note text)
returns json language plpgsql security definer set search_path = public as $$
declare m public.gate_members; p public.gate_passes; v_to timestamptz;
begin
  m := public.gate_me();
  if m.user_id is null then perform public.ev_err('Please join your flat in the gate app first.', 'gNotMember'); end if;
  if p_kind not in ('guest','group','frequent','delivery','cab','help') then perform public.ev_err('Not allowed.', 'denied'); end if;
  if p_kind = 'group' and coalesce(p_max_uses, 0) < 2 then perform public.ev_err('Please enter how many guests can come (2 or more).', 'gNeedLimit'); end if;
  v_to := coalesce(p_from, now()) + case when p_kind = 'frequent' then make_interval(days => greatest(1, least(coalesce(p_days, 30), 365)))
                                         else make_interval(mins => (greatest(0.5, least(coalesce(p_hours, 8), 72)) * 60)::int) end;
  insert into public.gate_passes (code, kind, block, flat, created_by, name, mobile, company, category, note, valid_from, valid_to, max_uses, private)
  values (public.gate_new_code(), p_kind, m.block, m.flat, auth.uid(), nullif(trim(p_name), ''), nullif(trim(p_mobile), ''), nullif(trim(p_company), ''),
          nullif(trim(p_category), ''), nullif(trim(p_note), ''), coalesce(p_from, now()), v_to,
          case when p_kind in ('guest','help','cab') and p_max_uses is null then 1 when p_kind = 'frequent' then null else p_max_uses end, coalesce(p_private, false))
  returning * into p;
  return row_to_json(p);
end $$;

create or replace function public.gate_cancel_pass(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m public.gate_members;
begin
  m := public.gate_me();
  update public.gate_passes set active = false where id = p_id and ((m.user_id is not null and block = m.block and flat = m.flat) or public.has_module('gate'));
end $$;

-- resident adds a daily help (or links an existing one by mobile / code)
create or replace function public.gate_res_staff(p_action text, p_staff uuid, p_name text, p_mobile text, p_kind text, p_code text) returns json
language plpgsql security definer set search_path = public as $$
declare m public.gate_members; s public.gate_staff; cfg public.gate_config;
begin
  m := public.gate_me(); select * into cfg from public.gate_config where id = 1;
  if m.user_id is null then perform public.ev_err('Please join your flat in the gate app first.', 'gNotMember'); end if;
  if p_action = 'remove' then
    delete from public.gate_staff_flats where staff_id = p_staff and block = m.block and flat = m.flat; return json_build_object('ok', true);
  end if;
  if p_action = 'find' then
    select * into s from public.gate_staff where active and (code = nullif(trim(p_code), '') or (nullif(regexp_replace(coalesce(p_mobile, ''), '\D', '', 'g'), '') is not null
              and right(regexp_replace(coalesce(mobile, ''), '\D', '', 'g'), 10) = right(regexp_replace(p_mobile, '\D', '', 'g'), 10))) limit 1;
    if s.id is null then return json_build_object('found', false); end if;
    return json_build_object('found', true, 'id', s.id, 'name', s.name, 'kind', s.kind, 'photo_path', s.photo_path);
  end if;
  if p_action = 'link' then
    select * into s from public.gate_staff where id = p_staff and active;
    if s.id is null then perform public.ev_err('This daily help was not found.', 'regGone'); end if;
  elsif p_action = 'add' then
    if not cfg.resident_can_add_staff then perform public.ev_err('Please ask the guard at the gate to add your daily help.', 'denied'); end if;
    if nullif(trim(p_name), '') is null then perform public.ev_err('Please enter the name.', 'gNeedName'); end if;
    if coalesce(p_mobile, '') !~ '^\s*(\+?91[\s-]?)?[6-9]\d{9}\s*$' then perform public.ev_err('Please add a 10-digit mobile number to continue.', 'needMob', trim(p_name)); end if;
    select * into s from public.gate_staff where right(regexp_replace(coalesce(mobile, ''), '\D', '', 'g'), 10) = right(regexp_replace(p_mobile, '\D', '', 'g'), 10) limit 1;
    if s.id is null then
      insert into public.gate_staff (name, mobile, kind, code, added_by) values (trim(p_name), trim(p_mobile), coalesce(nullif(p_kind, ''), 'Maid'), public.gate_new_code(), auth.uid()) returning * into s;
    end if;
  else perform public.ev_err('Not allowed.', 'denied');
  end if;
  insert into public.gate_staff_flats (staff_id, block, flat, added_by) values (s.id, m.block, m.flat, auth.uid()) on conflict do nothing;
  return json_build_object('ok', true, 'id', s.id, 'code', s.code, 'existing', p_action = 'link');
end $$;

-- ---------- guard ----------
create or replace function public.gate_flat_contacts(p_block text, p_flat text) returns json
language sql stable security definer set search_path = public as $$
  select case when public.gate_is_guard() then coalesce((select json_agg(json_build_object('name', name, 'mobile', mobile, 'role', role) order by role, created_at)
         from public.gate_members where block = upper(p_block) and flat = p_flat and status = 'approved' and mobile is not null), '[]') else '[]' end
$$;

create or replace function public.gate_board() returns json
language plpgsql stable security definer set search_path = public as $$
declare cfg public.gate_config;
begin
  if not public.gate_is_guard() and not public.can_view('gate') then perform public.ev_err('Not allowed.', 'denied'); end if;
  select * into cfg from public.gate_config where id = 1;
  return json_build_object('server_now', now(), 'cfg', row_to_json(cfg),
    'open', (select coalesce(json_agg(json_build_object('id', v.id, 'kind', v.kind, 'name', v.name, 'mobile', v.mobile, 'company', v.company, 'vehicle', v.vehicle, 'purpose', v.purpose,
               'block', v.block, 'flat', v.flat, 'status', v.status, 'via', v.via, 'decided_name', v.decided_name, 'created_at', v.created_at, 'decided_at', v.decided_at,
               'in_at', v.in_at, 'photo_path', v.photo_path, 'staff_id', v.staff_id,
               'members', (select count(*) from public.gate_members g where g.block = v.block and g.flat = v.flat and g.status = 'approved'),
               'over', v.status = 'inside' and v.kind <> 'staff' and v.in_at < now() - make_interval(mins => (cfg.overstay_hours * 60)::int)) order by v.created_at desc), '[]')
             from public.gate_visits v where v.status in ('waiting','approved','denied','at_gate','inside') and v.created_at > now() - interval '3 days'
               and (v.status = 'inside' or v.created_at > now() - interval '3 hours')),
    'counts', (select json_build_object('in_today', count(*) filter (where in_at > date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'),
                 'inside', count(*) filter (where status = 'inside'), 'staff_inside', count(*) filter (where status = 'inside' and kind = 'staff'))
               from public.gate_visits where created_at > now() - interval '3 days'));
end $$;

-- guard enters a visitor for a flat → waiting + push (or straight in if a pass covers it)
create or replace function public.gate_new_visit(p_kind text, p_name text, p_mobile text, p_company text, p_vehicle text, p_purpose text,
                                                 p_block text, p_flat text, p_photo text) returns json
language plpgsql security definer set search_path = public as $$
declare v public.gate_visits; cfg public.gate_config; pz public.gate_passes; k text;
begin
  if not public.gate_is_guard() then perform public.ev_err('Only the gate guard can do this.', 'denied'); end if;
  select * into cfg from public.gate_config where id = 1;
  if not public.valid_flat(p_block, p_flat) then perform public.ev_err('This flat does not exist in the society.', 'badFlat', '', upper(p_block) || '-' || p_flat); end if;
  if p_kind not in ('guest','delivery','cab','help','other') then perform public.ev_err('Not allowed.', 'denied'); end if;
  if p_kind in ('guest','help','other') and nullif(trim(p_name), '') is null then perform public.ev_err('Please enter the visitor''s name.', 'gNeedName'); end if;
  if p_photo is null and ((p_kind in ('guest','help','other') and cfg.photo_guest = 'required') or (p_kind in ('delivery','cab') and cfg.photo_delivery = 'required')) then
    perform public.ev_err('Please take the visitor''s photo.', 'gNeedPhoto');
  end if;
  -- an active delivery / cab pass of this flat lets them in without asking
  select * into pz from public.gate_passes where active and block = upper(p_block) and flat = p_flat and kind = p_kind and p_kind in ('delivery','cab')
     and now() between valid_from and valid_to and (max_uses is null or used < max_uses)
     and (company is null or lower(company) = lower(coalesce(p_company, ''))) order by created_at limit 1;
  insert into public.gate_visits (kind, name, mobile, company, vehicle, purpose, photo_path, block, flat, status, via, guard_id, pass_id, private, in_at)
  values (p_kind, nullif(trim(p_name), ''), nullif(trim(p_mobile), ''), nullif(trim(p_company), ''), nullif(upper(trim(p_vehicle)), ''), nullif(trim(p_purpose), ''),
          p_photo, upper(p_block), p_flat, case when pz.id is not null then 'inside' else 'waiting' end, case when pz.id is not null then 'pass' end, auth.uid(), pz.id,
          coalesce(pz.private, false), case when pz.id is not null then now() end)
  returning * into v;
  if pz.id is not null then
    update public.gate_passes set used = used + 1 where id = pz.id;
    if not pz.private then
      perform public.gate_push(v.block, v.flat, null, '✅ ' || public.gate_kind_txt(v.kind, 'en') || ' entered', coalesce(v.company, '') || ' ' || coalesce(v.name, '') || ' came in (pre-approved).',
                               '✅ ' || public.gate_kind_txt(v.kind, 'gu') || ' આવ્યા', coalesce(v.company, '') || ' ' || coalesce(v.name, '') || ' અંદર આવ્યા (પહેલેથી મંજૂર).', 'gate-' || v.id, 'events.html?gate=home');
    end if;
  else
    k := coalesce(nullif(v.company, ''), '');
    perform public.gate_push(v.block, v.flat, null,
      '🔔 ' || public.gate_kind_txt(v.kind, 'en') || ' at the gate', trim(coalesce(v.name, '') || ' ' || case when k <> '' then '(' || k || ')' else '' end) || ' wants to come to ' || v.block || '-' || v.flat || '. Allow?',
      '🔔 ' || public.gate_kind_txt(v.kind, 'gu') || ' ગેટ પર છે', trim(coalesce(v.name, '') || ' ' || case when k <> '' then '(' || k || ')' else '' end) || ' ' || v.block || '-' || v.flat || ' આવવા માંગે છે. મંજૂરી આપશો?',
      'gate-' || v.id, 'events.html?gate=' || v.id, true);
  end if;
  return row_to_json(v);
end $$;

-- guard records the flat's answer after a phone call (or lets an approved visitor in / out)
create or replace function public.gate_guard_set(p_visit uuid, p_status text, p_note text) returns json
language plpgsql security definer set search_path = public as $$
declare v public.gate_visits;
begin
  if not public.gate_is_guard() then perform public.ev_err('Only the gate guard can do this.', 'denied'); end if;
  select * into v from public.gate_visits where id = p_visit for update;
  if v.id is null then perform public.ev_err('This entry was not found.', 'regGone'); end if;
  if p_status = 'call_ok' then
    update public.gate_visits set status = 'inside', via = coalesce(via, 'call'), decided_name = coalesce(decided_name, 'Phone call'), decided_at = coalesce(decided_at, now()), in_at = now(), note = coalesce(nullif(p_note, ''), note) where id = v.id;
  elsif p_status = 'call_no' then
    update public.gate_visits set status = 'denied', via = 'call', decided_name = 'Phone call', decided_at = now(), note = coalesce(nullif(p_note, ''), note) where id = v.id;
  elsif p_status = 'in' then
    if v.status not in ('approved','at_gate') then perform public.ev_err('This visitor is not approved yet.', 'gNotApproved'); end if;
    update public.gate_visits set status = case when v.status = 'at_gate' then 'left' else 'inside' end, in_at = now(), out_at = case when v.status = 'at_gate' then now() end where id = v.id;
  elsif p_status = 'out' then
    update public.gate_visits set status = 'left', out_at = now() where id = v.id and status in ('inside','approved');
  elsif p_status = 'cancel' then
    update public.gate_visits set status = 'expired', note = coalesce(nullif(p_note, ''), 'Left without entry') where id = v.id and status in ('waiting','denied','approved','at_gate');
  else perform public.ev_err('Not allowed.', 'denied');
  end if;
  select * into v from public.gate_visits where id = p_visit;
  return row_to_json(v);
end $$;

-- guard types a 6-digit code: a pass (guest / delivery / …) or a daily help
create or replace function public.gate_code(p_code text, p_use boolean, p_name text, p_vehicle text, p_photo text) returns json
language plpgsql security definer set search_path = public as $$
declare pz public.gate_passes; s public.gate_staff; v public.gate_visits; ins public.gate_visits; cfg public.gate_config; fl text;
begin
  if not public.gate_is_guard() then perform public.ev_err('Only the gate guard can do this.', 'denied'); end if;
  select * into cfg from public.gate_config where id = 1;
  select * into s from public.gate_staff where code = trim(p_code) and active;
  if s.id is not null then
    select * into ins from public.gate_visits where staff_id = s.id and status = 'inside' order by in_at desc limit 1;
    fl := (select string_agg(block || '-' || flat, ', ' order by block, flat) from public.gate_staff_flats where staff_id = s.id);
    if not p_use then
      return json_build_object('type', 'staff', 'id', s.id, 'name', s.name, 'kind', s.kind, 'photo_path', s.photo_path, 'flats', fl, 'inside', ins.id is not null, 'in_at', ins.in_at);
    end if;
    if ins.id is not null then   -- going out: close every open visit of this help
      update public.gate_visits set status = 'left', out_at = now() where staff_id = s.id and status = 'inside';
      return json_build_object('type', 'staff', 'name', s.name, 'action', 'out');
    end if;
    if p_photo is null and cfg.photo_staff = 'required' then perform public.ev_err('Please take the photo.', 'gNeedPhoto'); end if;
    insert into public.gate_visits (kind, name, mobile, block, flat, status, via, staff_id, guard_id, in_at, photo_path)
    select 'staff', s.name, s.mobile, f.block, f.flat, 'inside', 'staff', s.id, auth.uid(), now(), p_photo from public.gate_staff_flats f where f.staff_id = s.id;
    if not found then
      insert into public.gate_visits (kind, name, mobile, block, flat, status, via, staff_id, guard_id, in_at, photo_path)
      values ('staff', s.name, s.mobile, 'GATE', '-', 'inside', 'staff', s.id, auth.uid(), now(), p_photo);
    end if;
    if cfg.notify_staff_entry then
      perform public.gate_push(f.block, f.flat, null, '🧹 ' || s.name || ' came in', s.kind || ' entered at ' || to_char(now() at time zone 'Asia/Kolkata', 'HH12:MI AM'),
                               '🧹 ' || s.name || ' આવ્યા', s.kind || ' ' || to_char(now() at time zone 'Asia/Kolkata', 'HH12:MI AM') || ' વાગ્યે આવ્યા', 'staff-' || s.id, 'events.html?gate=home')
        from public.gate_staff_flats f where f.staff_id = s.id;
    end if;
    return json_build_object('type', 'staff', 'name', s.name, 'action', 'in', 'flats', fl);
  end if;

  select * into pz from public.gate_passes where code = trim(p_code) and active order by created_at desc limit 1;
  if pz.id is null then perform public.ev_err('This code is not valid. Please check the number.', 'gBadCode'); end if;
  if now() < pz.valid_from then perform public.ev_err('This pass starts later: ' || to_char(pz.valid_from at time zone 'Asia/Kolkata', 'DD-Mon HH12:MI AM') || '.', 'gNotYet', to_char(pz.valid_from at time zone 'Asia/Kolkata', 'DD-Mon HH12:MI AM')); end if;
  if now() > pz.valid_to then perform public.ev_err('This pass has expired.', 'gExpired'); end if;
  if pz.max_uses is not null and pz.used >= pz.max_uses then perform public.ev_err('This pass is already fully used.', 'gUsed'); end if;
  if not p_use then
    return json_build_object('type', 'pass', 'id', pz.id, 'kind', pz.kind, 'name', pz.name, 'company', pz.company, 'category', pz.category, 'block', pz.block, 'flat', pz.flat,
                             'left', case when pz.max_uses is null then null else pz.max_uses - pz.used end, 'valid_to', pz.valid_to, 'private', pz.private, 'note', pz.note);
  end if;
  update public.gate_passes set used = used + 1 where id = pz.id;
  insert into public.gate_visits (kind, name, mobile, company, vehicle, block, flat, status, via, pass_id, guard_id, private, in_at, photo_path)
  values (case when pz.kind in ('group','frequent') then 'guest' else pz.kind end, coalesce(nullif(trim(p_name), ''), pz.name), pz.mobile, pz.company, nullif(upper(trim(p_vehicle)), ''),
          pz.block, pz.flat, 'inside', 'pass', pz.id, auth.uid(), pz.private, now(), p_photo)
  returning * into v;
  if not pz.private then
    perform public.gate_push(v.block, v.flat, null, '✅ ' || public.gate_kind_txt(v.kind, 'en') || ' arrived', coalesce(v.name, coalesce(v.company, 'Your visitor')) || ' came in with your pass.',
                             '✅ ' || public.gate_kind_txt(v.kind, 'gu') || ' આવ્યા', coalesce(v.name, coalesce(v.company, 'તમારા મુલાકાતી')) || ' તમારા પાસથી અંદર આવ્યા.', 'gate-' || v.id, 'events.html?gate=home');
  end if;
  return json_build_object('type', 'pass', 'action', 'in', 'visit', row_to_json(v));
end $$;

-- guard adds a daily help at the gate
create or replace function public.gate_guard_add_staff(p_name text, p_mobile text, p_kind text, p_photo text, p_flats text[]) returns json
language plpgsql security definer set search_path = public as $$
declare s public.gate_staff; f text;
begin
  if not public.gate_is_guard() then perform public.ev_err('Only the gate guard can do this.', 'denied'); end if;
  if nullif(trim(p_name), '') is null then perform public.ev_err('Please enter the name.', 'gNeedName'); end if;
  if coalesce(p_mobile, '') !~ '^\s*(\+?91[\s-]?)?[6-9]\d{9}\s*$' then perform public.ev_err('Please add a 10-digit mobile number to continue.', 'needMob', trim(p_name)); end if;
  select * into s from public.gate_staff where right(regexp_replace(coalesce(mobile, ''), '\D', '', 'g'), 10) = right(regexp_replace(p_mobile, '\D', '', 'g'), 10) limit 1;
  if s.id is null then
    insert into public.gate_staff (name, mobile, kind, photo_path, code, added_by, added_by_guard)
    values (trim(p_name), trim(p_mobile), coalesce(nullif(p_kind, ''), 'Maid'), p_photo, public.gate_new_code(), auth.uid(), true) returning * into s;
  elsif p_photo is not null then update public.gate_staff set photo_path = p_photo where id = s.id;
  end if;
  foreach f in array coalesce(p_flats, '{}') loop
    if public.valid_flat(split_part(f, '-', 1), split_part(f, '-', 2)) then
      insert into public.gate_staff_flats (staff_id, block, flat, added_by) values (s.id, upper(split_part(f, '-', 1)), split_part(f, '-', 2), auth.uid()) on conflict do nothing;
    end if;
  end loop;
  return json_build_object('ok', true, 'id', s.id, 'code', s.code, 'name', s.name);
end $$;

-- old waiting requests expire (every minute with the other ticks)
create or replace function public.gate_tick() returns void language plpgsql security definer set search_path = public as $$
begin
  update public.gate_visits v set status = 'expired', note = coalesce(note, 'No answer')
   where status = 'waiting' and created_at < now() - make_interval(mins => (select wait_expire_min from public.gate_config where id = 1));
end $$;
do $$ begin perform cron.schedule('gate-tick', '* * * * *', 'select public.gate_tick()'); exception when others then null; end $$;

do $$ declare f text; begin
  foreach f in array array['gate_me()','gate_is_guard()','gate_new_code()','gate_join(text,text,text)','gate_member_decide(uuid,text)','gate_save_push(text,text,text,text)',
    'gate_res_home()','gate_decide(uuid,text)','gate_create_pass(text,text,text,text,text,timestamptz,numeric,int,int,boolean,text)','gate_cancel_pass(uuid)',
    'gate_res_staff(text,uuid,text,text,text,text)','gate_flat_contacts(text,text)','gate_board()','gate_new_visit(text,text,text,text,text,text,text,text,text)',
    'gate_guard_set(uuid,text,text)','gate_code(text,boolean,text,text,text)','gate_guard_add_staff(text,text,text,text,text[])'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  execute 'revoke all on function public.gate_push(text,text,uuid[],text,text,text,text,text,text,boolean) from public, anon, authenticated';
  execute 'revoke all on function public.gate_tick() from public, anon, authenticated';
end $$;
