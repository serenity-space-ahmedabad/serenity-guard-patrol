-- Cash position for the dashboard's "Cash till 31 March" forecast:
-- latest bank-statement balance per bank (and the book balance), cash in hand, bills still to pay,
-- and FDs that mature before the year ends without renewing themselves.
create or replace function public.acc_cash_position(p_fy_end date default null) returns json
language plpgsql stable security definer set search_path = public as $$
declare fe date := coalesce(p_fy_end, make_date(extract(year from current_date)::int + case when extract(month from current_date) >= 4 then 1 else 0 end, 3, 31));
begin
  if not (public.has_module('accounts') or public.can_view('accounts')) then raise exception 'Only the accounts committee can see this.' using hint = 'denied'; end if;
  return json_build_object(
    'as_of', current_date,
    'fy_end', fe,
    'banks', (select coalesce(json_agg(x order by x.name), '[]'::json) from (
      select b.id, b.name, b.account_no_last4 as last4, s.d as stmt_date,
        (select l.balance from public.acc_bank_lines l
          where l.bank_id = b.id and l.txn_date = s.d
            and not exists (select 1 from public.acc_bank_lines m where m.bank_id = b.id and m.txn_date = l.txn_date and m.id <> l.id
                            and round(m.balance - m.credit + m.debit, 2) = round(l.balance, 2))
          order by l.balance limit 1) as stmt_bal,
        coalesce(lg.opening, 0) + coalesce((select sum(p.dr) - sum(p.cr) from public.acc_postings p where p.ledger_id = b.ledger_id), 0) as book_bal
      from public.acc_banks b
      left join public.acc_ledgers lg on lg.id = b.ledger_id
      left join lateral (select max(txn_date) d from public.acc_bank_lines where bank_id = b.id) s on true
      where coalesce(b.active, true)) x),
    'cash', (select coalesce(lg.opening, 0) + coalesce((select sum(p.dr) - sum(p.cr) from public.acc_postings p where p.ledger_id = lg.id), 0)
               from public.acc_ledgers lg where lg.code = '1000'),
    'payables', (select -(coalesce(lg.opening, 0) + coalesce((select sum(p.dr) - sum(p.cr) from public.acc_postings p where p.ledger_id = lg.id), 0))
               from public.acc_ledgers lg where lg.code = '2200'),
    'fd_total', (select coalesce(sum(principal), 0) from public.acc_fds where status = 'active'),
    'fd_free', (select coalesce(json_agg(json_build_object('bank', bank, 'last4', fd_no_last4, 'principal', principal,
                       'maturity_amount', maturity_amount, 'maturity_date', maturity_date) order by maturity_date), '[]'::json)
                from public.acc_fds where status = 'active' and not coalesce(auto_renew, false) and maturity_date <= fe));
end $$;
revoke all on function public.acc_cash_position(date) from public, anon;
grant execute on function public.acc_cash_position(date) to authenticated;
