-- Cultural program time on the admin board: minutes between two performances (stage change-over), per event.
alter table public.ev_seasons add column if not exists stage_gap_min int not null default 2 check (stage_gap_min between 0 and 30);
