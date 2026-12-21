-- Accounts QC follow-up (security advisor): internal helpers not callable from the API; fixed search_path on trigger functions.
revoke all on function public.acc_audit_row() from public, anon, authenticated;
revoke all on function public.acc_closed_guard() from public, anon, authenticated;
revoke all on function public.acc_dept_ledger() from public, anon, authenticated;
revoke all on function public.acc_is_closed(date) from public, anon, authenticated;
do $$ declare f text; begin
  foreach f in array array['acc_voucher_protect()','acc_line_protect()','acc_voucher_header_check()','acc_voucher_balance()','acc_internal()','acc_begin_internal()',
                           'acc_fd_protect()','acc_audit_protect()','acc_fy_close_protect()','acc_dept_heads_unique()','acc_budget_protect()','acc_lock_guard()',
                           'acc_unit_key(text,text)','acc_fy_of(date)','acc_fy_start(text)'] loop
    if to_regprocedure('public.' || f) is not null then execute format('alter function public.%s set search_path = public', f); end if;
  end loop;
end $$;
