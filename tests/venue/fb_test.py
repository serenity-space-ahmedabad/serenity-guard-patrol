# Function booking (26-Dec-2026): all verified residents via Flats & residents, "all flats" switch (super admin), deposit to the block representative, approved rules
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
today = owner("select vb_today()")[0][0]
D = lambda n: (today + datetime.timedelta(days=n)).isoformat()
SUP, COMM, E903, G502, TEN, PEND, NOLINK = [str(uuid.uuid4()) for _ in range(7)]
for i, u in enumerate([SUP, COMM, E903, G502, TEN, PEND, NOLINK]): owner("insert into auth.users(id,email) values (%s,%s)", u, f"fb{i}@x.y")
owner("insert into admins(user_id,name,modules,is_super) values (%s,'Chair',array[]::text[],true)", SUP)
owner("insert into admins(user_id,name,modules,is_super) values (%s,'Member',array['venue'],false)", COMM)
owner("delete from res_people where block in ('E','G','C') and flat in ('903','502','301')")
for u, b, f, ro, st in [(E903, "E", "903", "owner", "active"), (G502, "G", "502", "owner", "active"), (TEN, "C", "301", "tenant", "active"), (PEND, "C", "301", None, "active")]:
    owner("insert into res_people(block,flat,user_id,name,role,relation,status) values (%s,%s,%s,'Test Person',%s,'Self',%s)", b, f, u, ro, st)
owner("update app_modules set enabled = true where key = 'venue'")
owner("update vb_config set pilot_flats = array['E-903'], all_flats = false")
pv = owner("select policy_version from vb_config")[0][0]
pol = owner("select policy_md from vb_config")[0][0]
check("rules: no (draft), no approval date blank, no 7-day line", "(draft)" not in pol and "________" not in pol and "7 days before" not in pol, pol[:200])
check("rules: charge to society account, deposit to the block representative", "deposit of ₹5,000** is given to the **block representative**" in pol and "બ્લોકના પ્રતિનિધિને" in pol and "returned by the block representative" in pol)
# pilot: verified E-903 (from Flats & residents, no older link needed) yes; G-502 no
h = one(E903, "select vb_res_home()"); check("pilot: E-903 verified in Flats & residents can open it", h["pilot_ok"] and h["units"] == ["E-903"], h.get("units"))
check("pilot: G-502 cannot yet", one(G502, "select vb_res_home()") == {"pilot_ok": False})
e = err(G502, "select vb_submit('{}'::jsonb)"); check("pilot: G-502 apply refused with the new name", e and e[1] == "denied" and "Function booking" in e[0], e)
# switch: only super admin
e = err(COMM, "select vb_set_who(true)"); check("only the super admin can open to all flats", e and e[1] == "denied", e)
check("super admin opens to all flats", one(SUP, "select vb_set_who(true)")["all_flats"] is True)
check("all flats: G-502 owner can open it", one(G502, "select vb_res_home()")["units"] == ["G-502"])
check("all flats: tenant of C-301 can open it", one(TEN, "select vb_res_home()")["units"] == ["C-301"])
check("all flats: login with role to confirm is not counted", one(PEND, "select vb_res_home()") == {"pilot_ok": False})
check("all flats: login with no flat sees nothing", one(NOLINK, "select vb_res_home()") == {"pilot_ok": False})
check("admin home shows the switch", one(COMM, "select vb_admin_home()")["cfg"]["all_flats"] is True)
f = dict(block="G", flat="502", occupant="owner", venue_key="road_3bhk", area_block="G", on_date=D(12), slot="night", occasion="birthday", guests="80", food="caterer", sound="none",
         tent=False, extra_power=False, cook_area="", pay_mode="upi", pay_ref="412345678901", undertaking=True, policy_version=pv)
r = one(G502, "select vb_submit(%s::jsonb)", json.dumps(f)); check("G-502 applies", r and r.get("app_no"), r)
e = err(G502, "select vb_submit(%s::jsonb)", json.dumps(dict(f, block="E", flat="903", on_date=D(20)))); check("cannot apply for another flat", e is not None, e)
bid = owner("select id from vb_bookings where block='G' and flat='502' order by created_at desc limit 1")[0][0]
e = err(COMM, "select vb_decide(%s,'approved',null,false)", bid); check("approval asks for the charge in the society account and the deposit with the block representative", e and e[1] == "vbPayOk" and "block representative" in e[0], e)
as_(COMM, "select vb_decide(%s,'approved',null,true)", bid); check("approved after confirming", owner("select status from vb_bookings where id=%s", bid)[0][0] == "approved")
as_(G502, "select vb_withdraw(%s)", bid); check("G-502 can cancel own booking", owner("select status from vb_bookings where id=%s", bid)[0][0] == "cancelled")
check("back to pilot only", one(SUP, "select vb_set_who(false)")["all_flats"] is False and one(G502, "select vb_res_home()") == {"pilot_ok": False})
check("module switch off hides it for everyone", (owner("update app_modules set enabled=false where key='venue'") or True) and one(E903, "select vb_res_home()") == {"pilot_ok": False})
owner("update app_modules set enabled = true where key = 'venue'")
n = owner("select count(*) from pg_proc where prokind='f' and pronamespace='public'::regnamespace and pg_get_functiondef(oid) ilike '%%hall booking%%'")[0][0]
check("server messages use the new name", n == 0, n)
print(f"{sum(ok)}/{len(ok)} passed")

# ---------- committee applies on behalf of a flat (26-Dec) ----------
ok2 = len(ok)
NOAPP = owner("select block||'-'||flat from society_flats f where not exists (select 1 from res_people p where p.block=f.block and p.flat=f.flat and p.user_id is not null) and block='H' limit 1")[0][0]
owner("update vb_config set all_flats = false, pilot_flats = array['E-903']")
pv = owner("select policy_version from vb_config")[0][0]
owner("insert into res_people(block,flat,name,role,relation,status,mobile,is_primary) values (%s,%s,'Mahesh Patel','owner','Self','active','9825099999',true)", NOAPP.split("-")[0], NOAPP.split("-")[1])
fa = dict(f, block=NOAPP.split("-")[0], flat=NOAPP.split("-")[1], applicant_name="Mahesh Patel", on_date=D(15), area_block="H", pay_ref="412345670001", policy_version=pv)
e = err(G502, "select vb_admin_submit(%s::jsonb)", json.dumps(fa)); check("behalf: a resident cannot use it", e and e[1] == "denied", e)
e = err(G502, "select vb_admin_flat(%s)", NOAPP); check("behalf: a resident cannot look up a flat", e and e[1] == "denied", e)
fl = one(COMM, "select vb_admin_flat(%s)", NOAPP.lower().replace("-", ""))
check("behalf: flat lookup gives the owner's name, no phone", fl["ok"] and fl["unit"] == NOAPP and fl["people"] == [{"name": "Mahesh Patel", "role": "owner"}] and "9825" not in json.dumps(fl), fl)
check("behalf: unknown flat refused in lookup", one(COMM, "select vb_admin_flat('Z-999')")["ok"] is False)
e = err(COMM, "select vb_admin_submit(%s::jsonb)", json.dumps(dict(fa, block="Z", flat="999"))); check("behalf: unknown flat refused", e and e[1] == "vbUnit", e)
e = err(COMM, "select vb_admin_submit(%s::jsonb)", json.dumps(dict(fa, applicant_name=""))); check("behalf: member's name needed", e and e[1] == "vbName", e)
e = err(COMM, "select vb_admin_submit(%s::jsonb)", json.dumps(dict(fa, undertaking=False))); check("behalf: member's agreement to the rules needed", e and e[1] == "vbUnd", e)
e = err(COMM, "select vb_admin_submit(%s::jsonb)", json.dumps(dict(fa, pay_ref="12"))); check("behalf: payment checks as for residents", e and e[1] == "vbPay", e)
r = one(COMM, "select vb_admin_submit(%s::jsonb)", json.dumps(fa)); check("behalf: committee applies for a flat with no login (even outside the pilot)", r and r["status"] == "submitted", r)
row = owner("select block||'-'||flat, applicant_name, mobile, charge, deposit, pay_mode, pay_ref from vb_bookings where id=%s", r["id"])[0]
check("behalf: saved for that flat with the member's name and the flat's phone", row[0] == NOAPP and row[1] == "Mahesh Patel" and row[2] == "9825099999" and row[5] == "upi" and row[6] == "412345670001", row)
lg = owner("select note from vb_log where booking_id=%s and action='submitted'", r["id"])[0][0]
check("behalf: history says applied by the committee", lg and "on behalf of the flat" in lg, lg)
e = err(COMM, "select vb_admin_submit(%s::jsonb)", json.dumps(dict(fa, pay_ref="412345670002"))); check("behalf: same place and time cannot be taken twice", e and e[1] in ("vbTaken", "vbDup"), e)
r2 = one(SUP, "select vb_admin_submit(%s::jsonb)", json.dumps(dict(fa, block="G", flat="502", applicant_name="Owner of G-502", on_date=D(25), area_block="G", pay_mode="office", pay_ref="")))
check("behalf: super admin applies for G-502 (paid at office)", r2 and r2["status"] == "submitted", r2)
check("behalf: the flat's resident sees it in their bookings (when booking is open to them)", (owner("update vb_config set all_flats=true") or True) and any(b["id"] == r2["id"] for b in one(G502, "select vb_res_home()")["mine"]))
owner("update vb_config set all_flats=false")
check("behalf: setting does not leak – a resident's own apply is still refused outside the pilot", (lambda e: e and e[1] == "denied")(err(G502, "select vb_submit(%s::jsonb)", json.dumps(dict(fa, block="G", flat="502", on_date=D(30)))) ))
print(f"behalf: {sum(ok[ok2:])}/{len(ok) - ok2} passed")
print(f"{sum(ok)}/{len(ok)} passed")
