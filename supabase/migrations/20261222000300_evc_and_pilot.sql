-- EV charging module (residents register chargers, committee approves) + pilot visibility by committee-verified units only.
-- Pilot rule (chairman, 22-Dec-2026): Gate, Society budget and EV charging are visible only to committee-verified pilot flats (E-903).

-- ---------- 0. one rule for every pilot module: the user's committee-verified unit must be on the module's list ----------
create or replace function public.unit_pilot_ok(p_list text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.acc_my_units() k where k = any(coalesce(p_list, '{}'::text[])))
$$;
revoke all on function public.unit_pilot_ok(text[]) from public, anon, authenticated;

-- ---------- 1. Gate: residents' Gate only for verified pilot units (no longer the self-declared profile flat) ----------
alter function public.gate_res_home() rename to gate_res_home_core;
revoke all on function public.gate_res_home_core() from public, anon, authenticated;
create or replace function public.gate_res_home() returns json
language plpgsql stable security definer set search_path = public as $$
declare l text[] := (select pilot_flats from public.gate_config where id = 1);
begin
  if not (public.unit_pilot_ok(l)
          or exists (select 1 from public.gate_members m where m.user_id = auth.uid() and m.status = 'approved' and public.acc_unit_key(m.block, m.flat) = any(l)
                       and exists (select 1 from public.acc_unit_users u where public.acc_unit_key(u.block, u.flat) = public.acc_unit_key(m.block, m.flat)))) then
    return json_build_object('pilot_ok', false);
  end if;
  return (public.gate_res_home_core()::jsonb || jsonb_build_object('pilot_ok', true))::json;
end $$;
revoke all on function public.gate_res_home() from public, anon;
grant execute on function public.gate_res_home() to authenticated;

do $$
declare def text; n text;
begin
  def := pg_get_functiondef('public.gate_join(text,text,text)'::regprocedure);
  n := replace(def, 'if not public.gate_flat_open(p_block, p_flat) then',
    'if not public.gate_flat_open(p_block, p_flat) or not (exists (select 1 from public.acc_my_units() k where k = public.acc_unit_key(p_block, p_flat)) or exists (select 1 from public.acc_unit_users u where public.acc_unit_key(u.block, u.flat) = public.acc_unit_key(p_block, p_flat))) then');
  if n = def then raise exception 'gate_join pilot check not found'; end if;
  execute n;
end $$;

-- ---------- 2. EV charging ----------
create table if not exists public.evc_config (
  id int primary key default 1 check (id = 1),
  points_per_flat int not null default 1 check (points_per_flat between 1 and 5),
  points_confirmed boolean not null default false,           -- the committee still has to confirm the number
  inspection_fee numeric(10,2) not null default 0 check (inspection_fee >= 0),   -- zero for now; may be charged later at actual cost
  default_hours numeric(4,1) not null default 3 check (default_hours > 0 and default_hours <= 24),
  pilot_flats text[] not null default array['E-903'],
  policy_md text not null default '',
  policy_version int not null default 1,
  policy_updated_at timestamptz not null default now(),
  updated_at timestamptz not null default now(), updated_by uuid
);
alter table public.evc_config enable row level security;

create table if not exists public.evc_chargers (
  id uuid primary key default gen_random_uuid(),
  app_no bigint generated always as identity,
  user_id uuid references auth.users(id) on delete set null,
  block text not null, flat text not null,
  applicant_name text, mobile text,
  occupant text not null check (occupant in ('owner','tenant')),
  request_type text not null check (request_type in ('new','existing')),
  vehicle_type text not null check (vehicle_type in ('2w','3w','car')),
  vehicle_model text not null check (length(trim(vehicle_model)) between 2 and 80),
  vehicle_no text check (vehicle_no is null or length(vehicle_no) <= 20),
  charger_type text not null check (charger_type in ('portable','socket','wallbox_1ph','wallbox_3ph')),
  kw numeric(5,2) not null check (kw > 0 and kw <= 11),
  supply text not null check (supply in ('own_meter','sub_meter','common')),
  installer text check (installer is null or length(installer) <= 120),
  installed_on date,
  charge_from time, charge_to time,
  monthly_units numeric(8,1) check (monthly_units is null or monthly_units >= 0),
  rccb boolean not null default false, earthing boolean not null default false, dedicated_circuit boolean not null default false,
  photos text[] not null default '{}' check (cardinality(photos) between 1 and 4),
  undertaking_at timestamptz not null, policy_version int not null,
  inspection_fee numeric(10,2) not null default 0,
  status text not null default 'submitted' check (status in ('submitted','changes','approved','rejected','withdrawn')),
  committee_note text, decided_by uuid, decided_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (request_type = 'new' or installed_on is not null)
);
alter table public.evc_chargers enable row level security;   -- all access through the functions below
create index if not exists evc_chargers_unit on public.evc_chargers (block, flat);

create table if not exists public.evc_log (
  id bigint generated always as identity primary key,
  charger_id uuid not null references public.evc_chargers(id) on delete cascade,
  at timestamptz not null default now(), by uuid default auth.uid(), by_name text,
  action text not null, note text
);
alter table public.evc_log enable row level security;

insert into public.evc_config (id, policy_md) values (1, $pol$# Serenity Space EV charging policy (draft)


## 1. Purpose, scope and definitions

This policy lets every resident charge an electric vehicle (EV) in their own allotted parking, safely and at their own cost, without overloading the society’s electrical system or creating a fire risk.

**Applies to:** all owners, tenants and occupants of Blocks A to I, every EV charger (new or already installed) in any parking area of Serenity Space, and any shared charger the society installs.

**Objectives**

1. Allow EV charging in own parking through a simple, time-bound approval.
2. Prevent electrical fires, overheating and overload of the society transformer, feeders and distribution boards.
3. Make sure each resident pays for the electricity they use, and none of it comes from the common meter.
4. Give the committee a complete register of every charger, its rating and its power use.

**Definitions**

- **EV:** any battery-powered two-wheeler, three-wheeler or car, including plug-in hybrids.
- **Charger / EVSE:** the socket or wall box that supplies power to the vehicle (Electric Vehicle Supply Equipment).
- **Slow charger:** AC charging up to 3.3 kW (a 15 A / 16 A socket or portable charger).
- **AC wall box:** fixed AC charger of up to 7.4 kW (single-phase) or 11 kW (three-phase).
- **Fast charger:** any DC charger. Not permitted in individual parking under this policy.
- **Own supply:** a separate electricity connection or a dedicated circuit fed from the resident’s own flat meter, as approved by the discom.
- **Common supply:** any power drawn from the society’s common-area meter.
- **Committee:** the managing committee of Serenity Space, or the E-block executive committee for E-block matters, as the society decides.
- **Licensed electrician:** an electrician or contractor holding a valid licence from the Gujarat Electrical Inspectorate.

## 2. Legal and regulatory basis

The society will not refuse a charger that meets this policy: central and Gujarat rules expect housing societies to allow home charging, and the society’s role is to make it safe.

| Rule | What it means for Serenity Space |
|---|---|
| Ministry of Power, Guidelines for Installation and Operation of EV Charging Infrastructure, 2024 (issued 18 Sep 2024) | Residents may charge at home on their existing connection and apply for extra load if needed; home charging is billed at the domestic tariff. Group housing societies are expected to plan community charging with the discom. Societies and RWAs may ask the discom for a separate metered connection (summary, summary). |
| Gujarat State Electric Vehicle Policy 2021 (notified 23 Jun 2021, 4-year term) | Says an NOC is to be given to all members of housing societies for setting up charging. The policy term appears to have ended around June 2025; a newer Gujarat policy was not confirmed. The NOC principle is kept here as good practice. |
| GERC tariff schedule for UGVCL and other state discoms, from 1 Apr 2026 | Residential consumers may charge on their regular supply under the same residential category. A separate “LT EV charging” connection costs Rs 4.10 per unit plus Rs 25 a month fixed, with a 60 paise per unit discount from 11 AM to 5 PM on a smart meter. Used in section 7 for billing any common charger. |
| CEA (Measures relating to Safety and Electric Supply) (Amendment) Regulations, 2019 (CEA page, draft text) | Technical safety rules for EV charging: RCD of 30 mA or less (at least Type A, IS 732), TN earthing, socket at least 800 mm above floor, lead no longer than 5 m, IPX4 or better outdoors, fire-retardant enclosures, periodic testing. The clause numbers here are from the 2018 draft; the final 2019 text was not opened and should be checked by the society’s electrician. |
| BIS IS 17017 series (EV conductive charging; Part 22/Sec 1:2021 covers AC charge points for light EVs) | Chargers and wall boxes should be certified to the IS 17017 series or the matching IEC 61851 standard. |
| Amendments to Model Building Bye-laws 2016 for EV charging (MoHUA, 2019) | Asks new buildings to provide charging in about 20% of parking. Binding only where Gujarat’s building rules (GDCR) adopt it; not confirmed for this society. |
| Ministry of Heavy Industries reply on EV fires, 10 Feb 2026 | Vehicle batteries sold from 1 Dec 2022 must meet AIS-156. This is why section 6 bars modified or non-standard batteries. |
| Society ownership of parking: Supreme Court, Nahalchand Laloochand case, as reported by Business Today, 26 May 2026 | Open and stilt parking is common property, so the society can set conditions on work done there. It should not withhold consent unreasonably: courts are weighing this (Down To Earth, 27 Jul 2026). |

**Not confirmed:** whether Serenity Space is registered under the Gujarat Co-operative Societies Act 1961 or as an apartment association, and what its own bye-laws say about alterations in parking. The committee should check the registration and adopt this policy by a resolution of the general body if the bye-laws require it.

This policy is not legal advice. A local advocate and a licensed electrical contractor should review it before adoption.

## 3. Application and approval

No charger may be installed, moved or upgraded without written approval from the committee, which will decide within [__] working days of a complete application.

1. **Apply:** the flat owner (or tenant with the owner’s written consent) submits the declaration form in Annexure A, ticked “New installation”, with a single-line wiring diagram, charger datasheet and the electrician’s licence copy.
2. **Pay the fee:** a one-time scrutiny and inspection fee of Rs [____] and a refundable safety deposit of Rs [____].
3. **Technical check:** the society’s electrical consultant (or maintenance electrician) checks the proposed route, the flat’s sanctioned load and the block’s spare capacity under section 5.
4. **Decision:** the committee approves, approves with conditions, or rejects with written reasons. It will not refuse an application that meets this policy and the load limit. If the load limit is reached, the applicant joins a waiting list or is offered a time slot or the shared charger (section 7).
5. **Discom step, if needed:** where extra load or a separate EV meter is required, the resident applies to UGVCL (or the applicable discom) in their own name and gives the society a copy of the sanction.
6. **Install:** work must be done by a licensed electrician within [60] days of approval, on weekdays [10 AM to 6 PM], with no damage to common walls, waterproofing or other residents’ parking.
7. **Completion check:** before first use the society electrician inspects the installation, tests the RCD and earthing, and records the meter reading. Only then is a “Charging Approved” sticker with a register number issued for the charging point.

**Grounds for rejection:** charger above the permitted rating, no safe cable route, supply from the common meter, unlicensed installer, insufficient spare capacity with no slot available, or parking not allotted to the applicant.

## 4. Installation standards in own parking

Every charger must run on the resident’s own metered supply, on its own protected circuit, installed and certified by a licensed electrician.

**Power source (one of these only)**

- A dedicated circuit from the resident’s own flat meter, run through a separate conduit to the parking; or
- A separate EV meter in the resident’s name sanctioned by the discom; or
- A society sub-meter on a dedicated feeder, read monthly and billed to the resident (section 7).

Power from any common light, lift, pump or common-area socket is **prohibited**.

**Permitted chargers**

| Vehicle | Charger allowed | Max rating per parking |
|---|---|---|
| Two-wheeler / three-wheeler | Manufacturer’s portable charger on a fixed industrial socket | 3.3 kW (16 A) |
| Car | Manufacturer-supplied or certified AC wall box | 7.4 kW single-phase; 11 kW three-phase only with committee approval [decide] |
| Any | DC fast charger | Not permitted in individual parking |

The charger must be certified to the IS 17017 series or IEC 61851, and preferably be a “smart” charger that can be scheduled and load-limited.

**Wiring and protection**

1. Dedicated radial circuit from the flat’s distribution board, nothing else on it.
2. Copper cable sized for the charger’s full current with margin (minimum 4 sq mm for 16 A, 6 sq mm for a 7.4 kW wall box, or as the electrician calculates for the run length).
3. MCB of the correct rating plus an RCCB/RCD of 30 mA, at least Type A (Type B, or a charger with built-in DC leakage detection, for wall boxes).
4. Proper earthing to the flat’s earth or a new earth pit, with earth resistance recorded at completion.
5. Surge protection device where the electrician advises.
6. A lockable isolator switch within reach of the charger, clearly labelled with the flat number.
7. Socket or wall box at least 800 mm above floor, IP54 or better if exposed to rain (IPX4 minimum), protected from vehicle impact.
8. Cable run in metal conduit or GI trunking fixed to walls or ceiling, never across driveways or floors, never through other residents’ parking. Route approved by the society.
9. Charging lead no longer than 5 m and never left lying across the driveway.

**Not allowed**

- Extension cords, multi-plug adaptors, household 6 A sockets or loose wires for charging.
- Charging from a flat and running a lead down through windows, balconies or stairwells.
- Taking removable two-wheeler batteries into lifts, or charging them inside flats, staircases, lift lobbies or shafts [committee to confirm, see section 6].
- Any work on the society’s main panels, meters or rising mains by the resident’s electrician.

## 5. Load management and power capacity

The society will cap total EV charging load per block at [__] kW until a load study shows more is safe, because overload, not the charger itself, is the main cause of overheating at shared cables and panels.

**Why it matters:** one 7.4 kW car charger draws about 32 A for 6 to 8 hours, roughly what three or four air-conditioners draw together. Ten cars charging at night on one block add about 74 kW, often on cables and transformers sized years before EVs.

**Rules**

1. **Load study first:** within [3] months of adopting this policy, the committee will get a licensed electrical consultant to record each block’s transformer or feeder rating, the rising main capacity and the peak night load, and set a safe EV allowance per block. Until then, the interim cap above applies.
2. **Flat sanctioned load:** a resident whose sanctioned load is below the charger rating plus their normal peak load must apply to the discom for extra load before installing. The society may ask for the latest bill showing sanctioned load.
3. **First come, first approved:** approvals are counted against the block’s EV allowance in order of complete applications. Existing chargers declared under section 9 are counted first.
4. **Smart or scheduled charging:** wall boxes must have a current limit set to the approved value. Where the block is near its cap, the committee may require charging only between [11 PM and 6 AM], or staggered slots, or a load-sharing controller across chargers.
5. **Daytime solar hours:** residents are encouraged to charge two-wheelers between 11 AM and 5 PM, when grid tariffs are lower (section 2) and night load is spared.
6. **Upgrades:** if demand exceeds the allowance, the committee will cost an upgrade (new feeder, panel or transformer augmentation with the discom) and propose how EV users share it [decide: EV users only, or all members].
7. **Monitoring:** the society electrician records panel and cable temperatures on each block’s main board [quarterly], using a thermal gun or camera, and reports any hotspot to the committee within 24 hours.

**Load register:** the committee keeps a sheet of every charger (block, flat, rating, supply source, approved hours) built from Annexure A, totalled by block against the allowance.

## 6. Fire and electrical safety

Only approved chargers, original or AIS-156 compliant batteries and supervised charging spots are allowed, and every parking area with chargers will have extinguishers, a main isolation switch and a posted emergency plan.

**Resident duties**

- Use only the vehicle maker’s charger or a certified wall box; no local or modified chargers.
- No modified, swollen, damaged, water-soaked or non-original batteries. A vehicle that has been in floodwater or an accident must not be charged until a service centre clears it.
- Removable two-wheeler batteries may be charged only at the approved socket in the resident’s own parking [or: inside the flat on the maker’s charger, never in lifts, staircases, lobbies or common corridors; committee to choose].
- Stop charging and report at once if the plug, socket or cable is hot, discoloured, smells of burning or sparks.
- Keep 1 m around the charger clear of fuel cans, paint, cartons, cloth and other combustibles.
- Do not leave a two-wheeler charging overnight unattended if it has no automatic cut-off [committee to decide].
- Fit the cover on outdoor sockets and keep the charging lead off the floor when not in use.

**Society duties**

1. **Extinguishers:** at least one 6 kg ABC dry powder or CO2 extinguisher per [10] charging points, within 15 m of every charger, with annual refilling and a log.
2. **Main isolation:** an emergency switch for each block’s EV feeder or parking distribution board, clearly marked and reachable without entering the parking, so power can be cut in one move.
3. **Detection:** smoke or heat detectors in covered or stilt parking where chargers are clustered [check feasibility and cost].
4. **Signage:** “EV charging” signs, the emergency procedure, isolation switch location and fire brigade number (101 / 112) at each parking entrance.
5. **Access:** fire tender access and driveways kept clear; no charger that blocks an escape route or a fire hydrant.
6. **Basement or enclosed parking:** if any block has a basement, new chargers there need a separate safety review because ventilation and fire spread are harder to control; national building rules on basement EV charging are being revised (Business Today, 26 May 2026).
7. **Training:** security guards and housekeeping staff trained once a year in the fire procedure and the isolation switch.

**If there is a fire**

1. Shout “Fire” and move people away. Keep at least 15 m back; battery smoke is toxic.
2. Cut power at the isolation switch if it is safe to reach.
3. Call 101 (fire) or 112, and the security desk. Tell them it is an electric vehicle.
4. An extinguisher can be used only on a small fire at the socket, cable or charger, before the battery is burning.
5. Do not try to fight a burning vehicle battery with an extinguisher. Lithium-ion fires can flare, release gas and reignite hours later; only the fire brigade, with large volumes of water, should handle them (EVreporter).
6. Do not restart charging in that area until the society electrician has inspected it in writing.

## 7. Billing, shared chargers, insurance and liability

Each resident pays for every unit their vehicle uses and is responsible for their own charger; the society bears no cost for private charging.

**Billing**

- Chargers on the flat’s own meter or a discom EV meter are billed directly by the discom. The society charges nothing for power.
- Chargers on a society sub-meter are read on the [1st] of each month and billed at the society’s average cost per unit on that feeder plus [__]% for losses and admin, added to the maintenance bill.
- Any unauthorised use of common power is billed at [2x] the commercial rate from the date of installation (or the last inspection, if unknown), plus the penalty in section 8.

**Shared (common) charger option**

The committee may install one or more shared chargers in visitor or common parking, on a separate LT EV connection (Rs 4.10 per unit plus Rs 25 a month fixed under the GERC tariff from 1 Apr 2026). Use would be booked by slot and billed per unit through an app or RFID card at Rs [__] per unit, so the charger pays for itself. This suits residents without a safe cable route to their own parking. Installation by a charge point operator at no capital cost to the society is an option to explore.

**Insurance and liability**

- The resident owns the charger and is liable for any damage, injury or fire caused by their charger, wiring or vehicle while charging.
- Residents are strongly advised to add the charger and wiring to their home insurance and to keep valid vehicle insurance.
- The society will ask its building insurer to confirm, in writing, that EV charging in parking does not affect cover, and will add a public liability or fire extension if needed [cost to be shared by EV users: decide].
- Approval by the society is a safety check only. It does not make the society liable for the charger’s design or the installer’s work.

## 8. Inspection, maintenance, incidents and penalties

Every charger is inspected once a year by the society electrician, and any unsafe or unapproved charger is disconnected until fixed.

**Inspection and maintenance**

- **Annual audit** each [month] covering: RCD trip test, earth resistance, cable and socket condition, conduit fixing, signage, extinguisher dates, and whether the rating and supply match the register. Cost: Rs [___] per charger, paid by the owner.
- **Spot checks** at any time with 24 hours’ notice, or at once if smoke, heat or tripping is reported.
- Residents keep their charger and wiring in good order and get any defect fixed within [7] days of notice.
- Records of each inspection are kept for at least 7 years, in line with the CEA periodic-testing rule cited in section 2.

**Incidents**

- Any spark, burning smell, repeated tripping, overheating, battery swelling or fire must be reported to the security desk and the committee immediately.
- The charger is isolated until the society electrician clears it in writing.
- The committee records each incident (date, flat, cause, action) and reviews the pattern at its next meeting.

**Penalties** (amounts for the committee to fix)

| Breach | Action |
|---|---|
| Charger installed without approval | Notice to apply within [15] days; if not, disconnection and Rs [____] fine |
| Power taken from the common supply | Disconnection at once, recovery of units at 2x rate (section 7), Rs [____] fine |
| Extension cord, adaptor or unsafe wiring | Disconnection until fixed, Rs [____] fine |
| Charging batteries in lifts, lobbies or stairs | Warning, then Rs [____] per repeat |
| Not fixing a defect after notice | Disconnection, Rs [____] fine |
| Repeat breach within 12 months | Approval cancelled; charger removed at owner’s cost |

Fines are added to the maintenance bill. The resident may appeal in writing to the committee within [15] days; the committee’s decision after hearing them is final, subject to the society’s bye-laws.

## 9. Existing chargers: declaration and regularisation

Every resident who already charges an EV in the society, by any method, must file the declaration in Annexure A by [deadline date], with no penalty for declaring on time.

1. **Who declares:** anyone who charges a car, scooter, bike or e-rickshaw anywhere in Serenity Space, including portable chargers in a flat socket and removable batteries charged at home. Residents with no EV can skip the form [or: tick “No EV” so the register is complete; committee to decide].
2. **Amnesty:** chargers declared by the deadline are regularised without a fine, even if installed without approval, as long as defects are fixed.
3. **Inspection:** the society electrician inspects each declared charger within [30] days of the deadline and gives a written result: Approved, Approved after fixes (with a list and a [30]-day deadline), or Not permitted.
4. **Common-supply cases:** a charger found on common power is moved to the resident’s own supply within [30] days. Units used are estimated from the charger rating and usual hours given in the form and billed at the normal sub-meter rate (not the penalty rate) if declared on time.
5. **Load counting:** regularised chargers are counted first against each block’s EV allowance (section 5).
6. **After the deadline:** any undeclared charger found later is treated as unapproved under section 8.

**What the committee gets:** a complete register of chargers by block, with rating, supply source, safety items and monthly units, so it can see total EV load and power use for the first time.

## 10. Tenants, sale or transfer, and policy review

The flat owner stays answerable for any charger at their flat, whoever uses it.

**Tenants**

- A tenant may apply only with the owner’s written consent attached to the form.
- The owner and tenant are jointly liable for bills, fines and damage.
- On vacating, the tenant either leaves the charger (with the owner’s consent) or removes it and restores the wall and conduit, with the society electrician confirming safe disconnection.

**Sale or transfer of the flat**

- The society’s NOC for transfer will list any approved charger.
- The buyer takes over the approval and duties by signing a fresh undertaking within [30] days; otherwise the charger is isolated.
- If the charger is removed, the circuit is made safe and capped by a licensed electrician.

**Change of parking or vehicle**

- A new parking allotment, a bigger charger, or a switch from two-wheeler to car needs a fresh application.

**Review of this policy**

- The committee reviews this policy every [12] months, after any EV fire or serious incident in the society, and whenever central or Gujarat rules change.
- Changes take effect after committee approval [and general body ratification if the bye-laws require it], with [30] days’ notice to residents.
- This policy comes into force on [date of adoption].

## 11. Decisions for the committee

Four choices shape the whole policy; the rest of the blanks in square brackets follow from them.

| Decision | Options | Suggested starting point |
|---|---|---|
| Interim EV load cap per block (section 5) | Fixed kW per block until the load study, or no new car chargers until the study | A cap of about [20] kW per block, reviewed once the consultant reports |
| Declaration deadline (section 9) | 30, 45 or 60 days from circulation | 45 days, so residents travelling over the holidays can still file |
| Fees and deposit (section 3) | Scrutiny fee, refundable deposit, annual inspection fee | Fee and deposit set to cover the electrician’s visits, not to raise money |
| Removable battery charging (sections 4 and 6) | Only in own parking, or inside the flat on the maker’s charger | Allowed inside the flat on the maker’s charger only; never in lifts, stairs or lobbies |

**Also to settle:** the penalty amounts (section 8), whether to pursue a shared charger (section 7), and who pays for any electrical upgrade (section 5).

## Annexure A: Resident EV charger declaration form

Every resident who charges an EV in Serenity Space fills one form per vehicle, for a new application or to declare a charger already in use, and returns it to the society office by [deadline date].

**Purpose of this form**

- New installation (approval request)
- Existing charger (retrospective declaration)
- Change (new parking, vehicle or charger)

**Part 1: Resident details**

| Field | Answer |
|---|---|
| Block and flat number |  |
| Name of applicant |  |
| Owner or tenant |  |
| Owner’s name (if tenant) |  |
| Mobile number |  |
| Email |  |
| Parking slot number |  |
| Parking type (open / stilt / covered / basement) |  |

**Part 2: Vehicle details**

| Field | Answer |
|---|---|
| Vehicle type (2-wheeler / 3-wheeler / car) |  |
| Make and model |  |
| Registration number |  |
| Battery capacity (kWh), if known |  |
| Removable battery? (Yes / No) |  |
| Where is the battery charged? (own parking / inside flat / other) |  |

**Part 3: Charger details**

| Field | Answer |
|---|---|
| Charger type (portable / fixed socket / AC wall box) |  |
| Make and model |  |
| Power rating (kW) or current (A) |  |
| Single-phase or three-phase |  |
| Certification (IS 17017 / IEC 61851 / vehicle maker’s original) |  |
| Smart charger with scheduling? (Yes / No) |  |
| Date installed (existing chargers) |  |

**Part 4: Power supply**

- Own flat meter, dedicated circuit
- Separate discom EV meter (consumer no.: ________ )
- Society sub-meter
- Common supply / common socket
- Not sure

| Field | Answer |
|---|---|
| Flat’s discom consumer number |  |
| Flat’s sanctioned load (kW, from bill) |  |
| Extra load applied for or sanctioned? (Yes / No / Not needed) |  |

**Part 5: Usage**

| Field | Answer |
|---|---|
| Usual charging start and end time |  |
| Charging days per week |  |
| Estimated units per month (kWh), if known |  |

**Part 6: Installer**

| Field | Answer |
|---|---|
| Electrician or company name |  |
| Electrical licence number |  |
| Phone |  |
| Installation date |  |

**Part 7: Safety items present** (tick all that apply)

- RCCB / RCD (30 mA) on the charger circuit
- MCB of correct rating
- Proper earthing
- Dedicated circuit (no other load)
- Lockable isolator switch near charger
- Weatherproof socket or wall box (IP54 or better)
- Cable in conduit or trunking, fixed to wall or ceiling
- No extension cord or adaptor used
- Socket at least 800 mm above floor

**Part 8: Attachments**

- Photo of charger or socket
- Photo of cable route
- Photo of distribution board showing MCB and RCCB
- Charger datasheet or invoice
- Electrician’s licence copy and test report (earth resistance, RCD trip)
- Latest electricity bill showing sanctioned load
- Owner’s consent letter (tenants only)

**Part 9: Undertaking**

I confirm the details above are correct. I have read the Serenity Space EV Charging Policy and agree to follow it. I will not draw power from the common supply, will allow inspection by the society electrician, will fix any defect within the notice period, and accept responsibility for damage caused by my charger, wiring or vehicle while charging.

|  |  |
|---|---|
| Signature of applicant |  |
| Signature of owner (if tenant) |  |
| Date |  |

**For office use**

| Field | Entry |
|---|---|
| Register number |  |
| Date received |  |
| Inspected by / date |  |
| RCD trip test / earth resistance |  |
| Result (Approved / Approved after fixes / Not permitted) |  |
| Fixes required and deadline |  |
| Counted against block load allowance (kW) |  |
| Committee member sign-off |  |
$pol$) on conflict (id) do nothing;

-- estimated monthly units: the resident's own figure, else kW x usual charging hours x 30 days
create or replace function public.evc_est_kwh(c public.evc_chargers) returns numeric
language sql stable set search_path = public as $$
  select round(coalesce(c.monthly_units,
    c.kw * least(24, coalesce(case when c.charge_from is not null and c.charge_to is not null
                                   then extract(epoch from ((c.charge_to - c.charge_from) + case when c.charge_to <= c.charge_from then interval '24 hours' else interval '0' end)) / 3600 end,
                              (select default_hours from public.evc_config where id = 1))) * 30), 1)
$$;
revoke all on function public.evc_est_kwh(public.evc_chargers) from public, anon, authenticated;

create or replace function public.evc_row(c public.evc_chargers, p_logs boolean) returns jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(c) || jsonb_build_object('est_kwh', public.evc_est_kwh(c),
    'log', case when p_logs then (select coalesce(jsonb_agg(jsonb_build_object('at', l.at, 'action', l.action, 'note', l.note, 'by_name', l.by_name) order by l.at), '[]') from public.evc_log l where l.charger_id = c.id) end)
$$;
revoke all on function public.evc_row(public.evc_chargers, boolean) from public, anon, authenticated;

create or replace function public.evc_pilot() returns boolean language sql stable security definer set search_path = public as $$
  select public.unit_pilot_ok((select pilot_flats from public.evc_config where id = 1))
$$;
revoke all on function public.evc_pilot() from public, anon, authenticated;

create or replace function public.evc_my_name() returns text language sql stable security definer set search_path = public as $$
  select coalesce((select name from public.admins where user_id = auth.uid()), (select name from public.ev_profiles where user_id = auth.uid()), 'Resident')
$$;
revoke all on function public.evc_my_name() from public, anon, authenticated;

-- residents: policy, settings, my verified flat(s) and that flat's chargers
create or replace function public.evc_res_home() returns json
language plpgsql stable security definer set search_path = public as $$
declare c public.evc_config;
begin
  if not public.evc_pilot() then return json_build_object('pilot_ok', false); end if;
  select * into c from public.evc_config where id = 1;
  return json_build_object('pilot_ok', true, 'server_now', now(),
    'cfg', json_build_object('points_per_flat', c.points_per_flat, 'points_confirmed', c.points_confirmed, 'inspection_fee', c.inspection_fee,
                             'default_hours', c.default_hours, 'policy_md', c.policy_md, 'policy_version', c.policy_version, 'policy_updated_at', c.policy_updated_at),
    'units', (select coalesce(json_agg(k order by k), '[]') from public.acc_my_units() k where k = any(c.pilot_flats)),
    'mine', (select coalesce(json_agg(public.evc_row(x, true) order by x.created_at desc), '[]') from public.evc_chargers x
              where public.acc_unit_key(x.block, x.flat) in (select k from public.acc_my_units() k where k = any(c.pilot_flats))));
end $$;

-- submit a new form, or edit and resubmit one sent back for changes
create or replace function public.evc_submit(p jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare c public.evc_config; r public.evc_chargers; unit text; used int; kwv numeric := (p->>'kw')::numeric; ph text[]; d date := nullif(p->>'installed_on', '')::date; mu numeric := nullif(p->>'monthly_units', '')::numeric;
begin
  if not public.evc_pilot() then raise exception 'EV charging registration is being tested with a few flats right now.' using hint = 'denied'; end if;
  select * into c from public.evc_config where id = 1;
  unit := public.acc_unit_key(p->>'block', p->>'flat');
  if unit is null or unit not in (select k from public.acc_my_units() k where k = any(c.pilot_flats)) then
    raise exception 'You can register a charger only for your own flat, as verified by the committee.' using hint = 'evcUnit'; end if;
  if coalesce((p->>'undertaking')::boolean, false) is not true then raise exception 'Please read the policy and accept the undertaking.' using hint = 'evcUndertaking'; end if;
  if (p->>'policy_version')::int is distinct from c.policy_version then raise exception 'The EV policy was updated. Please read the latest policy and accept the undertaking again.' using hint = 'evcPolicy'; end if;
  if coalesce(p->>'occupant', '') not in ('owner','tenant') or coalesce(p->>'request_type', '') not in ('new','existing') or coalesce(p->>'vehicle_type', '') not in ('2w','3w','car')
     or coalesce(p->>'charger_type', '') not in ('portable','socket','wallbox_1ph','wallbox_3ph') or coalesce(p->>'supply', '') not in ('own_meter','sub_meter','common') then
    raise exception 'Please answer every question in the form.' using hint = 'evcMissing'; end if;
  if length(trim(coalesce(p->>'vehicle_model', ''))) < 2 then raise exception 'Please enter the vehicle make and model.' using hint = 'evcMissing'; end if;
  if kwv is null or kwv <= 0 then raise exception 'Please enter the charger rating in kW.' using hint = 'evcKw'; end if;
  if kwv > 11 then raise exception 'Chargers above 11 kW (and DC fast chargers) are not permitted in own parking under the policy.' using hint = 'evcKw'; end if;
  if p->>'charger_type' = 'wallbox_1ph' and kwv > 7.4 then raise exception 'A single-phase wall box can be at most 7.4 kW.' using hint = 'evcKw'; end if;
  if p->>'charger_type' in ('portable','socket') and kwv > 3.3 then raise exception 'A portable charger or socket is up to 3.3 kW. Choose AC wall box for a higher rating.' using hint = 'evcKw'; end if;
  if p->>'request_type' = 'existing' and d is null then raise exception 'Please enter the date the charger was installed.' using hint = 'evcDate'; end if;
  if d is not null and (d > current_date or d < date '2000-01-01') then raise exception 'Please check the installation date.' using hint = 'evcDate'; end if;
  if mu is not null and (mu < 0 or mu > 3000) then raise exception 'Please check the monthly units.' using hint = 'evcUnits'; end if;
  select coalesce(array_agg(x), '{}') into ph from jsonb_array_elements_text(coalesce(p->'photos', '[]')) x where x like auth.uid()::text || '/%';
  if cardinality(ph) < 1 then raise exception 'Please add at least one photo of the charger or socket.' using hint = 'evcPhoto'; end if;
  if cardinality(ph) > 4 then raise exception 'Please add at most 4 photos.' using hint = 'evcPhoto'; end if;
  perform pg_advisory_xact_lock(hashtext('evc' || unit));
  if nullif(p->>'id', '') is not null then
    select * into r from public.evc_chargers where id = (p->>'id')::uuid for update;
    if r.id is null or public.acc_unit_key(r.block, r.flat) <> unit then raise exception 'Form not found.' using hint = 'denied'; end if;
    if r.status not in ('submitted','changes') then raise exception 'This form has already been decided and cannot be edited.' using hint = 'evcState'; end if;
  end if;
  select count(*) into used from public.evc_chargers where public.acc_unit_key(block, flat) = unit and status in ('submitted','changes','approved') and id is distinct from r.id;
  if used >= c.points_per_flat then raise exception 'Each flat may have % charging point(s) at present. Your flat already has %.', c.points_per_flat, used using hint = 'evcLimit'; end if;
  if r.id is null then
    insert into public.evc_chargers (user_id, block, flat, applicant_name, mobile, occupant, request_type, vehicle_type, vehicle_model, vehicle_no, charger_type, kw, supply, installer, installed_on,
                                     charge_from, charge_to, monthly_units, rccb, earthing, dedicated_circuit, photos, undertaking_at, policy_version, inspection_fee)
    values (auth.uid(), split_part(unit, '-', 1), split_part(unit, '-', 2), (select name from public.ev_profiles where user_id = auth.uid()), (select mobile from public.ev_profiles where user_id = auth.uid()),
            p->>'occupant', p->>'request_type', p->>'vehicle_type', trim(p->>'vehicle_model'), nullif(upper(trim(p->>'vehicle_no')), ''), p->>'charger_type', kwv, p->>'supply', nullif(trim(p->>'installer'), ''), d,
            nullif(p->>'charge_from', '')::time, nullif(p->>'charge_to', '')::time, mu, coalesce((p->>'rccb')::boolean, false), coalesce((p->>'earthing')::boolean, false),
            coalesce((p->>'dedicated_circuit')::boolean, false), ph, now(), c.policy_version, c.inspection_fee)
    returning * into r;
    insert into public.evc_log (charger_id, by_name, action) values (r.id, public.evc_my_name(), 'submitted');
  else
    update public.evc_chargers set occupant = p->>'occupant', request_type = p->>'request_type', vehicle_type = p->>'vehicle_type', vehicle_model = trim(p->>'vehicle_model'),
           vehicle_no = nullif(upper(trim(p->>'vehicle_no')), ''), charger_type = p->>'charger_type', kw = kwv, supply = p->>'supply', installer = nullif(trim(p->>'installer'), ''), installed_on = d,
           charge_from = nullif(p->>'charge_from', '')::time, charge_to = nullif(p->>'charge_to', '')::time, monthly_units = mu, rccb = coalesce((p->>'rccb')::boolean, false),
           earthing = coalesce((p->>'earthing')::boolean, false), dedicated_circuit = coalesce((p->>'dedicated_circuit')::boolean, false), photos = ph,
           undertaking_at = now(), policy_version = c.policy_version, status = 'submitted', updated_at = now()
     where id = r.id returning * into r;
    insert into public.evc_log (charger_id, by_name, action) values (r.id, public.evc_my_name(), 'resubmitted');
  end if;
  return json_build_object('id', r.id, 'app_no', r.app_no, 'status', r.status);
end $$;

create or replace function public.evc_withdraw(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r public.evc_chargers;
begin
  if not public.evc_pilot() then raise exception 'Not allowed.' using hint = 'denied'; end if;
  select * into r from public.evc_chargers where id = p_id for update;
  if r.id is null or public.acc_unit_key(r.block, r.flat) not in (select public.acc_my_units()) then raise exception 'Form not found.' using hint = 'denied'; end if;
  if r.status not in ('submitted','changes') then raise exception 'Only a form waiting for a decision can be withdrawn.' using hint = 'evcState'; end if;
  update public.evc_chargers set status = 'withdrawn', updated_at = now() where id = r.id;
  insert into public.evc_log (charger_id, by_name, action) values (r.id, public.evc_my_name(), 'withdrawn');
end $$;

-- committee
create or replace function public.evc_admin_home() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_view('evc') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return json_build_object('server_now', now(), 'cfg', (select row_to_json(c) from public.evc_config c where id = 1),
    'chargers', (select coalesce(json_agg(public.evc_row(x, true) order by x.created_at desc), '[]') from public.evc_chargers x));
end $$;

create or replace function public.evc_decide(p_id uuid, p_decision text, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare r public.evc_chargers;
begin
  if not public.has_module('evc') then raise exception 'Only the committee can decide.' using hint = 'denied'; end if;
  if p_decision not in ('approved','rejected','changes') then raise exception 'Choose approve, reject or send back.' using hint = 'denied'; end if;
  if p_decision <> 'approved' and nullif(trim(p_note), '') is null then raise exception 'Please write what the resident should know or change.' using hint = 'evcNote'; end if;
  select * into r from public.evc_chargers where id = p_id for update;
  if r.id is null then raise exception 'Form not found.' using hint = 'denied'; end if;
  if r.status <> 'submitted' then raise exception 'Only a submitted form can be decided (this one is %).', r.status using hint = 'evcState'; end if;
  update public.evc_chargers set status = p_decision, committee_note = nullif(trim(p_note), ''), decided_by = auth.uid(), decided_at = now(), updated_at = now() where id = r.id;
  insert into public.evc_log (charger_id, by_name, action, note) values (r.id, public.evc_my_name(), p_decision, nullif(trim(p_note), ''));
end $$;

create or replace function public.evc_settings(p jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare c public.evc_config;
begin
  if not public.has_module('evc') then raise exception 'Only the committee can change EV settings.' using hint = 'denied'; end if;
  select * into c from public.evc_config where id = 1 for update;
  if p ? 'points_per_flat' and ((p->>'points_per_flat')::int not between 1 and 5) then raise exception 'Charging points per flat must be 1 to 5.' using hint = 'evcSet'; end if;
  if p ? 'inspection_fee' and ((p->>'inspection_fee')::numeric < 0 or (p->>'inspection_fee')::numeric <> round((p->>'inspection_fee')::numeric, 2)) then raise exception 'Inspection charge must be zero or more, in rupees and paise.' using hint = 'evcSet'; end if;
  if p ? 'default_hours' and ((p->>'default_hours')::numeric <= 0 or (p->>'default_hours')::numeric > 24) then raise exception 'Default charging hours must be between 0 and 24.' using hint = 'evcSet'; end if;
  if p ? 'policy_md' and length(trim(p->>'policy_md')) < 50 then raise exception 'The policy text looks empty.' using hint = 'evcSet'; end if;
  update public.evc_config set
    points_per_flat = coalesce((p->>'points_per_flat')::int, points_per_flat),
    points_confirmed = coalesce((p->>'points_confirmed')::boolean, points_confirmed),
    inspection_fee = coalesce((p->>'inspection_fee')::numeric, inspection_fee),
    default_hours = coalesce((p->>'default_hours')::numeric, default_hours),
    policy_md = case when p ? 'policy_md' and p->>'policy_md' is distinct from policy_md then p->>'policy_md' else policy_md end,
    policy_version = case when p ? 'policy_md' and p->>'policy_md' is distinct from policy_md then policy_version + 1 else policy_version end,
    policy_updated_at = case when p ? 'policy_md' and p->>'policy_md' is distinct from policy_md then now() else policy_updated_at end,
    updated_at = now(), updated_by = auth.uid()
  where id = 1 returning * into c;
  return json_build_object('policy_version', c.policy_version);
end $$;

do $$ declare f text; begin
  foreach f in array array['evc_res_home()','evc_submit(jsonb)','evc_withdraw(uuid)','evc_admin_home()','evc_decide(uuid,text,text)','evc_settings(jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- photos: private bucket, each resident writes only under their own folder; committee and the same flat read
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('evc', 'evc', false, 5242880, array['image/jpeg','image/png','image/webp']) on conflict (id) do nothing;
create or replace function public.evc_photo_ok(p_name text, p_write boolean) returns boolean
language sql stable security definer set search_path = public as $$
  select case when p_write then split_part(p_name, '/', 1) = auth.uid()::text and public.evc_pilot()
              else split_part(p_name, '/', 1) = auth.uid()::text or public.can_view('evc')
                   or exists (select 1 from public.evc_chargers c where p_name = any(c.photos) and public.acc_unit_key(c.block, c.flat) in (select public.acc_my_units())) end
$$;
revoke all on function public.evc_photo_ok(text, boolean) from public, anon;
grant execute on function public.evc_photo_ok(text, boolean) to authenticated;
create policy evc_insert on storage.objects for insert to authenticated with check (bucket_id = 'evc' and public.evc_photo_ok(name, true));
create policy evc_read on storage.objects for select to authenticated using (bucket_id = 'evc' and public.evc_photo_ok(name, false));
