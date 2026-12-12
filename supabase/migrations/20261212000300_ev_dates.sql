-- Important dates shown to residents on the events page (configurable per society / event)
create table public.ev_dates (
  id         uuid primary key default gen_random_uuid(),
  season_id  uuid references public.ev_seasons(id) on delete cascade,   -- null = applies to all events
  on_date    date not null,
  end_date   date,                       -- optional, for a range (e.g. 23–24 Jan)
  time_text  text,                       -- free text: "7:00 pm – 10:00 pm"
  icon       text not null default '📌',
  title      text not null,
  title_gu   text,
  note       text,
  note_gu    text,
  highlight  boolean not null default false,   -- the big event days (countdown target)
  sort       integer not null default 0,
  created_at timestamptz not null default now()
);
create index on public.ev_dates (on_date);
create index on public.ev_dates (season_id);
alter table public.ev_dates enable row level security;
create policy read_all on public.ev_dates for select to authenticated using (true);
create policy mod_all on public.ev_dates for all using ((select public.has_module('events'))) with check ((select public.has_module('events')));
grant select on public.ev_dates to authenticated;
grant all on public.ev_dates to authenticated;

insert into public.ev_dates (season_id, on_date, end_date, time_text, icon, title, title_gu, note, note_gu, highlight, sort)
select (select id from public.ev_seasons where name ilike '%sport%' order by created_at limit 1), d.on_date::date, d.end_date::date, d.time_text, d.icon, d.title, d.title_gu, d.note, d.note_gu, d.highlight, d.sort
from (values
  ('2026-12-15', null, null, '📝', 'Registration opens', 'રજીસ્ટ્રેશન શરૂ', 'Register yourself and your family in this app.', 'આ એપમાં તમારું અને પરિવારનું રજીસ્ટ્રેશન કરો.', false, 1),
  ('2027-01-10', null, '11:59 pm', '⏳', 'Sports registration closes', 'રમતોનું રજીસ્ટ્રેશન બંધ', 'Pay the fee to your block committee member before this date.', 'આ તારીખ પહેલા ફી તમારા બ્લોકના કમિટી સભ્યને ભરો.', false, 2),
  ('2027-01-12', null, '11:59 pm', '⏳', 'Cultural registration closes', 'સાંસ્કૃતિક રજીસ્ટ્રેશન બંધ', null, null, false, 3),
  ('2027-01-14', null, '8:00 pm', '🎲', 'Team & pair draw', 'ટીમ અને જોડીનો ડ્રો', 'Teams for box cricket, kho-kho, langdi and doubles are drawn.', 'બોક્સ ક્રિકેટ, ખો-ખો, લંગડી અને ડબલ્સની ટીમોનો ડ્રો.', false, 4),
  ('2027-01-16', null, null, '📅', 'Match timings published', 'મેચનો સમય જાહેર', 'See your match times in the Schedule tab.', 'તમારી મેચનો સમય "સમયપત્રક"માં જુઓ.', false, 5),
  ('2027-01-18', null, null, '🎵', 'Last date for performance details', 'પ્રસ્તુતિની વિગતની છેલ્લી તારીખ', 'Song, music file and drama details in "My entries".', 'ગીત, મ્યુઝિક ફાઇલ અને નાટકની વિગત "મારા નામ"માં આપો.', false, 6),
  ('2027-01-23', '2027-01-24', '7:00 am – 12:00 noon · 5:00 – 8:00 pm', '🏆', 'Sports Day', 'સ્પોર્ટ્સ ડે', 'All finals on Sunday evening, 5:00 pm onwards.', 'બધી ફાઇનલ રવિવારે સાંજે 5 વાગ્યાથી.', true, 7),
  ('2027-01-25', null, '6:00 – 9:00 pm', '🎤', 'Stage rehearsal & sound check', 'સ્ટેજ રિહર્સલ અને સાઉન્ડ ચેક', null, null, false, 8),
  ('2027-01-26', null, '7:00 – 10:00 pm', '🎭', 'Cultural Night & prize distribution', 'સાંસ્કૃતિક સંધ્યા અને ઇનામ વિતરણ', 'Republic Day. Prizes for sports and culture from 9:30 pm.', 'પ્રજાસત્તાક દિન. રમત અને સાંસ્કૃતિક ઇનામ રાત્રે 9:30 થી.', true, 9)
) as d(on_date, end_date, time_text, icon, title, title_gu, note, note_gu, highlight, sort);
