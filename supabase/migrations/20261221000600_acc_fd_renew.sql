-- FDs: auto-renew with the matured amount (GSC) or interest paid out to savings (ADC)
alter table public.acc_fds add column if not exists auto_renew boolean not null default false,
  add column if not exists payout_ledger_id uuid references public.acc_ledgers(id) on delete set null;
