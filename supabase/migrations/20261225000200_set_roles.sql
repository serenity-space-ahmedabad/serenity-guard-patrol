-- Chairman, 25-Dec-2026 — the committee sets the role of current logins itself (Flats & residents → Roles to confirm)
--  * Choices: Owner · Owner's family · Tenant · Tenant's family (family keeps role 'family' with family_of = owner / tenant).
--  * Block representatives set roles only in their own block. Each change is logged in the flat's history.
--  * A role question the person already answered (request waiting with the owner or committee) is closed: "Role set by the committee".

alter table public.res_people add column if not exists family_of text check (family_of is null or family_of in ('owner','tenant'));

create or replace function public.res_admin_role_list() returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_view('residents') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return (select coalesce(json_agg(json_build_object('id', p.id, 'unit', public.acc_unit_key(p.block, p.flat), 'block', p.block, 'name', p.name, 'mobile', public.acl_mask(p.mobile),
            'joined', p.user_id is not null, 'source', p.source, 'created_at', p.created_at,
            'type', (select public.res_type(s.bhk) from public.society_flats s where s.block = p.block and s.flat = p.flat),
            'flat_status', (select s.status from public.society_flats s where s.block = p.block and s.flat = p.flat),
            'others', (select coalesce(json_agg(json_build_object('name', o.name, 'role', o.role, 'family_of', o.family_of) order by o.role, o.name), '[]') from public.res_people o
                        where o.block = p.block and o.flat = p.flat and o.status <> 'left' and o.role is not null),
            'asked', (select json_build_object('role', q.role, 'relation', q.relation, 'stage', q.stage, 'at', q.created_at) from public.res_requests q
                       where q.user_id = p.user_id and q.block = p.block and q.flat = p.flat and q.stage in ('owner','committee') order by q.created_at desc limit 1))
          order by p.block, lpad(p.flat, 5, '0'), p.name), '[]')
          from public.res_people p where p.status = 'active' and p.role is null);
end $$;

create or replace function public.res_admin_set_roles(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare x jsonb; r public.res_people; ro text; fo text; rel text; n int := 0; i int := 0; bad jsonb := '[]'; me text := public.acl_user_name(auth.uid());
begin
  if not public.can_view('residents') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) = 0 then raise exception 'Tick at least one person and choose a role.' using hint = 'rlNone'; end if;
  if jsonb_array_length(p) > 200 then raise exception 'Save at most 200 people at a time.' using hint = 'rlNone'; end if;
  -- check everything first; nothing is saved if any row is wrong
  for x in select * from jsonb_array_elements(p) loop
    i := i + 1;
    select * into r from public.res_people where id = (x->>'id')::uuid;
    ro := x->>'choice'; rel := nullif(trim(coalesce(x->>'relation', '')), '');
    if r.id is null or r.status <> 'active' then bad := bad || jsonb_build_object('id', x->>'id', 'f', 'choice', 'msg', 'This person is no longer active – refresh the list.');
    elsif not public.has_permission('residents', 'edit', r.block) then bad := bad || jsonb_build_object('id', x->>'id', 'f', 'choice', 'msg', format('You can set roles only in your own block (this is %s).', public.acc_unit_key(r.block, r.flat)));
    elsif coalesce(ro, '') not in ('owner','owner_family','tenant','tenant_family') then bad := bad || jsonb_build_object('id', x->>'id', 'f', 'choice', 'msg', 'Choose Owner, Owner''s family, Tenant or Tenant''s family.');
    elsif ro like '%family' and rel is null then bad := bad || jsonb_build_object('id', x->>'id', 'f', 'relation', 'msg', 'Choose the relation, e.g. Spouse, Son, Daughter.');
    elsif length(coalesce(rel, '')) > 40 then bad := bad || jsonb_build_object('id', x->>'id', 'f', 'relation', 'msg', 'Relation is too long (40 letters at most).');
    end if;
  end loop;
  if jsonb_array_length(bad) > 0 then
    raise exception 'Please correct the % row(s) marked in red.', jsonb_array_length(bad) using hint = 'rlRows', detail = bad::text;
  end if;
  for x in select * from jsonb_array_elements(p) loop
    select * into r from public.res_people where id = (x->>'id')::uuid;
    ro := x->>'choice'; rel := nullif(trim(coalesce(x->>'relation', '')), '');
    fo := case ro when 'owner_family' then 'owner' when 'tenant_family' then 'tenant' end;
    update public.res_people set role = case when ro like '%family' then 'family' else ro end, family_of = fo,
           relation = coalesce(rel, case when ro = 'owner' then 'Self' when ro = 'tenant' then 'Tenant' end),
           updated_at = now(), updated_by_name = me where id = r.id;
    insert into public.res_log (block, flat, person_id, by, by_name, action, note)
    values (r.block, r.flat, r.id, auth.uid(), me, 'Role set by committee',
            r.name || ': ' || case ro when 'owner' then 'Owner' when 'owner_family' then 'Owner''s family' when 'tenant' then 'Tenant' else 'Tenant''s family' end || coalesce(' (' || rel || ')', ''));
    if r.user_id is not null then
      update public.res_requests set stage = 'cancelled', reason = 'Role set by the committee', decided_by_name = me, decided_at = now()
       where user_id = r.user_id and block = r.block and flat = r.flat and stage in ('owner','committee');
    end if;
    n := n + 1;
  end loop;
  return json_build_object('saved', n);
end $$;

do $$ declare f text; begin
  foreach f in array array['res_admin_role_list()','res_admin_set_roles(jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
