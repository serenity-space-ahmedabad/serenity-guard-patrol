# Applications: inward/outward numbers (NOC, Hall, EV) and the NOC module — database tests (synthetic data)
import psycopg2, json, uuid, datetime
DSN = dict(host="/tmp", port=5499, user="postgres", dbname="t")
C = psycopg2.connect(**DSN); C.autocommit = True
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
o1 = lambda q, *a: owner(q, *a)[0][0]
today = o1("select (now() at time zone 'Asia/Kolkata')::date")
D = lambda n: (today + datetime.timedelta(days=n)).isoformat()
FY = o1("select app_fy(now())")

# ---- financial year ----
check("FY: 23-Dec-2026 is 2026-27", o1("select app_fy('2026-12-23 10:00+05:30')") == "2026-27")
check("FY: 31-Mar-2027 23:30 IST is still 2026-27", o1("select app_fy('2027-03-31 18:00+00')") == "2026-27")
check("FY: 1-Apr-2027 00:30 IST is 2027-28", o1("select app_fy('2027-03-31 19:00+00')") == "2027-28")

ADM, VIEW, COMM, BIREN, A101, OTHER, SPOOF, VBC = [str(uuid.uuid4()) for _ in range(8)]
for i, u in enumerate([ADM, VIEW, COMM, BIREN, A101, OTHER, SPOOF, VBC]): owner("insert into auth.users(id,email) values (%s,%s)", u, f"n{i}@x.y")
owner("insert into admins(user_id,name,modules,is_super) values (%s,'Chair',array[]::text[],true)", ADM)
owner("insert into admins(user_id,name,modules,view_modules,is_super) values (%s,'Viewer',array[]::text[],array['noc'],false)", VIEW)
owner("insert into admins(user_id,name,modules,is_super) values (%s,'Secretary',array['noc'],false)", COMM)
owner("insert into admins(user_id,name,modules,is_super) values (%s,'Hall only',array['venue'],false)", VBC)
for u, n, b, f in [(BIREN, "Biren Shah", "E", "903"), (A101, "Asha", "A", "101"), (OTHER, "Other", "B", "202"), (SPOOF, "Spoof", "E", "903")]:
    owner("insert into ev_profiles(user_id,name,mobile,block,flat) values (%s,%s,'9825012345',%s,%s)", u, n, b, f)
owner("insert into acc_unit_users(user_id,block,flat) values (%s,'E','903'),(%s,'A','101'),(%s,'B','202')", BIREN, A101, OTHER)

# ---- visibility (pilot) ----
check("other flat: NOC hidden", one(OTHER, "select noc_res_home()") == {"pilot_ok": False})
check("spoofed E-903 profile: NOC hidden", one(SPOOF, "select noc_res_home()") == {"pilot_ok": False})
h = one(BIREN, "select noc_res_home()")
check("E-903: open, 90-day validity, letterhead with reg. no.", h["pilot_ok"] and h["cfg"]["validity_days"] == 90 and h["letterhead"]["reg_no"] == "REG/AHD/SA(HAA) 12213/2019"
      and h["units"][0]["unit"] == "E-903" and h["me"]["name"] == "Biren Shah")
check("no maintenance upload yet: dues not found", h["units"][0]["dues"] == {"found": False})
e = err(OTHER, "select noc_submit('{}'::jsonb)"); check("other flat cannot apply", e and e[1] == "denied", e)
e = err(BIREN, "select noc_admin_home()"); check("resident cannot open committee list", e and e[1] == "denied", e)
e = err(VBC, "select noc_admin_home()"); check("hall-only committee member cannot open NOC", e and e[1] == "denied", e)
check("view-only member can open NOC list", one(VIEW, "select noc_admin_home()")["apps"] == [])

# maintenance snapshot: E-903 owes 2500 in Nov, 0 in Dec (later upload); an 'activity' upload is ignored
up = lambda m, kind="snapshot": o1("insert into acc_maint_uploads(month,file_name,kind) values (%s,'x.xlsx',%s) returning id", m, kind)
u1 = up("2026-11-01"); owner("insert into acc_maint_rows(upload_id,block,flat,outstanding,overdue_days) values (%s,'E','903',2500,40),(%s,'A','101',0,0)", u1, u1)
check("dues from the latest snapshot: ₹2500 pending", one(BIREN, "select noc_res_home()")["units"][0]["dues"]["out"] == 2500)

P = lambda u: one(u, "select auth.uid()")
def form(u=BIREN, **k):
    f = dict(block="E", flat="903", txn_type="rent", owner_name="Biren Shah", owner_mobile="+91 98250 12345", owner_email="b@x.in", in_name="Ravi Mehta", in_mobile="9876543210",
             in_address="12 Shanti Nagar, Vadodara", in_occupation="Engineer", coming_as="family", adults="2", children="1", members="Ravi (self), Riya (wife), Kabir (son)",
             rent_from=D(5), rent_to=D(5 + 330), ashant="na", declared=True,
             docs=[{"k": "id_in", "path": f"{u}/a.jpg", "name": "aadhaar.jpg"}, {"k": "rent", "path": f"{u}/b.pdf", "name": "agreement.pdf"}])
    f.update(k); return json.dumps(f)
sub = lambda u=BIREN, **k: one(u, "select noc_submit(%s::jsonb)", form(u, **k))
esub = lambda u=BIREN, **k: err(u, "select noc_submit(%s::jsonb)", form(u, **k))

# ---- validation ----
e = esub(declared=False); check("declarations required", e and e[1] == "nocDecl", e)
e = esub(block="A", flat="101"); check("cannot apply for another flat", e and e[1] == "nocUnit", e)
e = esub(txn_type="lease"); check("transaction type checked", e and e[1] == "nocMissing", e)
e = esub(txn_type="other", txn_other=""); check("'other' needs a description", e and e[1] == "nocMissing", e)
e = esub(owner_name="B"); check("owner name required", e and e[1] == "nocMissing", e)
e = esub(owner_mobile="12345"); check("owner mobile must be 10 digits", e and e[1] == "nocMobile", e)
e = esub(in_mobile="5876543210"); check("incoming mobile must start 6-9", e and e[1] == "nocMobile", e)
e = esub(in_address="x"); check("incoming address required", e and e[1] == "nocMissing", e)
e = esub(in_occupation=""); check("occupation required", e and e[1] == "nocMissing", e)
e = esub(in_email="not-an-email"); check("email checked", e and e[1] == "nocEmail", e)
e = esub(coming_as=""); check("'coming as' required for a flat", e and e[1] == "nocMissing", e)
e = esub(coming_as="bachelor"); check("rule 1.4: no letting to bachelors", e and e[1] == "nocBachelor" and "1.4" in e[0], e)
e = esub(coming_as="other", coming_other=""); check("'other' occupants need a description", e and e[1] == "nocMissing", e)
e = esub(adults="0"); check("at least one adult", e and e[1] == "nocMissing", e)
e = esub(rent_from=""); check("tenancy period required for rent", e and e[1] == "nocRent", e)
e = esub(rent_to=D(2)); check("tenancy must end after it starts", e and e[1] == "nocRent", e)
e = esub(rent_from=D(-60), rent_to=D(200)); check("tenancy that began 2 months ago refused", e and e[1] == "nocRent", e)
e = esub(rent_to=D(5 + 365 * 6)); check("tenancy over 5 years refused", e and e[1] == "nocRent", e)
e = esub(ashant=""); check("Ashant Dhara answer required", e and e[1] == "nocMissing", e)
e = esub(docs=[{"k": "rent", "path": f"{BIREN}/b.pdf"}]); check("ID of incoming party required", e and e[1] == "nocDocs" and "ID proof" in e[0], e)
e = esub(docs=[{"k": "id_in", "path": f"{BIREN}/a.jpg"}]); check("rent agreement required for rent", e and e[1] == "nocDocs" and "rent agreement" in e[0], e)
e = esub(txn_type="sale"); check("sale deed / agreement required for sale", e and e[1] == "nocDocs" and "sale deed" in e[0], e)
e = esub(ashant="obtained"); check("Collector permission attached when 'obtained'", e and e[1] == "nocDocs" and "Ashant" in e[0], e)
e = esub(docs=[{"k": "id_in", "path": f"{OTHER}/a.jpg"}, {"k": "rent", "path": f"{BIREN}/b.pdf"}]); check("someone else's file is ignored (ID then missing)", e and e[1] == "nocDocs", e)
e = esub(docs=[{"k": "id_in", "path": f"{BIREN}/{i}.jpg"} for i in range(10)] + [{"k": "rent", "path": f"{BIREN}/b.pdf"}]); check("at most 10 documents", e and e[1] == "nocDocs", e)
check("nothing saved by refused forms", o1("select count(*) from noc_applications") == 0 and o1("select count(*) from app_register where kind='NOC'") == 0)

# ---- submit: inward number, dues snapshot, normalised mobile ----
r = sub()
row = owner("select inward_no, outward_no, owner_mobile, dues_out, dues_days, status, unit_use from noc_applications where id=%s", r["id"])[0]
check("inward number SS/NOC/IN/<FY>/001", r["inward_no"] == f"SS/NOC/IN/{FY}/001" and row[0] == r["inward_no"] and row[1] is None, r)
check("mobile stored as 10 digits, dues snapshot ₹2500 / 40 days", row[2] == "9825012345" and float(row[3]) == 2500 and row[4] == 40, row)
check("register has the inward entry", owner("select no, kind, dir, unit from app_register where ref_id=%s", r["id"]) == [(r["inward_no"], "NOC", "IN", "E-903")])
e = esub(); check("only one open NOC per unit", e and e[1] == "nocOpen", e)
r2 = one(BIREN, "select noc_submit(%s::jsonb)", form(id=r["id"], in_name="Ravi K Mehta"))
check("editing keeps the same inward number", r2["inward_no"] == r["inward_no"] and o1("select count(*) from app_register where kind='NOC'") == 1, r2)
m = one(BIREN, "select noc_res_home()")["mine"]
check("resident sees own application with dues now and history", len(m) == 1 and m[0]["dues_now"]["out"] == 2500 and [l["action"] for l in m[0]["log"]] == ["submitted", "resubmitted"])

# ---- committee ----
e = err(VIEW, "select noc_decide(%s,%s::jsonb)", r["id"], json.dumps({"decision": "approved", "transfer_fee": "0"})); check("view-only member cannot decide", e and e[1] == "denied", e)
e = err(COMM, "select noc_decide(%s,%s::jsonb)", r["id"], json.dumps({"decision": "changes"})); check("send back needs a note", e and e[1] == "nocNote", e)
e = err(COMM, "select noc_decide(%s,%s::jsonb)", r["id"], json.dumps({"decision": "approved"})); check("issue needs the transfer fee (0 allowed)", e and e[1] == "nocFee", e)
e = err(COMM, "select noc_decide(%s,%s::jsonb)", r["id"], json.dumps({"decision": "approved", "transfer_fee": "1000"})); check("fee > 0 needs a receipt / UTR", e and e[1] == "nocFee", e)
e = err(COMM, "select noc_decide(%s,%s::jsonb)", r["id"], json.dumps({"decision": "approved", "transfer_fee": "0"})); check("pending dues block the NOC", e and e[1] == "nocDues" and "2500" in e[0], e)
e = err(COMM, "select noc_decide(%s,%s::jsonb)", r["id"], json.dumps({"decision": "approved", "transfer_fee": "0", "dues_ok": True, "dues_note": "ok"})); check("treasurer note must say something", e and e[1] == "nocDues", e)
as_(COMM, "select noc_decide(%s,%s::jsonb)", r["id"], json.dumps({"decision": "changes", "note": "Please attach the police verification form."}))
row = owner("select status, outward_no from noc_applications where id=%s", r["id"])[0]
check("sent back: no outward number", row == ("changes", None), row)
m = one(BIREN, "select noc_res_home()")["mine"][0]
check("resident sees the committee note", m["status"] == "changes" and "police" in m["committee_note"])
e = err(COMM, "select noc_decide(%s,%s::jsonb)", r["id"], json.dumps({"decision": "approved", "transfer_fee": "0"})); check("cannot decide while sent back", e and e[1] == "nocState", e)
one(BIREN, "select noc_submit(%s::jsonb)", form(id=r["id"], docs=[{"k": "id_in", "path": f"{BIREN}/a.jpg"}, {"k": "rent", "path": f"{BIREN}/b.pdf"}, {"k": "police", "path": f"{BIREN}/c.jpg", "name": "police.jpg"}]))
# dues cleared in a later upload
u2 = up("2026-12-01"); owner("insert into acc_maint_rows(upload_id,block,flat,outstanding,overdue_days) values (%s,'E','903',0,0)", u2)
u3 = up("2027-01-01", "activity"); owner("insert into acc_maint_rows(upload_id,block,flat,outstanding,overdue_days) values (%s,'E','903',9999,0)", u3)
check("activity upload ignored for dues", one(BIREN, "select noc_res_home()")["units"][0]["dues"]["out"] == 0)
d = one(COMM, "select noc_decide(%s,%s::jsonb)", r["id"], json.dumps({"decision": "approved", "transfer_fee": "0", "note": "Tenant to submit police verification within 7 days."}))
row = owner("select status, outward_no, issued_on, valid_until, transfer_fee, decided_by_name from noc_applications where id=%s", r["id"])[0]
check("NOC issued: outward SS/NOC/OUT/<FY>/001, valid 90 days", row[0] == "approved" and row[1] == f"SS/NOC/OUT/{FY}/001" and row[2] == today and row[3] == today + datetime.timedelta(days=90) and float(row[4]) == 0 and row[5] == "Secretary", row)
check("register: NOC IN + OUT", [x[0] for x in owner("select dir from app_register where ref_id=%s order by id", r["id"])] == ["IN", "OUT"])
e = err(BIREN, "select noc_withdraw(%s)", r["id"]); check("issued NOC cannot be withdrawn", e and e[1] == "nocState", e)
e = err(BIREN, "select noc_submit(%s::jsonb)", form(id=r["id"])); check("issued NOC cannot be edited", e and e[1] == "nocState", e)

# second application: sale with dues confirmation path, then reject → outward 002
owner("update noc_config set pilot_flats = array['E-903','A-101']")
u4 = up("2027-02-01"); owner("insert into acc_maint_rows(upload_id,block,flat,outstanding,overdue_days) values (%s,'A','101',1450,10)", u4)
ra = sub(A101, block="A", flat="101", txn_type="sale", coming_as="bachelor", rent_from="", rent_to="", deal_date=D(20), owner_new_address="Bopal",
         docs=[{"k": "id_in", "path": f"{A101}/a.jpg"}, {"k": "deed", "path": f"{A101}/d.pdf"}])
check("sale to a bachelor is allowed (rule 1.4 is about letting)", ra["status"] == "submitted" and ra["inward_no"] == f"SS/NOC/IN/{FY}/002", ra)
e = err(BIREN, "select noc_withdraw(%s)", ra["id"]); check("another flat cannot withdraw it", e and e[1] == "denied", e)
as_(COMM, "select noc_decide(%s,%s::jsonb)", ra["id"], json.dumps({"decision": "approved", "transfer_fee": "25000", "fee_ref": "Receipt 118", "dues_ok": True, "dues_note": "Paid ₹1450 on 2-Feb, receipt 117 – Treasurer"}))
row = owner("select outward_no, dues_at_issue, dues_note, transfer_fee, fee_ref from noc_applications where id=%s", ra["id"])[0]
check("treasurer confirmation lets the NOC issue; fee and receipt kept", row[0] == f"SS/NOC/OUT/{FY}/002" and float(row[1]) == 1450 and "Treasurer" in row[2] and float(row[3]) == 25000 and row[4] == "Receipt 118", row)
rw = sub(A101, block="A", flat="101", txn_type="gift", deal_date=D(20), docs=[{"k": "id_in", "path": f"{A101}/a.jpg"}, {"k": "deed", "path": f"{A101}/d.pdf"}])
as_(COMM, "select noc_withdraw(%s)", rw["id"]) if False else as_(A101, "select noc_withdraw(%s)", rw["id"])
check("withdrawn: no outward number, inward 003 used", owner("select status, outward_no, inward_no from noc_applications where id=%s", rw["id"])[0] == ("withdrawn", None, f"SS/NOC/IN/{FY}/003"))
rr = sub(A101, block="A", flat="101", txn_type="gift", deal_date=D(20), docs=[{"k": "id_in", "path": f"{A101}/a.jpg"}, {"k": "deed", "path": f"{A101}/d.pdf"}])
as_(COMM, "select noc_decide(%s,%s::jsonb)", rr["id"], json.dumps({"decision": "rejected", "note": "Share certificate not in the applicant's name."}))
check("rejection letter gets the next outward number", o1("select outward_no from noc_applications where id=%s", rr["id"]) == f"SS/NOC/OUT/{FY}/003")

# ---- shop ----
owner("update noc_config set pilot_flats = pilot_flats || 'SHOP-7'::text"); SH = str(uuid.uuid4()); owner("insert into auth.users(id,email) values (%s,'s@x.y')", SH)
owner("insert into acc_unit_users(user_id,block,flat) values (%s,'Shop','7')", SH)
e = err(SH, "select noc_submit(%s::jsonb)", form(SH, block="Shop", flat="7", coming_as="")); check("shop needs the business", e and e[1] == "nocMissing" and "business" in e[0], e)
rs = one(SH, "select noc_submit(%s::jsonb)", form(SH, block="Shop", flat="7", coming_as="", adults="", business="Medical store"))
check("shop: business use, no occupants", owner("select unit_use, business, coming_as, adults from noc_applications where id=%s", rs["id"])[0] == ("business", "Medical store", None, None))

# ---- Hall and EV get their own series ----
owner("update vb_config set pilot_flats = array['E-903']"); vcfg = one(BIREN, "select vb_res_home()")["cfg"]
vb = one(BIREN, "select vb_submit(%s::jsonb)", json.dumps(dict(block="E", flat="903", occupant="owner", places=[{"venue_key": "back_2bhk", "area_block": "E"}], on_date=D(10), slot="night", occasion="birthday",
         guests="80", food="caterer", sound="none", pay_mode="upi", pay_ref="412345678901", undertaking=True, policy_version=vcfg["policy_version"])))
vrow = owner("select inward_no, outward_no from vb_bookings where id=%s", vb["id"])[0]
check("hall booking: SS/HALL/IN/<FY>/001", vrow == (f"SS/HALL/IN/{FY}/001", None), vrow)
as_(ADM, "select vb_decide(%s,'approved',null,true)", vb["id"])
check("hall approved: SS/HALL/OUT/<FY>/001", o1("select outward_no from vb_bookings where id=%s", vb["id"]) == f"SS/HALL/OUT/{FY}/001")
as_(BIREN, "select vb_withdraw(%s)", vb["id"]) if False else None
ecfg = one(BIREN, "select evc_res_home()")["cfg"]
ev = one(BIREN, "select evc_submit(%s::jsonb)", json.dumps(dict(block="E", flat="903", occupant="owner", request_type="new", vehicle_type="car", vehicle_model="Tata Nexon EV", charger_type="wallbox_1ph",
         kw="7.2", supply="own_meter", photos=[f"{BIREN}/p.jpg"], undertaking=True, policy_version=ecfg["policy_version"])))
check("EV form: SS/EV/IN/<FY>/001", o1("select inward_no from evc_chargers where id=%s", ev["id"]) == f"SS/EV/IN/{FY}/001")
as_(ADM, "select evc_decide(%s,'rejected','Use own meter')", ev["id"])
check("EV rejected: SS/EV/OUT/<FY>/001", o1("select outward_no from evc_chargers where id=%s", ev["id"]) == f"SS/EV/OUT/{FY}/001")
check("hall and EV rows carry the numbers to the resident", one(BIREN, "select vb_res_home()")["mine"][0]["inward_no"] == f"SS/HALL/IN/{FY}/001"
      and one(BIREN, "select evc_res_home()")["mine"][0]["outward_no"] == f"SS/EV/OUT/{FY}/001")

# ---- register ----
g = one(ADM, "select app_register_list(%s)", FY)
check("super admin register: NOC 4 IN + 3 OUT, HALL 1+1, EV 1+1", sorted((x["kind"], x["dir"]) for x in g["rows"]).count(("NOC", "IN")) == 5 and len([x for x in g["rows"] if x["kind"] == "NOC" and x["dir"] == "OUT"]) == 3
      and len([x for x in g["rows"] if x["kind"] == "HALL"]) == 2 and len([x for x in g["rows"] if x["kind"] == "EV"]) == 2, [(x["no"], x["status"]) for x in g["rows"]])
g = one(VBC, "select app_register_list(%s)", FY)
check("hall-only member sees only the HALL series", {x["kind"] for x in g["rows"]} == {"HALL"})
g = one(VIEW, "select app_register_list(%s)", FY)
check("NOC viewer sees only NOC", {x["kind"] for x in g["rows"]} == {"NOC"} and g["rows"][0]["status"] == "approved")
e = err(BIREN, "select app_register_list(%s)", FY); check("residents cannot read the register", e and e[1] == "denied", e)
e = err(BIREN, "select app_take_no('NOC','IN',gen_random_uuid(),'E-903','x',now())"); check("residents cannot take numbers", e is not None, e)
e = err(BIREN, "select * from app_register"); check("register table closed to direct reads", e is not None or one(BIREN, "select count(*) from app_register") == 0, e)

# numbers stay unique under many submits in a row; FY restarts at 001
for i in range(5): owner("select app_take_no('EV','IN',gen_random_uuid(),'E-903','t',now())")
check("EV series continues 002..006", o1("select max(seq) from app_register where kind='EV' and dir='IN' and fy=%s", FY) == 6)
check("next FY starts at 001", o1("select app_take_no('EV','IN',gen_random_uuid(),'E-903','t','2027-04-02 10:00+05:30')") == "SS/EV/IN/2027-28/001")
check("prefix from settings", (owner("update app_config set prefix='SSC'") or True) and o1("select app_take_no('HALL','IN',gen_random_uuid(),'E-903','t',now())").startswith("SSC/HALL/IN/"))
owner("update app_config set prefix='SS'")

# ---- documents bucket ----
check("doc rules: own folder write, others' folder no", one(BIREN, "select noc_doc_ok(%s, true)", f"{BIREN}/x.pdf") and not one(BIREN, "select noc_doc_ok(%s, true)", f"{A101}/x.pdf"))
check("doc read: committee yes, other flat no", one(VIEW, "select noc_doc_ok(%s, false)", f"{BIREN}/c.jpg") and not one(OTHER, "select noc_doc_ok(%s, false)", f"{BIREN}/c.jpg"))
check("doc write refused for non-pilot flat", not one(OTHER, "select noc_doc_ok(%s, true)", f"{OTHER}/x.pdf"))

# ---- settings ----
e = err(VIEW, "select noc_settings('{\"validity_days\":60}')"); check("view-only cannot change settings", e and e[1] == "denied", e)
e = err(COMM, "select noc_settings('{\"validity_days\":5}')"); check("validity 15–365", e and e[1] == "nocSet", e)
check("committee sets validity 60 days", one(COMM, "select noc_settings('{\"validity_days\":60}')")["validity_days"] == 60)

print(f"\n{sum(ok)}/{len(ok)} passed")
