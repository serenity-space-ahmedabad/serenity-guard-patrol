-- =====================================================================
-- Accounts: books of account
--   * vouchers with numbers (RV/PV/JV/CV per FY), save + cancel RPCs
--   * bill payments are payment vouchers (one bill can have part payments)
--   * acc_postings: one place where vouchers, bills, money entries and MyGate uploads become debits / credits
--   * trial balance, I&E and balance sheet (acc_books), ledger detail (acc_ledger_txns)
--   * member ledger + ageing from MyGate uploads; a resident sees only their own flat
--   * fixed deposits linked to funds
-- =====================================================================

alter table public.acc_vouchers add column if not exists party text, add column if not exists ref text,
  add column if not exists pay_mode text, add column if not exists cancel_note text;
create unique index if not exists acc_vouchers_vno on public.acc_vouchers (vno) where vno is not null;
create index if not exists acc_vouchers_bill on public.acc_vouchers (bill_id) where bill_id is not null;
alter table public.acc_actuals add column if not exists pay_ledger_id uuid references public.acc_ledgers(id) on delete set null;

insert into public.acc_ledgers (code, name, grp, sub, sort)
select '5990', 'Other expenses (bill heads not linked)', 'expense', 'Department', 990 where not exists (select 1 from public.acc_ledgers where code = '5990');

create or replace function public.acc_lg(p_code text) returns uuid language sql stable set search_path = public as $$
  select id from public.acc_ledgers where code = p_code
$$;
create or replace function public.acc_default_bank() returns uuid language sql stable set search_path = public as $$
  select coalesce((select ledger_id from public.acc_banks where active and ledger_id is not null order by created_at limit 1), public.acc_lg('1100'))
$$;

-- ---------- every debit / credit in one place (internal: read only through the functions below) ----------
create or replace view public.acc_postings as
  select v.vdate d, l.ledger_id, l.dr, l.cr, 'voucher'::text src, v.id src_id, v.vno ref, coalesce(l.note, v.narration, v.party) narration, l.dept_id, l.flat
    from public.acc_vouchers v join public.acc_voucher_lines l on l.voucher_id = v.id where v.status = 'posted'
  union all
  select coalesce(b.bill_date, b.bill_month), x.ledger_id, x.dr, x.cr, 'bill', b.id, 'Bill ' || coalesce(b.bill_no, ''),
         coalesce(h.name, 'Bill') || coalesce(' · ' || vn.name, ''), dp.id, null
    from public.bill_totals b
    left join public.bill_heads h on h.id = b.head_id left join public.bill_vendors vn on vn.id = b.vendor_id
    left join lateral (select d.id, d.ledger_id from public.acc_depts d where b.head_id = any(d.bill_head_ids) and d.active order by d.sort limit 1) dp on true
    cross join lateral (values (coalesce(dp.ledger_id, public.acc_lg('5990')), b.total_amount, 0::numeric),
                               (public.acc_lg('2200'), 0::numeric, b.payable_amount),
                               (public.acc_lg('2500'), 0::numeric, b.tds_amount)) x(ledger_id, dr, cr)
   where b.status in ('approved','paid') and (x.dr <> 0 or x.cr <> 0)
  union all   -- bills marked paid before payment vouchers existed
  select b.paid_on, x.ledger_id, x.dr, x.cr, 'bill_paid', b.id, coalesce(b.pay_mode, '') || coalesce(' ' || b.pay_ref, ''),
         'Paid: ' || coalesce(h.name, 'bill') || coalesce(' · ' || vn.name, ''), null, null
    from public.bill_totals b
    left join public.bill_heads h on h.id = b.head_id left join public.bill_vendors vn on vn.id = b.vendor_id
    cross join lateral (values (public.acc_lg('2200'), b.payable_amount, 0::numeric),
                               (case when b.pay_mode ilike 'cash%' then public.acc_lg('1000') else public.acc_default_bank() end, 0::numeric, b.payable_amount)) x(ledger_id, dr, cr)
   where b.status = 'paid' and b.paid_on is not null and not exists (select 1 from public.acc_vouchers v where v.bill_id = b.id and v.status = 'posted')
  union all   -- money entries (income / expense not in billing)
  select a.month, x.ledger_id, x.dr, x.cr, 'entry', a.id, null, coalesce(a.title, d.name), d.id, null
    from public.acc_actuals a join public.acc_depts d on d.id = a.dept_id
    cross join lateral (values
      (case when a.kind = 'income' then coalesce(a.pay_ledger_id, public.acc_default_bank()) else coalesce(d.ledger_id, public.acc_lg('5990')) end, a.amount, 0::numeric),
      (case when a.kind = 'income' then d.ledger_id else coalesce(a.pay_ledger_id, public.acc_default_bank()) end, 0::numeric, a.amount)) x(ledger_id, dr, cr)
  union all   -- MyGate: maintenance billed to members, and collected into the bank
  select u.month, x.ledger_id, x.dr, x.cr, 'mygate', u.id, u.file_name, x.n, null, null
    from public.acc_maint_uploads u
    cross join lateral (values
      (public.acc_lg('1200'), u.billed, 0::numeric, 'Maintenance billed'),
      ((select ledger_id from public.acc_depts where maint and active order by sort limit 1), 0::numeric, u.billed, 'Maintenance billed'),
      (public.acc_default_bank(), u.received, 0::numeric, 'Maintenance received'),
      (public.acc_lg('1200'), 0::numeric, u.received, 'Maintenance received')) x(ledger_id, dr, cr, n)
   where not u.replaced and (x.dr <> 0 or x.cr <> 0);
revoke all on public.acc_postings from public, anon, authenticated;

-- ---------- vouchers ----------
create or replace function public.acc_new_voucher(p_type text, p_date date, p_narr text, p_party text, p_ref text, p_mode text, p_bill uuid, p_lines jsonb)
returns public.acc_vouchers language plpgsql security definer set search_path = public as $$
declare v public.acc_vouchers; fy text := public.acc_fy_of(p_date); pre text; n int; d numeric; c numeric;
begin
  select coalesce(sum(round(coalesce((x->>'dr')::numeric, 0), 2)), 0), coalesce(sum(round(coalesce((x->>'cr')::numeric, 0), 2)), 0) into d, c from jsonb_array_elements(p_lines) x;
  if d <> c or d <= 0 then raise exception 'Debit and credit must be equal (₹% vs ₹%).', d, c using hint = 'accUnbalanced'; end if;
  pre := case p_type when 'receipt' then 'RV' when 'payment' then 'PV' when 'journal' then 'JV' else 'CV' end;
  perform pg_advisory_xact_lock(hashtext('accv' || pre || fy));
  select coalesce(max(split_part(vno, '/', 3)::int), 0) + 1 into n from public.acc_vouchers where vno like pre || '/' || fy || '/%';
  insert into public.acc_vouchers (vtype, vno, vdate, narration, party, ref, pay_mode, bill_id, status)
  values (p_type, pre || '/' || fy || '/' || lpad(n::text, 4, '0'), p_date, nullif(trim(p_narr), ''), nullif(trim(p_party), ''), nullif(trim(p_ref), ''), nullif(p_mode, ''), p_bill, 'posted')
  returning * into v;
  insert into public.acc_voucher_lines (voucher_id, ledger_id, dr, cr, dept_id, block, flat, note)
  select v.id, (x->>'ledger_id')::uuid, round(coalesce((x->>'dr')::numeric, 0), 2), round(coalesce((x->>'cr')::numeric, 0), 2),
         coalesce(nullif(x->>'dept_id', '')::uuid, (select id from public.acc_depts where ledger_id = (x->>'ledger_id')::uuid limit 1)),
         nullif(x->>'block', ''), nullif(x->>'flat', ''), nullif(x->>'note', '')
    from jsonb_array_elements(p_lines) x where coalesce((x->>'dr')::numeric, 0) <> 0 or coalesce((x->>'cr')::numeric, 0) <> 0;
  return v;
end $$;
revoke all on function public.acc_new_voucher(text,date,text,text,text,text,uuid,jsonb) from public, anon, authenticated;

create or replace function public.acc_save_voucher(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare v public.acc_vouchers;
begin
  if not public.has_module('accounts') then raise exception 'Only the accounts committee can do this.' using hint = 'denied'; end if;
  if coalesce(p->>'vtype', '') not in ('receipt','payment','journal','contra') then raise exception 'Choose the voucher type.' using hint = 'denied'; end if;
  v := public.acc_new_voucher(p->>'vtype', (p->>'vdate')::date, p->>'narration', p->>'party', p->>'ref', p->>'pay_mode', null, p->'lines');
  return json_build_object('id', v.id, 'vno', v.vno);
end $$;

-- payment details of a bill → payment voucher; the bill turns "paid" once fully paid
create or replace function public.acc_bill_paid_sum(p_bill uuid) returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(sum(l.dr), 0) from public.acc_vouchers v join public.acc_voucher_lines l on l.voucher_id = v.id
   where v.bill_id = p_bill and v.status = 'posted' and l.ledger_id = public.acc_lg('2200')
$$;
revoke all on function public.acc_bill_paid_sum(uuid) from public, anon, authenticated;

create or replace function public.acc_bill_pay(p_bill uuid, p_date date, p_amount numeric, p_ledger uuid, p_mode text, p_ref text, p_note text) returns json
language plpgsql security definer set search_path = public as $$
declare b record; paid numeric; v public.acc_vouchers; dp uuid; full_paid boolean;
begin
  if not (public.has_module('billing') or public.has_module('accounts')) then raise exception 'Not allowed.' using hint = 'denied'; end if;
  select t.*, h.name head_name, vn.name vendor_name into b from public.bill_totals t left join public.bill_heads h on h.id = t.head_id left join public.bill_vendors vn on vn.id = t.vendor_id where t.id = p_bill;
  if b.id is null then raise exception 'Bill not found.' using hint = 'denied'; end if;
  if b.status <> 'approved' then raise exception 'Only an approved bill can be paid.' using hint = 'accBillState'; end if;
  if p_date is null then raise exception 'Enter the payment date.' using hint = 'accPayDate'; end if;
  if not exists (select 1 from public.acc_ledgers where id = p_ledger and (code = '1000' or sub = 'Bank')) then raise exception 'Choose cash or a bank account.' using hint = 'accPayFrom'; end if;
  paid := public.acc_bill_paid_sum(p_bill);
  if coalesce(p_amount, 0) <= 0 or p_amount > b.payable_amount - paid + 0.5 then
    raise exception 'Amount must be between ₹1 and ₹% (still to pay).', b.payable_amount - paid using hint = 'accOverpay';
  end if;
  select d.id into dp from public.acc_depts d where b.head_id = any(d.bill_head_ids) and d.active order by d.sort limit 1;
  v := public.acc_new_voucher('payment', p_date,
         coalesce(nullif(trim(p_note), ''), 'Bill ' || coalesce(b.bill_no, '') || ' · ' || coalesce(b.head_name, '') || ' · ' || to_char(b.bill_month, 'Mon YYYY')),
         b.vendor_name, p_ref, p_mode, p_bill,
         jsonb_build_array(jsonb_build_object('ledger_id', public.acc_lg('2200'), 'dr', p_amount, 'dept_id', dp), jsonb_build_object('ledger_id', p_ledger, 'cr', p_amount)));
  full_paid := paid + p_amount >= b.payable_amount - 0.5;
  if full_paid then
    update public.bills set status = 'paid', paid_on = p_date, pay_mode = p_mode, pay_ref = nullif(trim(p_ref), '') where id = p_bill;
  end if;
  return json_build_object('id', v.id, 'vno', v.vno, 'paid', full_paid, 'balance', b.payable_amount - paid - p_amount);
end $$;

create or replace function public.acc_cancel_voucher(p_id uuid, p_reason text) returns void language plpgsql security definer set search_path = public as $$
declare v public.acc_vouchers;
begin
  select * into v from public.acc_vouchers where id = p_id;
  if v.id is null then raise exception 'Voucher not found.' using hint = 'denied'; end if;
  if not (public.has_module('accounts') or (v.bill_id is not null and public.has_module('billing'))) then raise exception 'Not allowed.' using hint = 'denied'; end if;
  if nullif(trim(p_reason), '') is null then raise exception 'Give a reason for cancelling.' using hint = 'accReason'; end if;
  update public.acc_vouchers set status = 'cancelled', cancel_note = trim(p_reason) where id = p_id and status = 'posted';
  update public.acc_bank_lines set status = 'open', match_kind = null, match_id = null where match_kind = 'voucher' and match_id = p_id;
  if v.bill_id is not null then
    update public.bills b set status = 'approved', paid_on = null, pay_mode = null, pay_ref = null
     where b.id = v.bill_id and b.status = 'paid' and public.acc_bill_paid_sum(b.id) < (select payable_amount from public.bill_totals where id = b.id) - 0.5;
  end if;
end $$;

create or replace function public.acc_bill_payments(p_bill uuid) returns json language sql stable security definer set search_path = public as $$
  select case when not (public.has_module('billing') or public.can_view('accounts')) then null else json_build_object(
    'paid', public.acc_bill_paid_sum(p_bill),
    'payable', (select payable_amount from public.bill_totals where id = p_bill),
    'vouchers', (select coalesce(json_agg(json_build_object('id', v.id, 'vno', v.vno, 'vdate', v.vdate, 'party', v.party, 'narration', v.narration, 'ref', v.ref, 'pay_mode', v.pay_mode,
        'status', v.status, 'cancel_note', v.cancel_note, 'created_at', v.created_at,
        'amount', (select sum(l.dr) from public.acc_voucher_lines l where l.voucher_id = v.id),
        'from', (select g.name from public.acc_voucher_lines l join public.acc_ledgers g on g.id = l.ledger_id where l.voucher_id = v.id and l.cr > 0 limit 1)) order by v.vdate, v.vno), '[]')
      from public.acc_vouchers v where v.bill_id = p_bill)) end
$$;

create or replace function public.acc_pay_options() returns json language sql stable security definer set search_path = public as $$
  select case when not (public.has_module('billing') or public.can_view('accounts')) then '[]'::json else (
    select coalesce(json_agg(x order by x.k, x.name), '[]') from (
      select 0 k, b.ledger_id id, '🏦 ' || b.name || coalesce(' ··' || b.account_no_last4, '') name, 'bank' kind from public.acc_banks b where b.active and b.ledger_id is not null
      union all select 1, id, '💵 Cash in hand', 'cash' from public.acc_ledgers where code = '1000'
      union all select 2, id, '🏦 Bank (general)', 'bank' from public.acc_ledgers where code = '1100' and not exists (select 1 from public.acc_banks where active and ledger_id is not null)) x) end
$$;

-- ---------- books ----------
create or replace function public.acc_books(p_fy text) returns json language plpgsql stable security definer set search_path = public as $$
declare s date := public.acc_fy_start(p_fy); e date := (public.acc_fy_start(p_fy) + interval '1 year')::date; res json;
begin
  if not public.can_view('accounts') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  with p as (select * from public.acc_postings where ledger_id is not null),
  bf as (select coalesce(sum(cr - dr), 0) surplus from p join public.acc_ledgers l on l.id = p.ledger_id where p.d < s and l.grp in ('income','expense')),
  x as (
    select l.id, l.code, l.name, l.grp, l.sub, l.parent_id, l.active, l.opening,
           case when l.grp in ('income','expense') then 0 else l.opening + coalesce(sum(p.dr - p.cr) filter (where p.d < s), 0) end
             - case when l.code = '3000' then (select surplus from bf) else 0 end ob,
           coalesce(sum(p.dr) filter (where p.d >= s and p.d < e), 0) dr, coalesce(sum(p.cr) filter (where p.d >= s and p.d < e), 0) cr,
           count(p.*) filter (where p.d >= s and p.d < e) n
      from public.acc_ledgers l left join p on p.ledger_id = l.id group by l.id)
  select json_build_object('fy', p_fy, 'start', s, 'end', e - 1,
    'ledgers', coalesce(json_agg(json_build_object('id', id, 'code', code, 'name', name, 'grp', grp, 'sub', sub, 'parent_id', parent_id, 'active', active, 'opening', opening,
       'ob', ob, 'dr', dr, 'cr', cr, 'cb', ob + dr - cr, 'n', n) order by code nulls last, name), '[]'),
    'unposted', (select count(*) from public.acc_postings where ledger_id is null and d >= s and d < e))
    into res from x;
  return res;
end $$;

create or replace function public.acc_ledger_txns(p_ledger uuid, p_fy text) returns json language plpgsql stable security definer set search_path = public as $$
declare s date := public.acc_fy_start(p_fy); e date := (public.acc_fy_start(p_fy) + interval '1 year')::date;
begin
  if not public.can_view('accounts') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return (select coalesce(json_agg(json_build_object('d', d, 'dr', dr, 'cr', cr, 'src', src, 'src_id', src_id, 'ref', ref, 'narration', narration, 'flat', flat) order by d, src, ref), '[]')
            from public.acc_postings where ledger_id = p_ledger and d >= s and d < e);
end $$;

-- ---------- member ledger & ageing (from MyGate uploads) ----------
create or replace function public.acc_members() returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_view('accounts') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return (select coalesce(json_agg(f order by f.out desc, f.block, f.flat), '[]') from (
    select upper(coalesce(r.block, '')) block, coalesce(r.flat, '') flat, max(r.name) name,
           (array_agg(r.outstanding order by u.month desc))[1] out,
           avg(nullif(r.billed, 0)) avg_bill, max(u.month) last_month,
           json_agg(json_build_object('m', u.month, 'b', r.billed, 'r', r.received, 'o', r.outstanding) order by u.month) rows
      from public.acc_maint_rows r join public.acc_maint_uploads u on u.id = r.upload_id and not u.replaced
     group by 1, 2) f);
end $$;

create or replace function public.acc_my_dues() returns json language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('m', u.month, 'b', r.billed, 'r', r.received, 'o', r.outstanding) order by u.month), '[]')
    from public.ev_profiles p
    join public.acc_maint_rows r on upper(trim(r.block)) = upper(trim(p.block)) and ltrim(regexp_replace(r.flat, '^[A-Za-z]+[- ]?', ''), '0') = ltrim(trim(p.flat), '0')
    join public.acc_maint_uploads u on u.id = r.upload_id and not u.replaced
   where p.user_id = auth.uid() and public.acc_can_see()
$$;

-- ---------- fixed deposits ----------
create table if not exists public.acc_fds (
  id uuid primary key default gen_random_uuid(),
  bank text not null, fd_no_last4 text, principal numeric(14,2) not null check (principal > 0), rate numeric(6,3) not null check (rate >= 0),
  start_date date not null, maturity_date date not null, interest text not null default 'cumulative' check (interest in ('cumulative','quarterly_payout','monthly_payout')),
  fund_ledger_id uuid references public.acc_ledgers(id) on delete set null,
  status text not null default 'active' check (status in ('active','matured','closed')),
  received numeric(14,2), closed_on date, renewed_from uuid references public.acc_fds(id) on delete set null, note text,
  created_at timestamptz not null default now(),
  check (maturity_date > start_date)
);
alter table public.acc_fds enable row level security;
create policy mod_all on public.acc_fds for all to authenticated using ((select public.has_module('accounts'))) with check ((select public.has_module('accounts')));
create policy view_accounts on public.acc_fds for select to authenticated using ((select public.can_view('accounts')));
drop trigger if exists acc_audit on public.acc_fds;
create trigger acc_audit after insert or update or delete on public.acc_fds for each row execute function public.acc_audit_row();

-- ---------- budget actuals: vouchers on department ledgers count too ----------
create or replace function public.acc_actuals_fy(p_fy text) returns table (dept_id uuid, kind text, month date, amount numeric, source text)
language sql stable security definer set search_path = public as $$
  with r as (select public.acc_fy_start(p_fy) s, (public.acc_fy_start(p_fy) + interval '1 year')::date e)
  select d.id, 'expense', b.bill_month, sum(b.total_amount), 'bills'
    from public.bill_totals b join public.acc_depts d on b.head_id = any(d.bill_head_ids), r
   where b.status in ('approved','paid') and b.bill_month >= r.s and b.bill_month < r.e and d.active
   group by d.id, b.bill_month
  union all
  select a.dept_id, a.kind, a.month, sum(a.amount), 'entry' from public.acc_actuals a, r where a.month >= r.s and a.month < r.e group by a.dept_id, a.kind, a.month
  union all
  select (select id from public.acc_depts where maint and active order by sort limit 1), 'income', u.month, sum(u.received), 'mygate'
    from public.acc_maint_uploads u, r where not u.replaced and u.month >= r.s and u.month < r.e group by u.month
  union all
  select d.id, d.kind, date_trunc('month', v.vdate)::date, sum(case when d.kind = 'expense' then l.dr - l.cr else l.cr - l.dr end), 'voucher'
    from public.acc_vouchers v join public.acc_voucher_lines l on l.voucher_id = v.id join public.acc_depts d on d.ledger_id = l.ledger_id and d.active, r
   where v.status = 'posted' and v.bill_id is null and v.vdate >= r.s and v.vdate < r.e
   group by d.id, d.kind, date_trunc('month', v.vdate)
$$;

-- ---------- bank suggestions: vouchers too ----------
create or replace function public.acc_bank_suggest(p_bank uuid) returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(x), '[]') from (
    select l.id line_id, 'voucher' kind, v.id match_id, v.vno || coalesce(' · ' || v.party, coalesce(' · ' || v.narration, '')) label, coalesce(nullif(a.dr, 0), a.cr) amount, v.vdate d
      from public.acc_bank_lines l join public.acc_banks bk on bk.id = l.bank_id
      join public.acc_vouchers v on v.status = 'posted' and v.vdate between l.txn_date - 7 and l.txn_date + 7
      cross join lateral (select coalesce(sum(vl.dr), 0) dr, coalesce(sum(vl.cr), 0) cr from public.acc_voucher_lines vl where vl.voucher_id = v.id and vl.ledger_id = bk.ledger_id) a
     where l.bank_id = p_bank and l.status = 'open' and ((l.credit > 0 and abs(a.dr - l.credit) < 1) or (l.debit > 0 and abs(a.cr - l.debit) < 1))
       and not exists (select 1 from public.acc_bank_lines z where z.match_kind = 'voucher' and z.match_id = v.id)
    union all
    select l.id, 'bill', b.id, coalesce(h.icon, '') || ' ' || coalesce(h.name, 'Bill') || coalesce(' · ' || vn.name, '') || coalesce(' · #' || b.bill_no, ''), b.payable_amount, b.paid_on
      from public.acc_bank_lines l join public.bill_totals b on b.status = 'paid' and abs(b.payable_amount - l.debit) < 1 and b.paid_on between l.txn_date - 7 and l.txn_date + 7
      left join public.bill_heads h on h.id = b.head_id left join public.bill_vendors vn on vn.id = b.vendor_id
     where l.bank_id = p_bank and l.status = 'open' and l.debit > 0
       and not exists (select 1 from public.acc_vouchers v where v.bill_id = b.id and v.status = 'posted')
       and not exists (select 1 from public.acc_bank_lines z where z.match_kind = 'bill' and z.match_id = b.id)
    union all
    select l.id, 'actual', a.id, coalesce(d.icon, '') || ' ' || coalesce(d.name, '') || coalesce(' · ' || a.title, ''), a.amount, a.month
      from public.acc_bank_lines l join public.acc_actuals a on abs(a.amount - (l.credit + l.debit)) < 1 and date_trunc('month', l.txn_date)::date = a.month
       and ((a.kind = 'income' and l.credit > 0) or (a.kind = 'expense' and l.debit > 0))
      join public.acc_depts d on d.id = a.dept_id
     where l.bank_id = p_bank and l.status = 'open'
       and not exists (select 1 from public.acc_bank_lines z where z.match_kind = 'actual' and z.match_id = a.id)
  ) x
$$;

do $$ declare f text; begin
  foreach f in array array['acc_save_voucher(jsonb)','acc_bill_pay(uuid,date,numeric,uuid,text,text,text)','acc_cancel_voucher(uuid,text)','acc_bill_payments(uuid)',
                           'acc_pay_options()','acc_books(text)','acc_ledger_txns(uuid,text)','acc_members()','acc_my_dues()','acc_bank_suggest(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
