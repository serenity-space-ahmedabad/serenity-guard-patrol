# Phase 4 — Gate go-live: committee pilot, new entry types + several flats, night rule, tap-to-call list, frequent passes with days/times,
# parcels with OTP, overstay + parcel reminders, wrong entry, SOS, child exit, material gatepass, utility vehicles, offline sync, reports, settings.
import psycopg2, json, uuid, datetime
C = psycopg2.connect(host="/tmp", port=5499, user="postgres", dbname="t"); C.autocommit = True
ok = []
def check(n, c, extra=""): ok.append(bool(c)); print(("PASS " if c else "FAIL ") + n, "" if c else extra)
def owner(q, *a):
    with C.cursor() as cur: cur.execute(q, a); return cur.fetchall() if cur.description else None
def as_(u, q, *a):
    with C.cursor() as cur:
        cur.execute("begin; set local role authenticated; select set_config('request.jwt.claim.sub', %s, true)", (u,)); cur.execute(q, a); r = cur.fetchall() if cur.description else None; cur.execute("commit"); return r
def err(u, q, *a):
    try: as_(u, q, *a); return None
    except Exception as e:
        with C.cursor() as cur: cur.execute("rollback")
        return (e.pgerror or str(e)).split("\n")[0].replace("ERROR:  ", ""), (e.diag.message_hint or ""), (e.diag.message_detail or "")
one = lambda u, q, *a: as_(u, q, *a)[0][0]
o1 = lambda q, *a: owner(q, *a)[0][0]
J = json.dumps
fields = lambda e: {x["f"] for x in json.loads(e[2])} if e and e[2] else set()
SUP, SEC, R1, R2, T1, X, G, OWN2 = [str(uuid.uuid4()) for _ in range(8)]
for i, u in enumerate([SUP, SEC, R1, R2, T1, X, G, OWN2]): owner("insert into auth.users(id,email) values (%s,%s)", u, f"q{i}@x.test")
owner("insert into admins(user_id,name,modules,view_modules,is_super) values (%s,'Biren Shah',array[]::text[],array[]::text[],true)", SUP)
one(SUP, "select acl_assign_save(%s::jsonb)", J({"user_id": SEC, "role_id": "secretary"}))
owner("insert into guards(id, code, name, role, active) values (%s,'G9','Mahesh guard','guard',true)", G)
for u, n, b, f, ro in [(R1, "Kiran Shah", "E", "903", "owner"), (R2, "Asha Shah", "E", "903", "family"), (T1, "Tina Rao", "E", "902", "tenant"), (OWN2, "Om Owner", "E", "902", "owner"), (SEC, "Akash Sec", "C", "101", "owner"), (X, "Xavier", "A", "101", "owner")]:
    owner("insert into res_people(block,flat,user_id,name,role,relation,status,mobile) values (%s,%s,%s,%s,%s,'Self','active','9825012345')", b, f, u, n, ro)
    owner("insert into ev_profiles(user_id,name,mobile,block,flat) values (%s,%s,'9825012345',%s,%s)", u, n, b, f)
owner("update app_modules set enabled = true where key = 'gate'"); owner("update gate_config set guards_enabled = true, pilot_flats = '{E-903,E-902}', night_block = true, night_from='00:00', night_to='06:00'")
owner("insert into acc_unit_users(user_id,block,flat) values (%s,'E','903'),(%s,'C','101')", R1, SEC)
owner("insert into res_emergency(block,flat,ord,name,relation,mobile) values ('E','903',1,'Uncle','Uncle','9898989898')")
check("committee flat NOT open by default (pilot = E-903 only, 25-Dec)", as_(SEC, "select gate_flat_open('C','101')")[0][0] is False and one(SEC, "select gate_res_home()").get("pilot_ok") is not True)
owner("update app_pilot set committee_sees = true")
check("committee member's own flat (C-101) is open for the gate when committee is switched in", o1("select count(*) from gate_config") == 1 and as_(SEC, "select gate_flat_open('C','101')")[0][0] is True)
check("other resident's flat stays closed", as_(X, "select gate_flat_open('A','101')")[0][0] is False)
check("committee member sees the residents' Gate app", one(SEC, "select gate_res_home()").get("pilot_ok") is True)
# ---- guard entries ----
e = err(G, "select gate_new_visit2(%s::jsonb)", J({"kind": "group", "flats": [], "group_size": 1}))
check("group entry: flats, name, size marked", {"flats", "name", "group_size"} <= fields(e), e)
e = err(G, "select gate_new_visit2(%s::jsonb)", J({"kind": "vehicle", "flats": ["E-903"]})); check("vehicle entry needs the number", fields(e) == {"vehicle"}, e)
e = err(G, "select gate_new_visit2(%s::jsonb)", J({"kind": "guest", "name": "Ravi", "flats": ["Z-1"]})); check("unknown flat refused", fields(e) == {"flats"}, e)
owner("update gate_config set photo_rules = photo_rules || '{\"guest\":\"required\"}'")
e = err(G, "select gate_new_visit2(%s::jsonb)", J({"kind": "guest", "name": "Ravi", "flats": ["E-903"], "mobile": "123"})); check("photo required per type + mobile checked", fields(e) == {"photo", "mobile"}, e)
owner("update gate_config set photo_rules = photo_rules || '{\"guest\":\"optional\"}'")
r = one(G, "select gate_new_visit2(%s::jsonb)", J({"kind": "group", "name": "Painters", "group_size": 4, "flats": ["E-903", "E-902"], "company": "Painter", "vehicle": "GJ01AB1234"}))
check("labour group for two flats → two waiting entries in one batch", len(r["visits"]) == 2 and all(v["status"] == "waiting" for v in r["visits"]))
check("vehicle last 4 kept", o1("select vlast4 from gate_visits where id=%s", r["visits"][0]["id"]) == "1234")
check("both flats asked (push to members)", o1("select count(*) from notif_inbox where tag=%s", "gate-" + r["visits"][1]["id"]) >= 1)
calls = one(G, "select gate_call_list('E','903')")
check("tap-to-call list: number for the phone, only last 4 shown", calls and calls[0]["show"].startswith("xxxxxx") and len(calls[0]["tel"]) >= 10)
check("residents cannot get the call list", one(X, "select gate_call_list('E','903')") == [])
as_(G, "select gate_call_log(%s)", r["visits"][0]["id"]); check("call time recorded", o1("select call_at is not null from gate_visits where id=%s", r["visits"][0]["id"]))
# night rule
owner("update gate_config set night_from = (now() at time zone 'Asia/Kolkata')::time - interval '1 hour', night_to = (now() at time zone 'Asia/Kolkata')::time + interval '1 hour'")
pd = one(R1, "select gate_create_pass2(%s::jsonb)", J({"kind": "delivery", "company": "Amazon", "hours": 4}))
n = one(G, "select gate_new_visit2(%s::jsonb)", J({"kind": "delivery", "company": "Amazon", "flats": ["E-903"]}))
check("night: delivery pass does NOT let in; flat is asked, marked night", n["night"] and n["visits"][0]["status"] == "waiting")
e = err(G, "select gate_code(%s, true, null, null, null)", pd["code"]); check("night: delivery code refused with guidance", e and e[1] == "gNight", e)
owner("update gate_config set night_block = false")
n2 = one(G, "select gate_new_visit2(%s::jsonb)", J({"kind": "delivery", "company": "Amazon", "flats": ["E-903"]}))
check("day: delivery pass lets in at once", n2["visits"][0]["status"] == "inside")
owner("update gate_config set night_block = true, night_from='00:00', night_to='06:00'")
# ---- passes ----
e = err(R1, "select gate_create_pass2(%s::jsonb)", J({"kind": "frequent", "days": 0, "time_from": "10:00", "time_to": "09:00"}))
check("frequent pass: name, days, time window checked", {"name", "days", "time_to"} <= fields(e), e)
e = err(R1, "select gate_create_pass2(%s::jsonb)", J({"kind": "group", "name": "Party", "max_uses": 1, "hours": 5})); check("group needs 2+ guests", fields(e) == {"max_uses"}, e)
fp = one(R1, "select gate_create_pass2(%s::jsonb)", J({"kind": "frequent", "name": "Tutor Meena", "days": 30, "weekdays": [((datetime.datetime.utcnow() + datetime.timedelta(hours=5.5)).isoweekday() % 7) + 1], "time_from": "00:00", "time_to": "23:59"}))
check("frequent pass with weekdays; share text has the code", fp["code"] in fp["share"] and fp["max_uses"] is None)
e = err(G, "select gate_code(%s, true, null, null, null)", fp["code"]); check("not valid on other weekdays", e and e[1] == "gNotToday", e)
sp = one(R1, "select gate_create_pass2(%s::jsonb)", J({"kind": "delivery", "mode": "multiple", "company": "Swiggy", "surprise": True, "hours": 3}))
check("surprise delivery = silent (private)", sp["private"] is True)
cp = one(R1, "select gate_create_pass2(%s::jsonb)", J({"kind": "cab", "mode": "frequent", "days": 7, "company": "Uber"}))
check("frequent cab for 7 days", (datetime.datetime.fromisoformat(cp["valid_to"]) - datetime.datetime.fromisoformat(cp["valid_from"])).days == 7)
e = err(X, "select gate_create_pass2(%s::jsonb)", J({"kind": "guest", "name": "Ravi", "hours": 2})); check("non-pilot flat cannot create passes", e and e[1] in ("gNotMember", "gPilot"), e)
# ---- parcels ----
e = err(G, "select gate_parcel_new(%s::jsonb)", J({"unit": "E-903"})); check("parcel needs a photo", fields(e) == {"photo"}, e)
pc = one(G, "select gate_parcel_new(%s::jsonb)", J({"unit": "E-903", "company": "Amazon", "count": 2, "photo": "E-903/p1.jpg"}))
otp = [x for x in one(R1, "select gate_res_extra()")["parcels"] if x["id"] == pc["id"]][0]["otp"]
check("resident sees parcel with 4-digit code", len(otp) == 4)
e = err(G, "select gate_parcel_collect(%s, '0000x', 'Asha')", pc["id"]); check("wrong code refused", e and e[1] == "gOtp", e)
check("collect with code", one(G, "select gate_parcel_collect(%s, %s, 'Asha')", pc["id"], otp)["ok"] and o1("select status from gate_parcels where id=%s", pc["id"]) == "collected")
pc2 = one(G, "select gate_parcel_new(%s::jsonb)", J({"unit": "E-903", "photo": "E-903/p2.jpg"}))
owner("update gate_parcels set created_at = now() - interval '25 hours' where id=%s", pc2["id"])
# ---- overstay ----
vid = [v for v in r["visits"] if v["unit"] == "E-903"][0]["id"]; owner("update gate_visits set status='inside', kind='delivery', in_at = now() - interval '45 minutes' where id=%s", vid)
check("tick: overstay alert (delivery 30 min) + parcel reminder", o1("select gate_tick2()") >= 2 and o1("select over_alert_at is not null from gate_visits where id=%s", vid)
      and o1("select reminded_at is not null from gate_parcels where id=%s", pc2["id"]))
check("overstay alert once only", o1("select gate_tick2()") == 0)
check("guard board marks it over", one(G, "select gate_board2()")["ext"][vid]["over"] is True)
# ---- wrong entry ----
e = err(X, "select gate_wrong_entry(%s, 'not ours at all')", vid); check("other flat cannot report", e and e[1] == "denied", e)
as_(R1, "select gate_wrong_entry(%s, 'We did not allow this visitor')", vid)
check("wrong entry reported to super admin", o1("select count(*) from notif_inbox where tag=%s and user_id=%s", "gate-wrong-" + vid, SUP) == 1)
# ---- SOS ----
e = err(X, "select gate_sos_raise(%s::jsonb)", J({"kind": "fire"})); check("only flat members raise SOS", e and e[1] == "denied", e)
s = one(R1, "select gate_sos_raise(%s::jsonb)", J({"kind": "medical", "place": "Flat, bedroom", "note": "Father fainted"}))
check("SOS: emergency contacts + WhatsApp text returned", s["contacts"][0]["mobile"] == "9898989898" and "MEDICAL" in s["text"])
check("SOS rings guard, committee and family", all(o1("select count(*) from notif_inbox where tag=%s and user_id=%s", "gate-sos-" + s["id"], u) == 1 for u in (G, SEC, R2)))
e = err(R1, "select gate_sos_raise(%s::jsonb)", J({"kind": "medical"})); check("no double SOS within 2 minutes", e and e[1] == "gSosDup", e)
check("guard board shows open SOS", one(G, "select gate_board2()")["sos"][0]["id"] == s["id"])
one(G, "select gate_sos_act(%s,'ack',null)", s["id"]); check("guard acknowledges → flat told", o1("select status from gate_sos where id=%s", s["id"]) == "ack")
e = err(G, "select gate_sos_act(%s,'close','')", s["id"]); check("closing needs a note", e and e[1] == "gReason", e)
one(G, "select gate_sos_act(%s,'close','Ambulance came, taken to hospital')", s["id"]); check("closed into incident log", o1("select status from gate_sos where id=%s", s["id"]) == "closed")
# ---- child exit ----
kid = o1("insert into res_people(block,flat,name,role,relation,status) values ('E','903','Riya Shah','family','Daughter','active') returning id")
e = err(X, "select gate_child_set(%s, true)", kid); check("other flat cannot mark a child", e and e[1] == "denied", e)
as_(R2, "select gate_child_set(%s, true)", kid)
check("guard sees the child on the alert list", [c["name"] for c in one(G, "select gate_children('E-903')")] == ["Riya Shah"])
one(G, "select gate_child_exit(%s, 'with a friend')", kid)
check("parents alerted + log", o1("select count(*) from notif_inbox where tag=%s and user_id=%s", "gate-child-" + str(kid), R1) == 1 and len(one(R1, "select gate_res_extra()")["children_log"]) == 1)
# ---- gatepass ----
e = err(T1, "select gate_gp_request(%s::jsonb)", J({"items": "x", "carry_on": "2020-01-01", "carrier_kind": "mover"})); check("gatepass form checked", {"items", "carry_on", "carrier"} <= fields(e), e)
today = str((datetime.datetime.utcnow() + datetime.timedelta(hours=5.5)).date())
gp = one(T1, "select gate_gp_request(%s::jsonb)", J({"items": "1 sofa, 2 cartons", "carry_on": today, "carrier_kind": "mover", "carrier": "Shree Movers"}))
check("tenant's gatepass waits for the owner; number SS/GP/…", gp["status"] == "owner" and gp["no"].startswith("SS/GP/"))
check("owner sees it to approve", [x["id"] for x in one(OWN2, "select gate_res_extra()")["to_approve"]] == [gp["id"]])
e = err(R1, "select gate_gp_decide(%s, true, null)", gp["id"]); check("another flat's owner cannot decide", e and e[1] == "denied", e)
one(OWN2, "select gate_gp_decide(%s, true, null)", gp["id"])
check("approved → on the guard board today", gp["id"] in [x["id"] for x in one(G, "select gate_board2()")["gatepasses"]])
e = err(G, "select gate_gp_check(%s, false, '')", gp["id"]); check("stopping needs a note", e and e[1] == "gReason", e)
one(G, "select gate_gp_check(%s, true, null)", gp["id"]); check("guard closes it", o1("select status from gate_gatepasses where id=%s", gp["id"]) == "closed")
gp2 = one(R1, "select gate_gp_request(%s::jsonb)", J({"items": "Old TV", "carry_on": today, "carrier_kind": "resident"}))
check("owner's own gatepass is approved at once", gp2["status"] == "approved")
# ---- utility ----
e = err(G, "select gate_util(%s::jsonb)", J({"kind": "tanker", "vehicle": "GJ"})); check("tanker needs number and litres", {"vehicle", "litres"} <= fields(e), e)
u = one(G, "select gate_util(%s::jsonb)", J({"kind": "tanker", "vehicle": "gj01tt7777", "vendor": "Shiv Water", "litres": 10000}))
check("tanker in", u["vehicle"] == "GJ01TT7777" and one(G, "select gate_board2()")["utility"][0]["id"] == u["id"])
one(G, "select gate_util(%s::jsonb)", J({"action": "out", "id": u["id"]})); check("tanker out", o1("select out_at is not null from gate_utility where id=%s", u["id"]))
# ---- offline ----
at = (datetime.datetime.utcnow() - datetime.timedelta(minutes=20)).isoformat() + "Z"
rr = one(G, "select gate_offline_sync(%s::jsonb)", J([{"kind": "delivery", "company": "Zomato", "unit": "E-903", "at": at}, {"kind": "guest", "name": "Ravi", "unit": "Z-9", "at": at}]))
check("offline sync: valid entry saved, bad flat skipped", rr["saved"] == 1 and o1("select count(*) from gate_visits where via='offline'") == 1)
check("offline sync is idempotent", one(G, "select gate_offline_sync(%s::jsonb)", J([{"kind": "delivery", "company": "Zomato", "unit": "E-903", "at": at}]))["saved"] == 0)
# ---- reports + settings ----
rep = one(SUP, "select gate_admin_report(%s, %s)", today, today)
check("report: entries with response time, parcels, gatepasses, SOS, children, utility, tanker litres", len(rep["entries"]) >= 4 and rep["tanker_litres"] == 10000 and len(rep["sos"]) == 1 and len(rep["gatepasses"]) == 2 and len(rep["children"]) == 1)
check("report masks mobiles", all((x["mobile"] or "xxxxxx").startswith("xxxxxx") for x in rep["entries"]))
e = err(SEC, "select gate_admin_report(%s, %s)", today, today); check("gate reports: super admin only (as before)", e and e[1] == "denied", e)
e = err(SEC, "select gate_settings2(%s::jsonb)", J({"call_after_sec": 60})); check("settings: super admin only", e and e[1] == "denied", e)
e = err(SUP, "select gate_settings2(%s::jsonb)", J({"call_after_sec": 5, "overstay_min": {"guest": 1, "delivery": 30, "cab": 20, "help": 60, "group": 60, "vehicle": 60}, "pilot_flats": ["Z-1"]}))
check("settings validated", {"call_after_sec", "over_guest", "pilot_flats"} <= fields(e), e)
check("settings saved", one(SUP, "select gate_settings2(%s::jsonb)", J({"call_after_sec": 45, "night_block": True, "night_from": "23:30", "night_to": "06:00"}))["call_after_sec"] == 45)
check("residents cannot read the guard board", err(X, "select gate_board2()") is not None)
print(f"\n{sum(ok)}/{len(ok)} passed")
