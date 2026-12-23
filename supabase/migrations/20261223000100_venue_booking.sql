-- Hall & common-area booking (prefix vb_):
--  * residents (committee-verified flat, pilot flats first) apply for the club house hall or an open common area, for a day / night / full-day program,
--    accept the rules, and pay the charge + refundable deposit with the application (UPI reference, or "paid at the office");
--  * first come, first served: the first application for a place and time holds it (waiting, sent back or approved); no one else can apply for
--    the same place and time until that application is withdrawn or not approved;
--  * the committee approves, sends back for changes, or rejects; after the program it settles the deposit (full refund or deduction with reason)
--    and records refunds paid back.
--  All table access goes through the functions below (RLS on, no policies).

create table if not exists public.vb_config (
  id int primary key default 1 check (id = 1),
  venues jsonb not null default '[]',            -- [{k, name, gu, kind: hall|open, blocks?: ['B',..], max_guests?, active}]; blocks = the applicant also picks which block's area; an inactive place is not offered to residents (the hall starts switched off)
  rate_day numeric(10,2) not null default 2500 check (rate_day >= 0),
  rate_night numeric(10,2) not null default 3500 check (rate_night >= 0),
  rate_full numeric(10,2) not null default 3500 check (rate_full >= 0),
  deposit numeric(10,2) not null default 5000 check (deposit >= 0),
  besnu_free boolean not null default true,      -- besnu (prayer meeting) without food: no charge and no deposit
  min_days int not null default 7 check (min_days between 0 and 60),       -- apply at least this many days before (besnu exempt)
  max_days int not null default 120 check (max_days between 7 and 400),    -- and at most this many days ahead
  max_guests int not null default 250 check (max_guests between 10 and 2000),
  sound_end time not null default '22:00',
  slot_day text not null default '8:00 am – 6:00 pm',
  slot_night text not null default '6:00 pm – 12:00 midnight',
  slot_full text not null default '8:00 am – 12:00 midnight',
  active_per_flat int not null default 3 check (active_per_flat between 1 and 10),
  pilot_flats text[] not null default array['E-903'],
  policy_md text not null default '',
  policy_version int not null default 1,
  policy_updated_at timestamptz not null default now(),
  updated_at timestamptz not null default now(), updated_by uuid
);
alter table public.vb_config enable row level security;

create table if not exists public.vb_bookings (
  id uuid primary key default gen_random_uuid(),
  app_no bigint generated always as identity,
  user_id uuid references auth.users(id) on delete set null,
  block text not null, flat text not null,
  applicant_name text, mobile text,
  occupant text not null check (occupant in ('owner','tenant')),
  venue_key text not null, venue_name text not null, venue_other text check (venue_other is null or length(venue_other) <= 120),
  area_block text check (area_block is null or area_block ~ '^[A-I]$'),   -- for places that belong to a block (back side, parking, road)
  on_date date not null,
  slot text not null check (slot in ('day','night','full')),
  occasion text not null check (occasion in ('birthday','anniversary','wedding','religious','gettogether','besnu','besnu_food','meeting','other')),
  occasion_note text check (occasion_note is null or length(occasion_note) <= 300),
  guests int not null check (guests between 1 and 2000),
  food text not null check (food in ('none','packed','caterer','cook')),
  cook_area text check (cook_area is null or length(cook_area) <= 200),       -- where the caterer will cook (required when cooking on site)
  sound text not null check (sound in ('none','speaker','dj')),
  sound_until time,
  tent boolean not null default false,          -- the applicant puts up their own pandal / tent (the committee does not provide one)
  extra_power boolean not null default false,   -- the applicant takes electricity from the block's common connection
  charge numeric(10,2) not null default 0, deposit numeric(10,2) not null default 0,
  pay_mode text not null default 'none' check (pay_mode in ('none','upi','office')),
  pay_ref text check (pay_ref is null or pay_ref ~ '^[0-9]{12}$'),
  pay_ok boolean not null default false,          -- committee confirmed the money reached the society
  undertaking_at timestamptz not null, policy_version int not null,
  status text not null default 'submitted' check (status in ('submitted','changes','approved','rejected','withdrawn','cancelled','completed')),
  committee_note text, decided_by uuid, decided_at timestamptz,
  dep_deduct numeric(10,2) not null default 0 check (dep_deduct >= 0), dep_note text, settled_at timestamptz,
  refund_due numeric(10,2) not null default 0 check (refund_due >= 0), refund_done boolean not null default false, refund_ref text, refund_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (sound = 'none' or sound_until is not null),
  check (venue_key <> 'other' or venue_other is not null),
  check (food <> 'cook' or cook_area is not null)
);
alter table public.vb_bookings enable row level security;
create index if not exists vb_bookings_unit on public.vb_bookings (block, flat);
create index if not exists vb_bookings_when on public.vb_bookings (on_date, venue_key, area_block);
create unique index if not exists vb_bookings_payref on public.vb_bookings (pay_ref) where pay_ref is not null and status not in ('withdrawn','rejected');

create table if not exists public.vb_log (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.vb_bookings(id) on delete cascade,
  at timestamptz not null default now(), by uuid default auth.uid(), by_name text,
  action text not null, note text
);
alter table public.vb_log enable row level security;

insert into public.vb_config (id, venues) values (1, $v$[
  {"k":"hall","name":"Community / club house hall","gu":"કોમ્યુનિટી / ક્લબ હાઉસ હોલ","kind":"hall","active":false},
  {"k":"back_2bhk","name":"Back side of 2 BHK block","gu":"2 BHK બ્લોકની પાછળની જગ્યા","kind":"open","blocks":["B","C","D","E","F"],"active":true},
  {"k":"road_3bhk","name":"Front road of 3 BHK block","gu":"3 BHK બ્લોકની આગળનો રોડ","kind":"open","blocks":["A","G","H","I"],"active":true},
  {"k":"fpark_2bhk","name":"Front parking of 2 BHK block","gu":"2 BHK બ્લોકનું આગળનું પાર્કિંગ","kind":"open","blocks":["B","C","D","E","F"],"active":true},
  {"k":"bpark_2bhk","name":"Back parking of 2 BHK block","gu":"2 BHK બ્લોકનું પાછળનું પાર્કિંગ","kind":"open","blocks":["B","C","D","E","F"],"active":true},
  {"k":"fpark_3bhk","name":"Front parking of 3 BHK block","gu":"3 BHK બ્લોકનું આગળનું પાર્કિંગ","kind":"open","blocks":["A","G","H","I"],"active":true},
  {"k":"h_i","name":"Space between H and I blocks","gu":"H અને I બ્લોક વચ્ચેની જગ્યા","kind":"open","active":true},
  {"k":"i_a","name":"Space between I and A blocks","gu":"I અને A બ્લોક વચ્ચેની જગ્યા","kind":"open","active":true}
]$v$::jsonb) on conflict (id) do nothing;

update public.vb_config set policy_md = $pol$# Serenity Space – booking rules for the club house hall and common areas (draft)

Approved by the managing committee on ________ · applies to bookings made through the Serenity app.

## ટૂંકમાં મુખ્ય નિયમો (ગુજરાતી)

- જગ્યા **પહેલા આવો, પહેલા પામો** ધોરણે ફાળવાશે – પૂરી ચુકવણી સાથે અરજી કરનારને પહેલો ક્રમ મળશે. એક જગ્યા અને સમય માટે અરજી આવી ગયા પછી બીજું કોઈ તે જ જગ્યા અને સમય માટે અરજી કરી શકશે નહીં. **મંજૂરી ફક્ત કમિટી જ આપશે.**
- ચાર્જ: **દિવસનો પ્રોગ્રામ ₹2,500 · રાત્રિનો પ્રોગ્રામ ₹3,500 · આખો દિવસ અને રાત ₹3,500.** જમણ વગરનું **બેસણું નિઃશુલ્ક**.
- **₹5,000 રીફંડેબલ ડીપોઝીટ** અરજી સાથે ભરવાની રહેશે.
- પ્રસંગ પછી જગ્યા **સ્વચ્છ કરીને** પાછી સોંપવાની રહેશે. સફાઈ અંગે કોઈ સભ્યની ફરિયાદ આવશે તો કમિટી સફાઈ કરાવશે અને ખર્ચ ડીપોઝીટમાંથી કાપશે.
- સાઉન્ડ વાપરવાના હો તો તેનો સમય અરજીમાં લખવો. પોલીસ જાહેરનામા મુજબ **રાત્રે 10 વાગ્યા પછી સાઉન્ડની મંજૂરી નથી.** અવાજ ફક્ત પ્રસંગમાં સંભળાય તેટલો જ રાખવો; અન્ય સભ્યોને તકલીફ ન થવી જોઈએ.
- મંડપ, ટેન્ટ અને વીજળીની વ્યવસ્થા કમિટી કરશે નહીં – પ્રસંગ કરનારે પોતે કરવાની રહેશે. વીજળી જે બ્લોકમાં પ્રસંગ હોય તે બ્લોકના કોમન કનેક્શનમાંથી લઈ શકાશે.
- ફટાકડા, ખુલ્લી આગ, દારૂ, ધૂમ્રપાન અને જુગાર સોસાયટી પરિસરમાં સખત મનાઈ છે.

## 1. Places that can be booked

| Place | Type |
|---|---|
| Community / club house hall | Indoor hall – only when the committee opens it for bookings |
| Back side of a 2 BHK block (B, C, D, E or F) | Open area – choose the block |
| Front road of a 3 BHK block (A, G, H or I) | Open area – choose the block |
| Front parking of a 2 BHK block (B, C, D, E or F) | Open area (parking) – choose the block |
| Back parking of a 2 BHK block (B, C, D, E or F) | Open area (parking) – choose the block |
| Front parking of a 3 BHK block (A, G, H or I) | Open area (parking) – choose the block |
| Space between H and I blocks | Open area |
| Space between I and A blocks | Open area |
| Any other common place | Please describe it in the application; the committee decides if it is suitable |

The swimming pool, gym, garden, children's play area, basement, terraces and lift lobbies are **not** part of any booking.

## 2. Who can book and for what

- Only a **member flat of Serenity Space**, through the flat's committee-verified account. A tenant may book with the owner's knowledge; the owner remains responsible under the society rules.
- For the family's own functions: birthday, anniversary, wedding-related functions (haldi, mehendi, sangeet, reception), religious programs (katha, puja, satsang), get-togethers, besnu and similar.
- **No commercial use**: no paid events, ticketed shows, sales, exhibitions or classes, and no booking on behalf of a non-member. A booking cannot be transferred or sub-let.
- At most **250 people** in one program (society rule 1.2). Smaller places may have a lower limit set by the committee.

## 3. Charges and deposit

| Program | Time | Charge |
|---|---|---|
| Day program | 8:00 am – 6:00 pm | ₹2,500 |
| Night program | 6:00 pm – 12:00 midnight | ₹3,500 per night |
| Full day and night | 8:00 am – 12:00 midnight | ₹3,500 |
| Besnu without food | Day | Free – no charge and no deposit |
| Besnu with food | As booked | Normal charge and deposit |

- A **refundable security deposit of ₹5,000** is paid together with the charge.
- Charge and deposit are paid **with the application** to the society's bank account (UPI); the application form shows the society's UPI QR. Enter the 12-digit UPI reference (UTR) in the form. If you pay at the society office by cheque, choose "paid at the office" – the committee approves only after the money reaches the society account.
- Maintenance dues of the flat should be fully paid before approval.

## 4. First come, first served – approval by the committee only

- Places are given in the order complete applications (with payment) are received. **The first application for a place and time holds it**: no one else can apply for the same place and time while it is waiting, sent back for changes or approved.
- If that application is withdrawn or not approved, the place and time become free again for the next applicant.
- An application sent back for changes must be corrected within the time the committee gives; otherwise the committee may reject it and free the place.
- **Only the managing committee approves a booking.** The committee may approve, send the application back for changes, or reject it with a reason. A booking is confirmed only when it shows **Approved** in the app.
- The committee may refuse or cancel a booking for a society need, an emergency, a government or police order, or a breach of these rules. If the committee cancels, the full amount is refunded.

## 5. When to apply

- At least **7 days before** the program (society rule 1.2) and not more than 120 days ahead.
- A **besnu** can be applied for at any time, including the same day.

## 6. Sound and music

- State in the application whether you will use sound (speaker or DJ / band) and **until what time**.
- As per the police notification, **no loudspeaker, DJ or amplified music after 10:00 pm.** Sound must be fully off at 10:00 pm.
- Keep the volume only as loud as needed for the guests at the program. Face speakers away from the blocks. Residents, children, elderly people and patients must not be disturbed.
- If the committee or the security guard asks to lower or stop the sound, it must be done at once. Repeated complaints can lead to a deduction from the deposit and refusal of future bookings.

## 7. Cleaning and handing back

- Hand back the place **clean**, with decoration, tents and all material removed: a night program by **10:00 am the next morning**, a day program the same evening.
- Collect all waste in garbage bags and keep it at the society's garbage point (or take it out of the society). Do not throw food waste into drains or gutters.
- If any resident complains about cleanliness after the program, or the committee finds the place not clean, **the committee will get it cleaned and deduct the cost from the deposit.**

## 8. Damage

- Any damage to society property (hall, furniture, lights, fans, plants, paving, walls, gates, vehicles of members) is repaired at the applicant's cost. The cost is deducted from the deposit; any amount above the deposit is recovered from the flat (society rule 6.2).
- No nails, screws, tape or glue on walls, pillars or floors. No digging for tent poles.

## 9. Safety

- **No firecrackers, sky lanterns or open fire** (sigdi, bonfire, coal) anywhere in the society.
- Cooking only by a caterer using LPG with a fire extinguisher, at a place agreed with the committee, away from parking, vehicles and buildings.
- Fire exits, gates, driveways and the route for an ambulance or fire engine must never be blocked.
- **The committee does not provide a pandal, tent, chairs, lighting or electricity.** The applicant arranges them at their own cost and tells the committee in the application.
- Electricity may be taken from the **common connection of the block** where the program is held, through the block's common board with a proper MCB, by a qualified electrician. Never connect to the lift, water pump, fire-fighting or street-light lines, and never hook wires directly. A generator, if used, is at the applicant's cost and kept away from vehicles and buildings.
- If food is cooked on site, write the **kitchen / cooking area** in the application; the committee may ask to change it for safety.
- Smoking, alcohol, gambling and spitting are not allowed in common areas (society fine ₹500).

## 10. Parking areas and guests

- When a parking area is booked, inform the residents who park there at least 3 days before. Members' vehicles are moved only with the owner's consent.
- Guests' vehicles park outside the society or where the security guard directs.
- Guests enter through the main gate and follow the guard's instructions. Entry of outsiders closes at 12:00 midnight (society rule).
- The applicant (or an adult family member) must be present throughout the program and is responsible for the guests.

## 11. Cancellation and refund

- Withdraw an application before it is approved: the full amount is refunded.
- Cancel an approved booking at least 3 days before the program: the full amount is refunded. Later than that: the deposit is refunded and the charge is refunded only if the committee decides so.
- Refunds are made to the bank account the money came from.

## 12. Deposit refund

- After the program a committee member (or the guard) checks the place. The deposit is refunded within 7 days if the place is clean and undamaged and there is no complaint.
- Any deduction is shown in the app with the reason.

## 13. Final authority

The managing committee's decision on bookings, deductions and any matter not covered here is final, as per the society's bye-laws. These rules may be revised by the committee; the latest version in the app applies.
$pol$ where id = 1 and policy_md = '';

-- ---------- helpers ----------
create or replace function public.vb_pilot() returns boolean language sql stable security definer set search_path = public as $$
  select public.unit_pilot_ok((select pilot_flats from public.vb_config where id = 1))
$$;
revoke all on function public.vb_pilot() from public, anon, authenticated;

create or replace function public.vb_today() returns date language sql stable as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

-- do two slots on the same day overlap?
create or replace function public.vb_clash(a text, b text) returns boolean language sql immutable as $$ select a = 'full' or b = 'full' or a = b $$;
-- same place: same venue and, for block areas, the same block
create or replace function public.vb_same(av text, ab text, bv text, bb text) returns boolean language sql immutable as $$ select av = bv and av <> 'other' and coalesce(ab, '') = coalesce(bb, '') $$;

-- the money a booking asks for, from the settings
create or replace function public.vb_price(c public.vb_config, p_slot text, p_occasion text) returns numeric[] language sql stable as $$
  select case when p_occasion = 'besnu' and c.besnu_free then array[0, 0]::numeric[]
              else array[case p_slot when 'day' then c.rate_day when 'night' then c.rate_night else c.rate_full end, c.deposit] end
$$;
revoke all on function public.vb_price(public.vb_config, text, text) from public, anon, authenticated;

-- earlier applications still waiting for the same place and time (first come, first served)
create or replace function public.vb_ahead(b public.vb_bookings) returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.vb_bookings x
   where x.id <> b.id and public.vb_same(x.venue_key, x.area_block, b.venue_key, b.area_block) and x.on_date = b.on_date and public.vb_clash(x.slot, b.slot)
     and x.status in ('submitted','changes') and x.created_at < b.created_at
$$;
revoke all on function public.vb_ahead(public.vb_bookings) from public, anon, authenticated;

create or replace function public.vb_row(b public.vb_bookings, p_logs boolean) returns jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(b) || jsonb_build_object('total', b.charge + b.deposit, 'ahead', public.vb_ahead(b),
    'taken', exists (select 1 from public.vb_bookings x where x.id <> b.id and public.vb_same(x.venue_key, x.area_block, b.venue_key, b.area_block) and x.on_date = b.on_date
                     and public.vb_clash(x.slot, b.slot) and x.status in ('approved','completed')),
    'log', case when p_logs then (select coalesce(jsonb_agg(jsonb_build_object('at', l.at, 'action', l.action, 'note', l.note, 'by_name', l.by_name) order by l.at), '[]') from public.vb_log l where l.booking_id = b.id) end)
$$;
revoke all on function public.vb_row(public.vb_bookings, boolean) from public, anon, authenticated;

-- ---------- residents ----------
create or replace function public.vb_res_home() returns json
language plpgsql stable security definer set search_path = public as $$
declare c public.vb_config;
begin
  if not public.vb_pilot() then return json_build_object('pilot_ok', false); end if;
  select * into c from public.vb_config where id = 1;
  return json_build_object('pilot_ok', true, 'server_now', now(), 'today', public.vb_today(),
    'cfg', json_build_object('venues', (select coalesce(jsonb_agg(v), '[]') from jsonb_array_elements(c.venues) v where coalesce((v->>'active')::boolean, true)),
      'rate_day', c.rate_day, 'rate_night', c.rate_night, 'rate_full', c.rate_full, 'deposit', c.deposit, 'besnu_free', c.besnu_free, 'min_days', c.min_days, 'max_days', c.max_days,
      'max_guests', c.max_guests, 'sound_end', to_char(c.sound_end, 'HH24:MI'), 'slot_day', c.slot_day, 'slot_night', c.slot_night, 'slot_full', c.slot_full,
      'policy_md', c.policy_md, 'policy_version', c.policy_version, 'policy_updated_at', c.policy_updated_at),
    'units', (select coalesce(json_agg(k order by k), '[]') from public.acc_my_units() k where k = any(c.pilot_flats)),
    -- who booked is not shown to other flats: only place, date, time and whether it is confirmed or requested
    'busy', (select coalesce(json_agg(json_build_object('venue_key', x.venue_key, 'area_block', x.area_block, 'on_date', x.on_date, 'slot', x.slot, 'state', case when x.status in ('approved','completed') then 'booked' else 'requested' end,
                       'mine', public.acc_unit_key(x.block, x.flat) in (select public.acc_my_units())) order by x.on_date), '[]')
               from public.vb_bookings x where x.on_date >= public.vb_today() and x.status in ('submitted','changes','approved','completed') and x.venue_key <> 'other'),
    'mine', (select coalesce(json_agg(public.vb_row(x, true) order by x.on_date desc, x.created_at desc), '[]') from public.vb_bookings x
              where public.acc_unit_key(x.block, x.flat) in (select k from public.acc_my_units() k where k = any(c.pilot_flats))));
end $$;

-- apply, or edit and resubmit an application sent back for changes
create or replace function public.vb_submit(p jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare c public.vb_config; r public.vb_bookings; e public.vb_bookings; unit text; v jsonb; ab text; vn text; d date; today date := public.vb_today(); pr numeric[]; su time; g int; ref text; n int; vmax int;
begin
  if not public.vb_pilot() then raise exception 'Hall booking is being tested with a few flats right now.' using hint = 'denied'; end if;
  select * into c from public.vb_config where id = 1;
  unit := public.acc_unit_key(p->>'block', p->>'flat');
  if unit is null or unit not in (select k from public.acc_my_units() k where k = any(c.pilot_flats)) then
    raise exception 'You can book only for your own flat, as verified by the committee.' using hint = 'vbUnit'; end if;
  if coalesce((p->>'undertaking')::boolean, false) is not true then raise exception 'Please read the rules and accept the undertaking.' using hint = 'vbUnd'; end if;
  if (p->>'policy_version')::int is distinct from c.policy_version then raise exception 'The booking rules were updated. Please read the latest rules and accept again.' using hint = 'vbPolicy'; end if;
  if coalesce(p->>'occupant', '') not in ('owner','tenant') or coalesce(p->>'slot', '') not in ('day','night','full')
     or coalesce(p->>'occasion', '') not in ('birthday','anniversary','wedding','religious','gettogether','besnu','besnu_food','meeting','other')
     or coalesce(p->>'food', '') not in ('none','packed','caterer','cook') or coalesce(p->>'sound', '') not in ('none','speaker','dj') then
    raise exception 'Please answer every question in the form.' using hint = 'vbMissing'; end if;
  if p->>'venue_key' = 'other' then
    if length(trim(coalesce(p->>'venue_other', ''))) < 3 then raise exception 'Please describe the place you want to use.' using hint = 'vbVenue'; end if;
    v := jsonb_build_object('k', 'other', 'name', 'Other place');
  else
    select x into v from jsonb_array_elements(c.venues) x where x->>'k' = p->>'venue_key' and coalesce((x->>'active')::boolean, true);
    if v is null then raise exception 'Please choose a place.' using hint = 'vbVenue'; end if;
  end if;
  ab := nullif(upper(trim(coalesce(p->>'area_block', ''))), '');
  if jsonb_typeof(v->'blocks') = 'array' and jsonb_array_length(v->'blocks') > 0 then
    if ab is null or not (v->'blocks') ? ab then raise exception 'Please choose which block''s % you want (%).', lower(v->>'name'), (select string_agg(x, ', ') from jsonb_array_elements_text(v->'blocks') x) using hint = 'vbBlock'; end if;
  else ab := null; end if;
  d := nullif(p->>'on_date', '')::date;
  if d is null then raise exception 'Please choose the date of the program.' using hint = 'vbDate'; end if;
  if d < today then raise exception 'The date has already passed.' using hint = 'vbDate'; end if;
  if p->>'occasion' <> 'besnu' and d < today + c.min_days then raise exception 'Please apply at least % days before the program (besnu can be booked any time).', c.min_days using hint = 'vbDate'; end if;
  if d > today + c.max_days then raise exception 'Bookings open % days ahead.', c.max_days using hint = 'vbDate'; end if;
  g := nullif(p->>'guests', '')::int; vmax := least(c.max_guests, coalesce(nullif(v->>'max_guests', '')::int, c.max_guests));
  if g is null or g < 1 then raise exception 'Please enter the expected number of guests.' using hint = 'vbGuests'; end if;
  if g > vmax then raise exception 'At most % people are allowed for this place.', vmax using hint = 'vbGuests'; end if;
  if p->>'food' = 'cook' and length(trim(coalesce(p->>'cook_area', ''))) < 3 then raise exception 'Please write where the caterer will cook (kitchen area).' using hint = 'vbCook'; end if;
  if p->>'occasion' = 'besnu' and p->>'food' <> 'none' then raise exception 'A besnu with food is booked as "Besnu with food".' using hint = 'vbBesnu'; end if;
  if p->>'occasion' = 'other' and length(trim(coalesce(p->>'occasion_note', ''))) < 3 then raise exception 'Please write what the program is.' using hint = 'vbOcc'; end if;
  su := nullif(p->>'sound_until', '')::time;
  if p->>'sound' <> 'none' then
    if su is null then raise exception 'Please tell until what time the sound will be used.' using hint = 'vbSound'; end if;
    if su > c.sound_end or su < time '06:00' then raise exception 'As per the police notification, sound is not allowed after %.', to_char(c.sound_end, 'HH12:MI am') using hint = 'vbSound'; end if;
  else su := null; end if;
  pr := public.vb_price(c, p->>'slot', p->>'occasion');
  ref := nullif(regexp_replace(coalesce(p->>'pay_ref', ''), '\s', '', 'g'), '');
  if pr[1] + pr[2] > 0 then
    if coalesce(p->>'pay_mode', '') not in ('upi','office') then raise exception 'Please pay the charge and deposit with the application.' using hint = 'vbPay'; end if;
    if p->>'pay_mode' = 'upi' and (ref is null or ref !~ '^[0-9]{12}$') then raise exception 'Please enter the 12-digit UPI reference (UTR) of your payment.' using hint = 'vbPay'; end if;
  end if;
  if p->>'pay_mode' <> 'upi' or pr[1] + pr[2] = 0 then ref := null; end if;

  vn := (v->>'name') || case when ab is not null then ' – ' || ab || ' block' else '' end;
  perform pg_advisory_xact_lock(hashtext('vb' || coalesce(v->>'k', '') || coalesce(ab, '') || d::text));
  if nullif(p->>'id', '') is not null then
    select * into r from public.vb_bookings where id = (p->>'id')::uuid for update;
    if r.id is null or public.acc_unit_key(r.block, r.flat) <> unit then raise exception 'Application not found.' using hint = 'denied'; end if;
    if r.status not in ('submitted','changes') then raise exception 'This application has already been decided and cannot be edited.' using hint = 'vbState'; end if;
  end if;
  if ref is not null and exists (select 1 from public.vb_bookings x where x.pay_ref = ref and x.status not in ('withdrawn','rejected') and x.id is distinct from r.id) then
    raise exception 'This UPI reference is already used for another application.' using hint = 'vbPay'; end if;
  select * into e from public.vb_bookings x where public.vb_same(x.venue_key, x.area_block, v->>'k', ab) and x.on_date = d and public.vb_clash(x.slot, p->>'slot')
     and x.status in ('submitted','changes','approved','completed') and x.id is distinct from r.id order by x.created_at limit 1;
  if e.id is not null then
    raise exception '% is already % for % on %. Please choose another time on that date, another date, or another place.', vn,
      case when e.status in ('approved','completed') then 'booked' else 'applied for (waiting for the committee)' end,
      case e.slot when 'day' then 'the day program' when 'night' then 'the night program' else 'the full day and night' end, to_char(d, 'DD-Mon-YYYY') using hint = 'vbTaken'; end if;
  if exists (select 1 from public.vb_bookings x where public.acc_unit_key(x.block, x.flat) = unit and x.on_date = d and public.vb_clash(x.slot, p->>'slot')
             and x.status in ('submitted','changes','approved') and x.id is distinct from r.id) then
    raise exception 'Your flat already has an application for that date and time.' using hint = 'vbDup'; end if;
  select count(*) into n from public.vb_bookings x where public.acc_unit_key(x.block, x.flat) = unit and x.status in ('submitted','changes','approved') and x.on_date >= today and x.id is distinct from r.id;
  if n >= c.active_per_flat then raise exception 'A flat can have at most % open bookings at a time.', c.active_per_flat using hint = 'vbLimit'; end if;

  if r.id is null then
    insert into public.vb_bookings (user_id, block, flat, applicant_name, mobile, occupant, venue_key, venue_name, venue_other, area_block, cook_area, on_date, slot, occasion, occasion_note, guests, food, sound, sound_until,
                                    tent, extra_power, charge, deposit, pay_mode, pay_ref, undertaking_at, policy_version)
    values (auth.uid(), split_part(unit, '-', 1), split_part(unit, '-', 2), (select name from public.ev_profiles where user_id = auth.uid()), (select mobile from public.ev_profiles where user_id = auth.uid()),
            p->>'occupant', v->>'k', vn, case when v->>'k' = 'other' then trim(p->>'venue_other') end, ab, case when p->>'food' = 'cook' then trim(p->>'cook_area') end, d, p->>'slot', p->>'occasion', nullif(trim(p->>'occasion_note'), ''), g, p->>'food', p->>'sound', su,
            coalesce((p->>'tent')::boolean, false), coalesce((p->>'extra_power')::boolean, false), pr[1], pr[2],
            case when pr[1] + pr[2] = 0 then 'none' else p->>'pay_mode' end, ref, now(), c.policy_version)
    returning * into r;
    insert into public.vb_log (booking_id, by_name, action) values (r.id, public.evc_my_name(), 'submitted');
  else
    update public.vb_bookings set occupant = p->>'occupant', venue_key = v->>'k', venue_name = vn, venue_other = case when v->>'k' = 'other' then trim(p->>'venue_other') end, on_date = d,
           area_block = ab, cook_area = case when p->>'food' = 'cook' then trim(p->>'cook_area') end,
           slot = p->>'slot', occasion = p->>'occasion', occasion_note = nullif(trim(p->>'occasion_note'), ''), guests = g, food = p->>'food', sound = p->>'sound', sound_until = su,
           tent = coalesce((p->>'tent')::boolean, false), extra_power = coalesce((p->>'extra_power')::boolean, false), charge = pr[1], deposit = pr[2],
           pay_mode = case when pr[1] + pr[2] = 0 then 'none' else p->>'pay_mode' end, pay_ref = ref, undertaking_at = now(), policy_version = c.policy_version,
           status = 'submitted', updated_at = now()
     where id = r.id returning * into r;
    insert into public.vb_log (booking_id, by_name, action) values (r.id, public.evc_my_name(), 'resubmitted');
  end if;
  return json_build_object('id', r.id, 'app_no', r.app_no, 'status', r.status, 'ahead', public.vb_ahead(r), 'total', r.charge + r.deposit);
end $$;

-- withdraw before approval, or cancel an approved booking before the program
create or replace function public.vb_withdraw(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r public.vb_bookings;
begin
  if not public.vb_pilot() then raise exception 'Not allowed.' using hint = 'denied'; end if;
  select * into r from public.vb_bookings where id = p_id for update;
  if r.id is null or public.acc_unit_key(r.block, r.flat) not in (select public.acc_my_units()) then raise exception 'Application not found.' using hint = 'denied'; end if;
  if r.status in ('submitted','changes') then
    update public.vb_bookings set status = 'withdrawn', refund_due = case when pay_mode = 'none' then 0 else charge + deposit end, updated_at = now() where id = r.id;
    insert into public.vb_log (booking_id, by_name, action) values (r.id, public.evc_my_name(), 'withdrawn');
  elsif r.status = 'approved' and r.on_date >= public.vb_today() then
    -- 3 or more days before: everything back; later: the deposit back, the charge only if the committee decides (it can raise the refund)
    update public.vb_bookings set status = 'cancelled', refund_due = case when r.on_date - public.vb_today() >= 3 then charge + deposit else deposit end, updated_at = now() where id = r.id;
    insert into public.vb_log (booking_id, by_name, action) values (r.id, public.evc_my_name(), 'cancelled');
  else raise exception 'This application can no longer be withdrawn.' using hint = 'vbState'; end if;
end $$;

-- ---------- committee ----------
create or replace function public.vb_admin_home() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_view('venue') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return json_build_object('server_now', now(), 'today', public.vb_today(), 'cfg', (select row_to_json(c) from public.vb_config c where id = 1),
    'bookings', (select coalesce(json_agg(public.vb_row(x, true) order by x.on_date, x.created_at), '[]') from public.vb_bookings x));
end $$;

create or replace function public.vb_decide(p_id uuid, p_decision text, p_note text, p_pay_ok boolean) returns void
language plpgsql security definer set search_path = public as $$
declare r public.vb_bookings; e public.vb_bookings;
begin
  if not public.has_module('venue') then raise exception 'Only the committee can decide.' using hint = 'denied'; end if;
  if p_decision not in ('approved','rejected','changes') then raise exception 'Choose approve, send back or reject.' using hint = 'denied'; end if;
  if p_decision <> 'approved' and nullif(trim(p_note), '') is null then raise exception 'Please write what the resident should know or change.' using hint = 'vbNote'; end if;
  select * into r from public.vb_bookings where id = p_id for update;
  if r.id is null then raise exception 'Application not found.' using hint = 'denied'; end if;
  if r.status <> 'submitted' then raise exception 'Only a waiting application can be decided (this one is %).', r.status using hint = 'vbState'; end if;
  if p_decision = 'approved' then
    perform pg_advisory_xact_lock(hashtext('vb' || r.venue_key || coalesce(r.area_block, '') || r.on_date::text));
    if r.charge + r.deposit > 0 and coalesce(p_pay_ok, false) is not true then raise exception 'Please confirm that the charge and deposit reached the society account before approving.' using hint = 'vbPayOk'; end if;
    if exists (select 1 from public.vb_bookings x where x.id <> r.id and public.vb_same(x.venue_key, x.area_block, r.venue_key, r.area_block) and x.on_date = r.on_date and public.vb_clash(x.slot, r.slot) and x.status in ('approved','completed')) then
      raise exception 'This place is already approved for someone else at that time.' using hint = 'vbTaken'; end if;
    select * into e from public.vb_bookings x where x.id <> r.id and public.vb_same(x.venue_key, x.area_block, r.venue_key, r.area_block) and x.on_date = r.on_date and public.vb_clash(x.slot, r.slot)
       and x.status in ('submitted','changes') and x.created_at < r.created_at order by x.created_at limit 1;
    if e.id is not null then raise exception 'First come, first served: application #% (flat %-%) for the same place and time came earlier. Decide that one first.', e.app_no, e.block, e.flat using hint = 'vbQueue'; end if;
  end if;
  update public.vb_bookings set status = p_decision, committee_note = nullif(trim(p_note), ''), decided_by = auth.uid(), decided_at = now(), updated_at = now(),
         pay_ok = case when p_decision = 'approved' then charge + deposit > 0 else pay_ok end,
         refund_due = case when p_decision = 'rejected' and pay_mode <> 'none' then charge + deposit else refund_due end
   where id = r.id;
  insert into public.vb_log (booking_id, by_name, action, note) values (r.id, public.evc_my_name(), p_decision, nullif(trim(p_note), ''));
end $$;

-- after the program: deposit back in full, or a deduction with the reason
create or replace function public.vb_settle(p_id uuid, p_deduct numeric, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare r public.vb_bookings;
begin
  if not public.has_module('venue') then raise exception 'Only the committee can settle a deposit.' using hint = 'denied'; end if;
  select * into r from public.vb_bookings where id = p_id for update;
  if r.id is null then raise exception 'Application not found.' using hint = 'denied'; end if;
  if r.status <> 'approved' then raise exception 'Only an approved booking can be settled.' using hint = 'vbState'; end if;
  if r.on_date > public.vb_today() then raise exception 'The deposit can be settled on or after the program date.' using hint = 'vbState'; end if;
  if p_deduct is null or p_deduct < 0 or p_deduct > r.deposit or p_deduct <> round(p_deduct, 2) then raise exception 'The deduction must be between ₹0 and the deposit (₹%).', r.deposit using hint = 'vbDeduct'; end if;
  if p_deduct > 0 and nullif(trim(p_note), '') is null then raise exception 'Please write the reason for the deduction.' using hint = 'vbNote'; end if;
  update public.vb_bookings set status = 'completed', dep_deduct = p_deduct, dep_note = nullif(trim(p_note), ''), settled_at = now(), refund_due = r.deposit - p_deduct, updated_at = now() where id = r.id;
  insert into public.vb_log (booking_id, by_name, action, note) values (r.id, public.evc_my_name(), 'completed',
    case when p_deduct > 0 then format('Deducted ₹%s: %s', p_deduct, trim(p_note)) else coalesce(nullif(trim(p_note), ''), 'Deposit refunded in full') end);
end $$;

-- record a refund paid back (and, for a late cancellation, how much)
create or replace function public.vb_refund(p_id uuid, p_amount numeric, p_ref text) returns void
language plpgsql security definer set search_path = public as $$
declare r public.vb_bookings;
begin
  if not public.has_module('venue') then raise exception 'Only the committee can record a refund.' using hint = 'denied'; end if;
  select * into r from public.vb_bookings where id = p_id for update;
  if r.id is null then raise exception 'Application not found.' using hint = 'denied'; end if;
  if r.status not in ('withdrawn','rejected','cancelled','completed') then raise exception 'A refund is recorded after the application is closed.' using hint = 'vbState'; end if;
  if r.refund_done then raise exception 'The refund is already recorded.' using hint = 'vbState'; end if;
  if p_amount is null or p_amount < 0 or p_amount > r.charge + r.deposit - r.dep_deduct then raise exception 'The refund must be between ₹0 and ₹%.', r.charge + r.deposit - r.dep_deduct using hint = 'vbRefund'; end if;
  if length(trim(coalesce(p_ref, ''))) < 3 then raise exception 'Please enter the bank / UPI reference of the refund.' using hint = 'vbRefund'; end if;
  update public.vb_bookings set refund_due = p_amount, refund_done = true, refund_ref = trim(p_ref), refund_at = now(), updated_at = now() where id = r.id;
  insert into public.vb_log (booking_id, by_name, action, note) values (r.id, public.evc_my_name(), 'refunded', format('₹%s · %s', p_amount, trim(p_ref)));
end $$;

create or replace function public.vb_settings(p jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare c public.vb_config; ks text[];
begin
  if not public.has_module('venue') then raise exception 'Only the committee can change booking settings.' using hint = 'denied'; end if;
  select * into c from public.vb_config where id = 1 for update;
  if exists (select 1 from unnest(array['rate_day','rate_night','rate_full','deposit']) k where p ? k and ((p->>k)::numeric < 0 or (p->>k)::numeric <> round((p->>k)::numeric, 2))) then
    raise exception 'Charges and deposit must be zero or more, in rupees and paise.' using hint = 'vbSet'; end if;
  if p ? 'min_days' and (p->>'min_days')::int not between 0 and 60 then raise exception 'Minimum days before must be 0 to 60.' using hint = 'vbSet'; end if;
  if p ? 'max_days' and (p->>'max_days')::int not between 7 and 400 then raise exception 'Booking window must be 7 to 400 days.' using hint = 'vbSet'; end if;
  if p ? 'max_guests' and (p->>'max_guests')::int not between 10 and 2000 then raise exception 'Maximum guests must be 10 to 2000.' using hint = 'vbSet'; end if;
  if p ? 'active_per_flat' and (p->>'active_per_flat')::int not between 1 and 10 then raise exception 'Open bookings per flat must be 1 to 10.' using hint = 'vbSet'; end if;
  if p ? 'venues' then
    if jsonb_typeof(p->'venues') <> 'array' or jsonb_array_length(p->'venues') < 1 then raise exception 'Keep at least one place.' using hint = 'vbSet'; end if;
    select array_agg(x->>'k') into ks from jsonb_array_elements(p->'venues') x;
    if exists (select 1 from jsonb_array_elements(p->'venues') x where coalesce(x->>'k', '') !~ '^[a-z0-9_]{2,20}$' or x->>'k' = 'other' or length(trim(coalesce(x->>'name', ''))) < 3
               or coalesce(x->>'kind', '') not in ('hall','open')
               or (x ? 'blocks' and (jsonb_typeof(x->'blocks') <> 'array' or exists (select 1 from jsonb_array_elements_text(x->'blocks') b where b !~ '^[A-I]$'))) or (x ? 'max_guests' and nullif(x->>'max_guests', '') is not null and (x->>'max_guests')::int not between 10 and 2000))
       or cardinality(ks) <> (select count(distinct k) from unnest(ks) k) then raise exception 'Each place needs a short unique code, a name and a type.' using hint = 'vbSet'; end if;
  end if;
  if p ? 'policy_md' and length(trim(p->>'policy_md')) < 50 then raise exception 'The rules text looks empty.' using hint = 'vbSet'; end if;
  update public.vb_config set
    venues = coalesce(p->'venues', venues),
    rate_day = coalesce((p->>'rate_day')::numeric, rate_day), rate_night = coalesce((p->>'rate_night')::numeric, rate_night), rate_full = coalesce((p->>'rate_full')::numeric, rate_full),
    deposit = coalesce((p->>'deposit')::numeric, deposit), besnu_free = coalesce((p->>'besnu_free')::boolean, besnu_free),
    min_days = coalesce((p->>'min_days')::int, min_days), max_days = coalesce((p->>'max_days')::int, max_days), max_guests = coalesce((p->>'max_guests')::int, max_guests),
    active_per_flat = coalesce((p->>'active_per_flat')::int, active_per_flat), sound_end = coalesce(nullif(p->>'sound_end', '')::time, sound_end),
    slot_day = coalesce(nullif(trim(p->>'slot_day'), ''), slot_day), slot_night = coalesce(nullif(trim(p->>'slot_night'), ''), slot_night), slot_full = coalesce(nullif(trim(p->>'slot_full'), ''), slot_full),
    policy_md = case when p ? 'policy_md' and p->>'policy_md' is distinct from policy_md then p->>'policy_md' else policy_md end,
    policy_version = case when p ? 'policy_md' and p->>'policy_md' is distinct from policy_md then policy_version + 1 else policy_version end,
    policy_updated_at = case when p ? 'policy_md' and p->>'policy_md' is distinct from policy_md then now() else policy_updated_at end,
    updated_at = now(), updated_by = auth.uid()
  where id = 1 returning * into c;
  return json_build_object('policy_version', c.policy_version);
end $$;

do $$ declare f text; begin
  foreach f in array array['vb_res_home()','vb_submit(jsonb)','vb_withdraw(uuid)','vb_admin_home()','vb_decide(uuid,text,text,boolean)','vb_settle(uuid,numeric,text)','vb_refund(uuid,numeric,text)','vb_settings(jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
