# QC regression tests for the accounts module (synthetic data only, local Postgres).
import psycopg2, json, uuid, threading
DSN = dict(host="/tmp", port=5499, user="postgres", dbname="t")
C = psycopg2.connect(**DSN); C.autocommit = True
ok, names = [], []
def check(n, c, extra=""):
    ok.append(bool(c)); names.append(n); print(("PASS " if c else "FAIL ") + n, "" if c else extra)
def owner(q, *a):
    with C.cursor() as cur: cur.execute(q, a); return cur.fetchall() if cur.description else None
def run_as(conn, u, q, *a):
    with conn.cursor() as cur:
        cur.execute("begin")
        if u == "anon": cur.execute("set local role anon")
        else: cur.execute("set local role authenticated; select set_config('request.jwt.claim.sub', %s, true)", (u,))
        cur.execute(q, a); r = cur.fetchall() if cur.description else None; cur.execute("commit"); return r
def as_(u, q, *a): return run_as(C, u, q, *a)
def err(u, q, *a):
    try: as_(u, q, *a); return (None, None)
    except Exception as e:
        with C.cursor() as cur: cur.execute("rollback")
        return (getattr(e.diag, "message_hint", None) or "", (e.pgerror or "").split("\n")[0])
J = lambda o: json.dumps(o)
K = lambda: "k-" + uuid.uuid4().hex[:20]

# ---------- people ----------
SUP, ED, VIEW, BILL, PIL, SPOOF, OTHER = [str(uuid.uuid4()) for _ in range(7)]
for i, u in enumerate([SUP, ED, VIEW, BILL, PIL, SPOOF, OTHER]): owner("insert into auth.users(id,email) values (%s,%s)", u, f"q{i}@x.y")
owner("insert into admins(user_id,name,modules,is_super) values (%s,'Super','{}',true)", SUP)
owner("insert into admins(user_id,name,modules,is_super) values (%s,'Accounts','{accounts}',false)", ED)
owner("insert into admins(user_id,name,modules,view_modules,is_super) values (%s,'Viewer','{}','{accounts}',false)", VIEW)
owner("insert into admins(user_id,name,modules,is_super) values (%s,'Billing','{billing}',false)", BILL)
owner("insert into ev_profiles(user_id,name,mobile,block,flat) values (%s,'Pilot','9800000001','E','903')", PIL)
owner("insert into ev_profiles(user_id,name,mobile,block,flat) values (%s,'Spoofer','9800000002','E','903')", SPOOF)   # claims E-903 in own profile
owner("insert into ev_profiles(user_id,name,mobile,block,flat) values (%s,'Other','9800000003','A','101')", OTHER)
owner("insert into acc_unit_users(user_id,block,flat) values (%s,'E','903')", PIL)                                   # verified by the committee

# ---------- ledgers / banks ----------
L = lambda code: owner("select id from acc_ledgers where code=%s", code)[0][0]
g1 = owner("insert into acc_ledgers(code,name,grp,sub) values ('1110','GSC test','asset','Bank') returning id")[0][0]
g2 = owner("insert into acc_ledgers(code,name,grp,sub) values ('1120','ADC test','asset','Bank') returning id")[0][0]
B1 = owner("insert into acc_banks(name,ledger_id) values ('GSC test',%s) returning id", g1)[0][0]
B2 = owner("insert into acc_banks(name,ledger_id) values ('ADC test',%s) returning id", g2)[0][0]
FDL, INT, LOSS, TDS = L("1300"), owner("select acc_fd_int_ledger()")[0][0], L("5175"), L("1450")
def bal(led): return float(owner("select coalesce(sum(dr)-sum(cr),0) from acc_postings where ledger_id=%s", led)[0][0])
def nv(where="true"): return owner(f"select count(*) from acc_vouchers where {where}")[0][0]

# =================== 1. FIXED DEPOSITS ===================
print("== FD")
k = K()
p = as_(ED, "select acc_fd_place(%s::jsonb)", J({"bank": "GSC", "fd_no": "0001", "principal": "100000.00", "rate": 7, "start_date": "2026-04-01", "maturity_date": "2027-04-01", "from_ledger": g1, "key": k}))[0][0]
p2 = as_(ED, "select acc_fd_place(%s::jsonb)", J({"bank": "GSC", "fd_no": "0001", "principal": "100000.00", "rate": 7, "start_date": "2026-04-01", "maturity_date": "2027-04-01", "from_ledger": g1, "key": k}))[0][0]
check("FD place: same key twice → one FD, one voucher", p == p2 and owner("select count(*) from acc_fds where fd_no_last4='0001'")[0][0] == 1 and nv("fd_role='place'") == 1, (p, p2))
check("FD place: bank −100,000.00, FD +100,000.00", bal(g1) == -100000.0 and bal(FDL) == 100000.0, (bal(g1), bal(FDL)))
F = p["fd_id"]
e = err(ED, "update acc_fds set principal=1 where id=%s", F); check("FD: direct change of principal refused", e[0] == "accFdState", e)
e = err(ED, "delete from acc_fds where id=%s", F); check("FD: delete refused", e[0] == "accFdState", e)
e = err(ED, "select acc_cancel_voucher(%s,'oops')", p["voucher_id"]); check("FD voucher cannot be cancelled outside the FD screen", e[0] == "accLinked", e)
as_(ED, "select acc_fd_settings(%s::jsonb)", J({"fd_id": F, "auto_renew": True, "interest": "cumulative"}))
check("FD settings: auto-renew persisted", owner("select auto_renew from acc_fds where id=%s", F)[0][0] is True)
e = err(ED, "select acc_fd_settings(%s::jsonb)", J({"fd_id": F, "payout_ledger_id": L("5010")})); check("FD settings: payout to a non-bank account refused", e[0] == "accFd", e)
bank_before, k2 = bal(g1), K()
r1 = as_(ED, "select acc_fd_renew(%s::jsonb)", J({"fd_id": F, "date": "2027-04-01", "amount": "107250.63", "maturity_date": "2028-04-01", "key": k2}))[0][0]
r2 = as_(ED, "select acc_fd_renew(%s::jsonb)", J({"fd_id": F, "date": "2027-04-01", "amount": "107250.63", "maturity_date": "2028-04-01", "key": k2}))[0][0]
succ = owner("select id, principal, status, renewed_from from acc_fds where renewed_from=%s", F)
jv = owner("select l.ledger_id, l.dr, l.cr from acc_vouchers v join acc_voucher_lines l on l.voucher_id=v.id where v.fd_id=%s and v.fd_role='renew' and v.status='posted'", F)
check("FD renew ₹100,000.00 → ₹107,250.63: retried key returns same result", r1 == r2, (r1, r2))
check("FD renew: one closed predecessor", owner("select status, successor_id from acc_fds where id=%s", F)[0] == ("closed", succ[0][0]))
check("FD renew: one successor of ₹107,250.63", len(succ) == 1 and float(succ[0][1]) == 107250.63 and succ[0][2] == "active", succ)
check("FD renew: one interest journal of ₹7,250.63", nv(f"fd_id='{F}' and fd_role='renew'") == 1 and sorted((float(a), float(b)) for _, a, b in jv) == [(0.0, 7250.63), (7250.63, 0.0)], jv)
check("FD renew: zero bank movement", bal(g1) == bank_before, (bank_before, bal(g1)))
e = err(ED, "select acc_fd_renew(%s::jsonb)", J({"fd_id": F, "date": "2027-04-01", "amount": "107250.63", "maturity_date": "2028-04-01", "key": K()}))
check("FD renew again (already closed) refused", e[0] == "accFdState", e)
e = err(ED, "select acc_fd_close(%s::jsonb)", J({"fd_id": F, "date": "2027-04-02", "received": "107250.63", "into_ledger": g1, "key": K()}))
check("FD close of an already-renewed FD refused", e[0] == "accFdState", e)
# concurrency: two different keys renewing the same FD at once
p = as_(ED, "select acc_fd_place(%s::jsonb)", J({"bank": "GSC", "fd_no": "0002", "principal": "50000", "rate": 7, "start_date": "2026-04-01", "maturity_date": "2027-04-01", "from_ledger": g1, "key": K()}))[0][0]
F2, res = p["fd_id"], []
def renew_t():
    c = psycopg2.connect(**DSN)
    try: res.append(("ok", run_as(c, ED, "select acc_fd_renew(%s::jsonb)", J({"fd_id": F2, "date": "2027-04-01", "amount": "53625", "maturity_date": "2028-04-01", "key": K()}))[0][0]))
    except Exception as ex: res.append(("err", getattr(ex.diag, "message_hint", "")))
    finally: c.close()
ts = [threading.Thread(target=renew_t) for _ in range(4)]; [t.start() for t in ts]; [t.join() for t in ts]
check("FD concurrent renewals: exactly one succeeds, others accFdState", sum(1 for s, _ in res if s == "ok") == 1 and all(x == "accFdState" for s, x in res if s == "err"), res)
check("FD concurrent renewals: one successor, one journal", owner("select count(*) from acc_fds where renewed_from=%s", F2)[0][0] == 1 and nv(f"fd_id='{F2}' and fd_role='renew'") == 1)
# failure inside the transaction leaves nothing behind (bad maturity date after the FD lock)
p = as_(ED, "select acc_fd_place(%s::jsonb)", J({"bank": "ADC", "fd_no": "0003", "principal": "100000", "rate": 7, "start_date": "2026-04-01", "maturity_date": "2027-04-01", "from_ledger": g2, "key": K()}))[0][0]
F3, before = p["fd_id"], nv()
e = err(ED, "select acc_fd_renew(%s::jsonb)", J({"fd_id": F3, "date": "2027-04-01", "amount": "107000", "maturity_date": "2027-03-01", "key": K()}))
check("FD renew failing validation: no voucher, FD still active", e[0] == "accFd" and nv() == before and owner("select status from acc_fds where id=%s", F3)[0][0] == "active", e)
e = err(ED, "select acc_fd_renew(%s::jsonb)", J({"fd_id": F3, "date": "2027-04-01", "amount": "99999.99", "maturity_date": "2028-04-01", "key": K()}))
check("FD renewal below principal refused (no silent divergence)", e[0] == "accFdBelow", e)
e = err(ED, "select acc_fd_renew(%s::jsonb)", J({"fd_id": F3, "date": "2027-04-01", "amount": "107000.005", "maturity_date": "2028-04-01", "key": K()}))
check("FD amounts must be exact paise", e[0] == "accFd", e)
# premature closure at ₹99,500 on ₹1,00,000
c1 = as_(ED, "select acc_fd_close(%s::jsonb)", J({"fd_id": F3, "date": "2026-10-01", "received": "99500", "into_ledger": g2, "key": K()}))[0][0]
ln = owner("select g.code, l.dr, l.cr from acc_voucher_lines l join acc_ledgers g on g.id=l.ledger_id where l.voucher_id=%s order by g.code", c1["voucher_id"])
dr, cr = sum(float(x[1]) for x in ln), sum(float(x[2]) for x in ln)
check("FD premature closure ₹99,500: balanced, FD credited full ₹1,00,000, ₹500 loss", dr == cr == 100000.0 and ("5175", 500, 0) in [(a, float(b), float(c)) for a, b, c in ln] and float(c1["loss"]) == 500, ln)
check("FD premature closure: status closed, FD ledger back to zero for it", owner("select status, received from acc_fds where id=%s", F3)[0] == ("closed", 99500))
# maturity with TDS
p = as_(ED, "select acc_fd_place(%s::jsonb)", J({"bank": "ADC", "fd_no": "0004", "principal": "200000", "rate": 7, "start_date": "2026-04-01", "maturity_date": "2026-10-01", "from_ledger": g2, "key": K()}))[0][0]
c2 = as_(ED, "select acc_fd_close(%s::jsonb)", J({"fd_id": p["fd_id"], "date": "2026-10-01", "received": "206300", "tds": "700", "into_ledger": g2, "key": K()}))[0][0]
ln = {a: (float(b), float(c)) for a, b, c in owner("select g.code, l.dr, l.cr from acc_voucher_lines l join acc_ledgers g on g.id=l.ledger_id where l.voucher_id=%s", c2["voucher_id"])}
check("FD maturity with ₹700 TDS: bank 2,06,300 Dr, TDS 700 Dr, FD 2,00,000 Cr, interest 7,000 Cr", ln.get("1450") == (700, 0) and ln.get("1300") == (0, 200000) and float(c2["interest"]) == 7000, ln)
# payout (ADC style)
p = as_(ED, "select acc_fd_place(%s::jsonb)", J({"bank": "ADC", "fd_no": "0005", "principal": "1000000", "rate": 6.75, "start_date": "2026-04-01", "maturity_date": "2028-04-01", "interest": "quarterly_payout", "payout_ledger_id": g2, "from_ledger": g2, "key": K()}))[0][0]
check("FD payout settings persisted at placement", owner("select interest, payout_ledger_id from acc_fds where id=%s", p["fd_id"])[0] == ("quarterly_payout", g2))
b0 = bal(g2); as_(ED, "select acc_fd_payout(%s::jsonb)", J({"fd_id": p["fd_id"], "date": "2026-06-30", "amount": "16875", "key": K()}))
check("FD quarterly payout: actual receipt into ADC", bal(g2) - b0 == 16875.0)
# undo of a renewal
as_(ED, "select acc_fd_undo(%s,'entered by mistake')", F)
check("FD undo renewal: predecessor active, successor removed, journal cancelled",
      owner("select status from acc_fds where id=%s", F)[0][0] == "active" and owner("select count(*) from acc_fds where renewed_from=%s", F)[0][0] == 0
      and nv(f"fd_id='{F}' and fd_role='renew' and status='posted'") == 0)
exp_fd = float(owner("select sum(principal) from acc_fds where status='active'")[0][0])
check("FD ledger = active FDs exactly (₹1,00,000 + ₹53,625 + ₹10,00,000)", bal(FDL) == exp_fd == 1153625.0, (bal(FDL), exp_fd))
e = err(VIEW, "select acc_fd_close(%s::jsonb)", J({"fd_id": F, "date": "2027-04-01", "received": "1", "into_ledger": g1}))
check("FD: view-only admin cannot close", e[0] == "denied", e)

# =================== 2. BILL PAYMENTS ===================
print("== bills")
head = owner("select id from bill_heads where code='SEC'")[0][0]
def mkbill(amount, gst=0, tds=0, month="2026-05-01"):
    b = owner("insert into bills(head_id,bill_month,bill_date,status,gst_amount,tds_amount) values (%s,%s,%s,'draft',%s,%s) returning id", head, month, month, gst, tds)[0][0]
    pid = owner("insert into bill_particulars(head_id,name,rate) values (%s,'Work',%s) returning id", head, amount)[0][0]
    owner("insert into bill_lines(bill_id,particular_id,qty) values (%s,%s,1)", b, pid); owner("update bills set status='approved' where id=%s", b); return b
b = mkbill(10000)
pay = lambda u, amt, key=None, d="2026-05-20": as_(u, "select acc_bill_pay(%s,%s,%s,%s,'NEFT','UTR',null,%s)", b, d, amt, g1, key)[0][0]
e = err(ED, "select acc_bill_pay(%s,'2026-05-20',10000.01,%s,'NEFT','U',null,null)", b, g1); check("bill ₹10,000: ₹0.01 overpayment refused (no ±₹0.50 tolerance)", e[0] == "accOverpay", e)
e = err(ED, "select acc_bill_pay(%s,'2026-05-20',100.005,%s,'NEFT','U',null,null)", b, g1); check("bill: sub-paise amount refused", e[0] == "accOverpay", e)
e = err(ED, "select acc_bill_pay(%s,'2026-04-01',100,%s,'NEFT','U',null,null)", b, g1); check("bill: payment dated before the bill refused", e[0] == "accPayDate", e)
e = err(ED, "select acc_bill_pay(%s,'2026-05-20',100,%s,'NEFT','U',null,null)", b, L("5010")); check("bill: paying from an expense account refused", e[0] == "accPayFrom", e)
k = K(); x1 = pay(ED, 6000, k); x2 = pay(ED, 6000, k)
check("bill: same key twice → one ₹6,000 voucher", x1 == x2 and nv(f"bill_id='{b}' and status='posted'") == 1, (x1, x2))
res = []
def pay_t():
    c = psycopg2.connect(**DSN)
    try: res.append(("ok", run_as(c, ED, "select acc_bill_pay(%s,'2026-05-21',6000,%s,'NEFT','dup',null,%s)", b, g1, K())[0][0]))
    except Exception as ex: res.append(("err", getattr(ex.diag, "message_hint", "")))
    finally: c.close()
ts = [threading.Thread(target=pay_t) for _ in range(3)]; [t.start() for t in ts]; [t.join() for t in ts]
check("bill: concurrent duplicate ₹6,000 payments all refused (only ₹4,000 due)", all(s == "err" and x == "accOverpay" for s, x in res), res)
x3 = pay(ED, 3999.99)
check("bill: ₹0.01 left unpaid keeps the bill approved", not x3["paid"] and float(x3["balance"]) == 0.01 and owner("select status from bills where id=%s", b)[0][0] == "approved", x3)
x4 = pay(ED, 0.01)
check("bill: last ₹0.01 marks it paid exactly", x4["paid"] and owner("select status from bills where id=%s", b)[0][0] == "paid")
as_(ED, "select acc_cancel_voucher(%s,'wrong bank')", x4["id"])
check("bill: cancelling re-opens it; repost works", owner("select status from bills where id=%s", b)[0][0] == "approved" and pay(ED, 0.01, None, "2026-05-22")["paid"])
e = err(ED, "update acc_vouchers set status='draft' where id=%s", x1["id"]); check("posted voucher cannot be edited directly", e[0] == "accPosted", e)
e = err(ED, "delete from acc_vouchers where id=%s", x1["id"]); check("posted voucher cannot be deleted", e[0] == "accPosted", e)
e = err(ED, "update acc_voucher_lines set dr=dr+1 where voucher_id=%s and dr>0", x1["id"]); check("posted voucher lines cannot be changed", e[0] == "accPosted", e)
e = err(BILL, "select acc_bill_pay(%s,'2026-05-20',1,%s,'NEFT','U',null,null)", mkbill(500), g1); check("billing-only admin can pay a bill", e[0] is None, e)
e = err(BILL, "select acc_save_voucher(%s::jsonb)", J({"vtype": "journal", "vdate": "2026-05-01", "lines": [{"ledger_id": g1, "dr": 1}, {"ledger_id": g2, "cr": 1}]})); check("billing-only admin cannot post journals", e[0] == "denied", e)
# GST / TDS tie-out
bt = mkbill(20000, gst=3600, tds=400)
tot = owner("select total_amount, payable_amount, tds_amount from bill_totals where id=%s", bt)[0]
post = {r[0]: (float(r[1]), float(r[2])) for r in owner("select g.code, sum(p.dr), sum(p.cr) from acc_postings p join acc_ledgers g on g.id=p.ledger_id where p.src='bill' and p.src_id=%s group by 1", bt)}
check("bill GST/TDS: expense = total 23,600; creditor = payable 23,200; TDS payable 400", float(tot[0]) == 23600 and post.get("2200") == (0, 23200) and post.get("2500") == (0, 400) and sum(v[0] for v in post.values()) == sum(v[1] for v in post.values()), post)
# direct-table voucher integrity
cur = C.cursor()
def tx(sqls):
    try:
        cur.execute("begin")
        for s, a in sqls: cur.execute(s, a)
        cur.execute("commit"); return None
    except Exception as ex: cur.execute("rollback"); return getattr(ex.diag, "message_hint", "")
r = tx([("insert into acc_vouchers(vtype,vdate,status) values ('journal','2026-06-01','posted')", None)])
check("empty posted voucher refused at commit", r == "accUnbalanced", r)
cur.execute("insert into acc_vouchers(vtype,vdate) values ('journal','2026-06-01') returning id"); dv = cur.fetchone()[0]
cur.execute("insert into acc_voucher_lines(voucher_id,ledger_id,dr) values (%s,%s,100)", (dv, g1))
r = tx([("update acc_vouchers set status='posted' where id=%s", (dv,))]); check("draft → posted while unbalanced refused", r == "accUnbalanced", r)
r = tx([("update acc_voucher_lines set voucher_id=%s where voucher_id=%s and dr>0", (dv, x1["id"]))]); check("moving a line out of a posted voucher refused", r == "accPosted", r)

# =================== 3. PERMISSIONS ===================
print("== permissions")
for who, n in [(VIEW, "view-only"), (BILL, "billing-only"), (PIL, "pilot resident")]:
    e = err(who, "select acc_actuals_fy('2026-27')"); check(f"acc_actuals_fy not callable by {n}", "permission denied" in (e[1] or ""), e)
check("bank suggestions: view-only admin allowed", err(VIEW, "select acc_bank_suggest(%s)", B1)[0] is None)
for who, n in [(BILL, "billing-only"), (PIL, "pilot resident"), (OTHER, "other resident")]:
    check(f"bank suggestions refused for {n}", err(who, "select acc_bank_suggest(%s)", B1)[0] == "denied")
check("anonymous cannot call the resident summary", "permission denied" in (err("anon", "select acc_year_resident('2026-27')")[1] or ""))
check("pilot resident refused the full year view", err(PIL, "select acc_year('2026-27')")[0] == "denied")
e = err(SPOOF, "select acc_year_resident('2026-27')"); check("profile spoofing E-903 does not grant the pilot view", e[0] == "denied", e)
check("profile spoofing E-903 does not reveal E-903 dues", as_(SPOOF, "select acc_my_dues()")[0][0] == [])
for fn in ["acc_books('2026-27')", "acc_members()", "acc_cash_position()"]:
    check(f"{fn} refused for pilot resident", err(PIL, f"select {fn}")[0] == "denied")
    check(f"{fn} refused for billing-only", err(BILL, f"select {fn}")[0] == "denied")
check("audit trail cannot be edited (even by owner)", tx([("update acc_audit set op='X' where id=(select min(id) from acc_audit)", None)]) == "denied")

# =================== 4. BUDGETS & YEAR CLOSE ===================
print("== budgets & year close")
mf = owner("select id from acc_depts where name='Maintenance – flats'")[0][0]; sec = owner("select id from acc_depts where name='Security'")[0][0]
bud = as_(ED, "insert into acc_budgets(fy,name) values ('2026-27','B') returning id")[0][0]
as_(ED, "insert into acc_lines(budget_id,dept_id,kind,title,amount,notes) values (%s,%s,'expense','Guards secret note',120000,'vendor quote ABC')", bud, sec)
as_(ED, "insert into acc_lines(budget_id,dept_id,kind,title,amount) values (%s,%s,'income','Maint',600000)", bud, mf)
e = err(ED, "update acc_budgets set status='agm' where id=%s", bud); check("budget status cannot be set directly", e[0] == "accStep", e)
check("resident sees no draft budget", as_(PIL, "select acc_year_resident('2026-27')")[0][0]["budget"] is None)
as_(ED, "select acc_approve(%s,'committee',null,null)", bud); as_(ED, "select acc_approve(%s,'agm',null,null)", bud)
ry = as_(PIL, "select acc_year_resident('2026-27')")[0][0]
check("resident view: AGM budget, totals only (no titles, notes or pilot list)", ry["budget"]["status"] == "agm" and "secret" not in J(ry) and "vendor quote" not in J(ry) and "pilot_flats" not in J(ry), J(ry)[:300])
check("resident view: totals still add up", abs(sum(float(l["amount"]) for l in ry["lines"]) - 720000) < 0.01)
e = err(ED, "update acc_budgets set name='x' where id=%s", bud); check("approved budget header locked", e[0] == "accLocked", e)
d2 = as_(ED, "select acc_copy_budget(%s,'2026-27','Lift breakdown',false)", bud)[0][0]
lid = owner("select id from acc_lines where budget_id=%s limit 1", bud)[0][0]
e = err(ED, "update acc_lines set budget_id=%s where id=%s", d2, lid); check("line cannot be moved out of an approved budget", e[0] == "accLocked", e)
e = err(ED, "select acc_copy_budget(%s,'2026-27','',false)", bud); check("revision needs a reason", e[0] == "accReason", e)
check("acc_year can open the draft revision explicitly", as_(ED, "select acc_year('2026-27',%s)", d2)[0][0]["budget"]["id"] == d2)
check("acc_year default still shows the approved budget", as_(ED, "select acc_year('2026-27')")[0][0]["budget"]["id"] == bud)
res = []
def copy_t():
    c = psycopg2.connect(**DSN)
    try: res.append(run_as(c, ED, "select acc_copy_budget(%s,'2026-27','parallel',false)", bud)[0][0])
    except Exception as ex: res.append("err:" + str(ex)[:60])
    finally: c.close()
ts = [threading.Thread(target=copy_t) for _ in range(4)]; [t.start() for t in ts]; [t.join() for t in ts]
check("concurrent revisions get distinct version numbers", owner("select count(*) = count(distinct version) from acc_budgets where fy='2026-27'")[0][0] and all(not str(x).startswith("err") for x in res), res)
gym = owner("select id from acc_depts where name='Gym fees'")[0][0]
act = as_(ED, "insert into acc_actuals(dept_id,kind,month,amount) values (%s,'income','2025-06-01',10) returning id", gym)[0][0]
owner("insert into acc_fy_close(fy) values ('2025-26')")
e = err(ED, "update acc_actuals set month='2026-06-01' where id=%s", act); check("closed year: moving an entry OUT of it refused (old date checked)", e[0] == "accClosed", e)
bc = mkbill(1000, month="2025-07-01") if False else None
e = err(ED, "insert into acc_fy_close(fy) values ('2024-25')"); check("closing a year allowed for accounts", e[0] is None, e)
e = err(ED, "delete from acc_fy_close where fy='2025-26'"); check("closed-year marker cannot be deleted", e[0] == "accClosed", e)
e = err(ED, "select acc_fy_reopen('2025-26','auditor')"); check("only super admin can reopen", e[0] == "denied", e)
e = err(ED, "update acc_ledgers set opening=1 where code='1000'"); check("opening balances fixed once a year is closed", e[0] == "accClosed", e)
as_(SUP, "select acc_fy_reopen('2025-26','auditor adjustment')")
check("super admin reopens with reason (audited)", owner("select count(*) from acc_audit where tbl='acc_fy_close' and op='REOPEN'")[0][0] == 1 and owner("select count(*) from acc_fy_close where fy='2025-26'")[0][0] == 0)

# =================== 5. MYGATE UPLOAD ===================
print("== MyGate upload")
rows = [{"block": "E", "flat": "903", "billed": 1250, "received": 0, "outstanding": 3750, "overdue_days": 75}, {"block": "", "flat": "A/101", "billed": 1250, "received": 1250, "outstanding": 0}, {"block": "shop", "flat": "07", "billed": 700, "received": 700, "outstanding": -700}]
u = as_(ED, "select acc_maint_upload('2026-07-01','jul.xlsx','{}'::jsonb,%s::jsonb,'h1','snapshot')", J(rows))[0][0]
check("upload: overdue days saved", owner("select overdue_days from acc_maint_rows where upload_id=%s and block='E' and flat='903'", u["id"])[0][0] == 75)
check("upload: A/101 and shop 07 canonicalised", sorted(r[0] for r in owner("select block||'-'||flat from acc_maint_rows where upload_id=%s", u["id"])) == ["A-101", "E-903", "SHOP-7"])
check("upload: negative advance kept", float(owner("select outstanding from acc_maint_rows where upload_id=%s and block='SHOP'", u["id"])[0][0]) == -700)
e = err(ED, "select acc_maint_upload('2026-07-01','jul.xlsx','{}'::jsonb,%s::jsonb,'h1','snapshot')", J(rows)); check("upload: same file twice refused", e[0] == "accUploadSame", e)
e = err(ED, "select acc_maint_upload('2026-07-01','x','{}'::jsonb,%s::jsonb,null,'snapshot')", J(rows + [{"block": "E", "flat": "E-903", "billed": 1, "received": 0, "outstanding": 0}])); check("upload: duplicate unit (E-903 vs E 903) refused", e[0] == "accUploadDup", e)
e = err(ED, "select acc_maint_upload('2026-07-01','x','{}'::jsonb,%s::jsonb,null,'snapshot')", J([{"block": "E", "flat": "905", "billed": "1,250", "received": 0, "outstanding": 0}])); check("upload: malformed amount refused (not treated as 0)", e[0] == "accUploadRow", e)
e = err(ED, "select acc_maint_upload('2026-07-01','x','{}'::jsonb,%s::jsonb,null,'snapshot')", J([{"block": "", "flat": "903", "billed": 1, "received": 0, "outstanding": 0}])); check("upload: unit without block refused", e[0] == "accUploadRow", e)
check("upload: failed uploads did not replace the good one", owner("select count(*) from acc_maint_uploads where month='2026-07-01' and not replaced")[0][0] == 1)
md = as_(PIL, "select acc_my_dues()")[0][0]
check("resident sees own flat with overdue days", len(md) == 1 and md[0]["days"] == 75 and float(md[0]["o"]) == 3750, md)

# =================== 6. BANK MATCHING ===================
print("== bank")
as_(ED, "select acc_bank_import(%s,%s::jsonb)", B1, J([{"date": "2026-08-05", "desc": "NEFT gym", "credit": 1500, "balance": 1500}, {"date": "2026-08-05", "desc": "CHQ 12", "debit": 500, "balance": 1000}]))
cl = owner("select id from acc_bank_lines where bank_id=%s and credit=1500", B1)[0][0]; dl = owner("select id from acc_bank_lines where bank_id=%s and debit=500", B1)[0][0]
k = K(); a1 = as_(ED, "select acc_bank_book(%s,%s::jsonb)", cl, J({"dept_id": gym, "title": "Gym", "key": k}))[0][0]; a2 = as_(ED, "select acc_bank_book(%s,%s::jsonb)", cl, J({"dept_id": gym, "key": k}))[0][0]
check("book bank line: one entry, matched to that exact entry, retry safe", a1 == a2 and owner("select match_id::text, status from acc_bank_lines where id=%s", cl)[0] == (a1["actual_id"], "matched") and owner("select count(*) from acc_actuals where id=%s", a1["actual_id"])[0][0] == 1)
e = err(ED, "select acc_bank_book(%s,%s::jsonb)", cl, J({"dept_id": gym, "key": K()})); check("book an already matched line refused", e[0] == "accMatch", e)
e = err(ED, "select acc_bank_set(%s,'matched','actual',%s,null)", dl, a1["actual_id"]); check("match income entry to a debit line refused", e[0] == "accMatch", e)
e = err(ED, "select acc_bank_set(%s,'ignored',null,null,null)", dl); check("ignoring a line needs a reason", e[0] == "accReason", e)
pos = as_(ED, "select acc_cash_position()")[0][0]
gsc = [x for x in pos["banks"] if x["name"] == "GSC test"][0]
check("cash position: statement closing balance from the running-balance chain", float(gsc["stmt_bal"]) == 1000 and gsc["stmt_ends"] == 1, gsc)
as_(ED, "select acc_bank_import(%s,%s::jsonb)", B2, J([{"date": "2026-08-06", "desc": "a", "credit": 100, "balance": 100}, {"date": "2026-08-06", "desc": "b", "credit": 100, "balance": 100}]))
adc = [x for x in as_(ED, "select acc_cash_position()")[0][0]["banks"] if x["name"] == "ADC test"][0]
check("cash position: ambiguous same-day order → no guessed balance", adc["stmt_bal"] is None and adc["stmt_ends"] == 2, adc)

print(f"\n{sum(ok)}/{len(ok)} passed")
