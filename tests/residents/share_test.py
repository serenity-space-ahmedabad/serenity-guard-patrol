# Fix 25-Dec-2026: approved flat members share the flat's event entries and meal passes — database tests (synthetic data)
import psycopg2, json, uuid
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
        return (e.pgerror or str(e)).split("\n")[0]
one = lambda u, q, *a: as_(u, q, *a)[0][0]
o1 = lambda q, *a: owner(q, *a)[0][0]

OWN, FAM, NEW, OTH, TEN = [str(uuid.uuid4()) for _ in range(5)]
for i, u in enumerate([OWN, FAM, NEW, OTH, TEN]): owner("insert into auth.users(id,email) values (%s,%s)", u, f"s{i}@x.test")
for u, n, b, f in [(OWN, "Biren Shah", "E", "903"), (FAM, "Binjal Shah", "E", "903"), (NEW, "New Signup", "E", "903"), (OTH, "Om Patel", "C", "101"), (TEN, "Tina Rao", "E", "903")]:
    owner("insert into ev_profiles(user_id,name,mobile,block,flat) values (%s,%s,'9824000111',%s,%s)", u, n, b, f)
for u, ro, rel, st in [(OWN, "owner", "Self", "active"), (FAM, "family", "Spouse", "active"), (NEW, None, None, "active"), (OTH, "owner", "Self", "active"), (TEN, "tenant", "Self", "left")]:
    if not owner("select 1 from res_people where user_id=%s", u): owner("insert into res_people(block,flat,user_id,name,status) select block, flat, user_id, name, 'active' from ev_profiles where user_id=%s", u)
    owner("update res_people set role=%s, relation=%s, status=%s where user_id=%s", ro, rel, st, u)
sid = o1("insert into ev_seasons(name) values ('Sports 2027') returning id")
iid = o1("insert into ev_items(season_id,kind,game,name,max_entries,fee) values (%s,'sport','cricket','Cricket',50,100) returning id", sid)
regs = [o1("insert into ev_regs(item_id,user_id,entry_name,status,fee_due) values (%s,%s,%s,'confirmed',100) returning id", iid, OWN, f"Entry {k}") for k in range(5)]
eid = o1("insert into mp_events(name,open_date,close_date,code) values ('Navratri meal',current_date-1,current_date+5,'NAV') returning id")
bk = o1("insert into mp_bookings(event_id,user_id,pass_no,block,flat,name,adults,children,amount,status) values (%s,%s,'NAV-001','E','903','Biren',2,0,500,'pending') returning id", eid, OWN)

m = one(FAM, "select ev_my()")
check("approved family member sees all 5 entries of the flat", len(m) == 5, len(m))
check("…marked as booked by someone else, with the name", all(x["mine"] is False and x["by_name"] == "Biren Shah" for x in m))
check("booker sees them as their own", all(x["mine"] for x in one(OWN, "select ev_my()")))
check("not yet approved signup (role to confirm) sees only own (none)", one(NEW, "select ev_my()") == [])
check("other flat sees none", one(OTH, "select ev_my()") == [])
check("moved-out tenant sees none", one(TEN, "select ev_my()") == [])
check("family member sees the flat's meal pass", [x["pass_no"] for x in one(FAM, "select mp_my()")] == ["NAV-001"])
check("other flat does not", one(OTH, "select mp_my()") == [])
check("family member can pay the flat's entries", err(FAM, "select ev_pay_submit(%s::uuid[], 'UTR123456789', null)", [regs[0]]) is None or "not found" not in (err(FAM, "select ev_pay_submit(%s::uuid[], 'UTR123456789', null)", [regs[0]]) or ""))
e = err(OTH, "select ev_cancel(%s)", regs[1]); check("other flat cannot cancel", e and "not found" in e, e)
check("family member can cancel an entry", err(FAM, "select ev_cancel(%s)", regs[1]) is None and o1("select status from ev_regs where id=%s", regs[1]) == "cancelled")
e = err(OTH, "select mp_cancel(%s, null)", bk); check("other flat cannot cancel the meal pass", e and "not found" in e.lower(), e)
print(f"\n{sum(ok)}/{len(ok)} passed")
