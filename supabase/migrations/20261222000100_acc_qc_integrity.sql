-- =====================================================================
-- Accounts QC (review of a54446a): integrity, idempotency, access control and year-close fixes.
-- Additive and reversible: new tables/columns/functions/triggers only; see 20261222000100_acc_qc_integrity.rollback.sql.
-- =====================================================================

-- ---------- 0. helpers ----------
-- Functions that are allowed to touch posted entries set this flag for their own transaction only.
create or replace function public.acc_internal() returns boolean language sql stable as $$
  select coalesce(current_setting('acc.internal', true), '') = '1'
$$;
create or replace function public.acc_begin_internal() returns void language sql as $$
  select set_config('acc.internal', '1', true)
$$;
revoke all on function public.acc_begin_internal() from public, anon, authenticated;

-- one-time operation keys: a retried or double-clicked save returns the first result instead of posting twice
create table if not exists public.acc_op_keys (
  key text primary key check (length(key) between 8 and 100),
  kind text not null, result json, created_by uuid default auth.uid(), created_at timestamptz not null default now()
);
alter table public.acc_op_keys enable row level security;
create policy view_accounts on public.acc_op_keys for select to authenticated using ((select public.can_view('accounts')));

-- returns the stored result when the key was already used (by anyone), else reserves it (blocks a concurrent twin)
create or replace function public.acc_op_seen(p_key text, p_kind text) returns json language plpgsql security definer set search_path = public as $$
declare r json;
begin
  if p_key is null then return null; end if;
  perform pg_advisory_xact_lock(hashtext('accop' || p_key));
  select result into r from public.acc_op_keys where key = p_key;
  if found then
    if r is null then raise exception 'This save is already running. Please wait.' using hint = 'accBusy'; end if;
    return r;
  end if;
  return null;
end $$;
create or replace function public.acc_op_done(p_key text, p_kind text, p_result json) returns json language plpgsql security definer set search_path = public as $$
begin
  if p_key is not null then insert into public.acc_op_keys (key, kind, result) values (p_key, p_kind, p_result) on conflict (key) do nothing; end if;
  return p_result;
end $$;
revoke all on function public.acc_op_seen(text,text) from public, anon, authenticated;
revoke all on function public.acc_op_done(text,text,json) from public, anon, authenticated;

-- ---------- 1. vouchers: posted entries cannot be edited or deleted directly ----------
alter table public.acc_vouchers add column if not exists fd_id uuid references public.acc_fds(id) on delete restrict,
  add column if not exists fd_role text check (fd_role in ('place','close','renew','payout')),
  add column if not exists op_key text, add column if not exists cancelled_by uuid, add column if not exists cancelled_at timestamptz;
alter table public.acc_vouchers alter column status set default 'draft';   -- direct inserts start as drafts; posting is checked
create unique index if not exists acc_vouchers_op_key on public.acc_vouchers (op_key) where op_key is not null;

create or replace function public.acc_voucher_protect() returns trigger language plpgsql as $$
begin
  if public.acc_internal() then return coalesce(new, old); end if;
  if tg_op = 'DELETE' and old.status in ('posted','cancelled') then
    raise exception 'A posted voucher cannot be deleted. Cancel it with a reason instead.' using hint = 'accPosted';
  end if;
  if tg_op = 'UPDATE' and old.status in ('posted','cancelled') then
    raise exception 'A posted voucher cannot be edited. Cancel it with a reason and post a new one.' using hint = 'accPosted';
  end if;
  if tg_op = 'INSERT' and new.status = 'posted' and (new.fd_id is not null or new.bill_id is not null) then
    raise exception 'Bill and FD vouchers are created by their own screens.' using hint = 'accLinked';
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists acc_voucher_protect on public.acc_vouchers;
create trigger acc_voucher_protect before insert or update or delete on public.acc_vouchers for each row execute function public.acc_voucher_protect();

create or replace function public.acc_line_protect() returns trigger language plpgsql as $$
declare st text;
begin
  if public.acc_internal() then return coalesce(new, old); end if;
  if tg_op in ('UPDATE','DELETE') then
    select status into st from public.acc_vouchers where id = old.voucher_id;
    if st in ('posted','cancelled') then raise exception 'Lines of a posted voucher cannot be changed.' using hint = 'accPosted'; end if;
  end if;
  if tg_op in ('INSERT','UPDATE') then
    select status into st from public.acc_vouchers where id = new.voucher_id;
    if st in ('posted','cancelled') then raise exception 'Lines cannot be added to a posted voucher.' using hint = 'accPosted'; end if;
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists acc_line_protect on public.acc_voucher_lines;
create trigger acc_line_protect before insert or update or delete on public.acc_voucher_lines for each row execute function public.acc_line_protect();

-- balance check: both the old and the new voucher of a moved line, at least one line, positive total
create or replace function public.acc_voucher_ok(v uuid) returns void language plpgsql security definer set search_path = public as $$
declare st text; d numeric; c numeric; n int;
begin
  select status into st from public.acc_vouchers where id = v;
  if st = 'posted' then
    select coalesce(sum(dr), 0), coalesce(sum(cr), 0), count(*) into d, c, n from public.acc_voucher_lines where voucher_id = v;
    if n = 0 or d <= 0 then raise exception 'A posted voucher needs lines with an amount.' using hint = 'accUnbalanced'; end if;
    if d <> c then raise exception 'Voucher does not balance: debit % vs credit %', d, c using hint = 'accUnbalanced'; end if;
  end if;
end $$;
create or replace function public.acc_voucher_balance() returns trigger language plpgsql as $$
begin
  if tg_op <> 'INSERT' then perform public.acc_voucher_ok(old.voucher_id); end if;
  if tg_op <> 'DELETE' then perform public.acc_voucher_ok(new.voucher_id); end if;
  return null;
end $$;
create or replace function public.acc_voucher_header_check() returns trigger language plpgsql as $$
begin
  perform public.acc_voucher_ok(new.id);
  return null;
end $$;
drop trigger if exists acc_voucher_header_check on public.acc_vouchers;
create constraint trigger acc_voucher_header_check after insert or update on public.acc_vouchers
  deferrable initially deferred for each row execute function public.acc_voucher_header_check();

-- acc_new_voucher: same as before, plus op key / FD link, and the internal flag for its own lines
drop function if exists public.acc_new_voucher(text,date,text,text,text,text,uuid,jsonb);
create or replace function public.acc_new_voucher(p_type text, p_date date, p_narr text, p_party text, p_ref text, p_mode text, p_bill uuid, p_lines jsonb,
                                                  p_fd uuid default null, p_fd_role text default null, p_key text default null)
returns public.acc_vouchers language plpgsql security definer set search_path = public as $$
declare v public.acc_vouchers; fy text; pre text; n int; d numeric; c numeric; bad int;
begin
  if p_date is null then raise exception 'Enter the voucher date.' using hint = 'accDate'; end if;
  if p_type not in ('receipt','payment','journal','contra') then raise exception 'Choose the voucher type.' using hint = 'denied'; end if;
  if jsonb_typeof(p_lines) <> 'array' then raise exception 'Voucher lines are missing.' using hint = 'accUnbalanced'; end if;
  -- amounts must be exact paise and not negative
  select count(*) into bad from jsonb_array_elements(p_lines) x
   where coalesce((x->>'dr')::numeric, 0) < 0 or coalesce((x->>'cr')::numeric, 0) < 0
      or coalesce((x->>'dr')::numeric, 0) <> round(coalesce((x->>'dr')::numeric, 0), 2) or coalesce((x->>'cr')::numeric, 0) <> round(coalesce((x->>'cr')::numeric, 0), 2)
      or (coalesce((x->>'dr')::numeric, 0) > 0 and coalesce((x->>'cr')::numeric, 0) > 0)
      or ((coalesce((x->>'dr')::numeric, 0) > 0 or coalesce((x->>'cr')::numeric, 0) > 0) and not exists (select 1 from public.acc_ledgers l where l.id = (x->>'ledger_id')::uuid and l.active));
  if bad > 0 then raise exception 'Each line needs an active account and one positive amount in paise (no negatives).' using hint = 'accLine'; end if;
  select coalesce(sum((x->>'dr')::numeric), 0), coalesce(sum((x->>'cr')::numeric), 0) into d, c from jsonb_array_elements(p_lines) x;
  if d <> c or d <= 0 then raise exception 'Debit and credit must be equal (₹% vs ₹%).', d, c using hint = 'accUnbalanced'; end if;
  fy := public.acc_fy_of(p_date);
  pre := case p_type when 'receipt' then 'RV' when 'payment' then 'PV' when 'journal' then 'JV' else 'CV' end;
  perform pg_advisory_xact_lock(hashtext('accv' || pre || fy));
  select coalesce(max(split_part(vno, '/', 3)::int), 0) + 1 into n from public.acc_vouchers where vno like pre || '/' || fy || '/%';
  perform public.acc_begin_internal();
  insert into public.acc_vouchers (vtype, vno, vdate, narration, party, ref, pay_mode, bill_id, status, fd_id, fd_role, op_key)
  values (p_type, pre || '/' || fy || '/' || lpad(n::text, 4, '0'), p_date, nullif(trim(p_narr), ''), nullif(trim(p_party), ''), nullif(trim(p_ref), ''), nullif(p_mode, ''), p_bill, 'posted', p_fd, p_fd_role, p_key)
  returning * into v;
  insert into public.acc_voucher_lines (voucher_id, ledger_id, dr, cr, dept_id, block, flat, note)
  select v.id, (x->>'ledger_id')::uuid, coalesce((x->>'dr')::numeric, 0), coalesce((x->>'cr')::numeric, 0),
         coalesce(nullif(x->>'dept_id', '')::uuid, (select id from public.acc_depts where ledger_id = (x->>'ledger_id')::uuid limit 1)),
         nullif(x->>'block', ''), nullif(x->>'flat', ''), nullif(x->>'note', '')
    from jsonb_array_elements(p_lines) x where coalesce((x->>'dr')::numeric, 0) <> 0 or coalesce((x->>'cr')::numeric, 0) <> 0;
  return v;
end $$;
revoke all on function public.acc_new_voucher(text,date,text,text,text,text,uuid,jsonb,uuid,text,text) from public, anon, authenticated;

create or replace function public.acc_save_voucher(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare v public.acc_vouchers; r json;
begin
  if not public.has_module('accounts') then raise exception 'Only the accounts committee can do this.' using hint = 'denied'; end if;
  r := public.acc_op_seen(p->>'key', 'voucher'); if r is not null then return r; end if;
  v := public.acc_new_voucher(p->>'vtype', (p->>'vdate')::date, p->>'narration', p->>'party', p->>'ref', p->>'pay_mode', null, p->'lines', null, null, p->>'key');
  return public.acc_op_done(p->>'key', 'voucher', json_build_object('id', v.id, 'vno', v.vno));
end $$;

-- cancelling: posted only, reason required, linked FD vouchers go through the FD screen
create or replace function public.acc_cancel_voucher(p_id uuid, p_reason text) returns void language plpgsql security definer set search_path = public as $$
declare v public.acc_vouchers;
begin
  select * into v from public.acc_vouchers where id = p_id for update;
  if v.id is null then raise exception 'Voucher not found.' using hint = 'denied'; end if;
  if not (public.has_module('accounts') or (v.bill_id is not null and public.has_module('billing'))) then raise exception 'Not allowed.' using hint = 'denied'; end if;
  if nullif(trim(p_reason), '') is null then raise exception 'Give a reason for cancelling.' using hint = 'accReason'; end if;
  if v.status <> 'posted' then raise exception 'Only a posted voucher can be cancelled.' using hint = 'accPosted'; end if;
  if v.fd_id is not null and coalesce(current_setting('acc.fd_undo', true), '') <> '1' then
    raise exception 'This voucher belongs to a fixed deposit. Undo it from Funds → FD instead.' using hint = 'accLinked';
  end if;
  if v.bill_id is not null then perform 1 from public.bills where id = v.bill_id for update; end if;
  perform public.acc_begin_internal();
  update public.acc_vouchers set status = 'cancelled', cancel_note = trim(p_reason), cancelled_by = auth.uid(), cancelled_at = now() where id = p_id;
  update public.acc_bank_lines set status = 'open', match_kind = null, match_id = null, note = coalesce(note || ' · ', '') || 'unmatched: voucher ' || coalesce(v.vno, '') || ' cancelled'
   where match_kind = 'voucher' and match_id = p_id;
  if v.bill_id is not null then
    update public.bills b set status = 'approved', paid_on = null, pay_mode = null, pay_ref = null
     where b.id = v.bill_id and b.status = 'paid' and public.acc_bill_paid_sum(b.id) < (select payable_amount from public.bill_totals where id = b.id);
  end if;
end $$;

-- ---------- 2. bill payment: lock first, exact paise, one-time key, real bank/cash only ----------
drop function if exists public.acc_bill_pay(uuid,date,numeric,uuid,text,text,text);
create or replace function public.acc_bill_pay(p_bill uuid, p_date date, p_amount numeric, p_ledger uuid, p_mode text, p_ref text, p_note text, p_key text default null) returns json
language plpgsql security definer set search_path = public as $$
declare b record; paid numeric; v public.acc_vouchers; dp uuid; full_paid boolean; r json; due numeric;
begin
  if not (public.has_module('billing') or public.has_module('accounts')) then raise exception 'Not allowed.' using hint = 'denied'; end if;
  r := public.acc_op_seen(p_key, 'bill_pay'); if r is not null then return r; end if;
  perform 1 from public.bills where id = p_bill for update;                       -- serialises payments of one bill
  select t.*, h.name head_name, vn.name vendor_name into b from public.bill_totals t left join public.bill_heads h on h.id = t.head_id left join public.bill_vendors vn on vn.id = t.vendor_id where t.id = p_bill;
  if b.id is null then raise exception 'Bill not found.' using hint = 'denied'; end if;
  if b.status <> 'approved' then raise exception 'Only an approved bill can be paid.' using hint = 'accBillState'; end if;
  if p_date is null then raise exception 'Enter the payment date.' using hint = 'accPayDate'; end if;
  if p_date < coalesce(b.bill_date, b.bill_month) or p_date > current_date + 1 then
    raise exception 'Payment date must be between the bill date and today.' using hint = 'accPayDate';
  end if;
  if not exists (select 1 from public.acc_ledgers l where l.id = p_ledger and l.active
                   and (l.code = '1000' or exists (select 1 from public.acc_banks k where k.ledger_id = l.id and k.active)
                        or (l.code = '1100' and not exists (select 1 from public.acc_banks k where k.active and k.ledger_id is not null)))) then
    raise exception 'Choose cash or an active bank account.' using hint = 'accPayFrom';
  end if;
  if p_amount is null or p_amount <> round(p_amount, 2) then raise exception 'Amount must be in rupees and paise.' using hint = 'accOverpay'; end if;
  paid := public.acc_bill_paid_sum(p_bill); due := b.payable_amount - paid;
  if p_amount <= 0 or p_amount > due then
    raise exception 'Amount must be between ₹0.01 and ₹% (still to pay).', due using hint = 'accOverpay';
  end if;
  select d.id into dp from public.acc_depts d where b.head_id = any(d.bill_head_ids) and d.active order by d.sort limit 1;
  v := public.acc_new_voucher('payment', p_date,
         coalesce(nullif(trim(p_note), ''), 'Bill ' || coalesce(b.bill_no, '') || ' · ' || coalesce(b.head_name, '') || ' · ' || to_char(b.bill_month, 'Mon YYYY')),
         b.vendor_name, p_ref, p_mode, p_bill,
         jsonb_build_array(jsonb_build_object('ledger_id', public.acc_lg('2200'), 'dr', p_amount, 'dept_id', dp), jsonb_build_object('ledger_id', p_ledger, 'cr', p_amount)),
         null, null, p_key);
  full_paid := paid + p_amount = b.payable_amount;
  if full_paid then
    update public.bills set status = 'paid', paid_on = p_date, pay_mode = p_mode, pay_ref = nullif(trim(p_ref), '') where id = p_bill;
  end if;
  return public.acc_op_done(p_key, 'bill_pay', json_build_object('id', v.id, 'vno', v.vno, 'paid', full_paid, 'balance', due - p_amount));
end $$;

-- ---------- 3. fixed deposits: one transaction per operation, linked vouchers, no double interest ----------
alter table public.acc_fds add column if not exists booked_interest numeric(14,2) not null default 0,   -- interest already added to the FD in the books
  add column if not exists tracking_only boolean not null default false,                               -- FD already in the opening balance: no placement voucher
  add column if not exists open_voucher_id uuid references public.acc_vouchers(id),
  add column if not exists close_voucher_id uuid references public.acc_vouchers(id),
  add column if not exists successor_id uuid references public.acc_fds(id);
-- FDs entered before this migration carry no placement voucher: they are part of the opening balances
update public.acc_fds set tracking_only = true where open_voucher_id is null and not tracking_only;
insert into public.acc_ledgers (code, name, grp, sub, sort)
select '1450', 'TDS receivable', 'asset', 'Advances', 55 where not exists (select 1 from public.acc_ledgers where code = '1450');
insert into public.acc_ledgers (code, name, grp, sub, sort)
select '5175', 'Loss on premature FD closure', 'expense', 'Department', 175 where not exists (select 1 from public.acc_ledgers where code = '5175');

create or replace function public.acc_fd_int_ledger() returns uuid language sql stable set search_path = public as $$
  select coalesce((select ledger_id from public.acc_depts where kind = 'income' and active and name ilike '%interest%' and ledger_id is not null order by sort limit 1),
                  (select id from public.acc_ledgers where grp = 'income' and active and name ilike '%interest%' order by code limit 1))
$$;
create or replace function public.acc_fd_bank_ok(p_ledger uuid) returns boolean language sql stable set search_path = public as $$
  select exists (select 1 from public.acc_ledgers l where l.id = p_ledger and l.active
                  and (l.code = '1000' or exists (select 1 from public.acc_banks k where k.ledger_id = l.id and k.active)))
$$;

-- place: p = {bank, fd_no, principal, rate, start_date, maturity_date, interest, maturity_amount, fund_ledger_id, auto_renew, payout_ledger_id, account_label, from_ledger, tracking_only, key}
create or replace function public.acc_fd_place(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare f public.acc_fds; v public.acc_vouchers; r json; pr numeric := (p->>'principal')::numeric; ma numeric := nullif(p->>'maturity_amount', '')::numeric;
begin
  if not public.has_module('accounts') then raise exception 'Only the accounts committee can do this.' using hint = 'denied'; end if;
  r := public.acc_op_seen(p->>'key', 'fd_place'); if r is not null then return r; end if;
  perform public.acc_begin_internal();   -- FD functions may write FD money columns
  if nullif(trim(p->>'bank'), '') is null or pr is null or pr <= 0 or pr <> round(pr, 2) then raise exception 'Enter the bank and the principal (₹, paise allowed).' using hint = 'accFd'; end if;
  if ma is not null and (ma <> round(ma, 2) or ma <= 0) then raise exception 'Maturity amount must be in rupees and paise.' using hint = 'accFd'; end if;
  if coalesce(p->>'interest', 'cumulative') not in ('cumulative','quarterly_payout','monthly_payout') then raise exception 'Choose how interest is paid.' using hint = 'accFd'; end if;
  if coalesce(p->>'interest', 'cumulative') <> 'cumulative' and nullif(p->>'payout_ledger_id', '') is not null and not public.acc_fd_bank_ok((p->>'payout_ledger_id')::uuid) then
    raise exception 'Interest payout must go to an active bank account.' using hint = 'accFd';
  end if;
  insert into public.acc_fds (bank, fd_no_last4, principal, rate, start_date, maturity_date, interest, fund_ledger_id, maturity_amount, auto_renew, payout_ledger_id, account_label, tracking_only, note)
  values (trim(p->>'bank'), nullif(right(regexp_replace(coalesce(p->>'fd_no', ''), '\D', '', 'g'), 4), ''), pr, coalesce((p->>'rate')::numeric, 0), (p->>'start_date')::date, (p->>'maturity_date')::date,
          coalesce(p->>'interest', 'cumulative'), nullif(p->>'fund_ledger_id', '')::uuid, ma, coalesce((p->>'auto_renew')::boolean, false),
          nullif(p->>'payout_ledger_id', '')::uuid, nullif(trim(p->>'account_label'), ''), coalesce((p->>'tracking_only')::boolean, false), nullif(trim(p->>'note'), ''))
  returning * into f;
  if not f.tracking_only then
    if not public.acc_fd_bank_ok(nullif(p->>'from_ledger', '')::uuid) then raise exception 'Choose the bank the money left from, or mark it as already in the opening balance.' using hint = 'accPayFrom'; end if;
    v := public.acc_new_voucher('contra', f.start_date, 'FD placed with ' || f.bank || coalesce(' ··' || f.fd_no_last4, ''), f.bank, p->>'fd_no', 'Transfer', null,
           jsonb_build_array(jsonb_build_object('ledger_id', public.acc_lg('1300'), 'dr', f.principal), jsonb_build_object('ledger_id', (p->>'from_ledger')::uuid, 'cr', f.principal)),
           f.id, 'place', p->>'key');
    update public.acc_fds set open_voucher_id = v.id where id = f.id;
  end if;
  return public.acc_op_done(p->>'key', 'fd_place', json_build_object('fd_id', f.id, 'voucher_id', v.id, 'vno', v.vno));
end $$;

-- close (matured or premature): p = {fd_id, date, received, tds, into_ledger, key}
--   Dr bank received, Dr TDS receivable tds; Cr FD at book value (principal + interest already booked);
--   the rest is interest income, or a loss on premature closure when less than book value.
create or replace function public.acc_fd_close(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare f public.acc_fds; v public.acc_vouchers; r json; a numeric := (p->>'received')::numeric; t numeric := coalesce(nullif(p->>'tds', '')::numeric, 0); bv numeric; gain numeric; ln jsonb; d date := (p->>'date')::date;
begin
  if not public.has_module('accounts') then raise exception 'Only the accounts committee can do this.' using hint = 'denied'; end if;
  r := public.acc_op_seen(p->>'key', 'fd_close'); if r is not null then return r; end if;
  perform public.acc_begin_internal();   -- FD functions may write FD money columns
  select * into f from public.acc_fds where id = (p->>'fd_id')::uuid for update;
  if f.id is null then raise exception 'FD not found.' using hint = 'denied'; end if;
  if f.status <> 'active' then raise exception 'This FD is already closed.' using hint = 'accFdState'; end if;
  if d is null or d < f.start_date then raise exception 'Closing date must be on or after the start date.' using hint = 'accFd'; end if;
  if a is null or a <= 0 or a <> round(a, 2) or t < 0 or t <> round(t, 2) then raise exception 'Enter the amount received in rupees and paise.' using hint = 'accFd'; end if;
  if not public.acc_fd_bank_ok((p->>'into_ledger')::uuid) then raise exception 'Choose the bank the money came into.' using hint = 'accPayFrom'; end if;
  bv := f.principal + f.booked_interest; gain := a + t - bv;
  ln := jsonb_build_array(jsonb_build_object('ledger_id', (p->>'into_ledger')::uuid, 'dr', a), jsonb_build_object('ledger_id', public.acc_lg('1300'), 'cr', bv));
  if t > 0 then ln := ln || jsonb_build_object('ledger_id', public.acc_lg('1450'), 'dr', t); end if;
  if gain > 0 then ln := ln || jsonb_build_object('ledger_id', public.acc_fd_int_ledger(), 'cr', gain);
  elsif gain < 0 then ln := ln || jsonb_build_object('ledger_id', public.acc_lg('5175'), 'dr', -gain); end if;
  v := public.acc_new_voucher('receipt', d, case when d >= f.maturity_date then 'FD matured' else 'FD closed before maturity' end || coalesce(' ··' || f.fd_no_last4, ''),
         f.bank, null, 'Transfer', null, ln, f.id, 'close', p->>'key');
  update public.acc_fds set status = case when d >= maturity_date then 'matured' else 'closed' end, received = a, closed_on = d, close_voucher_id = v.id where id = f.id;
  return public.acc_op_done(p->>'key', 'fd_close', json_build_object('fd_id', f.id, 'voucher_id', v.id, 'vno', v.vno, 'interest', greatest(gain, 0), 'loss', greatest(-gain, 0)));
end $$;

-- renew (auto-renewal, no cash moves): p = {fd_id, date, amount, rate, maturity_date, maturity_amount, key}
--   amount below book value is refused (close it and place a new FD instead), so the FD ledger never diverges.
create or replace function public.acc_fd_renew(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare f public.acc_fds; n public.acc_fds; v public.acc_vouchers; r json; a numeric := (p->>'amount')::numeric; bv numeric; i numeric; d date := (p->>'date')::date;
begin
  if not public.has_module('accounts') then raise exception 'Only the accounts committee can do this.' using hint = 'denied'; end if;
  r := public.acc_op_seen(p->>'key', 'fd_renew'); if r is not null then return r; end if;
  perform public.acc_begin_internal();   -- FD functions may write FD money columns
  select * into f from public.acc_fds where id = (p->>'fd_id')::uuid for update;
  if f.id is null then raise exception 'FD not found.' using hint = 'denied'; end if;
  if f.status <> 'active' then raise exception 'This FD is already closed or renewed.' using hint = 'accFdState'; end if;
  if d is null or d < f.start_date or nullif(p->>'maturity_date', '') is null or (p->>'maturity_date')::date <= d then raise exception 'Check the renewal and new maturity dates.' using hint = 'accFd'; end if;
  if a is null or a <> round(a, 2) then raise exception 'Enter the renewed amount in rupees and paise.' using hint = 'accFd'; end if;
  bv := f.principal + f.booked_interest; i := a - bv;
  if i < 0 then raise exception 'Renewed amount ₹% is below the FD book value ₹%. Close the FD (premature/loss) and place a new one instead.', a, bv using hint = 'accFdBelow'; end if;
  if i > 0 then
    v := public.acc_new_voucher('journal', d, 'FD' || coalesce(' ··' || f.fd_no_last4, '') || ' renewed – interest added to the FD', f.bank, null, null, null,
           jsonb_build_array(jsonb_build_object('ledger_id', public.acc_lg('1300'), 'dr', i), jsonb_build_object('ledger_id', public.acc_fd_int_ledger(), 'cr', i)),
           f.id, 'renew', p->>'key');
  end if;
  insert into public.acc_fds (bank, fd_no_last4, principal, rate, start_date, maturity_date, maturity_amount, interest, auto_renew, payout_ledger_id, fund_ledger_id, account_label, renewed_from, tracking_only, note)
  values (f.bank, f.fd_no_last4, a, coalesce(nullif(p->>'rate', '')::numeric, f.rate), d, (p->>'maturity_date')::date, nullif(p->>'maturity_amount', '')::numeric,
          f.interest, f.auto_renew, f.payout_ledger_id, f.fund_ledger_id, f.account_label, f.id, true, 'Renewed from earlier FD')
  returning * into n;
  update public.acc_fds set status = 'closed', received = a, closed_on = d, note = coalesce(note || ' · ', '') || 'Auto-renewed', close_voucher_id = v.id, successor_id = n.id where id = f.id;
  return public.acc_op_done(p->>'key', 'fd_renew', json_build_object('fd_id', f.id, 'new_fd_id', n.id, 'voucher_id', v.id, 'vno', v.vno, 'interest', i));
end $$;

-- interest paid out to a savings account (ADC style): actual receipt, kept apart from the estimate
create or replace function public.acc_fd_payout(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare f public.acc_fds; v public.acc_vouchers; r json; a numeric := (p->>'amount')::numeric; t numeric := coalesce(nullif(p->>'tds', '')::numeric, 0); led uuid; ln jsonb;
begin
  if not public.has_module('accounts') then raise exception 'Only the accounts committee can do this.' using hint = 'denied'; end if;
  r := public.acc_op_seen(p->>'key', 'fd_payout'); if r is not null then return r; end if;
  perform public.acc_begin_internal();   -- FD functions may write FD money columns
  select * into f from public.acc_fds where id = (p->>'fd_id')::uuid for update;
  if f.id is null or f.status <> 'active' then raise exception 'Only an active FD can pay interest.' using hint = 'accFdState'; end if;
  led := coalesce(nullif(p->>'into_ledger', '')::uuid, f.payout_ledger_id);
  if not public.acc_fd_bank_ok(led) then raise exception 'Choose the bank account the interest came into.' using hint = 'accPayFrom'; end if;
  if a is null or a <= 0 or a <> round(a, 2) or t < 0 or t <> round(t, 2) then raise exception 'Enter the interest received in rupees and paise.' using hint = 'accFd'; end if;
  ln := jsonb_build_array(jsonb_build_object('ledger_id', led, 'dr', a), jsonb_build_object('ledger_id', public.acc_fd_int_ledger(), 'cr', a + t));
  if t > 0 then ln := ln || jsonb_build_object('ledger_id', public.acc_lg('1450'), 'dr', t); end if;
  v := public.acc_new_voucher('receipt', (p->>'date')::date, 'FD' || coalesce(' ··' || f.fd_no_last4, '') || ' interest paid out', f.bank, null, 'Transfer', null, ln, f.id, 'payout', p->>'key');
  return public.acc_op_done(p->>'key', 'fd_payout', json_build_object('voucher_id', v.id, 'vno', v.vno));
end $$;

-- FD settings that are not money: auto-renew, payout account, interest type, fund, maturity amount, label
create or replace function public.acc_fd_settings(p jsonb) returns void language plpgsql security definer set search_path = public as $$
declare f public.acc_fds; ma numeric := nullif(p->>'maturity_amount', '')::numeric;
begin
  if not public.has_module('accounts') then raise exception 'Only the accounts committee can do this.' using hint = 'denied'; end if;
  perform public.acc_begin_internal();
  select * into f from public.acc_fds where id = (p->>'fd_id')::uuid for update;
  if f.id is null then raise exception 'FD not found.' using hint = 'denied'; end if;
  if coalesce(p->>'interest', f.interest) not in ('cumulative','quarterly_payout','monthly_payout') then raise exception 'Choose how interest is paid.' using hint = 'accFd'; end if;
  if nullif(p->>'payout_ledger_id', '') is not null and not public.acc_fd_bank_ok((p->>'payout_ledger_id')::uuid) then raise exception 'Payout must go to an active bank account.' using hint = 'accFd'; end if;
  if ma is not null and (ma <> round(ma, 2) or ma <= 0) then raise exception 'Maturity amount must be in rupees and paise.' using hint = 'accFd'; end if;
  update public.acc_fds set auto_renew = coalesce((p->>'auto_renew')::boolean, auto_renew), interest = coalesce(p->>'interest', interest),
         payout_ledger_id = case when p ? 'payout_ledger_id' then nullif(p->>'payout_ledger_id', '')::uuid else payout_ledger_id end,
         fund_ledger_id = case when p ? 'fund_ledger_id' then nullif(p->>'fund_ledger_id', '')::uuid else fund_ledger_id end,
         maturity_amount = case when p ? 'maturity_amount' then ma else maturity_amount end,
         account_label = case when p ? 'account_label' then nullif(trim(p->>'account_label'), '') else account_label end
   where id = f.id;
end $$;

-- undo the last close or renewal of an FD (only while the successor has no activity of its own)
create or replace function public.acc_fd_undo(p_fd uuid, p_reason text) returns void language plpgsql security definer set search_path = public as $$
declare f public.acc_fds; s public.acc_fds;
begin
  if not public.has_module('accounts') then raise exception 'Only the accounts committee can do this.' using hint = 'denied'; end if;
  if nullif(trim(p_reason), '') is null then raise exception 'Give a reason.' using hint = 'accReason'; end if;
  select * into f from public.acc_fds where id = p_fd for update;
  if f.id is null or f.status = 'active' then raise exception 'Only a closed or renewed FD can be undone.' using hint = 'accFdState'; end if;
  if f.successor_id is not null then
    select * into s from public.acc_fds where id = f.successor_id for update;
    if s.status <> 'active' or exists (select 1 from public.acc_vouchers v where v.fd_id = s.id and v.status = 'posted') then
      raise exception 'The renewed FD already has its own entries. Undo those first.' using hint = 'accFdState';
    end if;
  end if;
  perform public.acc_begin_internal();
  perform set_config('acc.fd_undo', '1', true);
  if f.close_voucher_id is not null then perform public.acc_cancel_voucher(f.close_voucher_id, 'FD undo: ' || trim(p_reason)); end if;
  perform public.acc_begin_internal();
  update public.acc_fds set status = 'active', received = null, closed_on = null, close_voucher_id = null, successor_id = null where id = f.id;
  if s.id is not null then delete from public.acc_fds where id = s.id; end if;
  perform set_config('acc.fd_undo', '', true);
end $$;

-- direct table writes to acc_fds may only change notes; money columns go through the functions above
create or replace function public.acc_fd_protect() returns trigger language plpgsql as $$
begin
  if public.acc_internal() then return coalesce(new, old); end if;
  if tg_op = 'DELETE' then raise exception 'An FD cannot be deleted. Close or undo it instead.' using hint = 'accFdState'; end if;
  if tg_op = 'INSERT' then
    if new.status <> 'active' or not new.tracking_only or new.renewed_from is not null or new.booked_interest <> 0 then
      raise exception 'Use the FD screen to add an FD.' using hint = 'accFdState'; end if;
    return new;
  end if;
  if tg_op = 'UPDATE' and (new.principal, new.status, new.received, new.closed_on, new.start_date, new.booked_interest, new.open_voucher_id, new.close_voucher_id, new.successor_id, new.renewed_from)
      is distinct from (old.principal, old.status, old.received, old.closed_on, old.start_date, old.booked_interest, old.open_voucher_id, old.close_voucher_id, old.successor_id, old.renewed_from) then
    raise exception 'Use the FD screen (place / close / renew / undo) to change an FD.' using hint = 'accFdState';
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists acc_fd_protect on public.acc_fds;
create trigger acc_fd_protect before insert or update or delete on public.acc_fds for each row execute function public.acc_fd_protect();

-- ---------- 4. access control ----------
-- internal helpers: no direct calls
revoke execute on function public.acc_actuals_fy(text) from authenticated;
-- bank suggestions only for those who may see the books
create or replace function public.acc_bank_suggest(p_bank uuid) returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_view('accounts') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return (select coalesce(json_agg(x), '[]') from (
    select l.id line_id, 'voucher' kind, v.id match_id, v.vno || coalesce(' · ' || v.party, coalesce(' · ' || v.narration, '')) label, coalesce(nullif(a.dr, 0), a.cr) amount, v.vdate d
      from public.acc_bank_lines l join public.acc_banks bk on bk.id = l.bank_id
      join public.acc_vouchers v on v.status = 'posted' and v.vdate between l.txn_date - 7 and l.txn_date + 7
      cross join lateral (select coalesce(sum(vl.dr), 0) dr, coalesce(sum(vl.cr), 0) cr from public.acc_voucher_lines vl where vl.voucher_id = v.id and vl.ledger_id = bk.ledger_id) a
     where l.bank_id = p_bank and l.status = 'open' and ((l.credit > 0 and a.dr = l.credit) or (l.debit > 0 and a.cr = l.debit))
       and not exists (select 1 from public.acc_bank_lines z where z.match_kind = 'voucher' and z.match_id = v.id)
    union all
    select l.id, 'actual', a.id, coalesce(d.icon, '') || ' ' || coalesce(d.name, '') || coalesce(' · ' || a.title, ''), a.amount, a.month
      from public.acc_bank_lines l join public.acc_banks bk on bk.id = l.bank_id
      join public.acc_actuals a on a.amount = (l.credit + l.debit) and date_trunc('month', l.txn_date)::date = a.month
       and ((a.kind = 'income' and l.credit > 0) or (a.kind = 'expense' and l.debit > 0)) and coalesce(a.pay_ledger_id, public.acc_default_bank()) = coalesce(bk.ledger_id, public.acc_default_bank())
      join public.acc_depts d on d.id = a.dept_id
     where l.bank_id = p_bank and l.status = 'open'
       and not exists (select 1 from public.acc_bank_lines z where z.match_kind = 'actual' and z.match_id = a.id)) x);
end $$;

-- matching: the target must exist, be posted, be on this bank, same direction; amount equal unless a note explains a group match
create or replace function public.acc_bank_set(p_line uuid, p_status text, p_kind text, p_match uuid, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare l public.acc_bank_lines; bl uuid; amt numeric; side numeric; used numeric;
begin
  if not public.has_module('accounts') then raise exception 'Only the committee can do this.' using hint = 'denied'; end if;
  if p_status not in ('open','matched','ignored','to_book') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  select * into l from public.acc_bank_lines where id = p_line for update;
  if l.id is null then raise exception 'Bank line not found.' using hint = 'denied'; end if;
  if p_status = 'ignored' and nullif(trim(p_note), '') is null then raise exception 'Say why this line is ignored.' using hint = 'accReason'; end if;
  if p_status = 'matched' then
    select coalesce(ledger_id, public.acc_default_bank()) into bl from public.acc_banks where id = l.bank_id;
    amt := l.credit + l.debit;
    if p_kind = 'voucher' then
      select case when l.credit > 0 then coalesce(sum(vl.dr), 0) else coalesce(sum(vl.cr), 0) end into side
        from public.acc_vouchers v join public.acc_voucher_lines vl on vl.voucher_id = v.id and vl.ledger_id = bl where v.id = p_match and v.status = 'posted';
      if coalesce(side, 0) = 0 then raise exception 'That voucher is not posted on this bank in this direction.' using hint = 'accMatch'; end if;
      select coalesce(sum(z.credit + z.debit), 0) into used from public.acc_bank_lines z where z.match_kind = 'voucher' and z.match_id = p_match and z.id <> l.id;
      if used + amt > side then raise exception 'That voucher is already fully matched.' using hint = 'accMatch'; end if;
      if amt <> side and nullif(trim(p_note), '') is null then raise exception 'Amounts differ – add a note to match as part of a group.' using hint = 'accMatch'; end if;
    elsif p_kind = 'actual' then
      if not exists (select 1 from public.acc_actuals a where a.id = p_match and ((a.kind = 'income') = (l.credit > 0)) and coalesce(a.pay_ledger_id, public.acc_default_bank()) = bl) then
        raise exception 'That entry is not for this bank in this direction.' using hint = 'accMatch'; end if;
      if exists (select 1 from public.acc_bank_lines z where z.match_kind = 'actual' and z.match_id = p_match and z.id <> l.id) then raise exception 'That entry is already matched.' using hint = 'accMatch'; end if;
    elsif p_kind = 'bill' then
      if not exists (select 1 from public.bill_totals b where b.id = p_match and b.status = 'paid' and l.debit > 0) then raise exception 'That bill is not paid.' using hint = 'accMatch'; end if;
    else raise exception 'Choose what to match with.' using hint = 'accMatch';
    end if;
  end if;
  update public.acc_bank_lines set status = p_status, match_kind = case when p_status = 'matched' then p_kind end, match_id = case when p_status = 'matched' then p_match end,
         matched_by = auth.uid(), matched_at = now(), note = coalesce(nullif(trim(p_note), ''), note) where id = p_line;
end $$;

-- book a bank line as a money entry and match it, in one transaction (exact id, one-time key)
create or replace function public.acc_bank_book(p_line uuid, p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare l public.acc_bank_lines; bl uuid; a public.acc_actuals; r json;
begin
  if not public.has_module('accounts') then raise exception 'Only the accounts committee can do this.' using hint = 'denied'; end if;
  r := public.acc_op_seen(p->>'key', 'bank_book'); if r is not null then return r; end if;
  select * into l from public.acc_bank_lines where id = p_line for update;
  if l.id is null or l.status <> 'open' then raise exception 'This bank line is already matched.' using hint = 'accMatch'; end if;
  select coalesce(ledger_id, public.acc_default_bank()) into bl from public.acc_banks where id = l.bank_id;
  insert into public.acc_actuals (dept_id, kind, month, amount, title, nature, note, pay_ledger_id)
  values ((p->>'dept_id')::uuid, case when l.credit > 0 then 'income' else 'expense' end, date_trunc('month', l.txn_date)::date, l.credit + l.debit,
          nullif(trim(p->>'title'), ''), nullif(p->>'nature', ''), nullif(trim(p->>'note'), ''), bl)
  returning * into a;
  update public.acc_bank_lines set status = 'matched', match_kind = 'actual', match_id = a.id, matched_by = auth.uid(), matched_at = now() where id = l.id;
  return public.acc_op_done(p->>'key', 'bank_book', json_build_object('actual_id', a.id));
end $$;

-- verified resident units: set by the committee, not by the resident's own profile
create table if not exists public.acc_unit_users (
  user_id uuid not null references auth.users(id) on delete cascade,
  block text not null, flat text not null, verified_by uuid default auth.uid(), verified_at timestamptz not null default now(),
  primary key (user_id, block, flat)
);
alter table public.acc_unit_users enable row level security;
create policy mod_all on public.acc_unit_users for all to authenticated using ((select public.has_module('accounts'))) with check ((select public.has_module('accounts')));
create policy own_read on public.acc_unit_users for select to authenticated using (user_id = (select auth.uid()));
create or replace function public.acc_unit_key(p_block text, p_flat text) returns text language sql immutable as $$
  -- 'E','903' / 'e','E-903' / '','E/903' / 'Shop','12' → 'E-903' / 'SHOP-12'
  select case when m is null then null else upper(m[1]) || '-' || ltrim(m[2], '0') end
    from (select regexp_match(upper(coalesce(nullif(trim(p_block), ''), '') || ' ' || coalesce(trim(p_flat), '')),
                              '^\s*([A-Z]+)?\s*[-/ ]*\s*([A-Z]+)?\s*[-/ ]*\s*0*(\d+)\s*$') r) x,
         lateral (select array[coalesce(x.r[2], x.r[1]), x.r[3]] m where x.r is not null and coalesce(x.r[2], x.r[1]) is not null) y
$$;
create or replace function public.acc_my_units() returns setof text language sql stable security definer set search_path = public as $$
  select public.acc_unit_key(block, flat) from public.acc_unit_users where user_id = auth.uid()
$$;
revoke all on function public.acc_my_units() from public, anon, authenticated;

create or replace function public.acc_can_see() returns boolean language sql stable security definer set search_path = public as $$
  select public.can_view('accounts') or exists (select 1 from public.acc_my_units() k, public.acc_config c where c.id = 1 and k = any(c.pilot_flats))
$$;

create or replace function public.acc_my_dues() returns json language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('m', u.month, 'b', r.billed, 'r', r.received, 'o', r.outstanding, 'days', r.overdue_days) order by u.month), '[]')
    from public.acc_maint_rows r join public.acc_maint_uploads u on u.id = r.upload_id and not u.replaced
   where public.acc_can_see() and public.acc_unit_key(r.block, r.flat) in (select public.acc_my_units())
$$;

-- full year (committee); explicit budget choice so an editable draft can be opened while the approved one stays published
drop function if exists public.acc_year(text);
create or replace function public.acc_year(p_fy text, p_budget uuid default null) returns json
language plpgsql stable security definer set search_path = public as $$
declare b public.acc_budgets;
begin
  if not public.can_view('accounts') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  if p_budget is not null then select * into b from public.acc_budgets where id = p_budget and fy = p_fy;
  else select * into b from public.acc_budgets where fy = p_fy and status <> 'old'
        order by case status when 'agm' then 0 when 'committee' then 1 else 2 end, version desc limit 1; end if;
  return json_build_object('fy', p_fy, 'start', public.acc_fy_start(p_fy), 'server_now', now(),
    'cfg', (select row_to_json(c) from public.acc_config c where id = 1),
    'depts', (select coalesce(json_agg(row_to_json(d) order by d.kind, d.sort), '[]') from public.acc_depts d where d.active),
    'budget', case when b.id is null then null else row_to_json(b) end,
    'versions', (select coalesce(json_agg(json_build_object('id', x.id, 'version', x.version, 'status', x.status, 'name', x.name) order by x.version desc), '[]') from public.acc_budgets x where x.fy = p_fy),
    'lines', (select coalesce(json_agg(row_to_json(l) order by l.kind, l.sort, l.title), '[]') from public.acc_lines l where l.budget_id = b.id),
    'actuals', (select coalesce(json_agg(json_build_object('dept_id', a.dept_id, 'kind', a.kind, 'month', a.month, 'amount', a.amount, 'source', a.source)), '[]') from public.acc_actuals_fy(p_fy) a),
    'last_actuals', (select coalesce(json_agg(json_build_object('dept_id', a.dept_id, 'kind', a.kind, 'amount', a.amount)), '[]')
                     from (select x.dept_id, x.kind, sum(x.amount) amount from public.acc_actuals_fy((split_part(p_fy, '-', 1)::int - 1)::text || '-' || lpad(((split_part(p_fy, '-', 1)::int) % 100)::text, 2, '0')) x group by 1, 2) a));
end $$;

-- residents (pilot flats): AGM-approved budget only, department totals by month, no notes, titles, settings or other flats
create or replace function public.acc_year_resident(p_fy text) returns json
language plpgsql stable security definer set search_path = public as $$
declare b public.acc_budgets;
begin
  if not public.acc_can_see() then raise exception 'Not allowed.' using hint = 'denied'; end if;
  select * into b from public.acc_budgets where fy = p_fy and status = 'agm' order by version desc limit 1;
  return json_build_object('fy', p_fy, 'start', public.acc_fy_start(p_fy), 'server_now', now(),
    'cfg', (select json_build_object('fy_start_month', c.fy_start_month, 'collection_pct', c.collection_pct, 'round_to', c.round_to, 'units', c.units,
                                     'advance', case when c.advance is null then null else json_build_object('pct', c.advance->'pct', 'count', c.advance->'count', 'gross', c.advance->'gross', 'month', c.advance->'month') end)
              from public.acc_config c where id = 1),
    'depts', (select coalesce(json_agg(json_build_object('id', d.id, 'kind', d.kind, 'name', d.name, 'icon', d.icon, 'color', d.color, 'maint', d.maint, 'sort', d.sort) order by d.kind, d.sort), '[]') from public.acc_depts d where d.active),
    'budget', case when b.id is null then null else json_build_object('id', b.id, 'fy', b.fy, 'status', b.status, 'version', b.version, 'agm_on', b.agm_on) end,
    'lines', (select coalesce(json_agg(json_build_object('dept_id', x.dept_id, 'kind', x.kind, 'amount', x.amount, 'months', array[x.m], 'category', 'regular', 'nature', 'recurring')), '[]')
                from (select l.dept_id, l.kind, m, sum(l.amount / cardinality(l.months)) amount from public.acc_lines l, unnest(l.months) m where l.budget_id = b.id group by 1, 2, 3) x),
    'actuals', (select coalesce(json_agg(json_build_object('dept_id', a.dept_id, 'kind', a.kind, 'month', a.month, 'amount', a.amount, 'source', 'all')), '[]')
                  from (select a.dept_id, a.kind, a.month, sum(a.amount) amount from public.acc_actuals_fy(p_fy) a group by 1, 2, 3) a),
    'last_actuals', '[]'::json);
end $$;

do $$ declare f text; begin
  foreach f in array array['acc_save_voucher(jsonb)','acc_cancel_voucher(uuid,text)','acc_bill_pay(uuid,date,numeric,uuid,text,text,text,text)',
                           'acc_fd_place(jsonb)','acc_fd_close(jsonb)','acc_fd_renew(jsonb)','acc_fd_payout(jsonb)','acc_fd_settings(jsonb)','acc_fd_undo(uuid,text)',
                           'acc_bank_suggest(uuid)','acc_bank_set(uuid,text,text,uuid,text)','acc_bank_book(uuid,jsonb)','acc_my_dues()','acc_can_see()',
                           'acc_year(text,uuid)','acc_year_resident(text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
revoke all on function public.acc_fd_int_ledger() from public, anon, authenticated;
revoke all on function public.acc_fd_bank_ok(uuid) from public, anon, authenticated;
revoke all on function public.acc_voucher_ok(uuid) from public, anon; grant execute on function public.acc_voucher_ok(uuid) to authenticated;   -- called by the commit-time check; it only validates

-- ---------- 5. budgets: approvals server-side only, approved headers and lines locked ----------
create unique index if not exists acc_budgets_fy_version on public.acc_budgets (fy, version);
create unique index if not exists acc_budgets_one_agm on public.acc_budgets (fy) where status = 'agm';
alter table public.acc_budgets add column if not exists committee_by uuid, add column if not exists agm_by uuid;

create or replace function public.acc_budget_protect() returns trigger language plpgsql as $$
begin
  if public.acc_internal() then return coalesce(new, old); end if;
  if tg_op = 'DELETE' then
    if old.status <> 'draft' then raise exception 'Only a draft budget can be deleted.' using hint = 'accLocked'; end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    if new.status <> 'draft' then raise exception 'A new budget starts as a draft.' using hint = 'accStep'; end if;
    return new;
  end if;
  if new.status is distinct from old.status or new.version is distinct from old.version or new.fy is distinct from old.fy
     or new.committee_on is distinct from old.committee_on or new.agm_on is distinct from old.agm_on then
    raise exception 'Use the approval buttons to change a budget''s status.' using hint = 'accStep';
  end if;
  if old.status in ('agm','old') and (to_jsonb(new) - 'updated_at') is distinct from (to_jsonb(old) - 'updated_at') then
    raise exception 'This budget is approved by the AGM and locked. Make a revision to change it.' using hint = 'accLocked';
  end if;
  return new;
end $$;
drop trigger if exists acc_budget_protect on public.acc_budgets;
create trigger acc_budget_protect before insert or update or delete on public.acc_budgets for each row execute function public.acc_budget_protect();

-- lines: both the old and the new budget must be open (a line cannot be moved out of or into an approved budget)
create or replace function public.acc_lock_guard() returns trigger language plpgsql as $$
begin
  if tg_op <> 'INSERT' and exists (select 1 from public.acc_budgets where id = old.budget_id and status in ('agm','old')) then
    raise exception 'This budget is approved by the AGM and locked. Make a revision to change it.' using hint = 'accLocked'; end if;
  if tg_op <> 'DELETE' and exists (select 1 from public.acc_budgets where id = new.budget_id and status in ('agm','old')) then
    raise exception 'This budget is approved by the AGM and locked. Make a revision to change it.' using hint = 'accLocked'; end if;
  return coalesce(new, old);
end $$;

create or replace function public.acc_approve(p_budget uuid, p_step text, p_on date, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare b public.acc_budgets;
begin
  if not public.has_module('accounts') then raise exception 'Only the committee can do this.' using hint = 'denied'; end if;
  select * into b from public.acc_budgets where id = p_budget for update;
  if b.id is null then raise exception 'Budget not found.' using hint = 'denied'; end if;
  perform pg_advisory_xact_lock(hashtext('accbud' || b.fy));
  perform public.acc_begin_internal();
  if p_step = 'committee' and b.status = 'draft' then
    update public.acc_budgets set status = 'committee', committee_on = coalesce(p_on, current_date), committee_note = p_note, committee_by = auth.uid(), updated_at = now() where id = b.id;
  elsif p_step = 'agm' and b.status = 'committee' then
    if b.version > 1 and nullif(trim(b.revision_reason), '') is null then raise exception 'A revision needs its reason before AGM approval.' using hint = 'accReason'; end if;
    update public.acc_budgets set status = 'old', updated_at = now() where fy = b.fy and status = 'agm' and id <> b.id;
    update public.acc_budgets set status = 'agm', agm_on = coalesce(p_on, current_date), agm_note = p_note, agm_by = auth.uid(), updated_at = now() where id = b.id;
  elsif p_step = 'back' and b.status = 'committee' then
    update public.acc_budgets set status = 'draft', updated_at = now() where id = b.id;
  else raise exception 'This step is not possible now.' using hint = 'accStep';
  end if;
end $$;

create or replace function public.acc_copy_budget(p_from uuid, p_fy text, p_reason text, p_inflate boolean) returns uuid
language plpgsql security definer set search_path = public as $$
declare b public.acc_budgets; nid uuid; v int; infl numeric;
begin
  if not public.has_module('accounts') then raise exception 'Only the committee can do this.' using hint = 'denied'; end if;
  if p_fy !~ '^\d{4}-\d{2}$' or (split_part(p_fy, '-', 1)::int + 1) % 100 <> split_part(p_fy, '-', 2)::int then raise exception 'Financial year must look like 2027-28.' using hint = 'accFy'; end if;
  select * into b from public.acc_budgets where id = p_from;
  if b.id is null then raise exception 'Budget not found.' using hint = 'regGone'; end if;
  if p_fy = b.fy and nullif(trim(p_reason), '') is null then raise exception 'Give the reason for the revision.' using hint = 'accReason'; end if;
  perform pg_advisory_xact_lock(hashtext('accbud' || p_fy));
  select coalesce(max(version), 0) + 1 into v from public.acc_budgets where fy = p_fy;
  select default_inflation into infl from public.acc_config where id = 1;
  insert into public.acc_budgets (fy, name, version, status, parent_id, revision_reason, notes, maint_increase_pct)
  values (p_fy, case when p_fy = b.fy then b.name || ' (revision ' || v || ')' else 'Budget ' || p_fy end, v, 'draft', b.id, nullif(trim(p_reason), ''), b.notes,
          case when p_fy = b.fy then b.maint_increase_pct end)
  returning id into nid;
  insert into public.acc_lines (budget_id, dept_id, kind, title, nature, category, base_amount, inflation_pct, amount, months, priority, notes, sort)
  select nid, dept_id, kind, title, nature, category,
         case when p_inflate then amount else base_amount end,
         case when p_inflate then coalesce(nullif(inflation_pct, 0), case when nature = 'recurring' then infl else 0 end) else inflation_pct end,
         case when p_inflate then round(amount * (1 + coalesce(nullif(inflation_pct, 0), case when nature = 'recurring' then infl else 0 end) / 100)) else amount end,
         months, priority, notes, sort
    from public.acc_lines where budget_id = b.id and (p_fy = b.fy or category <> 'adhoc');
  return nid;
end $$;

-- ---------- 6. closed years: old and new dates, lines, bills, uploads, FDs, matching, openings, mappings ----------
create or replace function public.acc_is_closed(d date) returns boolean language sql stable security definer set search_path = public as $$
  select d is not null and exists (select 1 from public.acc_fy_close where fy = public.acc_fy_of(d))
$$;
create or replace function public.acc_closed_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end; n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end; k text; d date;
begin
  foreach k in array case tg_table_name
      when 'acc_vouchers' then array['vdate'] when 'acc_actuals' then array['month'] when 'acc_maint_uploads' then array['month']
      when 'bills' then array['bill_month','bill_date','paid_on'] when 'acc_fds' then array['start_date','closed_on']
      when 'acc_bank_lines' then array['txn_date'] else array[]::text[] end loop
    d := (o ->> k)::date; if public.acc_is_closed(d) then raise exception 'FY % is closed. Its entries cannot be changed.', public.acc_fy_of(d) using hint = 'accClosed'; end if;
    d := (n ->> k)::date; if public.acc_is_closed(d) then raise exception 'FY % is closed. Its entries cannot be changed.', public.acc_fy_of(d) using hint = 'accClosed'; end if;
  end loop;
  if tg_table_name = 'acc_voucher_lines' then
    if public.acc_is_closed((select vdate from public.acc_vouchers where id = (o ->> 'voucher_id')::uuid))
       or public.acc_is_closed((select vdate from public.acc_vouchers where id = (n ->> 'voucher_id')::uuid)) then
      raise exception 'This voucher is in a closed year.' using hint = 'accClosed'; end if;
  elsif tg_table_name = 'acc_maint_rows' then
    if public.acc_is_closed((select month from public.acc_maint_uploads where id = (o ->> 'upload_id')::uuid))
       or public.acc_is_closed((select month from public.acc_maint_uploads where id = (n ->> 'upload_id')::uuid)) then
      raise exception 'This upload is in a closed year.' using hint = 'accClosed'; end if;
  elsif tg_table_name = 'bill_lines' then
    if public.acc_is_closed((select bill_month from public.bills where id = (o ->> 'bill_id')::uuid))
       or public.acc_is_closed((select bill_month from public.bills where id = (n ->> 'bill_id')::uuid)) then
      raise exception 'This bill is in a closed year.' using hint = 'accClosed'; end if;
  elsif tg_table_name = 'acc_ledgers' and tg_op = 'UPDATE' and exists (select 1 from public.acc_fy_close)
        and ((o ->> 'opening') is distinct from (n ->> 'opening') or (o ->> 'grp') is distinct from (n ->> 'grp')) then
    raise exception 'Opening balances and groups are fixed once a year is closed.' using hint = 'accClosed';
  elsif tg_table_name = 'acc_depts' and tg_op = 'UPDATE' and exists (select 1 from public.acc_fy_close)
        and ((o ->> 'ledger_id') is distinct from (n ->> 'ledger_id') or (o -> 'bill_head_ids') is distinct from (n -> 'bill_head_ids'))
        and exists (select 1 from public.bills b where public.acc_is_closed(b.bill_month)
                     and (b.head_id::text in (select jsonb_array_elements_text(coalesce(o -> 'bill_head_ids', '[]'))) or b.head_id::text in (select jsonb_array_elements_text(coalesce(n -> 'bill_head_ids', '[]'))))) then
    raise exception 'This department has bills in a closed year; its mapping cannot change.' using hint = 'accClosed';
  end if;
  return coalesce(new, old);
end $$;
do $$ declare t text; begin
  foreach t in array array['acc_actuals','acc_maint_uploads','acc_vouchers','acc_voucher_lines','acc_maint_rows','bills','bill_lines','acc_fds','acc_bank_lines','acc_ledgers','acc_depts'] loop
    execute format('drop trigger if exists acc_closed on public.%I', t);
    execute format('create trigger acc_closed before insert or update or delete on public.%I for each row execute function public.acc_closed_guard()', t);
  end loop;
end $$;

-- the closed-year marker itself: only a super admin can reopen, with a reason kept in the audit trail
create or replace function public.acc_fy_close_protect() returns trigger language plpgsql as $$
begin
  if public.acc_internal() then return coalesce(new, old); end if;
  if tg_op in ('DELETE','UPDATE') then raise exception 'A closed year can only be reopened by the super admin with a reason.' using hint = 'accClosed'; end if;
  return new;
end $$;
drop trigger if exists acc_fy_close_protect on public.acc_fy_close;
create trigger acc_fy_close_protect before update or delete on public.acc_fy_close for each row execute function public.acc_fy_close_protect();
create or replace function public.acc_fy_reopen(p_fy text, p_reason text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.admins where user_id = auth.uid() and is_super) then raise exception 'Only the super admin can reopen a year.' using hint = 'denied'; end if;
  if nullif(trim(p_reason), '') is null then raise exception 'Give the reason (e.g. auditor''s adjustment).' using hint = 'accReason'; end if;
  perform public.acc_begin_internal();
  insert into public.acc_audit (tbl, row_id, op, old, new) values ('acc_fy_close', p_fy, 'REOPEN', (select to_jsonb(c) from public.acc_fy_close c where fy = p_fy), jsonb_build_object('reason', trim(p_reason)));
  delete from public.acc_fy_close where fy = p_fy;
end $$;
revoke all on function public.acc_fy_reopen(text,text) from public, anon; grant execute on function public.acc_fy_reopen(text,text) to authenticated;

-- audit rows can never be changed or removed
create or replace function public.acc_audit_protect() returns trigger language plpgsql as $$
begin raise exception 'The audit trail cannot be changed.' using hint = 'denied'; end $$;
drop trigger if exists acc_audit_protect on public.acc_audit;
create trigger acc_audit_protect before update or delete on public.acc_audit for each row execute function public.acc_audit_protect();
drop trigger if exists acc_audit on public.acc_fds;
create trigger acc_audit after insert or update or delete on public.acc_fds for each row execute function public.acc_audit_row();
drop trigger if exists acc_audit on public.acc_unit_users;
create trigger acc_audit after insert or update or delete on public.acc_unit_users for each row execute function public.acc_audit_row();

-- a billing head may count in one department only (otherwise the budget counts a bill twice)
create or replace function public.acc_dept_heads_unique() returns trigger language plpgsql as $$
begin
  if new.active and exists (select 1 from public.acc_depts d where d.id <> new.id and d.active and d.bill_head_ids && new.bill_head_ids) then
    raise exception 'A billing head is already linked to another department.' using hint = 'accHead';
  end if;
  return new;
end $$;
drop trigger if exists acc_dept_heads_unique on public.acc_depts;
create trigger acc_dept_heads_unique before insert or update on public.acc_depts for each row execute function public.acc_dept_heads_unique();

-- a new department gets its own ledger, so no posting loses its leg
create or replace function public.acc_dept_ledger() returns trigger language plpgsql security definer set search_path = public as $$
declare c int;
begin
  if new.ledger_id is null then
    select coalesce(max(code::int), case when new.kind = 'income' then 4000 else 5000 end) + 10 into c from public.acc_ledgers
     where code ~ '^\d+$' and code::int between case when new.kind = 'income' then 4000 else 5000 end and case when new.kind = 'income' then 4899 else 5899 end;
    insert into public.acc_ledgers (code, name, grp, sub, sort) values (c::text, new.name, new.kind, 'Department', new.sort) returning id into new.ledger_id;
  end if;
  return new;
end $$;
drop trigger if exists acc_dept_ledger on public.acc_depts;
create trigger acc_dept_ledger before insert on public.acc_depts for each row execute function public.acc_dept_ledger();

-- ---------- 7. books: opening balance counts from its own year (opening_fy) ----------
create or replace function public.acc_books(p_fy text) returns json language plpgsql stable security definer set search_path = public as $$
declare s date := public.acc_fy_start(p_fy); e date := (public.acc_fy_start(p_fy) + interval '1 year')::date; res json;
begin
  if not public.can_view('accounts') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  with p as (select * from public.acc_postings where ledger_id is not null),
  bf as (select coalesce(sum(cr - dr), 0) surplus from p join public.acc_ledgers l on l.id = p.ledger_id where p.d < s and l.grp in ('income','expense')),
  x as (
    select l.id, l.code, l.name, l.grp, l.sub, l.parent_id, l.active, l.opening,
           case when l.grp in ('income','expense') then 0
                else case when l.opening_fy is null or l.opening_fy <= p_fy then l.opening else 0 end + coalesce(sum(p.dr - p.cr) filter (where p.d < s), 0) end
             - case when l.code = '3000' then (select surplus from bf) else 0 end ob,
           coalesce(sum(p.dr) filter (where p.d >= s and p.d < e), 0) dr, coalesce(sum(p.cr) filter (where p.d >= s and p.d < e), 0) cr,
           count(p.*) filter (where p.d >= s and p.d < e) n
      from public.acc_ledgers l left join p on p.ledger_id = l.id group by l.id)
  select json_build_object('fy', p_fy, 'start', s, 'end', e - 1,
    'ledgers', coalesce(json_agg(json_build_object('id', id, 'code', code, 'name', name, 'grp', grp, 'sub', sub, 'parent_id', parent_id, 'active', active, 'opening', opening,
       'ob', ob, 'dr', dr, 'cr', cr, 'cb', ob + dr - cr, 'n', n) order by code nulls last, name), '[]'),
    'unposted', (select count(*) from public.acc_postings where ledger_id is null and d >= s and d < e),
    'unposted_amount', (select coalesce(sum(dr + cr), 0) from public.acc_postings where ledger_id is null and d >= s and d < e))
    into res from x;
  return res;
end $$;

-- ---------- 8. MyGate upload: validated rows, overdue days, one key per unit, source hash ----------
alter table public.acc_maint_uploads add column if not exists source_hash text, add column if not exists kind text not null default 'snapshot' check (kind in ('snapshot','activity')),
  add column if not exists checks jsonb;
drop function if exists public.acc_maint_upload(date,text,jsonb,jsonb);
create or replace function public.acc_maint_upload(p_month date, p_file text, p_mapping jsonb, p_rows jsonb, p_hash text default null, p_kind text default 'snapshot') returns json
language plpgsql security definer set search_path = public as $$
declare u public.acc_maint_uploads; bad text; dup text; m date := date_trunc('month', p_month)::date;
begin
  if not public.has_module('accounts') then raise exception 'Only the committee can do this.' using hint = 'denied'; end if;
  if p_month is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then raise exception 'No rows to save.' using hint = 'accUpload'; end if;
  perform pg_advisory_xact_lock(hashtext('accup' || m::text));
  if p_hash is not null and exists (select 1 from public.acc_maint_uploads where month = m and not replaced and source_hash = p_hash) then
    raise exception 'This exact file is already saved for this month.' using hint = 'accUploadSame';
  end if;
  select string_agg(coalesce(r->>'block', '') || '-' || coalesce(r->>'flat', ''), ', ') into bad from jsonb_array_elements(p_rows) r
   where public.acc_unit_key(r->>'block', r->>'flat') is null
      or jsonb_typeof(coalesce(r->'billed', '0')) <> 'number' or jsonb_typeof(coalesce(r->'received', '0')) <> 'number' or jsonb_typeof(coalesce(r->'outstanding', '0')) <> 'number'
      or (r ? 'overdue_days' and r->'overdue_days' <> 'null'::jsonb and (jsonb_typeof(r->'overdue_days') <> 'number' or (r->>'overdue_days')::numeric < 0));
  if bad is not null then raise exception 'These rows have an unknown unit or a number that could not be read: %', left(bad, 300) using hint = 'accUploadRow'; end if;
  select string_agg(k, ', ') into dup from (select public.acc_unit_key(r->>'block', r->>'flat') k from jsonb_array_elements(p_rows) r group by 1 having count(*) > 1) x;
  if dup is not null then raise exception 'The same unit appears more than once: %', left(dup, 300) using hint = 'accUploadDup'; end if;
  update public.acc_maint_uploads set replaced = true where month = m and not replaced;
  insert into public.acc_maint_uploads (month, file_name, mapping, rows, billed, received, outstanding, source_hash, kind)
  select m, p_file, p_mapping, count(*), sum((r->>'billed')::numeric), sum((r->>'received')::numeric), sum((r->>'outstanding')::numeric), p_hash, coalesce(p_kind, 'snapshot')
    from jsonb_array_elements(p_rows) r returning * into u;
  insert into public.acc_maint_rows (upload_id, block, flat, name, billed, received, outstanding, overdue_days)
  select u.id, split_part(public.acc_unit_key(r->>'block', r->>'flat'), '-', 1), split_part(public.acc_unit_key(r->>'block', r->>'flat'), '-', 2), nullif(r->>'name', ''),
         (r->>'billed')::numeric, (r->>'received')::numeric, (r->>'outstanding')::numeric, nullif(r->>'overdue_days', '')::numeric::int
    from jsonb_array_elements(p_rows) r;
  return row_to_json(u);
end $$;
revoke all on function public.acc_maint_upload(date,text,jsonb,jsonb,text,text) from public, anon;
grant execute on function public.acc_maint_upload(date,text,jsonb,jsonb,text,text) to authenticated;

-- ---------- 9. budget lines: typed cash effect (no title matching) ----------
alter table public.acc_lines add column if not exists cash_effect boolean not null default true;   -- false: e.g. FD interest added to the FD itself
-- one-time backfill for lines already describing interest added on auto-renewal (open budgets only; approved ones stay as approved)
update public.acc_lines l set cash_effect = false
 where l.title ~* 'auto[- ]?renew' and exists (select 1 from public.acc_budgets b where b.id = l.budget_id and b.status in ('draft','committee'));

-- ---------- 10. cash position with an explicit cut-off ----------
alter table public.acc_bank_lines add column if not exists seq bigint generated by default as identity;
drop function if exists public.acc_cash_position(date);
create or replace function public.acc_cash_position(p_fy_end date default null, p_as_of date default null) returns json
language plpgsql stable security definer set search_path = public as $$
declare fe date := coalesce(p_fy_end, make_date(extract(year from current_date)::int + case when extract(month from current_date) >= 4 then 1 else 0 end, 3, 31));
        asof date := coalesce(p_as_of, current_date);
begin
  if not public.can_view('accounts') then raise exception 'Only the accounts committee can see this.' using hint = 'denied'; end if;
  return json_build_object(
    'as_of', asof, 'fy_end', fe,
    'banks', (select coalesce(json_agg(x order by x.name), '[]'::json) from (
      select b.id, b.name, b.account_no_last4 as last4, s.d as stmt_date, e.bal as stmt_bal, e.ends as stmt_ends,
        (select count(*) from public.acc_bank_lines z where z.bank_id = b.id and z.status = 'open') open_lines,
        -- book balance at the statement date, and book movements after it up to the cut-off
        coalesce(lg.opening, 0) + coalesce((select sum(p.dr) - sum(p.cr) from public.acc_postings p where p.ledger_id = b.ledger_id and p.d <= coalesce(s.d, asof)), 0) as book_at_stmt,
        coalesce((select sum(p.dr) - sum(p.cr) from public.acc_postings p where p.ledger_id = b.ledger_id and p.d > s.d and p.d <= asof), 0) as book_after_stmt,
        coalesce(lg.opening, 0) + coalesce((select sum(p.dr) - sum(p.cr) from public.acc_postings p where p.ledger_id = b.ledger_id and p.d <= asof), 0) as book_bal
      from public.acc_banks b
      left join public.acc_ledgers lg on lg.id = b.ledger_id
      left join lateral (select max(txn_date) d from public.acc_bank_lines where bank_id = b.id and txn_date <= asof) s on true
      -- closing balance = the last line of the running-balance chain on that date; ambiguous when the chain has more than one end
      left join lateral (select case when count(*) = 1 then min(l.balance) end bal, count(*) ends
                           from public.acc_bank_lines l
                          where l.bank_id = b.id and l.txn_date = s.d and l.balance is not null
                            and not exists (select 1 from public.acc_bank_lines m where m.bank_id = b.id and m.txn_date = l.txn_date and m.id <> l.id
                                             and round(m.balance - m.credit + m.debit, 2) = round(l.balance, 2))) e on true
      where coalesce(b.active, true)) x),
    'cash', (select coalesce(lg.opening, 0) + coalesce((select sum(p.dr) - sum(p.cr) from public.acc_postings p where p.ledger_id = lg.id and p.d <= asof), 0)
               from public.acc_ledgers lg where lg.code = '1000'),
    -- approved bills still unpaid for months before the forecast month (later months are inside the remaining budget)
    'payables', (select coalesce(sum(b.payable_amount - public.acc_bill_paid_sum(b.id)), 0) from public.bill_totals b
                  where b.status = 'approved' and b.bill_month < date_trunc('month', asof)::date),
    'fd_total', (select coalesce(sum(principal), 0) from public.acc_fds where status = 'active'),
    'fd_free', (select coalesce(json_agg(json_build_object('bank', bank, 'last4', fd_no_last4, 'principal', principal,
                       'maturity_amount', maturity_amount, 'maturity_date', maturity_date) order by maturity_date), '[]'::json)
                from public.acc_fds where status = 'active' and not coalesce(auto_renew, false) and fund_ledger_id is null and maturity_date > asof and maturity_date <= fe));
end $$;
revoke all on function public.acc_cash_position(date,date) from public, anon;
grant execute on function public.acc_cash_position(date,date) to authenticated;

-- ---------- 11. verified pilot unit: E-903 (confirmed by the chairman 21-Dec-2026) ----------
insert into public.acc_unit_users (user_id, block, flat, verified_by)
select '74561f8d-03cf-42ad-8f40-b3f931b1341d', 'E', '903', '74561f8d-03cf-42ad-8f40-b3f931b1341d'
 where exists (select 1 from auth.users where id = '74561f8d-03cf-42ad-8f40-b3f931b1341d') on conflict do nothing;
