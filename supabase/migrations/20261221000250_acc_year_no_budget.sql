-- acc_year: send budget = null (not an empty object) when no budget exists yet
create or replace function public.acc_year(p_fy text) returns json
language plpgsql stable security definer set search_path = public as $$
declare b public.acc_budgets;
begin
  if not public.acc_can_see() then raise exception 'Not allowed.' using hint = 'denied'; end if;
  select * into b from public.acc_budgets where fy = p_fy and status <> 'old'
   order by case status when 'agm' then 0 when 'committee' then 1 else 2 end, version desc limit 1;
  return json_build_object('fy', p_fy, 'start', public.acc_fy_start(p_fy), 'server_now', now(),
    'cfg', (select row_to_json(c) from public.acc_config c where id = 1),
    'depts', (select coalesce(json_agg(row_to_json(d) order by d.kind, d.sort), '[]') from public.acc_depts d where d.active),
    'budget', case when b.id is null then null else row_to_json(b) end,
    'lines', (select coalesce(json_agg(row_to_json(l) order by l.kind, l.sort, l.title), '[]') from public.acc_lines l where l.budget_id = b.id),
    'actuals', (select coalesce(json_agg(json_build_object('dept_id', a.dept_id, 'kind', a.kind, 'month', a.month, 'amount', a.amount, 'source', a.source)), '[]') from public.acc_actuals_fy(p_fy) a),
    'last_actuals', (select coalesce(json_agg(json_build_object('dept_id', a.dept_id, 'kind', a.kind, 'amount', a.amount)), '[]')
                     from (select x.dept_id, x.kind, sum(x.amount) amount from public.acc_actuals_fy((split_part(p_fy, '-', 1)::int - 1)::text || '-' || lpad(((split_part(p_fy, '-', 1)::int) % 100)::text, 2, '0')) x group by 1, 2) a));
end $$;
