# Phase 6 — Amenities: switch/pilot, slots, booking rules (capacity, exclusive, limits, guests, advance days, pass, age, dues block, no-show pause),
# fees on the maintenance ledger, cancel cut-off + reversal, self check-in, passes and renewals, door check, closures, approval, committee actions, settings, reports, books — DB tests
import psycopg2, json, uuid, datetime
C = psycopg2.connect(host="/tmp", port=5499, user="postgres", dbname="t"); C.autocommit = True
ok = []
def check(n, c, extra=""): ok.append(bool(c)); print(("PASS " if c else "FAIL ") + n, "" if c else extra)
def owner(q, *a):
    with C.cursor() as cur: cur.execute(q, a); return cur.fetchall() if cur.description else None
def as_(u, q, *a):
    with C.cursor() as cur:
        cur.execute(f"begin; set local role {'anon' if u is None else 'authenticated'}; select set_config('request.jwt.claim.sub', %s, true)", (u or "",)); cur.execute(q, a); r = cur.fetchall() if cur.description else None; cur.execute("commit"); return r
def err(u, q, *a):
    try: as_(u, q, *a); return None
    except Exception as e:
        with C.cursor() as cur: cur.execute("rollback")
        return (e.pgerror or str(e)).split("\n")[0].replace("ERROR:  ", ""), (e.diag.message_hint or ""), (e.diag.message_detail or "")
one = lambda u, q, *a: as_(u, q, *a)[0][0]
o1 = lambda q, *a: owner(q, *a)[0][0]
J = json.dumps
fields = lambda e: {x["f"] for x in json.loads(e[2])} if e and e[2] else set()

SUP, SEC, R1, R2, R3, R4 = [str(uuid.uuid4()) for _ in range(6)]
for i, u in enumerate([SUP, SEC, R1, R2, R3, R4]): owner("insert into auth.users(id,email) values (%s,%s)", u, f"a{i}@x.test")
owner("insert into admins(user_id,name,modules,view_modules,is_super) values (%s,'Biren Shah',array[]::text[],array[]::text[],true)", SUP)
one(SUP, "select acl_assign_save(%s::jsonb)", J({"user_id": SEC, "role_id": "secretary"}))
pid = {}
for u, n, b, f, ro, dob in [(R1, "Kiran Shah", "E", "903", "owner", "1980-01-01"), (R2, "Asha Shah", "E", "903", "family", "1984-01-01"), (None, "Riya Shah", "E", "903", "family", "2016-05-01"), (R3, "Neel Desai", "E", "501", "owner", "1990-01-01"), (R4, "Om Patel", "C", "101", "owner", "1975-01-01"), (SEC, "Akash", "A", "101", "owner", "1985-01-01")]:
    pid[n] = o1("insert into res_people(block,flat,user_id,name,role,relation,status,dob) values (%s,%s,%s,%s,%s,'Self','active',%s) returning id", b, f, u, n, ro, dob)
KIRAN, ASHA, RIYA, AKASH = str(pid["Kiran Shah"]), str(pid["Asha Shah"]), str(pid["Riya Shah"]), str(pid["Akash"])
T = datetime.date.today(); D1 = str(T + datetime.timedelta(days=1)); D2 = str(T + datetime.timedelta(days=2))
B = lambda **k: {"unit": "E-903", "amenity": "tt", "date": D1, "start": "18:00", "people": [KIRAN], **k}

# ---- switch & pilot ----
check("switch off: residents get pilot_ok false", one(R1, "select am_res_home()")["pilot_ok"] is False)
e = err(R1, "select am_book(%s::jsonb)", J(B())); check("switch off: cannot book", e and e[1] == "amPilot", e)
owner("update app_modules set enabled = true where key = 'amen'")
h = one(R1, "select am_res_home()")
check("pilot flat E-903 sees amenities (gym, TT, badminton, box cricket, hall link)", h["pilot_ok"] and [a["id"] for a in h["amenities"]] == ["gym", "tt", "badminton", "boxcricket", "hall"], [a["id"] for a in h.get("amenities", [])])
check("gym has 3 plans", len([a for a in h["amenities"] if a["id"] == "gym"][0]["plans"]) == 3)
check("E-501 (not in pilot) does not", one(R3, "select am_res_home()")["pilot_ok"] is False)
check("committee flat not in the pilot by default (E-903 only)", one(SEC, "select am_res_home()")["pilot_ok"] is False)
owner("update app_pilot set committee_sees = true")
check("committee member's flat is in the pilot when switched in", one(SEC, "select am_res_home()")["pilot_ok"] is True)
check("anon cannot call", err(None, "select am_res_home()") is not None and err(None, "select am_door_check('GYM1')") is not None)
check("internal functions not callable", not o1("select has_function_privilege('authenticated','public.am_slots(text,date)','execute')") and not o1("select has_function_privilege('authenticated','public.am_tick()','execute')"))

# ---- slots ----
sl = one(R1, "select am_day('gym', %s)", D1)["slots"]
check("gym slots from both windows (6 + 7 = 13 one-hour slots)", len(sl) == 13 and sl[0]["start"] == "05:00" and sl[-1]["end"] == "23:00", [s["start"] for s in sl])
check("TT is exclusive: capacity 1", one(R1, "select am_day('tt', %s)", D1)["slots"][0]["cap"] == 1)

# ---- validation ----
e = err(R1, "select am_book(%s::jsonb)", J(B(date=str(T + datetime.timedelta(days=9)), start="", people=[], guests=3)))
check("empty / wrong: date, start, people, guests marked", {"date", "start", "people", "guests"} <= fields(e), e)
e = err(R1, "select am_book(%s::jsonb)", J(B(start="18:30"))); check("a time that is not a slot is refused", fields(e) == {"start"}, e)
e = err(R1, "select am_book(%s::jsonb)", J(B(people=[str(pid['Neel Desai'])]))); check("someone from another flat refused", fields(e) == {"people"}, e)

# ---- book TT (exclusive) ----
b1 = one(R1, "select am_book(%s::jsonb)", J(B()))
fy = o1("select hd_fy()")
check("booked with number SS/AM/<FY>/0001", b1["status"] == "booked" and b1["no"] == f"SS/AM/{fy}/0001", b1)
e = err(R3, "select am_book(%s::jsonb)", J(B(unit="E-501"))); check("not-pilot flat refused", e and e[1] == "amPilot", e)
owner("update am_config set pilot_all = true")
e = err(R3, "select am_book(%s::jsonb)", J(B(unit="E-501", people=[str(pid['Neel Desai'])]))); check("exclusive slot taken: full", fields(e) == {"start"} and "full" in e[0], e)
e = err(R2, "select am_book(%s::jsonb)", J(B(start="19:00", people=[ASHA]))); check("TT 1 booking a day per flat", e and e[1] == "amLimit", e)

# ---- gym: pass required, age, capacity by people ----
G = lambda **k: B(**{"amenity": "gym", "start": "06:00", **k})
e = err(R1, "select am_book(%s::jsonb)", J(G())); check("gym without pass refused with the person's name", fields(e) == {"people"} and "Kiran Shah has no valid gym pass" in e[0], e)
e = err(R1, "select am_pass_buy(%s::jsonb)", J({"plan_id": "", "person_id": ""})); check("pass: plan and person marked", fields(e) == {"plan_id", "person_id"}, e)
plan_m = o1("select id from am_plans where amenity='gym' and months=1"); plan_y = o1("select id from am_plans where amenity='gym' and months=12")
e = err(R1, "select am_pass_buy(%s::jsonb)", J({"plan_id": str(plan_m), "person_id": RIYA})); check("child under 15 cannot get a gym pass", fields(e) == {"person_id"} and "15" in e[0], e)
p1 = one(R1, "select am_pass_buy(%s::jsonb)", J({"plan_id": str(plan_m), "person_id": KIRAN}))
check("monthly pass today to a month later", p1["from"] == str(T) and float(p1["price"]) == 200, p1)
check("pass fee on the maintenance ledger as amenity charge SS/AB/…", o1("select count(*) from mt_entries where kind='amenity' and block='E' and flat='903' and amount=200 and ledger_code='4040' and doc_no like 'SS/AB/%%'") == 1)
p2 = one(R1, "select am_pass_buy(%s::jsonb)", J({"plan_id": str(plan_y), "person_id": KIRAN}))
check("renewal starts the day after the current pass", p2["from"] == str(datetime.date.fromisoformat(p1["to"]) + datetime.timedelta(days=1)), (p1, p2))
g1 = one(R1, "select am_book(%s::jsonb)", J(G(people=[KIRAN])))
check("gym booked with a pass", g1["status"] == "booked")
e = err(R1, "select am_book(%s::jsonb)", J(G(people=[KIRAN, ASHA], start="07:00"))); check("a second person without a pass refused", "Asha Shah has no valid gym pass" in (e or [""])[0], e)
owner("update am_amenities set capacity = 2 where id = 'gym'")
one(SEC, "select am_pass_buy(%s::jsonb)", J({"plan_id": str(plan_m), "person_id": AKASH}))
one(SEC, "select am_book(%s::jsonb)", J(G(unit="A-101", people=[AKASH])))
e = err(SEC, "select am_book(%s::jsonb)", J(G(unit="A-101", people=[AKASH], date=D2, start="06:00", guests=1))); check("gym: guests not allowed (0)", fields(e) == {"guests"}, e)
check("gym slot 06:00 now 2/2 taken", [s for s in one(R1, "select am_day('gym', %s)", D1)["slots"] if s["start"] == "06:00"][0]["left"] == 0)

# ---- fees on slots + cancel ----
owner("update am_amenities set fee_slot = 100, cancel_min = 60 where id = 'badminton'")
bb = one(R1, "select am_book(%s::jsonb)", J(B(amenity="badminton", start="18:00")))
check("paid slot charges ₹100 to the flat", float(bb["fee"]) == 100 and o1("select count(*) from mt_entries where kind='amenity' and ref_id=%s", bb["id"]) == 1)
c = one(R2, "select am_cancel(%s, 'Going out')", bb["id"])
check("family member cancels in time → charge reversed", c["refunded"] and o1("select sum(amount) from mt_entries where ref_id=%s", bb["id"]) == 0)
e = err(R3, "select am_cancel(%s, 'x')", b1["id"]); check("another flat cannot cancel", e and e[1] == "amGone", e)
owner("update am_bookings set on_date = current_date, start_t = (now() at time zone 'Asia/Kolkata')::time + interval '20 minutes', end_t = (now() at time zone 'Asia/Kolkata')::time + interval '80 minutes' where id = %s", b1["id"])
e = err(R1, "select am_cancel(%s, 'late')", b1["id"]); check("cancel inside the cut-off refused", e and e[1] == "amLate", e)

# ---- self check-in and no-show ----
check("check-in opens 10 min before", err(R1, "select am_checkin(%s)", b1["id"])[1] == "amEarly")
owner("update am_bookings set start_t = (now() at time zone 'Asia/Kolkata')::time - interval '5 minutes', end_t = (now() at time zone 'Asia/Kolkata')::time + interval '55 minutes' where id = %s", b1["id"])
check("self check-in inside the slot", one(R1, "select am_checkin(%s)", b1["id"])["status"] == "checked_in")
nb = [one(R1, "select am_book(%s::jsonb)", J(B(amenity="boxcricket", date=str(T + datetime.timedelta(days=d)), start="18:00"))) for d in (1, 2, 3)]
owner("update am_bookings set on_date = current_date - 2 where id = any(%s::uuid[])", [x["id"] for x in nb[:2]])
owner("select am_tick()")
check("tick marks missed bookings as no-show", o1("select count(*) from am_bookings where status='no_show' and amenity='boxcricket'") == 2)
e = err(R1, "select am_book(%s::jsonb)", J(B(amenity="boxcricket", date=str(T + datetime.timedelta(days=5)), start="19:00"))); check("2 no-shows → booking paused", e and e[1] == "amNoshow", e)
check("resident home shows the pause reason", "paused" in (one(R1, "select am_res_home()")["units"][0]["blocks"]["boxcricket"] or {}).get("m", ""))

# ---- dues block (90 days) + committee override ----
owner("insert into acc_maint_uploads(id,month,file_name,rows,billed,received,outstanding) values ('00000000-0000-0000-0000-0000000000a1',date_trunc('month', current_date - 30)::date,'s.xlsx',1,0,0,0)")
owner("insert into acc_maint_rows(upload_id,block,flat,name,billed,received,outstanding,overdue_days) values ('00000000-0000-0000-0000-0000000000a1','C','101','Om',1250,0,5000,120)")
e = err(R4, "select am_book(%s::jsonb)", J(B(unit="C-101", amenity="tt", start="08:00", people=[str(pid['Om Patel'])]))); check("dues over 90 days block booking", e and e[1] == "amDues" and "120 days" in e[0], e)
e = err(R4, "select am_pass_buy(%s::jsonb)", J({"plan_id": str(plan_m), "person_id": str(pid['Om Patel'])})); check("…and buying a pass", e and e[1] == "amDues", e)
e = err(SEC, "select am_master(%s::jsonb)", J({"type": "override", "unit": "C-101", "until": str(T + datetime.timedelta(days=200)), "reason": "x"})); check("override: until and reason marked", fields(e) == {"until", "reason"}, e)
one(SEC, "select am_master(%s::jsonb)", J({"type": "override", "unit": "C-101", "until": D2, "reason": "Paid by cheque, clearing"}))
check("after the committee allows it, booking works", one(R4, "select am_book(%s::jsonb)", J(B(unit="C-101", amenity="tt", start="08:00", people=[str(pid['Om Patel'])])))["status"] == "booked")

# ---- door ----
check("door off: app opening refused with a clear reason", one(R1, "select am_door_check('GYM1')")["ok"] is False and "switched off" in one(R1, "select am_door_check('GYM1')")["reason"])
owner("update am_config set door_on = true")
check("no booking now → refused", "No gym booking" in one(R1, "select am_door_check('GYM1')")["reason"])
owner("update am_bookings set on_date = current_date, start_t = (now() at time zone 'Asia/Kolkata')::time + interval '8 minutes', end_t = (now() at time zone 'Asia/Kolkata')::time + interval '68 minutes' where id = %s", g1["id"])
r = one(R1, "select am_door_check('GYM1')")
check("booking starts in 8 min (opens 10 min early) → opens and checks in", r["ok"] and o1("select status from am_bookings where id=%s", g1["id"]) == "checked_in", r)
check("family member without the pass is not let in on Kiran's booking", one(R2, "select am_door_check('GYM1')")["ok"] is False)
check("committee can always open", one(SEC, "select am_door_check('GYM1')")["ok"] is True)
check("every try is logged", o1("select count(*) from am_door_log") >= 4)

# ---- closures ----
e = err(SEC, "select am_master(%s::jsonb)", J({"type": "closure", "amenity": "tt", "from": D1 + "T10:00:00+05:30", "to": D1 + "T09:00:00+05:30", "reason": ""})); check("closure: end after start, reason", fields(e) == {"to", "reason"}, e)
one(SEC, "select am_master(%s::jsonb)", J({"type": "closure", "amenity": "badminton", "from": D2 + "T00:00:00+05:30", "to": D2 + "T23:59:00+05:30", "reason": "Court repainting"}))
check("closed slots shown with the reason", all(s["closed"] == "Court repainting" for s in one(R1, "select am_day('badminton', %s)", D2)["slots"]))
e = err(R1, "select am_book(%s::jsonb)", J(B(amenity="badminton", date=D2, start="18:00"))); check("cannot book a closed slot", "Court repainting" in (e or [""])[0], e)

# ---- approval ----
owner("update am_amenities set approval = true where id = 'badminton'")
pa = one(R1, "select am_book(%s::jsonb)", J(B(amenity="badminton", date=D1, start="19:00")))
check("approval needed → pending, committee alerted", pa["status"] == "pending" and o1("select count(*) from notif_inbox where user_id=%s and title_en like '%%Booking to approve%%'", SEC) >= 1)
e = err(SEC, "select am_admin_act(%s,'reject','no')", pa["id"]); check("reject needs a reason", e and e[1] == "amReason", e)
check("approve", one(SEC, "select am_admin_act(%s,'approve',null)", pa["id"])["status"] == "booked")
e = err(R1, "select am_admin_act(%s,'cancel','test test')", pa["id"]); check("resident cannot use committee actions", e and e[1] == "denied", e)

# ---- settings & amenity editing ----
e = err(SEC, "select am_save(%s::jsonb)", J({"id": "Swim Pool", "name": "", "kind": "slot", "windows": [{"from": "10:00", "to": "09:00"}], "slot_min": 5, "capacity": 0, "per_day": 3, "per_week": 2, "advance_days": 120, "ledger_code": "1000"}))
check("amenity form: id, name, windows, slot, capacity, week limit, advance, account marked", {"id", "name", "windows", "slot_min", "capacity", "per_week", "advance_days", "ledger_code"} <= fields(e), e)
one(SEC, "select am_save(%s::jsonb)", J({"id": "swimming", "name": "Swimming pool", "kind": "slot", "windows": [{"from": "06:00", "to": "09:00"}], "slot_min": 45, "capacity": 15, "per_day": 1, "per_week": 7, "advance_days": 1, "fee_guest": 50, "guests_max": 2, "ledger_code": "4110", "min_age": 8}))
check("new amenity with 45-minute slots (4 slots 06:00–09:00)", len(one(R1, "select am_day('swimming', %s)", D1)["slots"]) == 4)
gw = one(R1, "select am_book(%s::jsonb)", J(B(amenity="swimming", start="06:00", people=[KIRAN, ASHA], guests=2)))
check("guest fee 2 × ₹50 charged; people counted 2 + 2 guests", float(gw["fee"]) == 100 and [s for s in one(R1, "select am_day('swimming', %s)", D1)["slots"] if s["start"] == "06:00"][0]["taken"] == 4)
e = err(R1, "select am_book(%s::jsonb)", J(B(amenity="swimming", start="06:45", people=[RIYA]))); check("min age 8 is fine for a 10-year-old? (Riya is 10)", e is None or "8" not in e[0], e)
e = err(SEC, "select am_master(%s::jsonb)", J({"type": "settings", "door_on": True})); check("only super admin switches the door on", fields(e) == {"door_on"}, e)
e = err(SEC, "select am_master(%s::jsonb)", J({"type": "settings", "pilot_flats": ["Z-9"]})); check("pilot flat checked", fields(e) == {"pilot_flats"}, e)
e = err(R1, "select am_save(%s::jsonb)", J({"id": "x1", "name": "X"})); check("residents cannot edit amenities", e and e[1] == "denied", e)

# ---- committee screens & reports ----
ah = one(SEC, "select am_admin_home(null)")
check("admin home: amenities, bookings, passes, closures, KPIs", len(ah["amenities"]) == 6 and len(ah["bookings"]) >= 5 and len(ah["passes"]) >= 3 and ah["kpi"]["passes"] >= 2, ah["kpi"])
rp = one(SEC, "select am_report(%s,%s)", str(T - datetime.timedelta(days=7)), str(T + datetime.timedelta(days=7)))
check("report: per amenity usage, by hour, flats, passes, door log", all(k in rp for k in ["by_amenity", "by_hour", "top_flats", "passes", "bookings", "door"]) and any(x["noshow"] == 2 for x in rp["by_amenity"]))
e = err(R1, "select am_admin_home(null)"); check("residents cannot open the committee screen", e and e[1] == "denied", e)

# ---- books: amenity income to its account ----
owner("update app_modules set enabled = true where key = 'mpay'")
v = one(SUP, "select mt_post_books(%s)", str(datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=5, minutes=30))).date()))
lg = lambda code: float(o1("select coalesce(sum(cr) - sum(dr), 0) from acc_voucher_lines l join acc_ledgers g on g.id = l.ledger_id where voucher_id=%s and g.code=%s", v["voucher_id"], code))
check("daily voucher: gym passes to 4040 Gym fees", v["posted"] and lg("4040") == 200 + 2400 + 200, (v, lg("4040")))
check("4110: swimming guest fees ₹100 + approved badminton ₹100; cancelled badminton fee nets to 0", lg("4110") == 200, lg("4110"))
check("receivable 1200 debited with the same total", -lg("1200") == 200 + 2400 + 200 + 200)

# ---- committee home card ----
owner("update app_modules set enabled = true where key = 'cshell'"); owner("update cshell_config set users = array[%s]::uuid[]", SUP)
hh = one(SUP, "select cshell_home()")
check("committee home: amenities card", any(x.get("key") == "amen" for x in hh["nums"]), hh["nums"])
print(f"\n{sum(ok)}/{len(ok)} passed")
