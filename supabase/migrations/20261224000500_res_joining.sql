-- Chairman, 24-Dec-2026 — Phase 1 part b: joining, approvals, move-in / move-out, several units per login
--  * A login asks to join a flat (or confirms its role on a flat it is already linked to): owner → committee;
--    tenant / family → an owner of the flat approves in the app, then the committee (setting: owner + committee / owner only).
--  * Logins already linked with no known role keep their access while the request is decided.
--  * A sign-up is no longer linked to an owner named in the statement just because the names match:
--    the committee confirms it when it approves the owner's request (safer).
--  * Move-in / move-out: date, slot (9–1, 2–6), vehicle, labourers; move-out needs dues cleared (committee can override
--    with a reason); a tenant's move-in needs the owner's NOC or a rent agreement record. The committee approves,
--    the guard sees today's moves, and on the move-out date the people leaving lose that flat's access (login kept).
--  * Everything here sits behind the "residents" module switch and the pilot list (E-903).

-- ---------- settings ----------
create table if not exists public.res_config (
  id int primary key default 1 check (id = 1),
  pilot_flats text[] not null default '{E-903}',
  approval text not null default 'owner_committee' check (approval in ('owner_committee','owner_only')),
  slots jsonb not null default '[{"k":"am","from":"09:00","to":"13:00"},{"k":"pm","from":"14:00","to":"18:00"}]',
  blocked_dates date[] not null default '{}',
  max_labourers int not null default 20 check (max_labourers between 0 and 100),
  days_ahead int not null default 90 check (days_ahead between 1 and 365),
  updated_at timestamptz, updated_by_name text
);
alter table public.res_config enable row level security;
insert into public.res_config (id) values (1) on conflict (id) do nothing;

create or replace function public.res_pilot_unit(p_unit text) returns boolean language sql stable security definer set search_path = public as $$
  select public.mod_on('residents') and upper(p_unit) = any(coalesce((select pilot_flats from public.res_config where id = 1), '{}'))
$$;
revoke all on function public.res_pilot_unit(text) from public, anon, authenticated;

-- approved member of a unit = an active person with a known role
create or replace function public.res_is_member(p_block text, p_flat text, p_roles text[] default array['owner','tenant','family']) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.res_people p where p.user_id = auth.uid() and p.block = p_block and p.flat = p_flat and p.status = 'active' and p.role = any(p_roles))
$$;
revoke all on function public.res_is_member(text, text, text[]) from public, anon, authenticated;

create or replace function public.res_comm_users() returns uuid[] language sql stable security definer set search_path = public as $$
  select array(select user_id from public.admins where is_super or 'residents' = any(modules))
$$;
revoke all on function public.res_comm_users() from public, anon, authenticated;

create or replace function public.res_my_name() returns text language sql stable security definer set search_path = public as $$
  select coalesce((select name from public.guards where id = auth.uid()), public.evc_my_name())
$$;
revoke all on function public.res_my_name() from public, anon, authenticated;

-- a sign-up links to an owner named in the statement only during the committee's merge run, never by itself
create or replace function public.res_attach(p_user uuid, p_block text, p_flat text, p_name text, p_mobile text, p_role text, p_source text) returns uuid
language plpgsql security definer set search_path = public as $$
declare b text := upper(trim(p_block)); f text := trim(p_flat); pid uuid; st uuid; by_name boolean := coalesce(current_setting('res.merge', true), '') = '1' or p_source <> 'profile';
begin
  if p_user is null or not public.res_unit_ok(b, f) then return null; end if;
  select id into pid from public.res_people where user_id = p_user and block = b and flat = f and status <> 'left';
  -- a login waiting for its role, now confirmed as owner by a trusted source (dues link, gate): join the statement owner of the same name
  if pid is not null and by_name and p_role = 'owner' and exists (select 1 from public.res_people where id = pid and role is null) then
    select id into st from public.res_people where block = b and flat = f and user_id is null and status = 'not_joined' and role = 'owner' and public.res_same_name(name, p_name) order by is_primary desc, created_at limit 1;
    if st is not null then
      update public.res_vehicles set person_id = st where person_id = pid;
      update public.res_merge_issues set resolved = true where not resolved and user_id = p_user and block = b and flat = f;
      delete from public.res_people where id = pid;
      update public.res_people set user_id = p_user, status = 'active', mobile = coalesce(public.res_mob(p_mobile), mobile), source = source || '+' || p_source, updated_at = now() where id = st;
      insert into public.res_log (block, flat, person_id, by_name, action, note) values (b, f, st, 'system', 'joined', 'login linked to the owner named in the statement (' || p_source || ')');
      return st;
    end if;
  end if;
  if pid is null then
    if by_name then
      select id into pid from public.res_people where block = b and flat = f and user_id is null and status = 'not_joined' and public.res_same_name(name, p_name) order by is_primary desc, created_at limit 1;
    end if;
    if pid is not null then
      update public.res_people set user_id = p_user, status = 'active', mobile = coalesce(public.res_mob(p_mobile), mobile), source = source || '+' || p_source, updated_at = now() where id = pid;
      insert into public.res_log (block, flat, person_id, by_name, action, note) values (b, f, pid, 'system', 'joined', 'login linked to the owner named in the statement');
    else
      insert into public.res_people (block, flat, user_id, name, role, relation, mobile, status, source)
      values (b, f, p_user, case when length(trim(coalesce(p_name, ''))) >= 2 then trim(p_name) else 'Member' end, p_role, case p_role when 'owner' then 'Owner' when 'tenant' then 'Tenant' end, public.res_mob(p_mobile), 'active', p_source)
      returning id into pid;
      insert into public.res_log (block, flat, person_id, by_name, action, note) values (b, f, pid, 'system', 'added', 'from ' || p_source);
    end if;
  end if;
  if p_role is not null then update public.res_people set role = p_role, relation = coalesce(relation, case p_role when 'owner' then 'Owner' when 'tenant' then 'Tenant' end) where id = pid and role is null; end if;
  return pid;
end $$;
revoke all on function public.res_attach(uuid, text, text, text, text, text, text) from public, anon, authenticated;

do $$ declare s text; begin
  -- res_merge_run: switch on name linking for the run (the rest of the function is unchanged)
  select pg_get_functiondef('public.res_merge_run()'::regprocedure) into s;
  if position('res.merge' in s) = 0 then
    s := replace(s, 'delete from public.res_merge_issues where not resolved;', 'perform set_config(''res.merge'', ''1'', true);
  delete from public.res_merge_issues where not resolved;');
    execute s;
  end if;
end $$;
revoke all on function public.res_merge_run() from public, anon, authenticated;

-- ---------- join / role requests ----------
create table if not exists public.res_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  block text not null, flat text not null,
  name text not null, mobile text,
  role text not null check (role in ('owner','tenant','family')),
  relation text not null,
  person_id uuid references public.res_people(id) on delete set null,       -- the login's existing record on this flat (role to confirm)
  note text,
  stage text not null check (stage in ('owner','committee','approved','rejected','cancelled')),
  owner_by uuid, owner_by_name text, owner_at timestamptz,
  decided_by_name text, decided_at timestamptz, reason text,
  created_at timestamptz not null default now()
);
alter table public.res_requests enable row level security;
create unique index if not exists res_requests_open on public.res_requests (user_id, block, flat) where stage in ('owner','committee');
create index if not exists res_requests_unit on public.res_requests (block, flat, created_at desc);

create or replace function public.res_req_row(r public.res_requests) returns jsonb language sql stable security definer set search_path = public as $$
  select to_jsonb(r) || jsonb_build_object('unit', public.acc_unit_key(r.block, r.flat),
    'kind', case when r.person_id is not null then 'role' else 'join' end)
$$;
revoke all on function public.res_req_row(public.res_requests) from public, anon, authenticated;

-- the decision becomes the record: role on the existing person, the statement owner, or a new person
create or replace function public.res_req_apply(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare r public.res_requests; pid uuid; st uuid; me text := public.res_my_name();
begin
  select * into r from public.res_requests where id = p_id;
  select id into pid from public.res_people where user_id = r.user_id and block = r.block and flat = r.flat and status <> 'left';
  if r.role = 'owner' then
    select id into st from public.res_people where block = r.block and flat = r.flat and user_id is null and status = 'not_joined' and role = 'owner' and public.res_same_name(name, r.name) order by is_primary desc, created_at limit 1;
  end if;
  if st is not null then
    if pid is not null then
      update public.res_vehicles set person_id = st where person_id = pid;
      delete from public.res_people where id = pid and role is null;
      update public.res_people set status = 'left', move_out = current_date, updated_at = now(), updated_by_name = me where id = pid;   -- only if it had a role (kept for history)
    end if;
    update public.res_people set user_id = r.user_id, status = 'active', mobile = coalesce(public.res_mob(r.mobile), mobile), relation = coalesce(r.relation, relation), source = source || '+request', updated_at = now(), updated_by_name = me where id = st;
    pid := st;
  elsif pid is not null then
    update public.res_people set role = r.role, relation = r.relation, mobile = coalesce(mobile, public.res_mob(r.mobile)), updated_at = now(), updated_by_name = me where id = pid;
  else
    insert into public.res_people (block, flat, user_id, name, role, relation, mobile, status, source, move_in, updated_by_name)
    values (r.block, r.flat, r.user_id, r.name, r.role, r.relation, public.res_mob(r.mobile), 'active', 'request', current_date, me) returning id into pid;
  end if;
  update public.res_requests set person_id = pid where id = r.id;
  perform public.res_fix_primary(r.block, r.flat);
  update public.res_merge_issues set resolved = true where not resolved and block = r.block and flat = r.flat and user_id = r.user_id and issue like 'role not known%';
  -- the gate keeps its own member list (one flat per login): add the login if it has none yet
  insert into public.gate_members (user_id, block, flat, name, mobile, role, status, decided_by, decided_at)
  values (r.user_id, r.block, r.flat, r.name, r.mobile, r.role, 'approved', auth.uid(), now()) on conflict (user_id) do nothing;
  update public.gate_members set status = 'approved', role = r.role, decided_by = auth.uid(), decided_at = now() where user_id = r.user_id and block = r.block and flat = r.flat and status = 'pending';
  insert into public.res_log (block, flat, person_id, by_name, action, note) values (r.block, r.flat, pid, me, 'request approved', r.name || ' as ' || r.role || coalesce(' – owner: ' || r.owner_by_name, ''));
  perform public.gate_push(r.block, r.flat, array[r.user_id], '✅ Request approved', format('You are now a member of %s as %s.', public.acc_unit_key(r.block, r.flat), r.role),
    '✅ વિનંતી મંજૂર', format('આપ હવે %s ના સભ્ય છો.', public.acc_unit_key(r.block, r.flat)), 'res-req-' || r.id, 'events.html?app=residents', false);
end $$;
revoke all on function public.res_req_apply(uuid) from public, anon, authenticated;

create or replace function public.res_req_submit(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare pr public.ev_profiles; u text := upper(trim(coalesce(p->>'unit', ''))); b text; f text; ro text := p->>'role'; rel text := trim(coalesce(p->>'relation', ''));
        pid uuid; st text; r public.res_requests; owners uuid[]; n int;
begin
  if auth.uid() is null then raise exception 'Please log in again.' using hint = 'login'; end if;
  select * into pr from public.ev_profiles where user_id = auth.uid();
  if pr.user_id is null then raise exception 'Please fill in your profile (name and mobile) first.' using hint = 'gNoProfile'; end if;
  b := (public.res_split(u))[1]; f := (public.res_split(u))[2];
  if u = '' or not public.res_unit_ok(b, f) then raise exception 'Please choose your block and flat (or shop) number.' using hint = 'rjUnit'; end if;
  if not public.res_pilot_unit(public.acc_unit_key(b, f)) then raise exception 'Joining a flat in the app is being tested with a few flats right now. Please contact the committee.' using hint = 'rjPilot'; end if;
  if coalesce(ro, '') not in ('owner','tenant','family') then raise exception 'Please choose owner, tenant or family member.' using hint = 'rjRole'; end if;
  if length(rel) < 2 then raise exception 'Please choose your relation (e.g. Self, Spouse, Son, Co-owner).' using hint = 'rjRelation'; end if;
  if length(coalesce(p->>'note', '')) > 300 then raise exception 'The note is too long (up to 300 letters).' using hint = 'rjNote'; end if;
  if public.res_is_member(b, f) then raise exception 'You are already an approved member of %.', public.acc_unit_key(b, f) using hint = 'rjAlready'; end if;
  if exists (select 1 from public.res_requests where user_id = auth.uid() and block = b and flat = f and stage in ('owner','committee')) then
    raise exception 'You already have a request for % waiting for approval.', public.acc_unit_key(b, f) using hint = 'rjDup'; end if;
  select count(*) into n from public.res_people where user_id = auth.uid() and status = 'active' and role is not null;
  if n >= 5 then raise exception 'One login can hold up to 5 flats. Please contact the committee.' using hint = 'rjMax'; end if;
  select id into pid from public.res_people where user_id = auth.uid() and block = b and flat = f and status <> 'left';
  owners := array(select x.user_id from public.res_people x where x.block = b and x.flat = f and x.role = 'owner' and x.status = 'active' and x.user_id is not null and x.user_id <> auth.uid());
  st := case when ro in ('tenant','family') and cardinality(owners) > 0 then 'owner' else 'committee' end;
  insert into public.res_requests (user_id, block, flat, name, mobile, role, relation, person_id, note, stage)
  values (auth.uid(), b, f, trim(pr.name), public.res_mob(pr.mobile), ro, rel, pid, nullif(trim(p->>'note'), ''), st) returning * into r;
  insert into public.res_log (block, flat, person_id, by_name, action, note) values (b, f, pid, trim(pr.name), 'join request', ro || ' · ' || rel || case when st = 'owner' then ' – waiting for the owner' else ' – waiting for the committee' end);
  if st = 'owner' then
    perform public.gate_push(b, f, owners, '👤 Approve a member', format('%s asks to join %s as %s. Open to approve.', pr.name, public.acc_unit_key(b, f), ro),
      '👤 સભ્યને મંજૂરી આપો', format('%s %s માં %s તરીકે જોડાવા માંગે છે. મંજૂર કરવા ખોલો.', pr.name, public.acc_unit_key(b, f), case ro when 'tenant' then 'ભાડૂત' else 'પરિવારજન' end), 'res-req-' || r.id, 'events.html?app=residents', false);
  else
    perform public.gate_push(b, f, public.res_comm_users(), '👤 New member request', format('%s asks to join %s as %s.', pr.name, public.acc_unit_key(b, f), ro),
      '👤 નવા સભ્યની વિનંતી', format('%s %s માં જોડાવા માંગે છે.', pr.name, public.acc_unit_key(b, f)), 'res-req-' || r.id, 'admin.html', false);
  end if;
  return json_build_object('id', r.id, 'stage', st);
end $$;

create or replace function public.res_req_cancel(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare r public.res_requests;
begin
  update public.res_requests set stage = 'cancelled', decided_at = now(), decided_by_name = public.res_my_name() where id = p_id and user_id = auth.uid() and stage in ('owner','committee') returning * into r;
  if r.id is null then raise exception 'This request is already decided.' using hint = 'rjGone'; end if;
  insert into public.res_log (block, flat, by_name, action, note) values (r.block, r.flat, r.name, 'request cancelled', r.role);
end $$;

-- an owner of the flat answers a tenant / family request
create or replace function public.res_req_owner_decide(p_id uuid, p_approve boolean, p_reason text) returns json language plpgsql security definer set search_path = public as $$
declare r public.res_requests; cfg public.res_config; me text := public.res_my_name();
begin
  select * into r from public.res_requests where id = p_id for update;
  if r.id is null or not public.res_is_member(r.block, r.flat, array['owner']) then raise exception 'Only an owner of this flat can answer this request.' using hint = 'denied'; end if;
  if r.stage <> 'owner' then raise exception 'This request is already decided.' using hint = 'rjGone'; end if;
  if r.user_id = auth.uid() then raise exception 'You cannot approve your own request.' using hint = 'denied'; end if;
  select * into cfg from public.res_config where id = 1;
  if not p_approve then
    if length(trim(coalesce(p_reason, ''))) < 5 then raise exception 'Please write the reason (at least 5 letters), so the person knows why.' using hint = 'rjReason'; end if;
    update public.res_requests set stage = 'rejected', owner_by = auth.uid(), owner_by_name = me, owner_at = now(), decided_by_name = me, decided_at = now(), reason = trim(p_reason) where id = r.id;
    insert into public.res_log (block, flat, by_name, action, note) values (r.block, r.flat, me, 'request rejected by owner', r.name || ' – ' || trim(p_reason));
    perform public.gate_push(r.block, r.flat, array[r.user_id], '❌ Request not approved', format('The owner of %s did not approve your request: %s', public.acc_unit_key(r.block, r.flat), trim(p_reason)),
      '❌ વિનંતી નામંજૂર', format('%s ના માલિકે આપની વિનંતી મંજૂર કરી નથી: %s', public.acc_unit_key(r.block, r.flat), trim(p_reason)), 'res-req-' || r.id, 'events.html?app=residents', false);
    return json_build_object('stage', 'rejected');
  end if;
  update public.res_requests set owner_by = auth.uid(), owner_by_name = me, owner_at = now(), stage = case when cfg.approval = 'owner_only' then 'approved' else 'committee' end,
         decided_by_name = case when cfg.approval = 'owner_only' then me end, decided_at = case when cfg.approval = 'owner_only' then now() end where id = r.id returning * into r;
  insert into public.res_log (block, flat, by_name, action, note) values (r.block, r.flat, me, 'request approved by owner', r.name || ' as ' || r.role);
  if r.stage = 'approved' then perform public.res_req_apply(r.id);
  else perform public.gate_push(r.block, r.flat, public.res_comm_users(), '👤 Member request', format('%s (%s) – approved by the owner %s; waiting for the committee.', r.name, public.acc_unit_key(r.block, r.flat), me),
         '👤 સભ્યની વિનંતી', format('%s (%s) – માલિકે મંજૂર કરી; કમિટીની મંજૂરી બાકી.', r.name, public.acc_unit_key(r.block, r.flat)), 'res-req-' || r.id, 'admin.html', false);
  end if;
  return json_build_object('stage', r.stage);
end $$;

-- the committee decides (it may also decide while the owner has not answered)
create or replace function public.res_req_admin_decide(p_id uuid, p_approve boolean, p_reason text) returns json language plpgsql security definer set search_path = public as $$
declare r public.res_requests; me text := public.res_my_name();
begin
  if not public.has_module('residents') then raise exception 'Only the committee can decide member requests.' using hint = 'denied'; end if;
  select * into r from public.res_requests where id = p_id for update;
  if r.id is null or r.stage not in ('owner','committee') then raise exception 'This request is already decided.' using hint = 'rjGone'; end if;
  if r.stage = 'owner' and length(trim(coalesce(p_reason, ''))) < 5 then
    raise exception 'The owner has not answered yet. To decide without the owner, write the reason (at least 5 letters).' using hint = 'rjReason'; end if;
  if not p_approve and length(trim(coalesce(p_reason, ''))) < 5 then raise exception 'Please write the reason (at least 5 letters), so the person knows why.' using hint = 'rjReason'; end if;
  update public.res_requests set stage = case when p_approve then 'approved' else 'rejected' end, decided_by_name = me, decided_at = now(), reason = nullif(trim(p_reason), '') where id = r.id returning * into r;
  if p_approve then perform public.res_req_apply(r.id);
  else
    insert into public.res_log (block, flat, by_name, action, note) values (r.block, r.flat, me, 'request rejected', r.name || ' – ' || r.reason);
    perform public.gate_push(r.block, r.flat, array[r.user_id], '❌ Request not approved', format('The committee did not approve your request for %s: %s', public.acc_unit_key(r.block, r.flat), r.reason),
      '❌ વિનંતી નામંજૂર', format('કમિટીએ %s માટે આપની વિનંતી મંજૂર કરી નથી: %s', public.acc_unit_key(r.block, r.flat), r.reason), 'res-req-' || r.id, 'events.html?app=residents', false);
  end if;
  return json_build_object('stage', r.stage);
end $$;

-- ---------- move-in / move-out ----------
create table if not exists public.res_moves (
  id uuid primary key default gen_random_uuid(),
  block text not null, flat text not null,
  kind text not null check (kind in ('in','out')),
  on_date date not null, slot text not null,
  vehicle text check (vehicle is null or length(vehicle) <= 40),
  labourers int not null default 0 check (labourers between 0 and 100),
  as_tenant boolean not null default false,                 -- move-in of a tenant (needs NOC or rent agreement)
  names text,                                               -- move-in: who is moving in
  people uuid[] not null default '{}',                      -- move-out: tenants / family who leave (their access ends on the date)
  note text check (note is null or length(note) <= 300),
  status text not null default 'pending' check (status in ('pending','approved','rejected','cancelled','done')),
  override_reason text, reason text,
  by_user uuid, by_name text, created_at timestamptz not null default now(),
  decided_by_name text, decided_at timestamptz,
  done_by_name text, done_at timestamptz, access_ended_at timestamptz
);
alter table public.res_moves enable row level security;
create index if not exists res_moves_day on public.res_moves (on_date, status);
create index if not exists res_moves_unit on public.res_moves (block, flat, on_date desc);

create or replace function public.res_move_checks(p_block text, p_flat text, p_kind text, p_as_tenant boolean, p_date date) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'dues', coalesce((public.notice_dues(p_block, p_flat)->>'out')::numeric, 0),
    'dues_month', public.notice_dues(p_block, p_flat)->>'month',
    'noc', case when p_kind = 'in' and p_as_tenant then
             exists (select 1 from public.noc_applications n where n.block = p_block and n.flat = p_flat and n.txn_type = 'rent' and n.status = 'approved' and n.created_at > now() - interval '18 months')
             or exists (select 1 from public.res_tenancies t where t.block = p_block and t.flat = p_flat and t.status = 'active' and coalesce(p_date, current_date) between t.start_on - 30 and t.end_on) end)
$$;
revoke all on function public.res_move_checks(text, text, text, boolean, date) from public, anon, authenticated;

create or replace function public.res_move_row(m public.res_moves) returns jsonb language sql stable security definer set search_path = public as $$
  select to_jsonb(m) || jsonb_build_object('unit', public.acc_unit_key(m.block, m.flat),
    'leaving', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'role', p.role, 'status', p.status)), '[]') from public.res_people p where p.id = any(m.people)),
    'slot_txt', (select s->>'from' || '–' || (s->>'to') from public.res_config c, jsonb_array_elements(c.slots) s where c.id = 1 and s->>'k' = m.slot))
$$;
revoke all on function public.res_move_row(public.res_moves) from public, anon, authenticated;

create or replace function public.res_move_submit(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare u text := upper(trim(coalesce(p->>'unit', ''))); b text; f text; cfg public.res_config; d date; k text := p->>'kind'; sl text := p->>'slot'; lab int; ppl uuid[]; m public.res_moves;
        today date := (now() at time zone 'Asia/Kolkata')::date; tn boolean := coalesce((p->>'as_tenant')::boolean, false); ck jsonb; warn text[] := '{}';
begin
  b := (public.res_split(u))[1]; f := (public.res_split(u))[2];
  if not public.res_pilot_unit(u) or not public.res_is_member(b, f) then raise exception 'Only an approved member of this flat can ask for a move.' using hint = 'denied'; end if;
  select * into cfg from public.res_config where id = 1;
  if coalesce(k, '') not in ('in','out') then raise exception 'Please choose move-in or move-out.' using hint = 'rmKind'; end if;
  begin d := nullif(p->>'on_date', '')::date; exception when others then d := null; end;
  if d is null then raise exception 'Please choose the date of the move.' using hint = 'rmDate'; end if;
  if d < today then raise exception 'The move date cannot be in the past.' using hint = 'rmDate'; end if;
  if d > today + cfg.days_ahead then raise exception 'Moves can be booked up to % days ahead.', cfg.days_ahead using hint = 'rmDate'; end if;
  if d = any(cfg.blocked_dates) then raise exception 'Moves are not allowed on %. Please choose another date.', to_char(d, 'DD-Mon-YYYY') using hint = 'rmDate'; end if;
  if not exists (select 1 from jsonb_array_elements(cfg.slots) s where s->>'k' = coalesce(sl, '')) then raise exception 'Please choose a time slot.' using hint = 'rmSlot'; end if;
  begin lab := coalesce(nullif(p->>'labourers', '')::int, 0); exception when others then lab := -1; end;
  if lab < 0 or lab > cfg.max_labourers then raise exception 'Number of labourers must be between 0 and %.', cfg.max_labourers using hint = 'rmLab'; end if;
  if length(coalesce(p->>'vehicle', '')) > 40 then raise exception 'Vehicle details are too long (up to 40 letters), e.g. Tempo GJ01AB1234.' using hint = 'rmVeh'; end if;
  if length(coalesce(p->>'note', '')) > 300 then raise exception 'The note is too long (up to 300 letters).' using hint = 'rmNote'; end if;
  if exists (select 1 from public.res_moves x where x.block = b and x.flat = f and x.kind = k and x.on_date = d and x.status in ('pending','approved')) then
    raise exception 'This flat already has a % request for that date.', case k when 'in' then 'move-in' else 'move-out' end using hint = 'rmDup'; end if;
  if k = 'in' then
    if length(trim(coalesce(p->>'names', ''))) < 2 then raise exception 'Please write who is moving in.' using hint = 'rmNames'; end if;
    if length(p->>'names') > 200 then raise exception 'Names are too long (up to 200 letters).' using hint = 'rmNames'; end if;
  else
    ppl := array(select x::uuid from jsonb_array_elements_text(coalesce(p->'people', '[]')) x);
    if exists (select 1 from unnest(ppl) x where not exists (select 1 from public.res_people q where q.id = x and q.block = b and q.flat = f and q.status <> 'left' and q.role in ('tenant','family'))) then
      raise exception 'Only tenants or family members of this flat can be marked as leaving. Owners stay owners – a sale goes through an NOC.' using hint = 'rmPeople'; end if;
  end if;
  ck := public.res_move_checks(b, f, k, k = 'in' and tn, d);
  if k = 'out' and (ck->>'dues')::numeric > 0 then warn := array_append(warn, 'dues'); end if;
  if k = 'in' and tn and not (ck->>'noc')::boolean then warn := array_append(warn, 'noc'); end if;
  insert into public.res_moves (block, flat, kind, on_date, slot, vehicle, labourers, as_tenant, names, people, note, by_user, by_name)
  values (b, f, k, d, sl, nullif(trim(p->>'vehicle'), ''), lab, k = 'in' and tn, nullif(trim(p->>'names'), ''), coalesce(ppl, '{}'), nullif(trim(p->>'note'), ''), auth.uid(), public.res_my_name()) returning * into m;
  insert into public.res_log (block, flat, by_name, action, note) values (b, f, m.by_name, 'move-' || k || ' requested', to_char(d, 'DD-Mon-YYYY') || ' ' || sl);
  perform public.gate_push(b, f, public.res_comm_users(), case k when 'in' then '🚚 Move-in request' else '🚚 Move-out request' end, format('%s – %s, %s.', u, to_char(d, 'DD-Mon-YYYY'), sl),
    case k when 'in' then '🚚 આવવાની વિનંતી' else '🚚 ખાલી કરવાની વિનંતી' end, format('%s – %s.', u, to_char(d, 'DD-Mon-YYYY')), 'res-move-' || m.id, 'admin.html', false);
  return json_build_object('id', m.id, 'warnings', warn, 'checks', ck);
end $$;

create or replace function public.res_move_cancel(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare m public.res_moves;
begin
  select * into m from public.res_moves where id = p_id;
  if m.id is null or not public.res_is_member(m.block, m.flat) then raise exception 'Only a member of this flat can cancel it.' using hint = 'denied'; end if;
  if m.status not in ('pending','approved') or m.access_ended_at is not null then raise exception 'This move can no longer be cancelled. Please contact the committee.' using hint = 'rmGone'; end if;
  update public.res_moves set status = 'cancelled', decided_by_name = public.res_my_name(), decided_at = now() where id = m.id;
  insert into public.res_log (block, flat, by_name, action, note) values (m.block, m.flat, public.res_my_name(), 'move cancelled', to_char(m.on_date, 'DD-Mon-YYYY'));
end $$;

-- on the move-out date: the people leaving lose this flat's access (gate, notices, bookings); their login stays
create or replace function public.res_move_end_access() returns int language plpgsql security definer set search_path = public as $$
declare m record; p record; n int := 0; today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  for m in select * from public.res_moves where kind = 'out' and status in ('approved','done') and access_ended_at is null and on_date <= today for update loop
    for p in select * from public.res_people where id = any(m.people) and status <> 'left' loop
      update public.res_people set status = 'left', move_out = m.on_date, is_primary = false, updated_at = now(), updated_by_name = 'system' where id = p.id;
      if p.user_id is not null then delete from public.gate_members where user_id = p.user_id and block = m.block and flat = m.flat; end if;
      insert into public.res_log (block, flat, person_id, by_name, action, note) values (m.block, m.flat, p.id, 'system', 'moved out', to_char(m.on_date, 'DD-Mon-YYYY') || ' – move-out request; flat access ended');
      n := n + 1;
    end loop;
    -- a rent agreement whose tenants have all left is ended
    update public.res_tenancies t set status = 'ended', ended_on = m.on_date, end_note = 'Tenants moved out (move-out request)'
     where t.block = m.block and t.flat = m.flat and t.status = 'active' and cardinality(t.tenants) > 0
       and not exists (select 1 from public.res_people q where q.id = any(t.tenants) and q.status <> 'left');
    if not exists (select 1 from public.res_tenancies t where t.block = m.block and t.flat = m.flat and t.status = 'active') then
      update public.society_flats set status = 'owner', updated_at = now(), updated_by_name = 'system' where block = m.block and flat = m.flat and status = 'rented';
    end if;
    perform public.res_fix_primary(m.block, m.flat);
    update public.res_moves set access_ended_at = now() where id = m.id;
  end loop;
  return n;
end $$;
revoke all on function public.res_move_end_access() from public, anon, authenticated;
do $$ begin perform cron.schedule('res-move-end-access', '5 19 * * *', 'select public.res_move_end_access()'); exception when others then null; end $$;   -- 00:35 India time

create or replace function public.res_move_admin_decide(p_id uuid, p_approve boolean, p_reason text, p_override text default null) returns json
language plpgsql security definer set search_path = public as $$
declare m public.res_moves; ck jsonb; me text := public.res_my_name();
begin
  if not public.has_module('residents') then raise exception 'Only the committee can decide moves.' using hint = 'denied'; end if;
  select * into m from public.res_moves where id = p_id for update;
  if m.id is null or m.status <> 'pending' then raise exception 'This move is already decided.' using hint = 'rmGone'; end if;
  if not p_approve then
    if length(trim(coalesce(p_reason, ''))) < 5 then raise exception 'Please write the reason (at least 5 letters), so the flat knows why.' using hint = 'rmReason'; end if;
    update public.res_moves set status = 'rejected', reason = trim(p_reason), decided_by_name = me, decided_at = now() where id = m.id;
    insert into public.res_log (block, flat, by_name, action, note) values (m.block, m.flat, me, 'move rejected', trim(p_reason));
    perform public.gate_push(m.block, m.flat, array[m.by_user], '❌ Move not approved', format('Your move on %s was not approved: %s', to_char(m.on_date, 'DD-Mon-YYYY'), trim(p_reason)),
      '❌ મંજૂરી નથી', format('%s ની આપની વિનંતી મંજૂર થઈ નથી: %s', to_char(m.on_date, 'DD-Mon-YYYY'), trim(p_reason)), 'res-move-' || m.id, 'events.html?app=residents', false);
    return json_build_object('status', 'rejected');
  end if;
  ck := public.res_move_checks(m.block, m.flat, m.kind, m.as_tenant, m.on_date);
  if m.kind = 'in' and m.as_tenant and not (ck->>'noc')::boolean then
    raise exception 'A tenant''s move-in needs the owner''s NOC for rent or a rent agreement in Flats & residents. Add it first, then approve.' using hint = 'rmNoc'; end if;
  if m.kind = 'out' and (ck->>'dues')::numeric > 0 and length(trim(coalesce(p_override, ''))) < 10 then
    raise exception 'Dues of ₹% are pending. Clear them first, or write why you approve anyway (at least 10 letters).', to_char((ck->>'dues')::numeric, 'FM99,99,99,990') using hint = 'rmDues'; end if;
  update public.res_moves set status = 'approved', decided_by_name = me, decided_at = now(),
         override_reason = case when m.kind = 'out' and (ck->>'dues')::numeric > 0 then trim(p_override) end where id = m.id;
  insert into public.res_log (block, flat, by_name, action, note) values (m.block, m.flat, me, 'move-' || m.kind || ' approved',
    to_char(m.on_date, 'DD-Mon-YYYY') || case when m.kind = 'out' and (ck->>'dues')::numeric > 0 then ' – dues override: ' || trim(p_override) else '' end);
  perform public.gate_push(m.block, m.flat, array[m.by_user], '✅ Move approved', format('Your move on %s is approved. The guard has the details.', to_char(m.on_date, 'DD-Mon-YYYY')),
    '✅ મંજૂર', format('%s ની આપની વિનંતી મંજૂર. ગાર્ડ પાસે વિગત છે.', to_char(m.on_date, 'DD-Mon-YYYY')), 'res-move-' || m.id, 'events.html?app=residents', false);
  perform public.res_move_end_access();   -- a move-out dated today (or earlier) takes effect now
  return json_build_object('status', 'approved');
end $$;

-- ---------- guard: today's approved moves on the gate screen ----------
create or replace function public.res_moves_guard() returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.mod_on('residents') then return '[]'::json; end if;
  if not (exists (select 1 from public.guards where id = auth.uid() and active) or public.can_view('residents') or public.can_view('gate')) then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return (select coalesce(json_agg(jsonb_build_object('id', m.id, 'unit', public.acc_unit_key(m.block, m.flat), 'kind', m.kind, 'slot', m.slot,
            'slot_txt', (public.res_move_row(m))->>'slot_txt', 'vehicle', m.vehicle, 'labourers', m.labourers, 'names', m.names, 'status', m.status, 'done_at', m.done_at,
            'leaving', (select string_agg(p.name, ', ') from public.res_people p where p.id = any(m.people))) order by m.slot, m.block, m.flat), '[]')
          from public.res_moves m where m.on_date = (now() at time zone 'Asia/Kolkata')::date and m.status in ('approved','done'));
end $$;

create or replace function public.res_move_guard_done(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare m public.res_moves;
begin
  if not (exists (select 1 from public.guards where id = auth.uid() and active) or public.has_module('residents') or public.has_module('gate')) then raise exception 'Not allowed.' using hint = 'denied'; end if;
  update public.res_moves set status = 'done', done_at = now(), done_by_name = public.res_my_name()
   where id = p_id and status = 'approved' and on_date = (now() at time zone 'Asia/Kolkata')::date returning * into m;
  if m.id is null then raise exception 'This move is not approved for today.' using hint = 'rmGone'; end if;
  insert into public.res_log (block, flat, by_name, action, note) values (m.block, m.flat, m.done_by_name, 'move-' || m.kind || ' completed', 'at the gate');
end $$;

-- ---------- resident: my flats, requests, approvals, moves ----------
create or replace function public.res_res_home() returns json language plpgsql stable security definer set search_path = public as $$
declare cfg public.res_config; pr public.ev_profiles; units text[]; own text[];
begin
  select * into cfg from public.res_config where id = 1;
  select * into pr from public.ev_profiles where user_id = auth.uid();
  if not public.mod_on('residents') or not (
       exists (select 1 from public.res_people p where p.user_id = auth.uid() and p.status <> 'left' and public.acc_unit_key(p.block, p.flat) = any(cfg.pilot_flats))
    or (pr.user_id is not null and public.acc_unit_key(upper(pr.block), pr.flat) = any(cfg.pilot_flats))) then
    return json_build_object('pilot_ok', false);
  end if;
  units := array(select public.acc_unit_key(p.block, p.flat) from public.res_people p where p.user_id = auth.uid() and p.status = 'active' and p.role is not null);
  own := array(select public.acc_unit_key(p.block, p.flat) from public.res_people p where p.user_id = auth.uid() and p.status = 'active' and p.role = 'owner');
  return json_build_object('pilot_ok', true, 'server_now', now(),
    'profile', case when pr.user_id is not null then json_build_object('name', pr.name, 'mobile', pr.mobile, 'unit', public.acc_unit_key(upper(pr.block), pr.flat)) end,
    'cfg', json_build_object('pilot_flats', cfg.pilot_flats, 'approval', cfg.approval, 'slots', cfg.slots, 'blocked_dates', cfg.blocked_dates, 'max_labourers', cfg.max_labourers, 'days_ahead', cfg.days_ahead),
    'units', (select coalesce(json_agg(json_build_object('unit', public.acc_unit_key(p.block, p.flat), 'block', p.block, 'flat', p.flat, 'type', public.res_type(s.bhk), 'role', p.role, 'relation', p.relation,
               'primary', p.is_primary, 'pilot', public.acc_unit_key(p.block, p.flat) = any(cfg.pilot_flats), 'person_id', p.id,
               'state', case when p.role is not null then 'member' when exists (select 1 from public.res_requests r where r.user_id = auth.uid() and r.block = p.block and r.flat = p.flat and r.stage in ('owner','committee')) then 'waiting' else 'role_needed' end)
               order by (p.role is null), p.block, p.flat), '[]')
              from public.res_people p join public.society_flats s on s.block = p.block and s.flat = p.flat where p.user_id = auth.uid() and p.status = 'active'),
    'requests', (select coalesce(json_agg(public.res_req_row(r) order by r.created_at desc), '[]') from (select * from public.res_requests r where r.user_id = auth.uid() order by created_at desc limit 20) r),
    'to_approve', (select coalesce(json_agg(public.res_req_row(r) order by r.created_at), '[]') from public.res_requests r where r.stage = 'owner' and r.user_id <> auth.uid() and public.acc_unit_key(r.block, r.flat) = any(own)),
    'people', (select coalesce(json_agg(json_build_object('id', p.id, 'unit', public.acc_unit_key(p.block, p.flat), 'name', p.name, 'role', p.role, 'relation', p.relation, 'me', p.user_id = auth.uid(), 'joined', p.user_id is not null) order by p.block, p.flat, p.is_primary desc, p.role, p.name), '[]')
               from public.res_people p where p.status <> 'left' and p.role is not null and public.acc_unit_key(p.block, p.flat) = any(units)),
    'moves', (select coalesce(json_agg(public.res_move_row(m) order by m.on_date desc, m.created_at desc), '[]') from (select * from public.res_moves m where public.acc_unit_key(m.block, m.flat) = any(units) order by on_date desc limit 30) m),
    'dues', (select coalesce(json_object_agg(x, public.notice_dues((public.res_split(x))[1], (public.res_split(x))[2])->'out'), '{}') from unnest(units) x));
end $$;

-- ---------- committee ----------
create or replace function public.res_admin_requests() returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_view('residents') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return json_build_object('server_now', now(), 'module_on', public.mod_on('residents'),
    'cfg', (select to_jsonb(c) from public.res_config c where id = 1), 'is_super', public.is_super_admin(),
    'requests', (select coalesce(json_agg(public.res_req_row(r) || jsonb_build_object(
                    'statement_owner', (select p.name from public.res_people p where p.block = r.block and p.flat = r.flat and p.status = 'not_joined' and p.role = 'owner' and public.res_same_name(p.name, r.name) limit 1),
                    'owner_names', (select string_agg(p.name, ', ') from public.res_people p where p.block = r.block and p.flat = r.flat and p.role = 'owner' and p.status <> 'left'),
                    'on_unit', (select count(*) from public.res_people p where p.block = r.block and p.flat = r.flat and p.status = 'active' and p.role is not null),
                    'dues', public.notice_dues(r.block, r.flat)->'out') order by (r.stage in ('owner','committee')) desc, r.created_at desc), '[]')
                 from (select * from public.res_requests order by (stage in ('owner','committee')) desc, created_at desc limit 300) r),
    'moves', (select coalesce(json_agg(public.res_move_row(m) || jsonb_build_object('checks', public.res_move_checks(m.block, m.flat, m.kind, m.as_tenant, m.on_date)) order by (m.status = 'pending') desc, m.on_date, m.slot), '[]')
              from (select * from public.res_moves where status = 'pending' or on_date >= (now() at time zone 'Asia/Kolkata')::date - 30 order by on_date desc limit 300) m));
end $$;

create or replace function public.res_admin_settings(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare c public.res_config; s jsonb; bad text; d date;
begin
  if not public.is_super_admin() then raise exception 'Only the super admin can change these settings.' using hint = 'denied'; end if;
  if p ? 'approval' and coalesce(p->>'approval', '') not in ('owner_committee','owner_only') then raise exception 'Choose "owner + committee" or "owner only".' using hint = 'rsApproval'; end if;
  if p ? 'slots' then
    if jsonb_typeof(p->'slots') <> 'array' or jsonb_array_length(p->'slots') not between 1 and 6 then raise exception 'Keep 1 to 6 time slots.' using hint = 'rsSlots'; end if;
    for s in select * from jsonb_array_elements(p->'slots') loop
      if coalesce(s->>'from', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or coalesce(s->>'to', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or s->>'to' <= s->>'from' then
        raise exception 'Each slot needs a start and an end time, like 09:00 to 13:00 (end after start).' using hint = 'rsSlots'; end if;
    end loop;
  end if;
  if p ? 'blocked_dates' then
    begin perform array(select x::date from jsonb_array_elements_text(p->'blocked_dates') x); exception when others then raise exception 'Please check the blocked dates.' using hint = 'rsBlocked'; end;
  end if;
  if p ? 'max_labourers' and coalesce((p->>'max_labourers')::int, -1) not between 0 and 100 then raise exception 'Maximum labourers must be between 0 and 100.' using hint = 'rsLab'; end if;
  if p ? 'days_ahead' and coalesce((p->>'days_ahead')::int, 0) not between 1 and 365 then raise exception 'Booking window must be between 1 and 365 days.' using hint = 'rsAhead'; end if;
  if p ? 'pilot_flats' then
    select x into bad from jsonb_array_elements_text(p->'pilot_flats') x where not public.res_unit_ok((public.res_split(upper(x)))[1], (public.res_split(upper(x)))[2]) limit 1;
    if bad is not null then raise exception 'Flat % is not in the society list.', bad using hint = 'rsPilot'; end if;
  end if;
  update public.res_config set approval = coalesce(p->>'approval', approval),
         slots = case when p ? 'slots' then (select jsonb_agg(jsonb_build_object('k', coalesce(nullif(s2->>'k', ''), 's' || o), 'from', s2->>'from', 'to', s2->>'to')) from jsonb_array_elements(p->'slots') with ordinality t(s2, o)) else slots end,
         blocked_dates = case when p ? 'blocked_dates' then array(select distinct x::date from jsonb_array_elements_text(p->'blocked_dates') x order by 1) else blocked_dates end,
         max_labourers = coalesce((p->>'max_labourers')::int, max_labourers), days_ahead = coalesce((p->>'days_ahead')::int, days_ahead),
         pilot_flats = case when p ? 'pilot_flats' then array(select distinct upper(trim(x)) from jsonb_array_elements_text(p->'pilot_flats') x) else pilot_flats end,
         updated_at = now(), updated_by_name = public.res_my_name() where id = 1 returning * into c;
  insert into public.res_log (by_name, action, note) values (c.updated_by_name, 'joining & move settings', 'approval ' || c.approval || ', ' || jsonb_array_length(c.slots) || ' slots, ' || cardinality(c.blocked_dates) || ' blocked dates');
  return to_json(c);
end $$;

do $$ declare f text; begin
  foreach f in array array['res_req_submit(jsonb)','res_req_cancel(uuid)','res_req_owner_decide(uuid,boolean,text)','res_req_admin_decide(uuid,boolean,text)',
                           'res_move_submit(jsonb)','res_move_cancel(uuid)','res_move_admin_decide(uuid,boolean,text,text)','res_moves_guard()','res_move_guard_done(uuid)',
                           'res_res_home()','res_admin_requests()','res_admin_settings(jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
