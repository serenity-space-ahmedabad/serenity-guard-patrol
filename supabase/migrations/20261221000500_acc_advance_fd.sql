-- advance maintenance scheme (whole year paid in advance at a discount) and the bank's own FD maturity amount
alter table public.acc_config add column if not exists advance jsonb not null default '{"pct":10,"month":1,"count":0}';
alter table public.acc_fds add column if not exists maturity_amount numeric(14,2), add column if not exists account_label text;
