-- MyGate's own "overdue days" per flat (from the Dues Ageing report) for member-dues ageing
alter table public.acc_maint_rows add column if not exists overdue_days int;
create or replace function public.acc_members() returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_view('accounts') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return (select coalesce(json_agg(f order by f.out desc, f.block, f.flat), '[]') from (
    select upper(coalesce(r.block, '')) block, coalesce(r.flat, '') flat, max(r.name) name,
           (array_agg(r.outstanding order by u.month desc, u.created_at desc))[1] out,
           (array_agg(r.overdue_days order by u.month desc, u.created_at desc))[1] days,
           avg(nullif(r.billed, 0)) avg_bill, max(u.month) last_month,
           json_agg(json_build_object('m', u.month, 'b', r.billed, 'r', r.received, 'o', r.outstanding) order by u.month) rows
      from public.acc_maint_rows r join public.acc_maint_uploads u on u.id = r.upload_id and not u.replaced
     group by 1, 2) f);
end $$;
