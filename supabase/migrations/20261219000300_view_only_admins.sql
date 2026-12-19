-- Committee admins can be given VIEW-ONLY access to a module (events, meal pass, billing, …).
--  * admins.view_modules: modules the admin may see but not change. admins.modules stays = full (edit) access.
--  * can_view(m): super, edit or view access.  has_module(m): edit access (unchanged).
--  * Every table guarded by has_module(m) gets an extra read policy using can_view(m); writes still need has_module(m).
--  * Patrol tables / functions that only checked "is any admin" now need the patrol (or solar) module to change things.

alter table public.admins add column if not exists view_modules text[] not null default '{}';

create or replace function public.can_view(p_module text) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.admins where user_id = auth.uid() and (is_super or p_module = any(modules) or p_module = any(view_modules))) $$;
revoke all on function public.can_view(text) from public, anon;
grant execute on function public.can_view(text) to authenticated;

-- admin who may change at least something (used for shared settings)
create or replace function public.can_edit_any() returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.admins where user_id = auth.uid() and (is_super or cardinality(modules) > 0)) $$;
revoke all on function public.can_edit_any() from public, anon;
grant execute on function public.can_edit_any() to authenticated;

create or replace function public.my_role() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'role', (select role from public.guards where id = auth.uid() and active),
    'admin', (select json_build_object('is_super', is_super, 'modules', modules, 'view_modules', view_modules, 'name', name) from public.admins where user_id = auth.uid()))
$$;

-- read policies for view-only admins
do $$
declare p record; m text;
begin
  for p in select tablename, policyname, cmd, qual from pg_policies
            where schemaname = 'public' and coalesce(qual, '') like '%has_module(%' loop
    for m in select distinct (regexp_matches(p.qual, 'has_module\(''([a-z_]+)''', 'g'))[1] loop
      if p.cmd = 'SELECT' then
        execute format('alter policy %I on public.%I using (%s)', p.policyname, p.tablename,
                       replace(p.qual, format('has_module(''%s''::text)', m), format('can_view(''%s''::text)', m)));
      elsif not exists (select 1 from pg_policies where schemaname = 'public' and tablename = p.tablename and policyname = 'view_' || m) then
        execute format('create policy %I on public.%I for select to authenticated using ((select public.can_view(%L)))', 'view_' || m, p.tablename, m);
      end if;
    end loop;
  end loop;
end $$;

-- patrol tables: changing needs the patrol module; seeing needs view or edit access
do $$
declare t text;
begin
  foreach t in array array['guards','checkpoints','routes','route_checkpoints','schedules','rounds'] loop
    if exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = 'admin_all') then
      execute format('drop policy admin_all on public.%I', t);
      execute format('create policy admin_all on public.%I for all to authenticated using ((select public.has_module(''patrol''))) with check ((select public.has_module(''patrol'')))', t);
      execute format('create policy view_patrol on public.%I for select to authenticated using ((select public.can_view(''patrol'')))', t);
    end if;
  end loop;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'app_settings' and policyname = 'admin_all') then
    drop policy admin_all on public.app_settings;
    create policy admin_read on public.app_settings for select to authenticated using ((select public.is_admin()));
    create policy admin_write on public.app_settings for all to authenticated using ((select public.can_edit_any())) with check ((select public.can_edit_any()));
  end if;
end $$;

-- functions: actions need edit access, "today" screens need view access
do $$
declare f record; def text;
begin
  for f in select p.oid, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname in ('admin_rekey_checkpoint','admin_review_scan','admin_reset_device','admin_set_solar_reading','solar_today','plant_today','duty_today','hk_today') loop
    def := pg_get_functiondef(f.oid);
    def := case f.proname
      when 'admin_set_solar_reading' then replace(def, 'is_admin()', 'has_module(''solar'')')
      when 'solar_today' then replace(def, 'is_admin()', 'can_view(''solar'')')
      when 'plant_today' then replace(def, 'is_admin()', 'can_view(''plant'')')
      when 'duty_today' then replace(def, 'is_admin()', 'can_view(''patrol'')')
      when 'hk_today' then replace(def, 'has_module(''housekeeping'')', 'can_view(''housekeeping'')')
      else replace(def, 'is_admin()', 'has_module(''patrol'')') end;
    execute def;
  end loop;
end $$;
