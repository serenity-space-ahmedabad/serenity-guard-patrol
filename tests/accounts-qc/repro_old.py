# Reproduce reported defects on the schema BEFORE the QC migration (synthetic data).
import psycopg2, json, uuid, threading
DSN = dict(host="/tmp", port=5499, user="postgres", dbname="t"); C = psycopg2.connect(**DSN); C.autocommit = True
def owner(q, *a):
    with C.cursor() as c: c.execute(q, a); return c.fetchall() if c.description else None
def run_as(conn, u, q, *a):
    with conn.cursor() as c:
        c.execute("begin; set local role authenticated; select set_config('request.jwt.claim.sub', %s, true)", (u,)); c.execute(q, a); r = c.fetchall() if c.description else None; c.execute("commit"); return r
def tryit(u, q, *a):
    try: return ("ok", run_as(C, u, q, *a))
    except Exception as e:
        with C.cursor() as c: c.execute("rollback")
        return ("err", str(e).split("\n")[0])
ED, SPOOF, BILL = [str(uuid.uuid4()) for _ in range(3)]
for i, u in enumerate([ED, SPOOF, BILL]): owner("insert into auth.users(id,email) values (%s,%s)", u, f"r{i}@x.y")
owner("insert into admins(user_id,name,modules,is_super) values (%s,'A','{accounts}',false)", ED)
owner("insert into admins(user_id,name,modules,is_super) values (%s,'B','{billing}',false)", BILL)
owner("insert into ev_profiles(user_id,name,mobile,block,flat) values (%s,'S','9','E','903')", SPOOF)
g1 = owner("insert into acc_ledgers(code,name,grp,sub) values ('1110','GSC','asset','Bank') returning id")[0][0]
B1 = owner("insert into acc_banks(name,ledger_id) values ('GSC',%s) returning id", g1)[0][0]
head = owner("select id from bill_heads where code='SEC'")[0][0]
b = owner("insert into bills(head_id,bill_month,bill_date,status) values (%s,'2026-05-01','2026-05-01','draft') returning id", head)[0][0]
pid = owner("insert into bill_particulars(head_id,name,rate) values (%s,'W',10000) returning id", head)[0][0]
owner("insert into bill_lines(bill_id,particular_id,qty) values (%s,%s,1)", b, pid); owner("update bills set status='approved' where id=%s", b)
out = {}
out["0.50 tolerance: ₹10,000.40 accepted on ₹10,000 bill"] = tryit(ED, "select acc_bill_pay(%s,'2026-05-20',10000.40,%s,'NEFT','U',null)", b, g1)[0]
owner("update acc_vouchers set status='cancelled' where bill_id=%s", b); owner("update bills set status='approved', paid_on=null where id=%s", b)
res = []
def t():
    c = psycopg2.connect(**DSN)
    try: res.append(run_as(c, ED, "select acc_bill_pay(%s,'2026-05-21',6000,%s,'NEFT','d',null)", b, g1)[0][0]["vno"])
    except Exception as e: res.append("refused")
    finally: c.close()
ts = [threading.Thread(target=t) for _ in range(6)]; [x.start() for x in ts]; [x.join() for x in ts]
out["concurrent ₹6,000 payments on ₹10,000 bill (successes)"] = (sum(1 for x in res if x != "refused"), float(owner("select coalesce(sum(l.dr),0) from acc_vouchers v join acc_voucher_lines l on l.voucher_id=v.id where v.bill_id=%s and v.status='posted' and l.ledger_id=(select id from acc_ledgers where code='2200')", b)[0][0]))
out["spoofed profile E-903 can open acc_year"] = tryit(SPOOF, "select acc_year('2026-27')")[0]
out["billing-only admin can read bank suggestions"] = tryit(BILL, "select acc_bank_suggest(%s)", B1)[0]
out["billing-only admin can call acc_actuals_fy"] = tryit(BILL, "select count(*) from acc_actuals_fy('2026-27')")[0]
gym = owner("select id from acc_depts where name='Gym fees'")[0][0]
a = owner("insert into acc_actuals(dept_id,kind,month,amount) values (%s,'income','2025-06-01',10) returning id", gym)[0][0]
owner("insert into acc_fy_close(fy) values ('2025-26')")
out["closed year: entry moved OUT of closed FY"] = tryit(ED, "update acc_actuals set month='2026-06-01' where id=%s", a)[0]
out["closed-year marker deleted by accounts admin"] = tryit(ED, "delete from acc_fy_close where fy='2025-26'")[0]
v = owner("select id from acc_vouchers where status='posted' limit 1")[0][0]
out["posted voucher edited directly (amount)"] = tryit(ED, "update acc_voucher_lines set dr=dr+1, cr=cr where voucher_id=%s and dr>0", v)[0]
out["empty posted voucher accepted"] = tryit(ED, "insert into acc_vouchers(vtype,vdate) values ('journal','2026-06-01') returning id")[0]
for k, x in out.items(): print(f"{k}: {x}")
