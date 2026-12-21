# Accounts QC tests (synthetic data only)

Local Postgres 16 on port 5499 (socket /tmp), database `t`, rebuilt from `supabase/migrations` by `rebuild.sh`.
No test touches the live Supabase project, real member data or the AI endpoint.

| Suite | Command | Result on QC branch |
|---|---|---|
| Calculation unit tests | `node calc_test.js` | 25/25 (old a54446a code: 16/25) |
| DB / RPC / permission / concurrency | `./rebuild.sh && python3 qc_test.py` | 94/94 |
| Accounts regression | `./rebuild.sh && python3 acc_test.py` | 46/46 |
| Browser E2E (mock backend, 390 px + 1280 px) | `python3 qc_e2e.py` | 42/42 |
| Defect reproduction on old schema | `repro_old.py` against a54446a migrations | 8 of 9 defects reproduced |
| Rollback | apply `supabase/rollback/…rollback.sql`, then old `acc_test` | 45/45, functions identical to a54446a |
