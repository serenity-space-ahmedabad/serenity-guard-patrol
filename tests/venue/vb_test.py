# Hall & common-area booking: database tests (synthetic data)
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
today = owner("select vb_today()")[0][0]
D = lambda n: (today + datetime.timedelta(days=n)).isoformat()

ADM, VIEW, COMM, BIREN, A101, OTHER, SPOOF = [str(uuid.uuid4()) for _ in range(7)]
for i, u in enumerate([ADM, VIEW, COMM, BIREN, A101, OTHER, SPOOF]): owner("insert into auth.users(id,email) values (%s,%s)", u, f"v{i}@x.y")
owner("insert into admins(user_id,name,modules,is_super) values (%s,'Chair',array[]::text[],true)", ADM)
owner("insert into admins(user_id,name,modules,view_modules,is_super) values (%s,'Viewer',array[]::text[],array['venue'],false)", VIEW)
owner("insert into admins(user_id,name,modules,is_super) values (%s,'Member',array['venue'],false)", COMM)
for u, n, b, f in [(BIREN, "Biren", "E", "903"), (A101, "Asha", "A", "101"), (OTHER, "Other", "B", "202"), (SPOOF, "Spoof", "E", "903")]:
    owner("insert into ev_profiles(user_id,name,mobile,block,flat) values (%s,%s,'9825012345',%s,%s)", u, n, b, f)
owner("insert into acc_unit_users(user_id,block,flat) values (%s,'E','903'),(%s,'A','101'),(%s,'B','202')", BIREN, A101, OTHER)

# ---- visibility ----
check("other flat: booking hidden", one(OTHER, "select vb_res_home()") == {"pilot_ok": False})
check("spoofed E-903 profile: hidden", one(SPOOF, "select vb_res_home()") == {"pilot_ok": False})
h = one(BIREN, "select vb_res_home()")
check("E-903: open with 7 places (hall off), rates 2500/3500/3500, deposit 5000, rules", h["pilot_ok"] and len(h["cfg"]["venues"]) == 7 and float(h["cfg"]["rate_day"]) == 2500
      and float(h["cfg"]["rate_night"]) == 3500 and float(h["cfg"]["rate_full"]) == 3500 and float(h["cfg"]["deposit"]) == 5000 and "10:00 pm" in h["cfg"]["policy_md"] and h["cfg"]["sound_end"] == "22:00")
e = err(OTHER, "select vb_submit('{}'::jsonb)"); check("other flat cannot apply", e and e[1] == "denied", e)
e = err(BIREN, "select vb_admin_home()"); check("resident cannot open committee list", e and e[1] == "denied", e)
pv = h["cfg"]["policy_version"]
owner("update vb_config set pilot_flats = array['E-903','A-101']")
# ---- the hall starts switched off ----
check("hall is switched off: residents see the 7 open areas only", [v["k"] for v in h["cfg"]["venues"]] == ["back_2bhk","road_3bhk","fpark_2bhk","bpark_2bhk","fpark_3bhk","h_i","i_a"], [v["k"] for v in h["cfg"]["venues"]])
e = err(BIREN, "select vb_submit(%s::jsonb)", json.dumps(dict(block="E", flat="903", occupant="owner", venue_key="hall", on_date=D(10), slot="night", occasion="birthday", guests="80", food="caterer",
        sound="none", pay_mode="upi", pay_ref="412345678000", undertaking=True, policy_version=pv)))
check("hall cannot be applied for while switched off", e and e[1] == "vbVenue", e)
cfg = one(COMM, "select vb_admin_home()")["cfg"]
check("committee still sees the hall in settings (off)", any(v["k"] == "hall" and v["active"] is False for v in cfg["venues"]))
vs = [dict(v, active=True) if v["k"] == "hall" else v for v in cfg["venues"]]
as_(COMM, "select vb_settings(%s::jsonb)", json.dumps({"venues": vs}))
check("committee switched the hall on: residents see it", any(v["k"] == "hall" for v in one(BIREN, "select vb_res_home()")["cfg"]["venues"]))

def form(**k):
    f = dict(block="E", flat="903", occupant="owner", venue_key="hall", on_date=D(10), slot="night", occasion="birthday", guests="80", food="caterer", sound="speaker", sound_from="19:00",
             sound_until="22:00", tent=False, extra_power=False, area_block="G", cook_area="", pay_mode="upi", pay_ref="412345678901", undertaking=True, policy_version=pv)
    f.update(k); return json.dumps(f)
sub = lambda u, **k: one(u, "select vb_submit(%s::jsonb)", form(**k))
esub = lambda u, **k: err(u, "select vb_submit(%s::jsonb)", form(**k))

# ---- validation ----
e = esub(BIREN, undertaking=False); check("undertaking required", e and e[1] == "vbUnd", e)
e = esub(BIREN, policy_version=pv + 1); check("old rules version refused", e and e[1] == "vbPolicy", e)
e = esub(BIREN, block="A", flat="101"); check("cannot book for another flat", e and e[1] == "vbUnit", e)
e = esub(BIREN, on_date=D(3)); check("less than 7 days before refused", e and e[1] == "vbDate" and "7 days" in e[0], e)
e = esub(BIREN, on_date=D(-1)); check("past date refused", e and e[1] == "vbDate", e)
e = esub(BIREN, on_date=D(200)); check("too far ahead refused", e and e[1] == "vbDate", e)
e = esub(BIREN, sound_until="22:30"); check("sound after 10 pm refused (police notification)", e and e[1] == "vbSound" and "10:00 pm" in e[0], e)
e = esub(BIREN, sound="dj", sound_until=""); check("sound time required", e and e[1] == "vbSound", e)
e = esub(BIREN, sound="dj", sound_from=""); check("sound start time required", e and e[1] == "vbSound" and "start and end" in e[0], e)
e = esub(BIREN, sound="dj", sound_from="21:00", sound_until="20:00"); check("sound end must be after start", e and e[1] == "vbSound" and "after the start" in e[0], e)
e = esub(BIREN, guests="300"); check("more than 250 guests refused", e and e[1] == "vbGuests", e)
e = esub(BIREN, pay_ref="12345"); check("UPI reference must be 12 digits", e and e[1] == "vbPay", e)
e = esub(BIREN, pay_mode="none"); check("payment required with application", e and e[1] == "vbPay", e)
e = esub(BIREN, venue_key="nowhere"); check("unknown place refused", e and e[1] == "vbVenue", e)
e = esub(BIREN, venue_key="other", venue_other=""); check("other place needs a description", e and e[1] == "vbVenue", e)
e = esub(BIREN, occasion="besnu", food="caterer", on_date=D(0)); check("besnu with food must be booked as such", e and e[1] == "vbBesnu", e)
e = esub(BIREN, occasion="other", occasion_note=""); check("'other' program needs a description", e and e[1] == "vbOcc", e)

# ---- block areas and cooking ----
e = esub(BIREN, venue_key="road_3bhk", area_block=""); check("block area: block must be chosen", e and e[1] == "vbBlock" and "A, G, H, I" in e[0], e)
e = esub(BIREN, venue_key="road_3bhk", area_block="E"); check("block area: a 2 BHK block cannot be chosen for a 3 BHK road", e and e[1] == "vbBlock", e)
e = esub(BIREN, food="cook", cook_area=""); check("cooking on site: kitchen area required", e and e[1] == "vbCook", e)
# ---- more than one place in one application ----
pl = lambda *x: [dict(venue_key=k, area_block=b) for k, b in x]
e = esub(BIREN, places=pl(("back_2bhk","E"),("back_2bhk","E"))); check("same place twice refused", e and e[1] == "vbVenue" and "twice" in e[0], e)
e = esub(BIREN, places=pl(("back_2bhk","E"),("h_i",None),("i_a",None),("fpark_2bhk","E"),("bpark_2bhk","E"))); check("at most 4 places", e and e[1] == "vbVenue" and "at most 4" in e[0], e)
e = esub(BIREN, places=pl(("back_2bhk","E"),("fpark_2bhk",None))); check("block needed for each block area", e and e[1] == "vbBlock" and e[0].startswith("Place 2"), e)
# ---- pricing ----
b1 = sub(BIREN)
r = o1("select to_jsonb(b) from vb_bookings b where id = %s", b1["id"])
check("night program: ₹3,500 + ₹5,000 deposit = ₹8,500", float(r["charge"]) == 3500 and float(r["deposit"]) == 5000 and b1["total"] == 8500, r)
check("first application has no one ahead", b1["ahead"] == 0)
bes = sub(BIREN, occasion="besnu", food="none", sound="none", sound_until="", slot="day", on_date=D(0), venue_key="i_a", pay_mode="none", pay_ref="")
r = o1("select to_jsonb(b) from vb_bookings b where id = %s", bes["id"])
check("besnu without food: free, no deposit, same day allowed", float(r["charge"]) == 0 and float(r["deposit"]) == 0 and r["pay_mode"] == "none" and r["pay_ref"] is None, r)
bf = sub(BIREN, occasion="besnu_food", slot="day", on_date=D(12), venue_key="h_i", pay_ref="412345678902")
check("besnu with food: day ₹2,500 + deposit", float(o1("select charge from vb_bookings where id=%s", bf["id"])) == 2500)
e = esub(BIREN, on_date=D(20), pay_ref="412345678901"); check("same UPI reference cannot be used twice", e and e[1] == "vbPay" and "already used" in e[0], e)
e = esub(BIREN, on_date=D(30), pay_ref="412345678909"); check("max 3 open bookings per flat", e and e[1] == "vbLimit", e)
e = esub(BIREN, on_date=D(10), slot="full", venue_key="road_3bhk", pay_ref="412345678903"); check("own flat cannot hold two bookings at the same time", e and e[1] == "vbDup", e)

# ---- the first application holds the place and time ----
e = esub(A101, block="A", flat="101", pay_ref="512345678901", slot="full")
check("same place & time already applied for: refused with guidance", e and e[1] == "vbTaken" and "applied for" in e[0] and "night program" in e[0] and "another place" in e[0], e)
a1 = sub(A101, block="A", flat="101", pay_ref="512345678901", slot="night", venue_key="road_3bhk")
check("another place at the same time is fine", a1["ahead"] == 0, a1)
a2 = sub(A101, block="A", flat="101", pay_ref="512345678902", slot="day", venue_key="hall", on_date=D(11))
check("block area stored with its block name", o1("select venue_name||'|'||area_block from vb_bookings where id=%s", a1["id"]) == "Front road of 3 BHK block – G block|G")
owner("update vb_config set pilot_flats = array['E-903','A-101','B-202']")
ax = sub(OTHER, block="B", flat="202", pay_ref="612345678920", slot="night", venue_key="road_3bhk", area_block="H")
check("same area of another block at the same time is a different place", ax["status"] == "submitted", ax)
e = esub(OTHER, block="B", flat="202", pay_ref="612345678921", slot="night", venue_key="road_3bhk", area_block="G"); check("same block area at the same time is refused", e and e[1] in ("vbTaken", "vbDup"), e)
as_(OTHER, "select vb_withdraw(%s)", ax["id"]); owner("update vb_config set pilot_flats = array['E-903','A-101']")

e = err(COMM, "select vb_decide(%s,'approved',null,false)", b1["id"]); check("approval needs payment confirmed", e and e[1] == "vbPayOk", e)
e = err(VIEW, "select vb_decide(%s,'approved',null,true)", b1["id"]); check("view-only admin cannot decide", e and e[1] == "denied", e)
check("view-only admin can see the list", len(one(VIEW, "select vb_admin_home()")["bookings"]) == 6)
e = err(COMM, "select vb_decide(%s,'changes','',true)", b1["id"]); check("send back needs a note", e and e[1] == "vbNote", e)
as_(COMM, "select vb_decide(%s,'approved',null,true)", b1["id"])
check("approved, payment marked received", o1("select status||'/'||pay_ok from vb_bookings where id=%s", b1["id"]) == "approved/true")
h = one(A101, "select vb_res_home()")
check("busy list: hall night booked, no names, not marked as A-101's", any(b["on_date"] == D(10) and b["venue_key"] == "hall" and b["state"] == "booked" and b["slot"] == "night" and b["mine"] is False for b in h["busy"]) and all("flat" not in b for b in h["busy"]))
check("busy list marks the flat's own application", any(b["venue_key"] == "road_3bhk" and b["mine"] is True and b["state"] == "requested" for b in h["busy"]))
e = esub(A101, block="A", flat="101", pay_ref="512345678903", slot="night", on_date=D(10), venue_key="hall"); check("cannot apply for a booked place and time", e and e[1] == "vbTaken" and "is already booked" in e[0], e)
e = esub(BIREN, pay_ref="412345678911", slot="night", on_date=D(10), venue_key="road_3bhk"); check("other flat cannot apply while A-101's application is waiting", e and e[1] in ("vbTaken", "vbDup"), e)
as_(COMM, "select vb_decide(%s,'rejected','The road is needed that night; please choose another date.',false)", a1["id"])
check("rejected: refund due = full amount", float(o1("select refund_due from vb_bookings where id=%s", a1["id"])) == 8500)
a3 = sub(A101, block="A", flat="101", pay_ref="512345678904", slot="night", venue_key="road_3bhk")
check("after rejection the place and time are free again", a3["status"] == "submitted")
e = esub(A101, block="A", flat="101", pay_ref="512345678905", slot="day", on_date=D(10), venue_key="hall")
check("day program on the same date does not clash with a night program", e is None, e)

# ---- sent back: still holds the place ----
as_(COMM, "select vb_decide(%s,'changes','Please tell us about the tent.',false)", a2["id"])
e = esub(BIREN, pay_ref="412345678912", slot="full", on_date=D(11), venue_key="hall"); check("sent-back application still holds the place and time", e and e[1] == "vbTaken", e)
e = esub(A101, block="A", flat="101", id=a2["id"], pay_ref="512345678902", slot="day", venue_key="hall", on_date=D(11), tent=True); check("resubmit after changes", e is None, e)
check("resubmitted application is waiting again", o1("select status from vb_bookings where id=%s", a2["id"]) == "submitted")
e = err(BIREN, "select vb_submit(%s::jsonb)", form(id=a2["id"], block="A", flat="101")); check("cannot edit another flat's application", e and e[1] in ("denied", "vbUnit"), e)

# ---- withdraw / cancel ----
as_(A101, "select vb_withdraw(%s)", a2["id"])
check("withdrawn before approval: full refund due", o1("select status||'/'||refund_due from vb_bookings where id=%s", a2["id"]) == "withdrawn/7500.00")
as_(COMM, "select vb_decide(%s,'approved',null,true)", bf["id"])
as_(BIREN, "select vb_withdraw(%s)", bf["id"])
check("approved booking cancelled ≥3 days before: full refund due", o1("select status||'/'||refund_due from vb_bookings where id=%s", bf["id"]) == "cancelled/7500.00")

# ---- after the program: settle deposit, record refund ----
e = err(COMM, "select vb_settle(%s,0,null)", b1["id"]); check("cannot settle before the program date", e and e[1] == "vbState", e)
owner("update vb_bookings set on_date = vb_today() - 1 where id = %s", b1["id"])
e = err(COMM, "select vb_settle(%s,6000,'x')", b1["id"]); check("deduction cannot exceed the deposit", e and e[1] == "vbDeduct", e)
e = err(COMM, "select vb_settle(%s,1500,'')", b1["id"]); check("deduction needs a reason", e and e[1] == "vbNote", e)
as_(COMM, "select vb_settle(%s,1500,'Cleaning complaint from F block; cleaning done by society staff')", b1["id"])
r = o1("select to_jsonb(b) from vb_bookings b where id=%s", b1["id"])
check("settled: completed, ₹1,500 deducted, ₹3,500 to refund", r["status"] == "completed" and float(r["dep_deduct"]) == 1500 and float(r["refund_due"]) == 3500, r)
e = err(COMM, "select vb_refund(%s,3500,'')", b1["id"]); check("refund needs a reference", e and e[1] == "vbRefund", e)
as_(COMM, "select vb_refund(%s,3500,'UTR 998877665544')", b1["id"])
check("refund recorded", o1("select refund_done from vb_bookings where id=%s", b1["id"]) is True)
e = err(COMM, "select vb_refund(%s,3500,'again')", b1["id"]); check("refund cannot be recorded twice", e and e[1] == "vbState", e)
lg = [x["action"] for x in one(BIREN, "select vb_res_home()")["mine"] if x["id"] == b1["id"]][0] if False else [l["action"] for x in one(BIREN, "select vb_res_home()")["mine"] if x["id"] == b1["id"] for l in x["log"]]
check("resident sees the full history", lg == ["submitted", "approved", "completed", "refunded"], lg)

# ---- multi-place application ----
as_(COMM, "select vb_settings('{\"extra_place_rate\":\"500\"}'::jsonb)")
mp = sub(A101, block="A", flat="101", pay_ref="512345678930", slot="full", on_date=D(25), venue_key="", places=pl(("h_i",None),("fpark_3bhk","A")))
r = o1("select to_jsonb(b) from vb_bookings b where id=%s", mp["id"])
check("two places: charge = full ₹3,500 + ₹500 extra place, names joined", float(r["charge"]) == 4000 and r["places_n"] == 2 and r["venue_name"] == "Space between H and I blocks + Front parking of 3 BHK block – A block", r)
hh = one(A101, "select vb_res_home()")
check("resident sees both places on the application", [x["venue_key"] for x in [m for m in hh["mine"] if m["id"] == mp["id"]][0]["places"]] == ["h_i", "fpark_3bhk"])
check("calendar shows both places as held", sum(1 for b in hh["busy"] if b["on_date"] == D(25)) == 2)
owner("update vb_config set pilot_flats = array['E-903','A-101','B-202']")
e = esub(OTHER, block="B", flat="202", pay_ref="612345678931", slot="night", on_date=D(25), venue_key="fpark_3bhk", area_block="A"); check("second place of a multi-place application is held too", e and e[1] == "vbTaken", e)
ok2 = sub(OTHER, block="B", flat="202", pay_ref="612345678932", slot="night", on_date=D(25), venue_key="fpark_3bhk", area_block="G"); check("other block's parking still free", ok2["status"] == "submitted")
as_(OTHER, "select vb_withdraw(%s)", ok2["id"]); owner("update vb_config set pilot_flats = array['E-903','A-101']")
# ---- settings ----
e = err(VIEW, "select vb_settings('{\"deposit\":\"6000\"}'::jsonb)"); check("view-only admin cannot change settings", e and e[1] == "denied", e)
e = err(COMM, "select vb_settings('{\"venues\":[{\"k\":\"hall\",\"name\":\"Hall\",\"kind\":\"hall\"},{\"k\":\"hall\",\"name\":\"Dup\",\"kind\":\"open\"}]}'::jsonb)"); check("duplicate place codes refused", e and e[1] == "vbSet", e)
r = one(COMM, "select vb_settings(%s::jsonb)", json.dumps({"deposit": "6000", "policy_md": h["cfg"]["policy_md"] + "\n\nExtra line."}))
check("rules change makes a new version", r["policy_version"] == pv + 1)
e = esub(BIREN, on_date=D(40), pay_ref="412345678905"); check("residents must accept the new rules", e and e[1] == "vbPolicy", e)
owner("update vb_config set pilot_flats = array['E-903']")
check("A-101 hidden again when removed from pilot", one(A101, "select vb_res_home()") == {"pilot_ok": False})
print(f"VB DB: {sum(ok)}/{len(ok)} passed")
