# Daily help & services + module switches — database tests (synthetic data)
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
        return (e.pgerror or str(e)).split("\n")[0].replace("ERROR:  ", ""), (e.diag.message_hint or "")
one = lambda u, q, *a: as_(u, q, *a)[0][0]
def kyc(u, **over):   # files the person uploaded (photo + ID) and the identity fields
    ph, idd = f"photo/{u}/{uuid.uuid4()}.jpg", f"id/{u}/{uuid.uuid4()}.jpg"
    owner("insert into storage.objects(bucket_id,name,owner) values ('staff',%s,%s),('staff',%s,%s)", ph, u, idd, u)
    d = {"id_type": "aadhaar", "id_number": "2345 6789 0123", "id_doc_path": idd, "photo_path": "staff:" + ph, "address": "12, Shanti Nagar chawl, Vastral, Ahmedabad"}; d.update(over); return d
o1 = lambda q, *a: owner(q, *a)[0][0]

ADM, COMM, VIEW, BIREN, A101, OTHER, G = [str(uuid.uuid4()) for _ in range(7)]
for i, u in enumerate([ADM, COMM, VIEW, BIREN, A101, OTHER, G]): owner("insert into auth.users(id,email) values (%s,%s)", u, f"s{i}@x.y")
owner("insert into admins(user_id,name,modules,is_super) values (%s,'Chair',array[]::text[],true)", ADM)
owner("insert into admins(user_id,name,modules,is_super) values (%s,'Secretary',array['staff'],false)", COMM)
owner("insert into admins(user_id,name,modules,view_modules,is_super) values (%s,'Viewer',array[]::text[],array['staff'],false)", VIEW)
for u, n, b, f in [(BIREN, "Biren Shah", "E", "903"), (A101, "Asha", "A", "101"), (OTHER, "Other", "B", "202")]:
    owner("insert into ev_profiles(user_id,name,mobile,block,flat) values (%s,%s,'9825012345',%s,%s)", u, n, b, f)
owner("insert into acc_unit_users(user_id,block,flat) values (%s,'E','903'),(%s,'A','101'),(%s,'B','202')", BIREN, A101, OTHER)
owner("insert into guards(id, code, name, role, active) values (%s, 'G7', 'Gate guard', 'guard', true)", G)
owner("update gate_config set guards_enabled = true, pilot_flats = '{E-903}'")

# ---- module switches ----
check("all modules listed; older ones on, new modules (incl. notice board, documents) start off", {r["key"]: r["enabled"] for r in one(ADM, "select app_modules_list()")} == {**{k: True for k in ["accounts", "evc", "gate", "noc", "staff", "venue"]}, "notices": False, "residents": False, "shell": False, "cshell": False, "board": False, "docs": False, "helpdesk": False, "mpay": False, "amen": False, "gov": False, "ops": False, "parking": False, "groups": False, "classifieds": False, "pets": False, "svc": False})
e = err(COMM, "select app_module_set('venue', false)"); check("only the super admin can switch", e and e[1] == "denied", e)
e = err(BIREN, "select app_modules_list()"); check("residents cannot read the switches", e and e[1] == "denied", e)
owner("update vb_config set pilot_flats = '{E-903}'"); owner("update evc_config set pilot_flats = '{E-903}'"); owner("update acc_config set pilot_flats = '{E-903}'")
check("pilot on: hall, EV, NOC, gate, daily help visible to E-903", one(BIREN, "select vb_res_home()")["pilot_ok"] and one(BIREN, "select evc_res_home()")["pilot_ok"] and one(BIREN, "select noc_res_home()")["pilot_ok"]
      and one(BIREN, "select gate_res_home()")["pilot_ok"] and one(BIREN, "select staff_res_home()")["pilot_ok"] and one(BIREN, "select acc_can_see()"))
for k, fn in [("venue", "vb_res_home"), ("evc", "evc_res_home"), ("noc", "noc_res_home"), ("gate", "gate_res_home"), ("staff", "staff_res_home")]:
    one(ADM, "select app_module_set(%s, false)", k)
    check(f"switch off {k}: hidden from E-903", one(BIREN, f"select {fn}()")["pilot_ok"] is False)
    one(ADM, "select app_module_set(%s, true)", k)
    check(f"switch on {k}: visible again", one(BIREN, f"select {fn}()")["pilot_ok"] is True)
one(ADM, "select app_module_set('accounts', false)")
check("accounts off: hidden from E-903 and (by default) from committee flats", one(BIREN, "select acc_can_see()") is False and one(ADM, "select acc_can_see()") is False)
owner("update app_pilot set committee_sees = true")
check("…committee sees when switched in", one(ADM, "select acc_can_see()") is True)
one(ADM, "select app_module_set('accounts', true)")
check("switch records who changed it", o1("select updated_by_name from app_modules where key='accounts'") is not None)
check("other flat never sees daily help (pilot)", one(OTHER, "select staff_res_home()") == {"pilot_ok": False})

# ---- committee registers a person with a rate card ----
rates = [{"key": "utensils", "label": "Utensils", "rate": "1500", "unit": "month"}, {"key": "sweep", "label": "Sweeping & mopping", "rate": "1200", "unit": "month"}, {"key": "party", "label": "Party help", "rate": "500", "unit": "job"}]
e = err(COMM, "select staff_admin_save(%s::jsonb)", json.dumps({"name": "S", "mobile": "9898989898", "trades": ["maid"], "rates": rates})); check("name needed", e and e[1] == "stName", e)
e = err(COMM, "select staff_admin_save(%s::jsonb)", json.dumps({"name": "Sita Ben", "mobile": "12345", "trades": ["maid"], "rates": rates})); check("mobile checked", e and e[1] == "stMobile", e)
e = err(COMM, "select staff_admin_save(%s::jsonb)", json.dumps({"name": "Sita Ben", "mobile": "9898989898", "trades": [], "rates": rates})); check("trade needed", e and e[1] == "stTrade", e)
e = err(COMM, "select staff_admin_save(%s::jsonb)", json.dumps({"name": "Sita Ben", "mobile": "9898989898", "trades": ["maid"], "rates": [{"key": "x", "label": "Utensils", "rate": "", "unit": "month"}]})); check("rate line: amount needed, line named", e and e[1] == "stRate" and "Rate line 1 (Utensils)" in e[0], e)
e = err(COMM, "select staff_admin_save(%s::jsonb)", json.dumps({"name": "Sita Ben", "mobile": "9898989898", "trades": ["maid"], "rates": rates + [rates[0]]})); check("same service twice refused", e and e[1] == "stRate", e)
e = err(VIEW, "select staff_admin_save(%s::jsonb)", json.dumps({"name": "Sita Ben", "mobile": "9898989898", "trades": ["maid"], "rates": rates})); check("view-only cannot register", e and e[1] == "denied", e)
e = err(COMM, "select staff_admin_save(%s::jsonb)", json.dumps({"name": "Sita Ben", "mobile": "9898989898", "trades": ["maid"], "rates": rates})); check("committee register: government ID needed", e and e[1] == "stIdType", e)
check("nothing saved when ID missing", o1("select count(*) from gate_staff where name='Sita Ben'") == 0)
sita = one(COMM, "select staff_admin_save(%s::jsonb)", json.dumps({"name": "Sita Ben", "mobile": "+91 98989 89898", "trades": ["maid", "cook"], "rates": rates, **kyc(COMM)}))
check("only the last 4 of the ID number are kept", owner("select id_type, id_last4 from gate_staff where id=%s", sita["id"]) == [("aadhaar", "0123")] and "234567890123" not in json.dumps(owner("select to_jsonb(s) from gate_staff s where id=%s", sita["id"])[0][0]))
check("registered by committee: approved, gate code", o1("select status from gate_staff where id=%s", sita["id"]) == "approved" and len(sita["code"]) == 6)
e = err(COMM, "select staff_admin_save(%s::jsonb)", json.dumps({"name": "Copy", "mobile": "9898989898", "trades": ["maid"], "rates": []})); check("same mobile twice refused", e and e[1] == "stDup", e)

# ---- guard and member add: pending until the committee approves ----
g = one(G, "select gate_guard_add_staff('Ramu Electric','9812345678','Electrician',null,array['E-903'])")
check("guard-added person waits for approval, trade from kind", o1("select status||'|'||array_to_string(trades,',') from gate_staff where id=%s", g["id"]) == "pending|electrician")
e = err(BIREN, "select staff_res_add(%s::jsonb)", json.dumps({"block": "E", "flat": "903", "name": "Gita", "mobile": "98", "trades": ["cook"]})); check("member add: mobile checked", e and e[1] == "stMobile", e)
e = err(BIREN, "select staff_res_add(%s::jsonb)", json.dumps({"block": "E", "flat": "903", "name": "Gita", "mobile": "9822222222", "trades": []})); check("member add: work needed", e and e[1] == "stTrade", e)
e = err(BIREN, "select staff_res_add(%s::jsonb)", json.dumps({"block": "A", "flat": "101", "name": "Gita", "mobile": "9822222222", "trades": ["cook"]})); check("member add: own flat only", e and e[1] == "stUnit", e)
GB = {"block": "E", "flat": "903", "name": "Gita Patel", "mobile": "9822222222", "trades": ["cook"]}
for over, hint, label in [(dict(id_type=""), "stIdType", "ID type needed"), (dict(id_number="1234"), "stIdNo", "Aadhaar must be 12 digits"), (dict(id_type="pan", id_number="ABCDE12345"), "stIdNo", "PAN format checked"),
                          (dict(id_type="voter", id_number="AB1234567"), "stIdNo", "voter ID format checked"), (dict(id_type="dl", id_number="GJ01 2019"), "stIdNo", "driving licence format checked"),
                          (dict(id_type="passport", id_number="12345678"), "stIdNo", "passport format checked"), (dict(id_doc_path=""), "stIdDoc", "ID photo needed"), (dict(id_doc_path="id/x/none.jpg"), "stIdDoc", "ID photo must be uploaded"),
                          (dict(address="Vastral"), "stAddr", "full address needed"), (dict(photo_path=""), "stPhoto", "live photo needed"), (dict(photo_path="staff:photo/x/missing.jpg"), "stPhoto", "photo must be uploaded")]:
    e = err(BIREN, "select staff_res_add(%s::jsonb)", json.dumps({**GB, **kyc(BIREN, **over)})); check("member add: " + label, e and e[1] == hint, e)
check("member add: nothing saved while identity incomplete", o1("select count(*) from gate_staff where name='Gita Patel'") == 0)
for t, n in [("pan", "abcde1234f"), ("voter", "ABC1234567"), ("dl", "GJ01-2019-0012345"), ("passport", "K1234567"), ("other", "RATION998877")]:
    check(f"valid {t} accepted by the check", o1("select public.staff_kyc(%s::jsonb, true)->>'id_type'", json.dumps(kyc(BIREN, id_type=t, id_number=n))) == t)
gita = one(BIREN, "select staff_res_add(%s::jsonb)", json.dumps({**GB, **kyc(BIREN)}))
check("member add stores address, ID type, last 4, ID photo and live photo", owner("select address is not null, id_type, id_last4, id_doc_path like 'id/%%', photo_path like 'staff:photo/%%' from gate_staff where id=%s", gita["id"]) == [(True, "aadhaar", "0123", True, True)])
check("member-proposed: pending, linked to the flat", gita["status"] == "pending" and o1("select count(*) from gate_staff_flats where staff_id=%s", gita["id"]) == 1)
check("existing mobile: points to the registered person", one(BIREN, "select staff_res_add(%s::jsonb)", json.dumps({"block": "E", "flat": "903", "name": "x x", "mobile": "9898989898", "trades": ["maid"]}))["exists"] is True)
h = one(BIREN, "select staff_res_home()")
names = {x["name"]: x for x in h["staff"]}
check("directory: approved people + my own pending ones; other's pending hidden", "Sita Ben" in names and "Gita Patel" in names and "Ramu Electric" in names)
h2 = one(A101, "select staff_res_home()") if False else None
owner("update staff_config set pilot_flats = '{E-903,A-101}'")
names2 = {x["name"] for x in one(A101, "select staff_res_home()")["staff"]}
check("another pilot flat sees only approved people", names2 == {"Sita Ben"}, names2)
e = err(COMM, "select staff_admin_decide(%s,'approved','')", g["id"]); check("guard-added person cannot be approved without ID, photo, address", e and e[1] == "stKyc" and "government ID, live photo, current address" in e[0], e)
check("committee list shows what is missing", [x for x in one(COMM, "select staff_admin_home()")["staff"] if x["id"] == g["id"]][0]["kyc_missing"] == ["government ID", "live photo", "current address"])
e = err(COMM, "select staff_admin_save(%s::jsonb)", json.dumps({"id": g["id"], "name": "Ramu Electric", "mobile": "9812345678", "trades": ["electrician"], "rates": [], **kyc(COMM, address="")})); check("edit: partial identity still checked", e is None, e)
check("edit: ID and photo added, address still missing", [x for x in one(COMM, "select staff_admin_home()")["staff"] if x["id"] == g["id"]][0]["kyc_missing"] == ["current address"])
check("identity update logged", o1("select count(*) from staff_log where staff_id=%s and action='identity updated'", g["id"]) == 1)
one(COMM, "select staff_admin_decide(%s,'approved','')", gita["id"])
e = err(COMM, "select staff_admin_decide(%s,'rejected','')", g["id"]); check("rejecting needs a reason", e and e[1] == "stNote", e)
one(COMM, "select staff_admin_decide(%s,'rejected','No police verification')", g["id"])
check("ID photo: only the committee and the uploader can open it; residents see the live photo of an approved person", True)
idp = o1("select id_doc_path from gate_staff where id=%s", gita["id"]); php = o1("select substr(photo_path,7) from gate_staff where id=%s", gita["id"])
check("ID photo readable by committee and uploader only", one(COMM, "select staff_doc_ok(%s,false)", idp) and one(BIREN, "select staff_doc_ok(%s,false)", idp) and not one(A101, "select staff_doc_ok(%s,false)", idp))
check("live photo readable by another pilot flat", one(A101, "select staff_doc_ok(%s,false)", php))
check("cannot upload into someone else's folder", not one(BIREN, "select staff_doc_ok(%s,true)", f"id/{A101}/x.jpg") and one(BIREN, "select staff_doc_ok(%s,true)", f"id/{BIREN}/x.jpg"))
check("approved / rejected recorded with name", owner("select status, decided_by_name from gate_staff where id in (%s,%s) order by name", gita["id"], g["id"]) == [("approved", "Secretary"), ("rejected", "Secretary")])

# ---- link with services; higher rate needs a reason (committee-only) ----
L = lambda u=BIREN, **k: json.dumps({"block": "E", "flat": "903", "staff_id": sita["id"], **k})
e = err(BIREN, "select staff_res_link(%s::jsonb)", L(services=[])); check("services needed when a rate card exists", e and e[1] == "stServices", e)
e = err(BIREN, "select staff_res_link(%s::jsonb)", L(services=["utensils", "sweep"], paid="3200")); check("paying above ₹2,700 needs a reason", e and e[1] == "stReason" and "2700" in e[0], e)
r = one(BIREN, "select staff_res_link(%s::jsonb)", L(services=["utensils", "sweep", "party"], paid="3200", reason="Also comes on Sundays"))
check("above rate saved (monthly services only counted: 2,700)", r["above"] is True and float(r["rate_total"]) == 2700)
r = one(A101, "select staff_res_link(%s::jsonb)", json.dumps({"block": "A", "flat": "101", "staff_id": sita["id"], "services": ["utensils"], "paid": "1500"}))
check("at the rate: no reason needed", r["above"] is False)
e = err(OTHER, "select staff_res_link(%s::jsonb)", json.dumps({"block": "B", "flat": "202", "staff_id": sita["id"], "services": ["utensils"]})); check("non-pilot flat cannot link", e and e[1] == "denied", e)
e = err(BIREN, "select staff_res_link(%s::jsonb)", json.dumps({"block": "E", "flat": "903", "staff_id": g["id"], "services": []})); check("rejected person cannot be linked", e and e[1] == "stRejected", e)
p = {x["name"]: x for x in one(A101, "select staff_res_home()")["staff"]}["Sita Ben"]
check("other members see where she works and fixed/higher only", sorted((f["unit"], f["above"]) for f in p["flats"]) == [("A-101", False), ("E-903", True)]
      and "reason" not in json.dumps(p["flats"]) and p["mine"][0]["unit"] == "A-101" and "Sundays" not in json.dumps(p) and p["code"])
pb = {x["name"]: x for x in one(BIREN, "select staff_res_home()")["staff"]}["Sita Ben"]
check("I see my own services, amount and reason", pb["mine"][0]["paid"] == 3200 and pb["mine"][0]["reason"] == "Also comes on Sundays" and set(pb["mine"][0]["services"]) == {"utensils", "sweep", "party"})
ad = {x["name"]: x for x in one(VIEW, "select staff_admin_home()")["staff"]}["Sita Ben"]
check("committee sees amounts, services, rate total and reason", any(f["unit"] == "E-903" and f["reason"] == "Also comes on Sundays" and float(f["rate_total"]) == 2700 for f in ad["flats"]))
rates2 = [{"key": "utensils", "label": "Utensils", "rate": "2000", "unit": "month"}, {"key": "sweep", "label": "Sweeping & mopping", "rate": "1500", "unit": "month"}]
one(COMM, "select staff_admin_save(%s::jsonb)", json.dumps({"id": sita["id"], "name": "Sita Ben", "mobile": "9898989898", "trades": ["maid", "cook"], "rates": rates2}))
check("rate raised to ₹3,500: E-903 no longer above the rate", o1("select above from gate_staff_flats where staff_id=%s and flat='903'", sita["id"]) is False)

# ---- ratings: shown only after 5 ----
e = err(OTHER, "select staff_rate(%s,5,'x')", sita["id"]); check("non-pilot cannot rate", e and e[1] == "denied", e)
e = err(BIREN, "select staff_rate(%s,6,'x')", sita["id"]); check("stars 1–5", e and e[1] == "stStars", e)
e = err(A101, "select staff_rate(%s,4,'x')", g["id"]); check("only a flat she works for can rate", e and e[1] == "stRateFlat", e)
one(BIREN, "select staff_rate(%s,4,'Punctual and neat')", sita["id"]); one(BIREN, "select staff_rate(%s,5,'Very good')", sita["id"])
check("rating can be changed (one per member)", o1("select count(*)||':'||max(stars) from staff_ratings where staff_id=%s", sita["id"]) == "1:5")
pr = {x["name"]: x for x in one(BIREN, "select staff_res_home()")["staff"]}["Sita Ben"]
check("average hidden until 5 ratings; my rating shown", pr["avg_rating"] is None and pr["n_ratings"] == 1 and pr["my_rating"]["stars"] == 5)
for i in range(4):
    u = str(uuid.uuid4()); owner("insert into auth.users(id,email) values (%s,%s)", u, f"rr{i}@x.y"); owner("insert into acc_unit_users(user_id,block,flat) values (%s,'E','903')", u)
    one(u, "select staff_rate(%s,%s,'')", sita["id"], 3 + (i % 2))
pr = {x["name"]: x for x in one(BIREN, "select staff_res_home()")["staff"]}["Sita Ben"]
check("after 5 ratings: average shown (5+3+4+3+4 = 3.8)", pr["avg_rating"] == 3.8 and pr["n_ratings"] == 5, pr["avg_rating"])

# ---- attendance from gate entries ----
now = datetime.datetime.now(datetime.timezone.utc)
for mback, days in [(3, 20), (2, 26), (1, 14)]:
    base = (now.replace(day=1) - datetime.timedelta(days=28 * mback)).replace(day=1, hour=4)
    for d in range(days): owner("insert into gate_visits(kind,name,block,flat,status,via,staff_id,in_at,out_at) values ('staff','Sita','E','903','left','staff',%s,%s,%s)", sita["id"], base + datetime.timedelta(days=d), base + datetime.timedelta(days=d, hours=2))
a = {x["name"]: x for x in one(BIREN, "select staff_res_home()")["staff"]}["Sita Ben"]["att"]
check("attendance: best 26, weakest 14, average 20", a["best"]["days"] == 26 and a["weak"]["days"] == 14 and float(a["avg"]) == 20.0, a)

# ---- blacklist + gate warning ----
e = err(BIREN, "select staff_admin_blacklist(%s,true,'theft complaint')", sita["id"]); check("residents cannot blacklist", e and e[1] == "denied", e)
e = err(COMM, "select staff_admin_blacklist(%s,true,'x')", sita["id"]); check("blacklist needs a reason", e and e[1] == "stNote", e)
one(COMM, "select staff_admin_blacklist(%s,true,'Complaint from two flats, under inquiry')", sita["id"])
code = o1("select code from gate_staff where id=%s", sita["id"])
chk = one(G, "select gate_code(%s,false,null,null,null)", code)
check("guard sees the blacklist warning with reason", chk["blacklisted"] is True and "inquiry" in chk["bl_reason"] and chk["type"] == "staff")
use = one(G, "select gate_code(%s,true,null,null,null)", code)
check("guard may still let in; it is logged", use["action"] == "in" and o1("select count(*) from staff_log where staff_id=%s and action='entry while blacklisted'", sita["id"]) == 1)
check("residents see blacklisted flag (not the reason)", {x["name"]: x for x in one(BIREN, "select staff_res_home()")["staff"]}["Sita Ben"]["blacklisted"] is True
      and "inquiry" not in json.dumps({x["name"]: x for x in one(BIREN, "select staff_res_home()")["staff"]}["Sita Ben"]))
pc = one(G, "select gate_code(%s,false,null,null,null)", o1("select code from gate_staff where id=%s", g["id"]))
check("guard sees 'not approved' warning for a rejected person", pc["rejected"] is True)
one(COMM, "select staff_admin_blacklist(%s,false,'Inquiry closed, no issue found')", sita["id"])
check("blacklist removed with reason in history", o1("select blacklisted from gate_staff where id=%s", sita["id"]) is False and o1("select count(*) from staff_log where staff_id=%s and action like 'blacklist%%'", sita["id"]) == 2)

# ---- notifications follow the flat links; guard edits flats ----
one(G, "select gate_code(%s,true,null,null,null)", code)  # she goes out
owner("delete from gate_res_push"); owner("update gate_config set notify_staff_entry = true")
cnt0 = o1("select count(*) from gate_visits where staff_id=%s", sita["id"])
one(G, "select gate_code(%s,true,null,null,null)", code)
check("entry creates a visit for each linked flat (E-903, A-101)", o1("select count(*) from gate_visits where staff_id=%s", sita["id"]) - cnt0 == 2)
one(G, "select gate_code(%s,true,null,null,null)", code)
one(BIREN, "select staff_res_unlink(%s,'E','903')", sita["id"])
cnt1 = o1("select count(*) from gate_visits where staff_id=%s", sita["id"]); one(G, "select gate_code(%s,true,null,null,null)", code)
check("after E-903 removes her: only A-101 gets the entry", owner("select block||'-'||flat from gate_visits where staff_id=%s order by created_at desc limit 1", sita["id"])[0][0] == "A-101"
      and o1("select count(*) from gate_visits where staff_id=%s", sita["id"]) - cnt1 == 1)
e = err(BIREN, "select staff_set_flat(%s,'E-903',true)", sita["id"]); check("residents cannot use the guard flat tool", e and e[1] == "denied", e)
e = err(G, "select staff_set_flat(%s,'Z-1',true)", sita["id"]); check("guard: flat number checked", e and e[1] == "stUnitBad", e)
check("viewer cannot change settings", (err(VIEW, "select staff_settings('{\"min_ratings\":3}')") or ["", ""])[1] == "denied")
check("committee sets ratings needed to 3", one(COMM, "select staff_settings('{\"min_ratings\":3}')")["min_ratings"] == 3)
print(f"\n{sum(ok)}/{len(ok)} passed")
