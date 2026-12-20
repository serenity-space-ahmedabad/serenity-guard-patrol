-- Gate pilot: only chosen flats can use the residents' Gate app, and guards see the gate screen only when switched on.
-- Super admin tests everything from Admin → Gate (a super admin counts as gate staff).
alter table public.gate_config add column if not exists pilot_flats text[] not null default array['E-903'];
alter table public.gate_config add column if not exists guards_enabled boolean not null default false;

create or replace function public.gate_is_guard() returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_module('gate')
      or (exists (select 1 from public.guards where id = auth.uid() and active and role in ('guard','both'))
          and coalesce((select guards_enabled from public.gate_config where id = 1), false))
$$;

-- is this flat allowed to use the residents' Gate app (empty list = every flat)
create or replace function public.gate_flat_open(p_block text, p_flat text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(cardinality(pilot_flats), 0) = 0 or (upper(trim(p_block)) || '-' || trim(p_flat)) = any(pilot_flats) from public.gate_config where id = 1
$$;
grant execute on function public.gate_flat_open(text, text) to authenticated;

do $$
declare def text;
begin
  def := pg_get_functiondef('public.gate_join(text,text,text)'::regprocedure);
  def := replace(def, '  select * into cfg from public.gate_config where id = 1;',
    '  if not public.gate_flat_open(p_block, p_flat) then perform public.ev_err(''The Gate app is being tested with a few flats right now. It will open for everyone soon.'', ''gPilot''); end if;
  select * into cfg from public.gate_config where id = 1;');
  execute def;
end $$;
