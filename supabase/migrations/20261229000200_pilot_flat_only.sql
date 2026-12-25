-- Chairman, 25-Dec-2026: in the residents' app only the pilot flat (E-903) sees the new modules. Committee members' flats see what every resident sees
-- (Events / sports, Meal Pass, Score board, Dates); the committee keeps working in the admin app. One switch brings committee flats back later.
create table if not exists public.app_pilot (id int primary key default 1 check (id = 1), committee_sees boolean not null default false, updated_at timestamptz, updated_by_name text);
alter table public.app_pilot enable row level security;
insert into public.app_pilot (id) values (1) on conflict (id) do nothing;
create or replace function public.pilot_committee() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select committee_sees from public.app_pilot where id = 1), false)
$$;
revoke all on function public.pilot_committee() from public, anon;
grant execute on function public.pilot_committee() to authenticated;

do $$ declare d text; n text; r record; begin
  for r in select * from (values
      ('public.hd_pilot()', 'or public.can_view(''helpdesk'')', 'or (public.pilot_committee() and public.can_view(''helpdesk''))'),
      ('public.board_pilot()', 'or public.can_view(''notices'')', 'or (public.pilot_committee() and public.can_view(''notices''))'),
      ('public.docs_pilot()', 'or public.can_view(''notices'')', 'or (public.pilot_committee() and public.can_view(''notices''))'),
      ('public.acc_can_see()', 'select public.can_view(''accounts'') or', 'select (public.pilot_committee() and public.can_view(''accounts'')) or'),
      ('public.gate_flat_open(text,text)', 'or public.gate_committee()', 'or (public.pilot_committee() and public.gate_committee())'),
      ('public.gate_res_home()', 'not (public.gate_committee() or', 'not ((public.pilot_committee() and public.gate_committee()) or'),
      ('public.mt_in_scope(text,text)', 'or exists (select 1 from public.res_people r join public.acl_assign a', 'or public.pilot_committee() and exists (select 1 from public.res_people r join public.acl_assign a'),
      ('public.am_in_scope(text,text)', 'or exists (select 1 from public.res_people r join public.acl_assign a', 'or public.pilot_committee() and exists (select 1 from public.res_people r join public.acl_assign a')
    ) v(fn, a, b) loop
    d := pg_get_functiondef(r.fn::regprocedure);
    n := replace(d, r.a, r.b);
    if n = d then raise exception 'pilot patch did not apply to %', r.fn; end if;
    execute n;
  end loop;
end $$;

create or replace function public.pilot_settings(p_committee boolean) returns json language plpgsql security definer set search_path = public as $$
begin
  if not public.is_super_admin() then raise exception 'Only the super admin can change who sees new modules.' using hint = 'denied'; end if;
  update public.app_pilot set committee_sees = p_committee, updated_at = now(), updated_by_name = coalesce(public.res_my_name(), 'Super admin') where id = 1;
  return json_build_object('committee_sees', p_committee);
end $$;
revoke all on function public.pilot_settings(boolean) from public, anon;
grant execute on function public.pilot_settings(boolean) to authenticated;
