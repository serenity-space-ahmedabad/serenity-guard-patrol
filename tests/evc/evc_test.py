# EV charging module + pilot visibility tests (synthetic data)
import psycopg2, json, uuid, threading
DSN = dict(host="/tmp", port=5499, user="postgres", dbname="t")
C = psycopg2.connect(**DSN); C.autocommit = True
ok = []
def check(n, c, extra=""): ok.append(bool(c)); print(("PASS " if c else "FAIL ") + n, "" if c else extra)
def owner(q, *a):
    with C.cursor() as cur: cur.execute(q, a); return cur.fetchall() if cur.description else None
def as_(u, q, *a, conn=None):
    cn = conn or C
    with cn.cursor() as cur:
        cur.execute("begin; set local role authenticated; select set_config('request.jwt.claim.sub', %s, true)", (u,)); cur.execute(q, a); r = cur.fetchall() if cur.description else None; cur.execute("commit"); return r
def err(u, q, *a):
    try: as_(u, q, *a); return None
    except Exception as e:
        with C.cursor() as cur: cur.execute("rollback")
        return (e.pgerror or str(e)).split("\n")[0].replace("ERROR:  ", ""), (e.diag.message_hint or "")
one = lambda u, q, *a: as_(u, q, *a)[0][0]

ADM, VIEW, BIREN, FAM, OTHER, SPOOF = [str(uuid.uuid4()) for _ in range(6)]
for i, u in enumerate([ADM, VIEW, BIREN, FAM, OTHER, SPOOF]): owner("insert into auth.users(id,email) values (%s,%s)", u, f"e{i}@x.y")
owner("insert into admins(user_id,name,modules,is_super) values (%s,'Chair',array[]::text[],true)", ADM)
owner("insert into admins(user_id,name,modules,view_modules,is_super) values (%s,'Viewer',array[]::text[],array['evc'],false)", VIEW)
for u, n, b, f in [(BIREN, "Biren", "E", "903"), (FAM, "Family", "E", "903"), (OTHER, "Other", "A", "101"), (SPOOF, "Spoof", "E", "903")]:
    owner("insert into ev_profiles(user_id,name,mobile,block,flat) values (%s,%s,'9825012345',%s,%s)", u, n, b, f)
owner("insert into acc_unit_users(user_id,block,flat) values (%s,'E','903'),(%s,'E','903'),(%s,'A','101')", BIREN, FAM, OTHER)

# ---- visibility: only verified pilot units (E-903) ----
check("other verified flat: EV hidden", one(OTHER, "select evc_res_home()") == {"pilot_ok": False})
check("spoofed E-903 profile: EV hidden", one(SPOOF, "select evc_res_home()") == {"pilot_ok": False})
h = one(BIREN, "select evc_res_home()")
check("E-903: EV open with policy, 1 point, zero fee", h["pilot_ok"] and h["units"] == ["E-903"] and h["cfg"]["points_per_flat"] == 1 and float(h["cfg"]["inspection_fee"]) == 0 and "EV charging policy" in h["cfg"]["policy_md"], h.get("cfg", {}).get("points_per_flat"))
e = err(OTHER, "select evc_submit('{}'::jsonb)"); check("other flat cannot submit", e and e[1] == "denied", e)
e = err(OTHER, "select evc_admin_home()"); check("resident cannot open admin list", e and e[1] == "denied", e)
check("other flat: accounts hidden", err(OTHER, "select acc_year_resident('2026-27')") is not None)
pv = h["cfg"]["policy_version"]

def form(**k):
    f = dict(block="E", flat="903", occupant="owner", request_type="existing", vehicle_type="car", vehicle_model="Tata Nexon EV", vehicle_no="gj01ab1234",
             charger_type="wallbox_1ph", kw="7.2", supply="own_meter", installer="Shah Electricals", installed_on="2025-11-10", charge_from="22:00", charge_to="06:00",
             monthly_units="", rccb=True, earthing=True, dedicated_circuit=True, photos=[f"{BIREN}/a.jpg"], undertaking=True, policy_version=pv)
    f.update(k); return json.dumps(f)
def sub(u, **k): return err(u, "select evc_submit(%s::jsonb)", form(**k))

for name, kw, hint in [("no undertaking", dict(undertaking=False), "evcUndertaking"), ("old policy version", dict(policy_version=pv - 1), "evcPolicy"),
                       ("22 kW refused (policy max 11)", dict(kw="22", charger_type="wallbox_3ph"), "evcKw"), ("1-phase over 7.4 kW", dict(kw="9"), "evcKw"),
                       ("portable over 3.3 kW", dict(charger_type="portable", kw="5"), "evcKw"), ("existing without install date", dict(installed_on=""), "evcDate"),
                       ("future install date", dict(installed_on="2099-01-01"), "evcDate"), ("no photo", dict(photos=[]), "evcPhoto"),
                       ("photo from another user's folder ignored", dict(photos=[f"{OTHER}/x.jpg"]), "evcPhoto"), ("missing vehicle type", dict(vehicle_type="bus"), "evcMissing"),
                       ("another flat", dict(block="A", flat="101"), "evcUnit")]:
    e = sub(BIREN, **kw); check(f"refused: {name}", e and e[1] == hint, e)

r = one(BIREN, "select evc_submit(%s::jsonb)", form(block="e", flat="0903"))
check("valid retrospective form submitted (unit canonicalised)", r["status"] == "submitted" and r["app_no"] >= 1, r)
cid = r["id"]
e = sub(FAM, photos=[f"{FAM}/b.jpg"], request_type="new", installed_on=""); check("second charger for the flat refused (1 per flat)", e and e[1] == "evcLimit", e)
h = one(FAM, "select evc_res_home()"); check("family member of the flat sees the form and its status", len(h["mine"]) == 1 and h["mine"][0]["status"] == "submitted")
check("estimated units: 7.2 kW x 8 h x 30 = 1728", float(h["mine"][0]["est_kwh"]) == 1728.0, h["mine"][0]["est_kwh"])

# ---- committee ----
e = err(VIEW, "select evc_decide(%s,'approved',null)", cid); check("view-only admin cannot decide", e and e[1] == "denied", e)
a = one(VIEW, "select evc_admin_home()"); check("view-only admin sees the dashboard data", len(a["chargers"]) == 1)
e = err(ADM, "select evc_decide(%s,'changes','')", cid); check("send back needs a note", e and e[1] == "evcNote", e)
as_(ADM, "select evc_decide(%s,'changes','Please add a photo of the distribution board')", cid)
h = one(BIREN, "select evc_res_home()")["mine"][0]
check("resident sees 'changes' with the committee note", h["status"] == "changes" and "distribution board" in h["committee_note"])
e = err(ADM, "select evc_decide(%s,'approved',null)", cid); check("cannot approve while sent back", e and e[1] == "evcState", e)
r = one(BIREN, "select evc_submit(%s::jsonb)", form(id=cid, photos=[f"{BIREN}/a.jpg", f"{BIREN}/db.jpg"], monthly_units="120"))
h = one(BIREN, "select evc_res_home()")["mine"][0]
check("edited and resubmitted; log has 3 steps; own units used", r["status"] == "submitted" and [l["action"] for l in h["log"]] == ["submitted", "changes", "resubmitted"] and float(h["est_kwh"]) == 120.0, h["log"])
as_(ADM, "select evc_decide(%s,'approved',null)", cid)
check("approved, decided_by recorded", owner("select status, decided_by is not null from evc_chargers where id=%s", cid)[0] == ("approved", True))
e = sub(BIREN, id=cid); check("approved form cannot be edited", e and e[1] == "evcState", e)
e = err(BIREN, "select evc_withdraw(%s)", cid); check("approved form cannot be withdrawn", e and e[1] == "evcState", e)

# ---- settings ----
e = err(VIEW, "select evc_settings('{\"points_per_flat\":2}'::jsonb)"); check("view-only admin cannot change settings", e and e[1] == "denied", e)
e = err(ADM, "select evc_settings('{\"inspection_fee\":-5}'::jsonb)"); check("negative inspection charge refused", e and e[1] == "evcSet", e)
as_(ADM, "select evc_settings('{\"points_per_flat\":2}'::jsonb)")
r = one(FAM, "select evc_submit(%s::jsonb)", form(photos=[f"{FAM}/b.jpg"], request_type="new", installed_on="", vehicle_type="2w", charger_type="portable", kw="1.2", charge_from="", charge_to=""))
check("with 2 points per flat a second form goes in (new request, default 3 h)", r["status"] == "submitted")
c2 = r["id"]
check("default hours estimate: 1.2 kW x 3 h x 30 = 108", float(owner("select evc_est_kwh(c) from evc_chargers c where id=%s", c2)[0][0]) == 108.0)
as_(BIREN, "select evc_withdraw(%s)", c2); check("household member withdraws a pending form", owner("select status from evc_chargers where id=%s", c2)[0][0] == "withdrawn")
v = one(ADM, "select evc_settings(%s::jsonb)", json.dumps({"policy_md": "# Policy v2\n\nUpdated text for EV charging in Serenity Space parking areas, adopted by the committee."}))
check("policy edit bumps version", v["policy_version"] == pv + 1)
e = sub(FAM, photos=[f"{FAM}/b.jpg"], request_type="new", installed_on=""); check("form on the old policy version refused after update", e and e[1] == "evcPolicy", e)

# ---- photos (storage policies) ----
check("resident uploads to own folder", err(BIREN, "insert into storage.objects(bucket_id,name) values ('evc', %s)", f"{BIREN}/p1.jpg") is None)
check("resident cannot upload into another folder", err(BIREN, "insert into storage.objects(bucket_id,name) values ('evc', %s)", f"{FAM}/p1.jpg") is not None)
check("non-pilot resident cannot upload", err(OTHER, "insert into storage.objects(bucket_id,name) values ('evc', %s)", f"{OTHER}/p1.jpg") is not None)
owner("insert into storage.objects(bucket_id,name) values ('evc', %s)", f"{BIREN}/db.jpg")
check("committee can read photos", len(as_(VIEW, "select name from storage.objects where bucket_id='evc'")) >= 2)
check("same flat can read the form's photos", any(r[0] == f"{BIREN}/db.jpg" for r in as_(FAM, "select name from storage.objects where bucket_id='evc'")))
check("other resident reads none", as_(OTHER, "select count(*) from storage.objects where bucket_id='evc'")[0][0] == 0)

# ---- concurrency: two submits at once for a 1-point flat ----
as_(ADM, "select evc_settings('{\"points_per_flat\":1}'::jsonb)")
owner("update evc_chargers set status='withdrawn' where id=%s", cid)  # free the flat for the race (direct, test only)
pv2 = one(BIREN, "select evc_res_home()")["cfg"]["policy_version"]; res = []
def race(u, ph):
    cn = psycopg2.connect(**DSN)
    try: as_(u, "select evc_submit(%s::jsonb)", form(photos=[ph], policy_version=pv2), conn=cn); res.append("ok")
    except Exception as e: res.append(e.diag.message_hint)
    finally: cn.close()
ts = [threading.Thread(target=race, args=(BIREN if i % 2 else FAM, f"{BIREN if i % 2 else FAM}/r{i}.jpg")) for i in range(4)]
[t.start() for t in ts]; [t.join() for t in ts]
check("4 simultaneous submits for a 1-point flat → exactly 1 accepted", res.count("ok") == 1 and res.count("evcLimit") == 3, res)
check("no direct table access for residents", err(BIREN, "select count(*) from evc_chargers") is not None or as_(BIREN, "select count(*) from evc_chargers")[0][0] == 0)
print(f"\n{sum(ok)}/{len(ok)} passed")
