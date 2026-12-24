-- Chairman, 24-Dec-2026 — Phase 1 part c: Roles & access (Settings → 👥 Roles & access, super admin only)
--  * Built-in roles (Super admin, Chairman, Secretary, Treasurer, Accountant, Block representative, Helpdesk manager,
--    Facility manager, View-only, Auditor) and custom roles: modules × View / Create-edit / Approve / Export.
--  * Block representatives: change things only in their own block, view all blocks.
--  * Roles are given to people with a start and an end date (committee terms); access stops on the end date,
--    the super admin is reminded 15 days before. Every grant, change and removal is logged.
--  * One check for everything: has_permission(module, action, block). has_module / can_view / is_admin / is_super_admin /
--    can_edit_any / my_role now read the roles, so every existing screen keeps working unchanged.
--  * Existing admins keep exactly the same access (checked below – the migration stops if anything differs):
--    super admin → Super admin; "view Solar, Events, Scoring, Meal Pass" → custom role "Committee viewer";
--    "edit Solar" → custom role "Solar operator".
--  * Phone numbers of residents are hidden (xxxxxx1234) in Flats & residents for everyone; the super admin and admins with
--    edit access can show a number only by giving a reason, and every reveal is logged.
--  * Accounts, Gate and EV stay super-admin only (as today), so roles cannot grant them yet.
--  * The admins table is kept as a mirror of the roles (login checks of the admin edge function and names use it).

-- ---------- tables ----------
create table if not exists public.acl_roles (
  id text primary key check (id ~ '^[a-z0-9_]{2,40}$'),
  name text not null unique check (length(trim(name)) between 2 and 40),
  description text,
  builtin boolean not null default false,
  is_super boolean not null default false,
  block_scoped boolean not null default false,          -- edit / approve only in the person's own block; view everywhere
  perms jsonb not null default '{}',                    -- {"residents": {"view":true,"edit":true,"approve":true,"export":true}, …}
  sort int not null default 100,
  created_at timestamptz not null default now(), updated_at timestamptz, updated_by_name text
);
alter table public.acl_roles enable row level security;

create table if not exists public.acl_assign (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role_id text not null references public.acl_roles(id),
  block text,                                            -- for block-scoped roles
  start_on date not null default (now() at time zone 'Asia/Kolkata')::date,
  end_on date, check (end_on is null or end_on >= start_on),
  note text,
  granted_by_name text, granted_at timestamptz not null default now(),
  revoked_at timestamptz, revoked_by_name text, revoke_reason text,
  reminded_at timestamptz
);
alter table public.acl_assign enable row level security;
create index if not exists acl_assign_user on public.acl_assign (user_id) where revoked_at is null;

create table if not exists public.acl_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(), by uuid default auth.uid(), by_name text,
  action text not null, user_id uuid, user_name text, role_id text, note text
);
alter table public.acl_log enable row level security;

create table if not exists public.acl_reveals (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(), by uuid default auth.uid(), by_name text,
  module text not null, kind text not null, ref_id text not null, unit text, name text, last4 text, reason text not null
);
alter table public.acl_reveals enable row level security;

-- modules in the role editor; Accounts, Gate and EV are not offered there (their screens are super-admin only today),
-- but access to them that already existed is kept
create or replace function public.acl_std() returns text[] language sql immutable as $$
  select array['residents','notices','staff','venue','noc','patrol','solar','plant','housekeeping','billing','events','scoring','mealpass']
$$;
create or replace function public.acl_modules() returns text[] language sql immutable as $$
  select public.acl_std() || array['accounts','gate','evc']
$$;

-- ---------- built-in roles ----------
create or replace function public.acl_p(p_mods text[], p_acts text) returns jsonb language sql immutable as $$
  select coalesce(jsonb_object_agg(m, jsonb_build_object('view', true, 'edit', p_acts like '%E%', 'approve', p_acts like '%A%', 'export', p_acts like '%X%')), '{}') from unnest(p_mods) m
$$;
insert into public.acl_roles (id, name, description, builtin, is_super, block_scoped, perms, sort) values
 ('super', 'Super admin', 'Everything, including roles, logins, module switches, Accounts, Gate and EV.', true, true, false, '{}', 1),
 ('chairman', 'Chairman', 'All modules: view, change, approve and export.', true, false, false, public.acl_p(public.acl_std(), 'EAX'), 2),
 ('secretary', 'Secretary', 'Residents, notices, daily help, applications and events in full; operations view only.', true, false, false,
   public.acl_p(array['residents','notices','staff','venue','noc','events','scoring','mealpass'], 'EAX') || public.acl_p(array['patrol','solar','plant','housekeeping','billing'], ''), 3),
 ('treasurer', 'Treasurer', 'Billing in full; residents, notices, applications and events view and export; operations view.', true, false, false,
   public.acl_p(array['residents','notices','staff','venue','noc','events','scoring','mealpass','patrol','solar','plant','housekeeping'], 'X') || public.acl_p(array['billing'], 'EAX'), 4),
 ('accountant', 'Accountant', 'Billing: view, change and export (no approval); events and meal pass view and export.', true, false, false,
   public.acl_p(array['billing'], 'EX') || public.acl_p(array['events','mealpass'], 'X'), 5),
 ('block_rep', 'Block representative', 'Own block: residents, member requests and moves (change and approve). All blocks: view.', true, false, true,
   public.acl_p(array['residents'], 'EA') || public.acl_p(array['notices','staff','events','venue','noc'], ''), 6),
 ('helpdesk', 'Helpdesk manager', 'Residents, notices and daily help: view and change; applications view.', true, false, false,
   public.acl_p(array['residents','notices','staff'], 'E') || public.acl_p(array['venue','noc'], ''), 7),
 ('facility', 'Facility manager', 'Hall, patrol, solar, water plant and housekeeping in full; daily help change; residents view.', true, false, false,
   public.acl_p(array['venue','patrol','solar','plant','housekeeping'], 'EAX') || public.acl_p(array['staff'], 'E') || public.acl_p(array['residents'], ''), 8),
 ('viewer', 'View-only', 'Sees every module (except Accounts, Gate, EV); cannot change or export.', true, false, false, public.acl_p(public.acl_std(), ''), 9),
 ('auditor', 'Auditor', 'Sees and exports every module (except Accounts, Gate, EV); cannot change.', true, false, false, public.acl_p(public.acl_std(), 'X'), 10)
on conflict (id) do nothing;

-- ---------- the one check ----------
create or replace function public.acl_today() returns date language sql stable as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

create or replace function public.acl_has(p_user uuid, p_module text, p_action text, p_block text) returns boolean
language sql stable security definer set search_path = public as $$
  select p_user is not null and exists (
    select 1 from public.acl_assign a join public.acl_roles r on r.id = a.role_id
     where a.user_id = p_user and a.revoked_at is null and a.start_on <= public.acl_today() and (a.end_on is null or a.end_on >= public.acl_today())
       and (r.is_super or (
             (coalesce((r.perms->p_module->>p_action)::boolean, false) or (p_action = 'view' and coalesce((r.perms->p_module->>'view')::boolean, false)))
             and p_module = any(public.acl_modules())
             and (not r.block_scoped or p_action in ('view','export') or (p_block is not null and upper(trim(p_block)) = a.block)))))
$$;
revoke all on function public.acl_has(uuid, text, text, text) from public, anon, authenticated;

create or replace function public.has_permission(p_module text, p_action text default 'view', p_block text default null) returns boolean
language sql stable security definer set search_path = public as $$ select public.acl_has(auth.uid(), p_module, p_action, p_block) $$;
revoke all on function public.has_permission(text, text, text) from public, anon;
grant execute on function public.has_permission(text, text, text) to authenticated;

-- ---------- bring today's admins in (same access) ----------
-- the role that gives exactly these modules (a built-in-free custom role, made if missing)
create or replace function public.acl_role_for(p_edit text[], p_view text[], p_name text) returns text language plpgsql security definer set search_path = public as $$
declare pr jsonb; rid text; rname text;
begin
  pr := public.acl_p(array(select x from unnest(coalesce(p_edit, '{}')) x where x = any(public.acl_modules())), 'EAX')
        || public.acl_p(array(select x from unnest(coalesce(p_view, '{}')) x where x = any(public.acl_modules()) and not x = any(coalesce(p_edit, '{}'))), '');
  if pr = '{}' then return null; end if;
  select r.id into rid from public.acl_roles r where not r.builtin and r.perms = pr and not r.block_scoped order by r.sort limit 1;
  if rid is not null then return rid; end if;
  rname := case when cardinality(coalesce(p_edit, '{}')) = 0 then 'Committee viewer' when p_edit = array['solar'] then 'Solar operator'
                else 'Access of ' || coalesce(nullif(trim(p_name), ''), 'admin') end;
  while exists (select 1 from public.acl_roles where name = rname) loop rname := rname || ' 2'; end loop;
  rid := trim(both '_' from left(regexp_replace(lower(rname), '[^a-z0-9]+', '_', 'g'), 30));
  while exists (select 1 from public.acl_roles where id = rid) loop rid := left(rid, 26) || '_' || substr(md5(random()::text), 1, 3); end loop;
  insert into public.acl_roles (id, name, description, perms, sort) values (rid, rname, 'Made from the access this admin had before Roles & access.', pr, 50);
  return rid;
end $$;
revoke all on function public.acl_role_for(text[], text[], text) from public, anon, authenticated;

do $$
declare a record; rid text;
begin
  for a in select * from public.admins order by created_at loop
    if exists (select 1 from public.acl_assign where user_id = a.user_id and revoked_at is null) then continue; end if;
    rid := case when a.is_super then 'super' else public.acl_role_for(a.modules, a.view_modules, a.name) end;
    if rid is null then continue; end if;
    insert into public.acl_assign (user_id, role_id, start_on, granted_by_name, note) values (a.user_id, rid, '2026-01-01', 'system', 'Access as it was before Roles & access');
    insert into public.acl_log (by_name, action, user_id, user_name, role_id, note) values ('system', 'role given', a.user_id, a.name, rid, 'brought over from the old admin list – same access');
  end loop;
end $$;

-- the migration stops here if any admin would gain or lose anything
do $$
declare a record; m text; old_e boolean; old_v boolean; bad text := '';
begin
  for a in select * from public.admins loop
    foreach m in array public.acl_modules() || array['accounts','gate','evc'] loop
      old_e := a.is_super or m = any(a.modules);
      old_v := a.is_super or m = any(a.modules) or m = any(a.view_modules);
      if old_e is distinct from public.acl_has(a.user_id, m, 'edit', null) or old_v is distinct from public.acl_has(a.user_id, m, 'view', null) then
        bad := bad || format('%s/%s (edit %s→%s, view %s→%s); ', a.name, m, old_e, public.acl_has(a.user_id, m, 'edit', null), old_v, public.acl_has(a.user_id, m, 'view', null));
      end if;
    end loop;
  end loop;
  if bad <> '' then raise exception 'Access would change: %', bad; end if;
end $$;

-- ---------- the old checks now read the roles ----------
create or replace function public.has_module(p_module text) returns boolean language sql stable security definer set search_path = public as
$$ select public.acl_has(auth.uid(), p_module, 'edit', null) $$;
create or replace function public.can_view(p_module text) returns boolean language sql stable security definer set search_path = public as
$$ select public.acl_has(auth.uid(), p_module, 'view', null) $$;
create or replace function public.is_super_admin() returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.acl_assign a join public.acl_roles r on r.id = a.role_id where a.user_id = auth.uid() and r.is_super and a.revoked_at is null
                    and a.start_on <= public.acl_today() and (a.end_on is null or a.end_on >= public.acl_today())) $$;
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.acl_assign a where a.user_id = auth.uid() and a.revoked_at is null and a.start_on <= public.acl_today() and (a.end_on is null or a.end_on >= public.acl_today())) $$;
create or replace function public.can_edit_any() returns boolean language sql stable security definer set search_path = public as
$$ select public.is_super_admin() or exists (select 1 from unnest(public.acl_modules()) m where public.acl_has(auth.uid(), m, 'edit', null)
                                                or exists (select 1 from public.acl_assign a join public.acl_roles r on r.id = a.role_id
                                                            where a.user_id = auth.uid() and a.revoked_at is null and r.block_scoped and coalesce((r.perms->m->>'edit')::boolean, false)
                                                              and a.start_on <= public.acl_today() and (a.end_on is null or a.end_on >= public.acl_today()))) $$;
revoke all on function public.has_module(text) from public, anon;
grant execute on function public.has_module(text) to authenticated;

-- what the admin page shows: same shape as before, plus the detail
create or replace function public.acl_effective(p_user uuid) returns jsonb language sql stable security definer set search_path = public as $$
  with act as (select a.*, r.name rname, r.is_super, r.block_scoped, r.perms from public.acl_assign a join public.acl_roles r on r.id = a.role_id
                where a.user_id = p_user and a.revoked_at is null and a.start_on <= public.acl_today() and (a.end_on is null or a.end_on >= public.acl_today()))
  select case when not exists (select 1 from act) then null else jsonb_build_object(
    'is_super', exists (select 1 from act where is_super),
    'modules', coalesce((select jsonb_agg(m order by m) from unnest(public.acl_modules()) m where exists (select 1 from act where is_super or coalesce((perms->m->>'edit')::boolean, false))), '[]'),
    'view_modules', coalesce((select jsonb_agg(m order by m) from unnest(public.acl_modules()) m where exists (select 1 from act where is_super or coalesce((perms->m->>'view')::boolean, false))), '[]'),
    'perms', (select coalesce(jsonb_object_agg(m, jsonb_build_object(
                'view', exists (select 1 from act where is_super or coalesce((perms->m->>'view')::boolean, false)),
                'edit', exists (select 1 from act where is_super or coalesce((perms->m->>'edit')::boolean, false)),
                'approve', exists (select 1 from act where is_super or coalesce((perms->m->>'approve')::boolean, false)),
                'export', exists (select 1 from act where is_super or coalesce((perms->m->>'export')::boolean, false)))), '{}') from unnest(public.acl_modules()) m),
    'block', (select a.block from act a where a.block_scoped limit 1),
    'roles', (select jsonb_agg(jsonb_build_object('role', rname, 'block', block, 'end_on', end_on) order by rname) from act)) end
$$;
revoke all on function public.acl_effective(uuid) from public, anon, authenticated;

create or replace function public.my_role() returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'role', (select role from public.guards where id = auth.uid() and active),
    'admin', (select public.acl_effective(auth.uid()) || jsonb_build_object('name', coalesce((select name from public.admins where user_id = auth.uid()), (select name from public.ev_profiles where user_id = auth.uid()))))
             )
$$;

-- ---------- the admins table becomes a mirror of the roles ----------
create or replace function public.acl_user_name(p_user uuid) returns text language sql stable security definer set search_path = public as $$
  select coalesce((select nullif(trim(name), '') from public.admins where user_id = p_user), (select name from public.ev_profiles where user_id = p_user),
                  (select email from auth.users where id = p_user), 'Member')
$$;
revoke all on function public.acl_user_name(uuid) from public, anon, authenticated;

create or replace function public.acl_sync_admins() returns void language plpgsql security definer set search_path = public as $$
declare u uuid; e jsonb;
begin
  perform set_config('acl.sync', '1', true);
  for u in select distinct user_id from public.acl_assign union select user_id from public.admins loop
    e := public.acl_effective(u);
    if e is null then delete from public.admins where user_id = u;
    else
      insert into public.admins (user_id, name, email, is_super, modules, view_modules)
      values (u, public.acl_user_name(u), (select email from auth.users where id = u), (e->>'is_super')::boolean,
              array(select jsonb_array_elements_text(e->'modules')), array(select jsonb_array_elements_text(e->'view_modules')))
      on conflict (user_id) do update set is_super = excluded.is_super, modules = excluded.modules, view_modules = excluded.view_modules,
             email = coalesce(public.admins.email, excluded.email), name = coalesce(nullif(trim(public.admins.name), ''), excluded.name);
    end if;
  end loop;
  perform set_config('acl.sync', '', true);
end $$;
revoke all on function public.acl_sync_admins() from public, anon, authenticated;
select public.acl_sync_admins();

-- a direct write to the admins table (the admin edge function when it creates a login, or the database owner)
-- becomes a logged role assignment, so nothing bypasses Roles & access
create or replace function public.acl_admins_trg() returns trigger language plpgsql security definer set search_path = public as $$
declare rid text; cur text[];
begin
  if coalesce(current_setting('acl.sync', true), '') = '1' then return coalesce(new, old); end if;
  if tg_op = 'DELETE' then
    update public.acl_assign set revoked_at = now(), revoked_by_name = 'system', revoke_reason = 'removed from the admin list' where user_id = old.user_id and revoked_at is null;
    insert into public.acl_log (by_name, action, user_id, user_name, note) values ('system', 'role removed', old.user_id, old.name, 'removed from the admin list');
    return old;
  end if;
  rid := case when new.is_super then 'super' else public.acl_role_for(new.modules, new.view_modules, new.name) end;
  cur := array(select role_id from public.acl_assign where user_id = new.user_id and revoked_at is null and (end_on is null or end_on >= public.acl_today()));
  if rid is null and cardinality(cur) = 0 then return new; end if;
  if cur = array[rid] then return new; end if;
  update public.acl_assign set revoked_at = now(), revoked_by_name = 'system', revoke_reason = 'changed in the admin list' where user_id = new.user_id and revoked_at is null;
  if rid is not null then
    insert into public.acl_assign (user_id, role_id, granted_by_name, note) values (new.user_id, rid, coalesce(public.acl_user_name(auth.uid()), 'system'), 'set in the admin list');
  end if;
  insert into public.acl_log (by_name, action, user_id, user_name, role_id, note)
  values (coalesce(public.acl_user_name(auth.uid()), 'system'), case when cardinality(cur) = 0 then 'role given' else 'access changed' end, new.user_id, new.name, rid,
          coalesce((select name from public.acl_roles where id = rid), 'no access') || ' – set in the admin list');
  return new;
end $$;
revoke all on function public.acl_admins_trg() from public, anon, authenticated;
drop trigger if exists acl_admins on public.admins;
create trigger acl_admins after insert or update of is_super, modules, view_modules or delete on public.admins for each row execute function public.acl_admins_trg();

-- changes only through Roles & access (logged); everyone can still read their own row
drop policy if exists super_all on public.admins;
drop policy if exists admin_all on public.admins;
drop policy if exists admin_me on public.admins;
drop policy if exists admins_read on public.admins;
create policy admins_read on public.admins for select using (user_id = auth.uid() or public.is_super_admin());

-- ---------- helpers ----------
create or replace function public.acl_assign_row(a public.acl_assign) returns jsonb language sql stable security definer set search_path = public as $$
  select to_jsonb(a) || jsonb_build_object('name', public.acl_user_name(a.user_id), 'email', (select email from auth.users where id = a.user_id),
    'unit', (select public.acc_unit_key(upper(p.block), p.flat) from public.ev_profiles p where p.user_id = a.user_id),
    'role', (select name from public.acl_roles where id = a.role_id), 'block_scoped', (select block_scoped from public.acl_roles where id = a.role_id),
    'state', case when a.revoked_at is not null then 'removed' when a.start_on > public.acl_today() then 'future' when a.end_on is not null and a.end_on < public.acl_today() then 'ended'
                  when a.end_on is not null and a.end_on <= public.acl_today() + 15 then 'ending' else 'active' end)
$$;
revoke all on function public.acl_assign_row(public.acl_assign) from public, anon, authenticated;

create or replace function public.acl_acts(p jsonb) returns text language sql immutable as $$
  select coalesce(nullif(concat_ws(' + ', case when (p->>'view')::boolean then 'view' end, case when (p->>'edit')::boolean then 'change' end,
                                  case when (p->>'approve')::boolean then 'approve' end, case when (p->>'export')::boolean then 'export' end), ''), 'none')
$$;
create or replace function public.acl_mask(p text) returns text language sql immutable as $$
  select case when nullif(regexp_replace(coalesce(p, ''), '\D', '', 'g'), '') is null then null else 'xxxxxx' || right(regexp_replace(p, '\D', '', 'g'), 4) end
$$;

-- ---------- super admin: roles & access ----------
create or replace function public.acl_admin_home() returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_super_admin() then raise exception 'Only the super admin can manage roles.' using hint = 'denied'; end if;
  return json_build_object('today', public.acl_today(), 'modules', public.acl_std(), 'super_only', array['accounts','gate','evc'],
    'blocks', (select coalesce(json_agg(distinct block order by block), '[]') from public.society_flats where block <> 'SHOP'),
    'roles', (select coalesce(json_agg(to_jsonb(r) || jsonb_build_object('people', (select count(*) from public.acl_assign a where a.role_id = r.id and a.revoked_at is null
                and (a.end_on is null or a.end_on >= public.acl_today()))) order by r.sort, r.name), '[]') from public.acl_roles r),
    'assign', (select coalesce(json_agg(public.acl_assign_row(a) order by (a.revoked_at is null) desc, public.acl_user_name(a.user_id), a.start_on), '[]') from public.acl_assign a),
    'log', (select coalesce(json_agg(to_jsonb(l) order by l.at desc), '[]') from (select * from public.acl_log order by at desc limit 300) l),
    'reveals', (select coalesce(json_agg(to_jsonb(v) order by v.at desc), '[]') from (select * from public.acl_reveals order by at desc limit 300) v));
end $$;

-- people who can be given a role: anyone with a login (residents' app or an admin login)
create or replace function public.acl_find_user(p_q text) returns json language plpgsql stable security definer set search_path = public as $$
declare q text := lower(trim(coalesce(p_q, '')));
begin
  if not public.is_super_admin() then raise exception 'Only the super admin can manage roles.' using hint = 'denied'; end if;
  if length(q) < 2 then return '[]'::json; end if;
  return (select coalesce(json_agg(x order by x->>'name'), '[]') from (
    select jsonb_build_object('user_id', u.id, 'name', public.acl_user_name(u.id), 'email', u.email,
             'unit', (select public.acc_unit_key(upper(p.block), p.flat) from public.ev_profiles p where p.user_id = u.id),
             'mobile', public.acl_mask((select mobile from public.ev_profiles p where p.user_id = u.id)),
             'has_role', exists (select 1 from public.acl_assign a where a.user_id = u.id and a.revoked_at is null and (a.end_on is null or a.end_on >= public.acl_today()))) x
      from auth.users u
     where not exists (select 1 from public.guards g where g.id = u.id)
       and (lower(coalesce(u.email, '')) like '%' || q || '%'
            or exists (select 1 from public.ev_profiles p where p.user_id = u.id and (lower(p.name) like '%' || q || '%' or lower(upper(p.block) || '-' || p.flat) like '%' || q || '%'
                       or regexp_replace(p.mobile, '\D', '', 'g') like '%' || regexp_replace(q, '\D', '', 'g') || '%' and length(regexp_replace(q, '\D', '', 'g')) >= 6))
            or exists (select 1 from public.admins d where d.user_id = u.id and lower(coalesce(d.name, '')) like '%' || q || '%'))
     limit 25) s);
end $$;

create or replace function public.acl_role_save(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare r public.acl_roles; old public.acl_roles; nm text := trim(coalesce(p->>'name', '')); rid text := nullif(p->>'id', ''); pr jsonb := '{}'; m text; x jsonb; me text := public.acl_user_name(auth.uid()); diff text;
begin
  if not public.is_super_admin() then raise exception 'Only the super admin can change roles.' using hint = 'denied'; end if;
  if length(nm) < 2 or length(nm) > 40 then raise exception 'Please give the role a name (2 to 40 letters).' using hint = 'acName'; end if;
  if exists (select 1 from public.acl_roles where lower(name) = lower(nm) and id is distinct from rid) then raise exception 'A role called "%" already exists.', nm using hint = 'acName'; end if;
  if jsonb_typeof(coalesce(p->'perms', '{}')) <> 'object' then raise exception 'Please tick at least one module.' using hint = 'acPerms'; end if;
  for m, x in select * from jsonb_each(coalesce(p->'perms', '{}')) loop
    if not m = any(public.acl_std()) then
      if m = any(public.acl_modules()) then raise exception 'Accounts, Gate and EV are not given through roles here – their screens are for the super admin.' using hint = 'acPerms'; end if;
      raise exception 'Unknown module "%".', m using hint = 'acPerms'; end if;
    if coalesce((x->>'view')::boolean, false) or coalesce((x->>'edit')::boolean, false) or coalesce((x->>'approve')::boolean, false) or coalesce((x->>'export')::boolean, false) then
      pr := pr || jsonb_build_object(m, jsonb_build_object('view', true, 'edit', coalesce((x->>'edit')::boolean, false) or coalesce((x->>'approve')::boolean, false),
                                                           'approve', coalesce((x->>'approve')::boolean, false), 'export', coalesce((x->>'export')::boolean, false)));
    end if;
  end loop;
  if pr = '{}' then raise exception 'Please tick at least one module (View, Change, Approve or Export).' using hint = 'acPerms'; end if;
  if rid is null then
    rid := left(regexp_replace(lower(nm), '[^a-z0-9]+', '_', 'g'), 30); rid := trim(both '_' from rid); if length(rid) < 2 then rid := 'role'; end if;
    while exists (select 1 from public.acl_roles where id = rid) loop rid := left(rid, 26) || '_' || substr(md5(random()::text), 1, 3); end loop;
    insert into public.acl_roles (id, name, description, perms, block_scoped, sort, updated_at, updated_by_name)
    values (rid, nm, nullif(trim(p->>'description'), ''), pr, coalesce((p->>'block_scoped')::boolean, false), 60, now(), me) returning * into r;
    insert into public.acl_log (by_name, action, role_id, note) values (me, 'role created', rid, nm || ': ' || (select string_agg(k, ', ') from jsonb_object_keys(pr) k));
  else
    select * into old from public.acl_roles where id = rid for update;
    if old.id is null then raise exception 'Role not found.' using hint = 'acGone'; end if;
    pr := pr || coalesce((select jsonb_object_agg(k, v) from jsonb_each(old.perms) t(k, v) where k in ('accounts','gate','evc')), '{}');
    if old.is_super then raise exception 'The super admin role cannot be changed.' using hint = 'denied'; end if;
    if old.builtin and nm <> old.name then raise exception 'Built-in roles keep their name. Make a custom role for a new name.' using hint = 'acName'; end if;
    update public.acl_roles set name = nm, description = nullif(trim(p->>'description'), ''), perms = pr, block_scoped = coalesce((p->>'block_scoped')::boolean, block_scoped),
           updated_at = now(), updated_by_name = me where id = rid returning * into r;
    select string_agg(format('%s: %s → %s', k, public.acl_acts(coalesce(old.perms->k, '{}'::jsonb)), public.acl_acts(coalesce(pr->k, '{}'::jsonb))), '; ' order by k) into diff
      from (select jsonb_object_keys(old.perms) k union select jsonb_object_keys(pr)) z where coalesce(old.perms->k, '{}'::jsonb) <> coalesce(pr->k, '{}'::jsonb);
    insert into public.acl_log (by_name, action, role_id, note) values (me, 'role changed', rid, coalesce(diff, 'name / description') || case when old.block_scoped <> r.block_scoped then '; own block only: ' || r.block_scoped else '' end);
  end if;
  perform public.acl_sync_admins();
  return to_json(r);
end $$;

create or replace function public.acl_role_delete(p_id text) returns void language plpgsql security definer set search_path = public as $$
declare r public.acl_roles;
begin
  if not public.is_super_admin() then raise exception 'Only the super admin can change roles.' using hint = 'denied'; end if;
  select * into r from public.acl_roles where id = p_id;
  if r.id is null then raise exception 'Role not found.' using hint = 'acGone'; end if;
  if r.builtin then raise exception 'Built-in roles cannot be deleted.' using hint = 'denied'; end if;
  if exists (select 1 from public.acl_assign where role_id = p_id) then raise exception 'This role was given to people (now or before). Remove it from them; the role is kept for the history.' using hint = 'acInUse'; end if;
  delete from public.acl_roles where id = p_id;
  insert into public.acl_log (by_name, action, role_id, note) values (public.acl_user_name(auth.uid()), 'role deleted', p_id, r.name);
end $$;

create or replace function public.acl_supers_left(p_except uuid) returns int language sql stable security definer set search_path = public as $$
  select count(distinct a.user_id)::int from public.acl_assign a join public.acl_roles r on r.id = a.role_id
   where r.is_super and a.revoked_at is null and a.id is distinct from p_except and a.start_on <= public.acl_today() and (a.end_on is null or a.end_on > public.acl_today())
$$;
revoke all on function public.acl_supers_left(uuid) from public, anon, authenticated;

create or replace function public.acl_assign_save(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare a public.acl_assign; old public.acl_assign; r public.acl_roles; u uuid; s date; e date; b text := nullif(upper(trim(coalesce(p->>'block', ''))), ''); me text := public.acl_user_name(auth.uid());
begin
  if not public.is_super_admin() then raise exception 'Only the super admin can give roles.' using hint = 'denied'; end if;
  begin u := nullif(p->>'user_id', '')::uuid; exception when others then u := null; end;
  if u is null or not exists (select 1 from auth.users where id = u) then raise exception 'Please choose the person (search by name, flat, mobile or email).' using hint = 'acUser'; end if;
  if exists (select 1 from public.guards where id = u) then raise exception 'Guard logins cannot be given committee roles.' using hint = 'acUser'; end if;
  select * into r from public.acl_roles where id = p->>'role_id';
  if r.id is null then raise exception 'Please choose a role.' using hint = 'acRole'; end if;
  if r.block_scoped and b is null then raise exception 'Please choose the block this person represents.' using hint = 'acBlock'; end if;
  if b is not null and not exists (select 1 from public.society_flats where block = b) then raise exception 'Block % is not in the society list.', b using hint = 'acBlock'; end if;
  begin s := coalesce(nullif(p->>'start_on', '')::date, public.acl_today()); e := nullif(p->>'end_on', '')::date; exception when others then raise exception 'Please check the dates.' using hint = 'acStart'; end;
  if e is not null and e < s then raise exception 'The end date must be on or after the start date.' using hint = 'acEnd'; end if;
  if e is not null and e < public.acl_today() then raise exception 'The end date has already passed.' using hint = 'acEnd'; end if;
  if s > public.acl_today() + 365 then raise exception 'The start date is more than a year away.' using hint = 'acStart'; end if;
  if length(coalesce(p->>'note', '')) > 300 then raise exception 'The note is too long (up to 300 letters).' using hint = 'acNote'; end if;
  if nullif(p->>'id', '') is null then
    if exists (select 1 from public.acl_assign x where x.user_id = u and x.role_id = r.id and x.revoked_at is null and coalesce(x.block, '') = coalesce(case when r.block_scoped then b end, '')
               and (x.end_on is null or x.end_on >= s) and (e is null or x.start_on <= e)) then
      raise exception '% already has the role % for these dates. Change the existing one instead.', public.acl_user_name(u), r.name using hint = 'acDup'; end if;
    insert into public.acl_assign (user_id, role_id, block, start_on, end_on, note, granted_by_name)
    values (u, r.id, case when r.block_scoped then b end, s, e, nullif(trim(p->>'note'), ''), me) returning * into a;
    insert into public.acl_log (by_name, action, user_id, user_name, role_id, note)
    values (me, 'role given', u, public.acl_user_name(u), r.id, r.name || coalesce(' · block ' || a.block, '') || ' · from ' || to_char(s, 'DD-Mon-YYYY') || coalesce(' to ' || to_char(e, 'DD-Mon-YYYY'), ' (no end date)'));
  else
    select * into old from public.acl_assign where id = (p->>'id')::uuid for update;
    if old.id is null or old.revoked_at is not null then raise exception 'This access was removed. Give the role again instead.' using hint = 'acGone'; end if;
    if old.user_id = auth.uid() and (select is_super from public.acl_roles where id = old.role_id) and (r.id <> old.role_id or e is not null) then
      raise exception 'You cannot shorten or change your own super admin access. Ask another super admin.' using hint = 'acSelf'; end if;
    if (select is_super from public.acl_roles where id = old.role_id) and (r.id <> old.role_id or (e is not null and e < public.acl_today() + 1)) and public.acl_supers_left(old.id) = 0 then
      raise exception 'The society must always have at least one super admin.' using hint = 'acLastSuper'; end if;
    update public.acl_assign set role_id = r.id, block = case when r.block_scoped then b end, start_on = s, end_on = e, note = nullif(trim(p->>'note'), ''), reminded_at = case when end_on is distinct from e then null else reminded_at end
     where id = old.id returning * into a;
    insert into public.acl_log (by_name, action, user_id, user_name, role_id, note)
    values (me, 'access changed', u, public.acl_user_name(u), r.id, format('%s → %s%s · %s to %s', (select name from public.acl_roles where id = old.role_id), r.name, coalesce(' · block ' || a.block, ''),
            to_char(s, 'DD-Mon-YYYY'), coalesce(to_char(e, 'DD-Mon-YYYY'), 'no end date')));
  end if;
  perform public.acl_sync_admins();
  return public.acl_assign_row(a)::json;
end $$;

create or replace function public.acl_assign_end(p_id uuid, p_reason text) returns void language plpgsql security definer set search_path = public as $$
declare a public.acl_assign; me text := public.acl_user_name(auth.uid());
begin
  if not public.is_super_admin() then raise exception 'Only the super admin can remove roles.' using hint = 'denied'; end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then raise exception 'Please write the reason (at least 5 letters), e.g. term ended.' using hint = 'acReason'; end if;
  select * into a from public.acl_assign where id = p_id for update;
  if a.id is null or a.revoked_at is not null then raise exception 'This access is already removed.' using hint = 'acGone'; end if;
  if a.user_id = auth.uid() and (select is_super from public.acl_roles where id = a.role_id) then raise exception 'You cannot remove your own super admin access. Ask another super admin.' using hint = 'acSelf'; end if;
  if (select is_super from public.acl_roles where id = a.role_id) and public.acl_supers_left(a.id) = 0 then raise exception 'The society must always have at least one super admin.' using hint = 'acLastSuper'; end if;
  update public.acl_assign set revoked_at = now(), revoked_by_name = me, revoke_reason = trim(p_reason) where id = a.id;
  insert into public.acl_log (by_name, action, user_id, user_name, role_id, note) values (me, 'role removed', a.user_id, public.acl_user_name(a.user_id), a.role_id, trim(p_reason));
  perform public.acl_sync_admins();
end $$;

-- 15 days before a term ends: remind the super admins; on the day after, the mirror drops the access
create or replace function public.acl_term_daily() returns int language plpgsql security definer set search_path = public as $$
declare a record; n int := 0; sup uuid[];
begin
  perform public.acl_sync_admins();
  sup := array(select distinct x.user_id from public.acl_assign x join public.acl_roles r on r.id = x.role_id where r.is_super and x.revoked_at is null
                and x.start_on <= public.acl_today() and (x.end_on is null or x.end_on >= public.acl_today()));
  for a in select x.*, r.name rname from public.acl_assign x join public.acl_roles r on r.id = x.role_id
            where x.revoked_at is null and x.reminded_at is null and x.end_on between public.acl_today() and public.acl_today() + 15 loop
    perform public.gate_push('', '', sup, '👥 Role ending soon', format('%s – %s ends on %s. Extend it in Settings → Roles & access, or let it end.', public.acl_user_name(a.user_id), a.rname, to_char(a.end_on, 'DD-Mon-YYYY')),
      '👥 ભૂમિકા પૂરી થાય છે', format('%s – %s %s એ પૂરી થાય છે.', public.acl_user_name(a.user_id), a.rname, to_char(a.end_on, 'DD-Mon-YYYY')), 'acl-' || a.id, 'admin.html', false);
    update public.acl_assign set reminded_at = now() where id = a.id;
    insert into public.acl_log (by_name, action, user_id, user_name, role_id, note) values ('system', 'end reminder', a.user_id, public.acl_user_name(a.user_id), a.role_id, 'ends ' || to_char(a.end_on, 'DD-Mon-YYYY'));
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.acl_term_daily() from public, anon, authenticated;
do $$ begin perform cron.schedule('acl-term-daily', '31 18 * * *', 'select public.acl_term_daily()'); exception when others then null; end $$;   -- 00:01 India time

-- ---------- phone numbers: hidden; shown with a reason, logged ----------
create or replace function public.acl_reveal_phone(p_kind text, p_id text, p_reason text) returns json language plpgsql security definer set search_path = public as $$
declare b text; f text; nm text; mob text; me text := public.acl_user_name(auth.uid());
begin
  if length(trim(coalesce(p_reason, ''))) < 5 then raise exception 'Please write why you need the number (at least 5 letters), e.g. move-in coordination.' using hint = 'acReason'; end if;
  if p_kind = 'person' then select block, flat, name, mobile into b, f, nm, mob from public.res_people where id = p_id::uuid;
  elsif p_kind = 'emergency' then select block, flat, name, mobile into b, f, nm, mob from public.res_emergency where block || '-' || flat || '-' || ord = p_id;
  elsif p_kind = 'request' then select block, flat, name, mobile into b, f, nm, mob from public.res_requests where id = p_id::uuid;
  else raise exception 'Not allowed.' using hint = 'denied'; end if;
  if b is null then raise exception 'Not found – please refresh.' using hint = 'acGone'; end if;
  if not public.has_permission('residents', 'edit', b) then raise exception 'Only the super admin and admins who can change Flats & residents can see phone numbers.' using hint = 'denied'; end if;
  if mob is null then raise exception 'No mobile number is recorded.' using hint = 'acGone'; end if;
  insert into public.acl_reveals (by_name, module, kind, ref_id, unit, name, last4, reason) values (me, 'residents', p_kind, p_id, public.acc_unit_key(b, f), nm, right(mob, 4), trim(p_reason));
  return json_build_object('mobile', mob, 'name', nm);
end $$;

-- Flats & residents: numbers come masked; block representatives change things only in their own block
do $$
declare fn text; s text; n int;
begin
  foreach fn in array array['res_admin_unit_save(jsonb)','res_admin_person_save(jsonb)','res_admin_tenancy_save(jsonb)','res_admin_vehicle_save(jsonb)','res_admin_emergency_save(text,jsonb)'] loop
    s := pg_get_functiondef(('public.' || fn)::regprocedure);
    n := length(s);
    s := replace(s, 'if not public.has_module(''residents'') then raise exception', 'if not public.has_permission(''residents'', ''edit'', b) then raise exception');
    if length(s) = n then raise exception 'block check not added to %', fn; end if;
    execute s;
  end loop;
  -- emergency contacts come back masked: an unchanged (masked) number keeps the stored one
  s := pg_get_functiondef('public.res_admin_emergency_save(text,jsonb)'::regprocedure);
  n := length(s);
  s := replace(s, 'if jsonb_typeof(p_list) <> ''array'' or jsonb_array_length(p_list) > 3 then',
    'if jsonb_typeof(p_list) = ''array'' then
    p_list := coalesce((select jsonb_agg(case when coalesce(c->>''mobile'', '''') ~ ''^x+[0-9]{4}$'' then c || jsonb_build_object(''mobile'',
                 (select e.mobile from public.res_emergency e where e.block = b and e.flat = f and right(e.mobile, 4) = right(c->>''mobile'', 4) order by e.ord limit 1)) else c end order by o)
               from jsonb_array_elements(p_list) with ordinality t(c, o)), ''[]'');
  end if;
  if jsonb_typeof(p_list) <> ''array'' or jsonb_array_length(p_list) > 3 then');
  if length(s) = n then raise exception 'masked emergency numbers not handled'; end if;
  execute s;
  -- editing a person keeps the stored number when the (masked) mobile box is left empty
  s := pg_get_functiondef('public.res_admin_person_save(jsonb)'::regprocedure);
  n := length(s);
  s := replace(s, 'if m is null or m !~ ''^[6-9][0-9]{9}$'' then', 'if m is null and not isnew then null; elsif m is null or m !~ ''^[6-9][0-9]{9}$'' then');
  if length(s) = n then raise exception 'mobile rule not changed'; end if;
  execute s;
  -- approvals: the approve right, in the request's / move's block
  s := pg_get_functiondef('public.res_req_admin_decide(uuid,boolean,text)'::regprocedure);
  n := length(s);
  s := replace(s, 'if not public.has_module(''residents'') then raise exception ''Only the committee can decide member requests.'' using hint = ''denied''; end if;
  select * into r from public.res_requests where id = p_id for update;',
  'select * into r from public.res_requests where id = p_id for update;
  if not public.has_permission(''residents'', ''approve'', r.block) then raise exception ''Only the committee can decide member requests.'' using hint = ''denied''; end if;');
  if length(s) = n then raise exception 'approve check not added to res_req_admin_decide'; end if;
  execute s;
  s := pg_get_functiondef('public.res_move_admin_decide(uuid,boolean,text,text)'::regprocedure);
  n := length(s);
  s := replace(s, 'if not public.has_module(''residents'') then raise exception ''Only the committee can decide moves.'' using hint = ''denied''; end if;
  select * into m from public.res_moves where id = p_id for update;',
  'select * into m from public.res_moves where id = p_id for update;
  if not public.has_permission(''residents'', ''approve'', m.block) then raise exception ''Only the committee can decide moves.'' using hint = ''denied''; end if;');
  if length(s) = n then raise exception 'approve check not added to res_move_admin_decide'; end if;
  execute s;
  -- masked numbers in the flat profile and the member requests
  s := pg_get_functiondef('public.res_admin_flat(text)'::regprocedure);
  n := length(s);
  s := replace(s, 'to_jsonb(p) || jsonb_build_object(''links'', public.res_links(p))', 'to_jsonb(p) || jsonb_build_object(''links'', public.res_links(p), ''mobile'', public.acl_mask(p.mobile), ''has_mobile'', p.mobile is not null)');
  s := replace(s, 'coalesce(json_agg(to_jsonb(e) order by e.ord), ''[]'')', 'coalesce(json_agg(to_jsonb(e) || jsonb_build_object(''mobile'', public.acl_mask(e.mobile), ''ref'', e.block || ''-'' || e.flat || ''-'' || e.ord) order by e.ord), ''[]'')');
  if length(s) - n < 100 then raise exception 'masking not added to res_admin_flat'; end if;
  execute s;
  s := pg_get_functiondef('public.res_admin_requests()'::regprocedure);
  n := length(s);
  s := replace(s, '''requests'', (select coalesce(json_agg(public.res_req_row(r) || jsonb_build_object(', '''requests'', (select coalesce(json_agg(public.res_req_row(r) || jsonb_build_object(''mobile'', public.acl_mask(r.mobile)) || jsonb_build_object(');
  if length(s) = n then raise exception 'masking not added to res_admin_requests'; end if;
  execute s;
  s := pg_get_functiondef('public.res_res_home()'::regprocedure);
  n := length(s);
  s := replace(s, '''to_approve'', (select coalesce(json_agg(public.res_req_row(r) order by r.created_at), ''[]'')', '''to_approve'', (select coalesce(json_agg(public.res_req_row(r) || jsonb_build_object(''mobile'', public.acl_mask(r.mobile)) order by r.created_at), ''[]'')');
  if length(s) = n then raise exception 'masking not added to res_res_home'; end if;
  execute s;
end $$;

do $$ declare f text; begin
  foreach f in array array['acl_admin_home()','acl_find_user(text)','acl_role_save(jsonb)','acl_role_delete(text)','acl_assign_save(jsonb)','acl_assign_end(uuid,text)','acl_reveal_phone(text,text,text)',
                           'has_module(text)','can_view(text)','is_admin()','is_super_admin()','can_edit_any()','my_role()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
