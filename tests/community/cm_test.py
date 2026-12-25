# Phase 9 — Parking (slots, zones, allotment limits, stickers, requests, guard lookup, vehicle round), community (groups, buy / sell, pets with
# vaccination reminders, local services ratings), MIS (monthly build, office bearers only, auto report on the 2nd) — DB tests
import psycopg2, json, uuid, datetime
C = psycopg2.connect(host="/tmp", port=5499, user="postgres", dbname="t"); C.autocommit = True
ok = []
def check(n, c, extra=""): ok.append(bool(c)); print(("PASS " if c else "FAIL ") + n, "" if c else extra)
def owner(q, *a):
    with C.cursor() as cur: cur.execute(q, a); return cur.fetchall() if cur.description else None
def as_(u, q, *a):
    with C.cursor() as cur:
        cur.execute(f"begin; set local role {'anon' if u is None else 'authenticated'}; select set_config('request.jwt.claim.sub', %s, true), set_config('request.jwt.claims', %s, true)", (u or "", json.dumps({"sub": u} if u else {})))
        cur.execute(q, a); r = cur.fetchall() if cur.description else None; cur.execute("commit"); return r
def err(u, q, *a):
    try: as_(u, q, *a); return None
    except Exception as e:
        with C.cursor() as cur: cur.execute("rollback")
        return (e.pgerror or str(e)).split("\n")[0].replace("ERROR:  ", ""), (e.diag.message_hint or ""), (e.diag.message_detail or "")
one = lambda u, q, *a: as_(u, q, *a)[0][0]
o1 = lambda q, *a: owner(q, *a)[0][0]
J = json.dumps
fields = lambda e: {x["f"] for x in json.loads(e[2])} if e and e[2] else set()
today = o1("select (now() at time zone 'Asia/Kolkata')::date")

SUP, CHR, TRE, SEC, FAC, R1, R2, R3, GRD, HKS, BR = [str(uuid.uuid4()) for _ in range(11)]
for i, u in enumerate([SUP, CHR, TRE, SEC, FAC, R1, R2, R3, GRD, HKS, BR]): owner("insert into auth.users(id,email) values (%s,%s)", u, f"c{i}@x.test")
owner("insert into admins(user_id,name,modules,view_modules,is_super) values (%s,'Biren Shah',array[]::text[],array[]::text[],true)", SUP)
for u, r in [(CHR, "chairman"), (TRE, "treasurer"), (SEC, "secretary"), (FAC, "facility")]: one(SUP, "select acl_assign_save(%s::jsonb)", J({"user_id": u, "role_id": r}))
one(SUP, "select acl_assign_save(%s::jsonb)", J({"user_id": BR, "role_id": "block_rep", "block": "E"}))
owner("insert into guards(id, code, name, role, active) values (%s,'G1','Ramesh','guard',true),(%s,'H1','Lata','hk_supervisor',true)", GRD, HKS)
for u, n, b, f, ro in [(R1, "Kiran Shah", "E", "903", "owner"), (R2, "Asha Shah", "E", "903", "family"), (R3, "Neel Desai", "E", "501", "owner"), (CHR, "Biren Shah", "A", "101", "owner")]:
    owner("insert into res_people(block,flat,user_id,name,role,relation,status,mobile) values (%s,%s,%s,%s,%s,'Self','active','9876500001')", b, f, u, n, ro)
owner("insert into society_flats(block,flat,bhk) values ('E','903','3 BHK'),('E','501','3 BHK'),('A','101','2 BHK') on conflict (block,flat) do update set bhk = excluded.bhk")

# ---- access & switches ----
check("switches start off; residents see nothing", one(R1, "select cm_res_home()")["parking"] is None and one(R3, "select cm_res_home()")["pilot_ok"] is False)
for k in ("parking", "groups", "classifieds", "pets", "svc"): owner("update app_modules set enabled = true where key = %s", k)
h = one(R1, "select cm_res_home()")
check("E-903 pilot sees all five sections; E-501 none", all(h[k] is not None for k in ("parking", "groups", "ads", "pets", "svc")) and one(R3, "select cm_res_home()")["pilot_ok"] is False)
check("committee flat not in the residents' pilot", one(CHR, "select cm_res_home()")["pilot_ok"] is False)
check("anon blocked; internal hidden", err(None, "select cm_res_home()") is not None and not o1("select has_function_privilege('authenticated','public.mis_build(date)','execute')") and not o1("select has_function_privilege('authenticated','public.cm_tick()','execute')"))
check("role editor: parking and community modules", {"parking", "community"} <= set(o1("select acl_std()")))

# ---- parking: vehicles ----
e = err(R1, "select pk_vehicle_save(%s::jsonb)", J({"type": "jet", "number": "12"})); check("vehicle form: type and number marked", {"type", "number"} <= fields(e), e)
v1 = one(R1, "select pk_vehicle_save(%s::jsonb)", J({"type": "car", "number": "gj 01 ab 1234"}))["id"]
check("number cleaned to GJ01AB1234 and a sticker request made", o1("select number from res_vehicles where id=%s", v1) == "GJ01AB1234" and o1("select count(*) from pk_requests where vehicle_id=%s and kind='sticker'", v1) == 1)
e = err(R2, "select pk_vehicle_save(%s::jsonb)", J({"type": "car", "number": "GJ01AB1234"})); check("duplicate number refused", fields(e) == {"number"}, e)
tws = [one(R1, "select pk_vehicle_save(%s::jsonb)", J({"type": "scooter", "number": f"GJ01CD{1000 + i}"}))["id"] for i in range(4)]
e = err(R1, "select pk_vehicle_save(%s::jsonb)", J({"type": "bike", "number": "GJ01CD2000"})); check("two-wheeler limit 4 per flat", fields(e) == {"type"} and "4" in json.loads(e[2])[0]["m"], e)
e = err(R1, "select pk_request(%s::jsonb)", J({"kind": "extra_slot", "note": "x"})); check("request needs a few words", fields(e) == {"note"})
one(R1, "select pk_request(%s::jsonb)", J({"kind": "extra_slot", "note": "Second car from next month"}))
e = err(R1, "select pk_request(%s::jsonb)", J({"kind": "extra_slot", "note": "Second car from next month"})); check("same request twice refused", fields(e) == {"kind"})

# ---- parking: committee ----
e = err(BR, "select pk_admin_act(%s::jsonb)", J({"action": "slot", "code": "E-001", "kind": "car"})); check("block rep can see, not change parking", e and e[1] == "denied")
check("bulk car slots E-B1-001..010", one(FAC, "select pk_admin_act(%s::jsonb)", J({"action": "bulk", "prefix": "E-B1-", "from": 1, "to": 10, "block": "E", "level": "Basement 1"}))["ok"] and o1("select count(*) from pk_slots where kind='car'") == 10)
e = err(FAC, "select pk_admin_act(%s::jsonb)", J({"action": "slot", "code": "E-B1-001", "kind": "tw"})); check("slot: duplicate code and missing capacity marked", {"code", "capacity"} <= fields(e), e)
z = one(FAC, "select pk_admin_act(%s::jsonb)", J({"action": "slot", "code": "E-TW-1", "kind": "tw", "block": "E", "zone": "Behind E block", "capacity": 2}))["id"]
s1 = o1("select id::text from pk_slots where code='E-B1-001'"); s2 = o1("select id::text from pk_slots where code='E-B1-002'")
e = err(FAC, "select pk_admin_act(%s::jsonb)", J({"action": "allot", "slot_id": s1, "unit": "E903"})); check("allot: flat must be written as E-903", fields(e) == {"unit"})
one(FAC, "select pk_admin_act(%s::jsonb)", J({"action": "allot", "slot_id": s1, "unit": "E-903"}))
check("allotted; car gets the slot code; flat told", o1("select slot from res_vehicles where id=%s", v1) == "E-B1-001" and o1("select count(*) from notif_inbox where tag like 'cm-pk-%%' and user_id=%s", R1) == 1)
e = err(FAC, "select pk_admin_act(%s::jsonb)", J({"action": "allot", "slot_id": s1, "unit": "E-501"})); check("slot already given refused", fields(e) == {"slot_id"})
e = err(FAC, "select pk_admin_act(%s::jsonb)", J({"action": "allot", "slot_id": s2, "unit": "E-903"})); check("over the flat limit needs a reason", fields(e) == {"note"} and "limit" in json.loads(e[2])[0]["m"], e)
one(FAC, "select pk_admin_act(%s::jsonb)", J({"action": "allot", "slot_id": s2, "unit": "E-903", "note": "Second car, approved in meeting"}))
for v in tws[:2]: one(FAC, "select pk_admin_act(%s::jsonb)", J({"action": "zone", "slot_id": z, "vehicle_id": v}))
e = err(FAC, "select pk_admin_act(%s::jsonb)", J({"action": "zone", "slot_id": z, "vehicle_id": tws[2]})); check("two-wheeler zone full (2)", fields(e) == {"slot_id"} and "full" in json.loads(e[2])[0]["m"], e)
one(FAC, "select pk_admin_act(%s::jsonb)", J({"action": "sticker", "vehicle_id": v1, "sticker": "SS-C-0101"}))
check("sticker saved, sticker request done", o1("select sticker from res_vehicles where id=%s", v1) == "SS-C-0101" and o1("select status from pk_requests where vehicle_id=%s and kind='sticker'", v1) == "done")
e = err(FAC, "select pk_admin_act(%s::jsonb)", J({"action": "sticker", "vehicle_id": tws[0], "sticker": "ss-c-0101"})); check("sticker used on another vehicle refused", fields(e) == {"sticker"})
rq = o1("select id::text from pk_requests where kind='extra_slot'")
e = err(FAC, "select pk_admin_act(%s::jsonb)", J({"action": "request", "id": rq, "decision": "rejected"})); check("reject needs a reason", fields(e) == {"reply"})
one(FAC, "select pk_admin_act(%s::jsonb)", J({"action": "request", "id": rq, "decision": "done", "reply": "Slot E-B1-002 given"}))
ph = one(FAC, "select pk_admin_home()")
check("committee home numbers: 10 car slots, 8 free, zone 2/2, 4 vehicles without sticker", ph["kpi"]["car_slots"] == 10 and ph["kpi"]["car_free"] == 8 and ph["kpi"]["tw_used"] == 2 and ph["kpi"]["no_sticker"] == 4, ph["kpi"])
rh = one(R1, "select cm_res_home()")["parking"]
check("resident sees slots, vehicles with zone, requests", {s["code"] for s in rh["slots"]} == {"E-B1-001", "E-B1-002"} and any(v["zone"] and v["zone"].startswith("E-TW-1") for v in rh["vehicles"]) and len(rh["requests"]) >= 2)

# ---- guard: lookup and round ----
check("guard home: parking on for guards, not for housekeeping supervisor", one(GRD, "select pk_guard_home()")["on"] and not one(HKS, "select pk_guard_home()")["on"])
e = err(GRD, "select pk_lookup('GJ')"); check("lookup needs 3+ characters", fields(e) == {"q"})
lk = one(GRD, "select pk_lookup('1234')")
check("lookup by part of the number → flat, slot, sticker, owner first name", lk["vehicles"][0]["unit"] == "E-903" and lk["vehicles"][0]["sticker"] == "SS-C-0101" and lk["vehicles"][0]["owner"] == "Kiran" and "E-B1-001" in lk["vehicles"][0]["car_slots"])
check("lookup by flat E903 lists its vehicles", len(one(GRD, "select pk_lookup('E903')")["flat"]["vehicles"]) == 5)
check("residents cannot use the guard lookup", err(R3, "select pk_lookup('1234')")[1] == "denied")
e = err(GRD, "select pk_round_act(%s::jsonb)", J({"action": "seen", "round_id": str(uuid.uuid4()), "number": "GJ01ZZ9999"})); check("seen before starting refused", e and e[1] == "pkNoRound")
rd = one(GRD, "select pk_round_act(%s::jsonb)", J({"action": "start", "slot": "19:50"}))["round"]
check("start again returns the same open round", one(GRD, "select pk_round_act(%s::jsonb)", J({"action": "start"}))["round"]["id"] == rd["id"])
r_ok = one(GRD, "select pk_round_act(%s::jsonb)", J({"action": "seen", "round_id": rd["id"], "number": "GJ01AB1234", "slot_id": s1}))
r_wr = one(GRD, "select pk_round_act(%s::jsonb)", J({"action": "seen", "round_id": rd["id"], "number": "GJ01AB1234", "slot_id": o1("select id::text from pk_slots where code='E-B1-005'")}))
r_ns = one(GRD, "select pk_round_act(%s::jsonb)", J({"action": "seen", "round_id": rd["id"], "number": "GJ01CD1003"}))
r_un = one(GRD, "select pk_round_act(%s::jsonb)", J({"action": "seen", "round_id": rd["id"], "number": "gj-18-xy-4321", "place": "Near gate 2"}))
check("round marks: own slot ok, other slot wrong place, no sticker, unknown", (r_ok["result"], r_wr["result"], r_ns["result"], r_un["result"]) == ("ok", "wrong_place", "no_sticker", "unknown"), (r_ok, r_wr, r_ns, r_un))
fin = one(GRD, "select pk_round_act(%s::jsonb)", J({"action": "finish", "round_id": rd["id"]}))["round"]
check("finish: counts and committee told", fin["counts"] == {"total": 4, "ok": 1, "no_sticker": 1, "wrong_place": 1, "unknown": 1} and o1("select count(*) from notif_inbox where tag=%s and user_id=%s", "pk-round-" + rd["id"], FAC) == 1, fin["counts"])
rd2 = one(GRD, "select pk_round_act(%s::jsonb)", J({"action": "start", "slot": "07:50"}))["round"]
x = one(GRD, "select pk_round_act(%s::jsonb)", J({"action": "seen", "round_id": rd2["id"], "number": "GJ18XY4321"})); check("repeat unknown counted", x["times_unknown"] == 2)
rep = one(SEC, "select pk_rounds_report(30)")
check("report: unknown vehicle with 2 times; wrong / no sticker list", rep["unknown"][0]["number"] == "GJ18XY4321" and rep["unknown"][0]["times"] == 2 and len(rep["wrong"]) == 2)
e = err(FAC, "select pk_admin_act(%s::jsonb)", J({"action": "clear", "number": "GJ18XY4321"})); check("clear needs a note", fields(e) == {"note"})
one(FAC, "select pk_admin_act(%s::jsonb)", J({"action": "clear", "number": "GJ18XY4321", "note": "Guest of E-501, told to park outside"}))
check("cleared unknown leaves the list", one(SEC, "select pk_rounds_report(30)")["unknown"] == [])

# ---- groups ----
e = err(R1, "select cm_group_act(%s::jsonb)", J({"action": "propose", "name": "Yo", "about": "x"})); check("propose: name and about marked", {"name", "about"} <= fields(e))
gp = one(R1, "select cm_group_act(%s::jsonb)", J({"action": "propose", "name": "Morning yoga", "about": "Yoga in the garden at 6:30 am every day", "join_mode": "approval"}))
check("proposed group waits for the committee; proposer is its admin", gp["status"] == "pending" and o1("select role from cm_group_members where group_id=%s", gp["id"]) == "admin")
e = err(R1, "select cm_group_act(%s::jsonb)", J({"action": "join", "group_id": gp["id"]})); check("pending group cannot be joined", e and e[1] == "cmGone")
e = err(SEC, "select cm_admin_act(%s::jsonb)", J({"action": "group_reject", "id": gp["id"]})); check("reject group needs a reason", fields(e) == {"reason"})
one(SEC, "select cm_admin_act(%s::jsonb)", J({"action": "group_approve", "id": gp["id"]}))
g2 = one(SEC, "select cm_admin_act(%s::jsonb)", J({"action": "group", "name": "Senior citizens", "about": "Get-togethers", "join_mode": "open"}))
g2id = o1("select id::text from cm_groups where name='Senior citizens'")
one(R2, "select cm_group_act(%s::jsonb)", J({"action": "join", "group_id": gp["id"]}))
check("approval group: join waits, admin told", o1("select status from cm_group_members where group_id=%s and user_id=%s", gp["id"], R2) == "pending" and o1("select count(*) from notif_inbox where tag=%s and user_id=%s", "cm-g-" + gp["id"], R1) >= 1)
e = err(R2, "select cm_group_act(%s::jsonb)", J({"action": "post", "group_id": gp["id"], "body": "Hello"})); check("pending member cannot post", e and e[1] == "denied")
one(R1, "select cm_group_act(%s::jsonb)", J({"action": "approve", "group_id": gp["id"], "user_id": R2}))
one(R2, "select cm_group_act(%s::jsonb)", J({"action": "post", "group_id": gp["id"], "body": "Tomorrow we start at 6:15"}))
gh = [g for g in one(R1, "select cm_res_home()")["groups"] if g["id"] == gp["id"]][0]
check("members see posts; post notified to others", gh["members"] == 2 and gh["posts"][0]["body"].startswith("Tomorrow") and o1("select count(*) from notif_inbox where tag=%s and user_id=%s and title_en like '👥 Morning%%'", "cm-g-" + gp["id"], R1) >= 1)
check("non-members do not see posts", [g for g in one(R1, "select cm_res_home()")["groups"] if g["id"] == g2id][0]["posts"] is None)

# ---- buy / sell ----
e = err(R1, "select cm_ad_save(%s::jsonb)", J({"kind": "swap", "category": "zz", "title": "ab", "photos": [1, 2, 3, 4, 5]})); check("ad form: kind, category, title, photos marked", {"kind", "category", "title", "photos"} <= fields(e), e)
e = err(R1, "select cm_ad_save(%s::jsonb)", J({"kind": "sell", "category": "furniture", "title": "Sofa set 3+2"})); check("sell needs a price", fields(e) == {"price"})
ad = one(R1, "select cm_ad_save(%s::jsonb)", J({"kind": "sell", "category": "furniture", "title": "Sofa set 3+2", "price": 8000, "details": "Good condition"}))["id"]
check("ad live for 30 days", abs((datetime.datetime.fromisoformat(o1("select expires_at::text from cm_ads where id=%s", ad)) - datetime.datetime.now(datetime.timezone.utc)).days - 29) <= 1)
check("ad hidden outside the pilot (E-501 is not a pilot flat)", one(R3, "select cm_res_home()")["pilot_ok"] is False)
owner("update cm_config set pilot_flats = '{E-903,E-501}'")
e = err(R3, "select cm_ad_act(%s,'report','')", ad); check("report needs a reason", fields(e) == {"msg"})
one(R3, "select cm_ad_act(%s,'interest','Can I see it on Sunday?')", ad)
check("seller told of interest; seller sees who asked", o1("select count(*) from notif_inbox where tag=%s and user_id=%s", "cm-ad-" + ad, R1) == 1 and [a for a in one(R1, "select cm_res_home()")["ads"]["list"] if a["id"] == ad][0]["asks"][0]["unit"] == "E-501")
check("buyer does not see the asks list", [a for a in one(R3, "select cm_res_home()")["ads"]["list"] if a["id"] == ad][0]["asks"] is None)
e = err(R1, "select cm_ad_act(%s,'interest',null)", ad); check("cannot show interest in own post", e and e[1] == "denied")
one(R3, "select cm_ad_act(%s,'report','Price looks like a scam')", ad)
check("report counted for the committee", o1("select reports from cm_ads where id=%s", ad) == 1)
e = err(SEC, "select cm_admin_act(%s::jsonb)", J({"action": "ad_remove", "id": ad})); check("remove post needs a reason", fields(e) == {"reason"})
one(SEC, "select cm_admin_act(%s::jsonb)", J({"action": "ad_remove", "id": ad, "reason": "Duplicate post, already on WhatsApp group"}))
check("removed: seller told, not in the list for others", o1("select status from cm_ads where id=%s", ad) == "removed" and not any(a["id"] == ad for a in one(R3, "select cm_res_home()")["ads"]["list"]))
for i in range(5): one(R1, "select cm_ad_save(%s::jsonb)", J({"kind": "free", "category": "books", "title": f"Old books lot {i}"}))
e = err(R1, "select cm_ad_save(%s::jsonb)", J({"kind": "free", "category": "books", "title": "One more lot"})); check("up to 5 active posts per flat", fields(e) == {"title"})
owner("update cm_ads set expires_at = now() - interval '1 hour' where title = 'Old books lot 0'"); o1("select cm_tick()")
check("tick expires old posts", o1("select status from cm_ads where title='Old books lot 0'") == "expired")

# ---- pets ----
e = err(R1, "select cm_pet_save(%s::jsonb)", J({"name": "", "species": "lion", "dob": "2030-01-01"})); check("pet form: name, species, birth date marked", {"name", "species", "dob"} <= fields(e), e)
pet = one(R1, "select cm_pet_save(%s::jsonb)", J({"name": "Bruno", "species": "dog", "breed": "Labrador", "gender": "male", "friendly": True}))["id"]
e = err(R1, "select cm_pet_save(%s::jsonb)", J({"id": pet, "vax": {"vaccine": "Anti-rabies", "given_on": str(today), "next_due": str(today)}})); check("vaccine: next due after the date given", fields(e) == {"next_due"})
one(R1, "select cm_pet_save(%s::jsonb)", J({"id": pet, "vax": {"vaccine": "Anti-rabies", "given_on": str(today - datetime.timedelta(days=358)), "next_due": str(today + datetime.timedelta(days=7))}}))
check("next due shown", one(R1, "select cm_res_home()")["pets"][0]["next_due"] == str(today + datetime.timedelta(days=7)))
n = o1("select cm_tick()")
check("vaccination reminder 7 days before, once", o1("select count(*) from notif_inbox where tag=%s and user_id=%s", "cm-pet-" + pet, R2) == 1 and o1("select cm_tick()") == 0)
check("guard sees the flat's pets in lookup", one(GRD, "select pk_lookup('E903')")["flat"]["pets"][0]["name"] == "Bruno")
e = err(R3, "select cm_pet_save(%s::jsonb)", J({"id": pet, "name": "X", "species": "dog"})); check("other flats cannot edit the pet", e and e[1] == "cmGone")

# ---- local services ----
owner("insert into gate_staff(id,name,kind,code,trades,status,active) values (%s,'Raju Plumber','Plumber','P001','{plumber}','approved',true),(%s,'Meena Maid','Maid','M001','{maid}','approved',true)", str(uuid.uuid4()), str(uuid.uuid4())); owner("update gate_staff set status='approved' where code in ('P001','M001')")
sv = one(R1, "select cm_res_home()")["svc"]
check("local services lists on-call trades only (plumber, not maid)", [p["name"] for p in sv["people"]] == ["Raju Plumber"] and {t["k"] for t in sv["trades"]} == {"electrician", "plumber", "carpenter", "other"})
pl = sv["people"][0]["id"]
e = err(R1, "select cm_svc_rate(%s, 7, null)", pl); check("rating 1–5 only", fields(e) == {"stars"})
one(R1, "select cm_svc_rate(%s, 4, 'Came on time')", pl)
check("rating saved in the daily-help ratings (shown after the minimum)", o1("select stars from staff_ratings where staff_id=%s and user_id=%s", pl, R1) == 4 and one(R1, "select cm_res_home()")["svc"]["people"][0]["avg_rating"] is None and one(R1, "select cm_res_home()")["svc"]["people"][0]["my_rating"]["stars"] == 4)

# ---- MIS ----
e = err(SEC, "select mis_home(null)"); check("secretary can open MIS", e is None, e)
e = err(FAC, "select mis_home(null)"); check("facility manager cannot open MIS (office bearers only)", e and e[1] == "denied")
mh = one(TRE, "select mis_home(null)")
check("current month built live with all five areas", all(k in mh["data"] for k in ("security", "community", "accounts", "facilities", "operations")) and not any("error" in (mh["data"][k] or {}) for k in ("security", "community", "accounts", "facilities", "operations")), {k: mh["data"].get(k) for k in ("security", "community", "accounts", "facilities", "operations")})
check("security counts the vehicle round unknowns", mh["data"]["security"]["unknown_vehicles"] == 1)
e = err(CHR, "select mis_make(%s, true)", str(today)); check("current month cannot be closed", fields(e) == {"month"})
lm = str((today.replace(day=1) - datetime.timedelta(days=1)).replace(day=1))
x = one(CHR, "select mis_make(%s, true)", lm)
check("last month closed and sent to Chairman, Secretary, Treasurer + super admin (4)", x["sent_to"] == 4 and o1("select count(*) from notif_inbox where tag like 'mis-%%'") == 4 and o1("select count(*) from notif_inbox where tag like 'mis-%%' and user_id=%s", FAC) == 0)
check("saved month opens from the snapshot", one(SEC, "select mis_home(%s)", lm)["saved"]["sent_to"] == 4 and lm in one(SEC, "select mis_home(null)")["months"])

# ---- committee home & settings ----
owner("update app_modules set enabled = true where key = 'cshell'"); owner("update cshell_config set users = array[%s,%s,%s]::uuid[]", SEC, FAC, TRE)
ch = one(SEC, "select cshell_home()")
check("committee home: parking card, moderation item, MIS ready", any(n["key"] == "parking" for n in ch["nums"]) and any(i["key"] == "mis_ready" for i in ch["items"]))
check("facility manager: no MIS item", not any(i["key"] == "mis_ready" for i in one(FAC, "select cshell_home()")["items"]))
e = err(CHR, "select cm_settings(%s::jsonb)", J({"tw_limit": 3})); check("settings: super admin only", e and e[1] == "denied")
e = err(SUP, "select cm_settings(%s::jsonb)", J({"tw_limit": 30, "round_times": ["7:5"], "mis_roles": []})); check("settings: limits, times, roles marked", {"tw_limit", "round_times", "mis_roles"} <= fields(e), e)
c = one(SUP, "select cm_settings(%s::jsonb)", J({"car_limit": {"2 BHK": 1, "3 BHK": 2, "Shop": 0}, "round_times": ["20:00", "08:00"]}))
check("settings saved", c["car_limit"]["3 BHK"] == 2 and c["round_times"] == ["20:00", "08:00"])
print(f"\n{sum(ok)}/{len(ok)} passed")
