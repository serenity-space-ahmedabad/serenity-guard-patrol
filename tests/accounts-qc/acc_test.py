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
        return (e.diag.message_hint or ""), (e.pgerror or "").split("\n")[0]
A, R, X = [str(uuid.uuid4()) for _ in range(3)]
for i, u in enumerate([A, R, X]): owner("insert into auth.users(id,email) values (%s,%s)", u, f"a{i}@x.y")
owner("insert into admins(user_id,name,modules,is_super) values (%s,'Sup','{}',true)", A)
owner("insert into ev_profiles(user_id,name,mobile,block,flat) values (%s,'Biren','9825012345','E','903')", R)
owner("insert into ev_profiles(user_id,name,mobile,block,flat) values (%s,'Other','9825012345','A','101')", X)
sec = owner("select id from acc_depts where name='Security'")[0][0]; mf = owner("select id from acc_depts where name='Maintenance – flats'")[0][0]
gym = owner("select id from acc_depts where name='Gym fees'")[0][0]
b = as_(A, "insert into acc_budgets(fy,name) values ('2026-27','Budget 2026-27') returning id")[0][0]
as_(A, "insert into acc_lines(budget_id,dept_id,kind,title,base_amount,inflation_pct,amount) values (%s,%s,'expense','Guards',1200000,8,1296000)", b, sec)
as_(A, "insert into acc_lines(budget_id,dept_id,kind,title,base_amount,amount,category,nature,months) values (%s,%s,'expense','CCTV upgrade',0,300000,'future','variable','{9}')", b, sec)
as_(A, "insert into acc_lines(budget_id,dept_id,kind,title,amount) values (%s,%s,'income','Maintenance',6500000)", b, mf)
# bill sync: an approved security bill counts
hid = owner("select id from bill_heads where code='GUARD'")
if hid:
    owner("update acc_depts set bill_head_ids = array[%s::uuid] where id=%s", hid[0][0], sec)
    bid = owner("insert into bills(head_id,bill_month,status,gst_amount) values (%s,'2026-05-01','draft',0) returning id", hid[0][0])[0][0]
    pid = owner("insert into bill_particulars(head_id,name,rate) values (%s,'Guard month',100000) returning id", hid[0][0])[0][0]
    owner("insert into bill_lines(bill_id,particular_id,qty) values (%s,%s,1)", bid, pid); owner("update bills set status='approved' where id=%s", bid)
as_(A, "insert into acc_actuals(dept_id,kind,month,amount,title) values (%s,'income','2026-05-01',24000,'Gym May')", gym)
up = as_(A, "select acc_maint_upload('2026-05-15','may.xlsx','{}'::jsonb, %s::jsonb)", json.dumps([{"block":"E","flat":"903","billed":1250,"received":1250,"outstanding":0},{"block":"A","flat":"101","billed":1250,"received":0,"outstanding":1250}]))[0][0]
check("upload totals", up["billed"] == 2500 and up["received"] == 1250, up)
as_(A, "select acc_maint_upload('2026-05-01','may2.xlsx','{}'::jsonb, %s::jsonb)", json.dumps([{"block":"E","flat":"903","billed":1250,"received":1250,"outstanding":0}]))
y = as_(A, "select acc_year('2026-27')")[0][0]
acts = {(a["dept_id"], a["source"]): a["amount"] for a in y["actuals"]}
check("year: budget + lines", y["budget"]["id"] == b and len(y["lines"]) == 3)
check("bill counted as security spent", not hid or acts.get((sec, "bills")) == 100000, acts)
check("gym entry counted", acts.get((gym, "entry")) == 24000)
check("re-upload replaces month (1250 not 2500)", acts.get((mf, "mygate")) == 1250, acts)
owner("insert into acc_unit_users(user_id,block,flat) values (%s,'E','903')", R)   # committee-verified unit (QC: profile alone is not trusted)
check("pilot resident sees year (resident RPC)", as_(R, "select acc_year_resident('2026-27')")[0][0]["fy"] == "2026-27")
e = err(R, "select acc_year('2026-27')"); check("pilot resident cannot read full acc_year", e and e[0] == "denied", e)
e = err(X, "select acc_year_resident('2026-27')"); check("other resident refused", e and e[0] == "denied", e)
check("other resident cannot read tables", as_(X, "select count(*) from acc_lines")[0][0] == 0)
e = err(R, "select acc_approve(%s,'committee',null,null)", b); check("resident cannot approve", e and e[0] == "denied", e)
as_(A, "select acc_approve(%s,'committee','2026-03-10','EC meeting')", b)
e = err(A, "select acc_approve(%s,'committee',null,null)", b); check("step order enforced", e and e[0] == "accStep", e)
as_(A, "select acc_approve(%s,'agm','2026-03-25','AGM')", b)
e = err(A, "update acc_lines set amount=1 where budget_id=%s", b); check("AGM budget locked", e and e[0] == "accLocked", e)
r = as_(A, "select acc_copy_budget(%s,'2026-27','Lift breakdown',false)", b)[0][0]
check("revision is a draft copy", owner("select status, version from acc_budgets where id=%s", r)[0] == ("draft", 2) and owner("select count(*) from acc_lines where budget_id=%s", r)[0][0] == 3)
n = as_(A, "select acc_copy_budget(%s,'2027-28',null,true)", b)[0][0]
g = owner("select amount from acc_lines where budget_id=%s and title='Guards'", n)[0][0]
check("next year inflates recurring (8% on 12.96L)", float(g) == round(1296000 * 1.08), g)
as_(A, "select acc_approve(%s,'committee',null,null)", r); as_(A, "select acc_approve(%s,'agm',null,null)", r)
check("new AGM version replaces old", owner("select status from acc_budgets where id=%s", b)[0][0] == "old")
y2 = as_(A, "select acc_year('2027-28')")[0][0]; check("last year actuals for next year", len(y2["last_actuals"]) >= 2, y2["last_actuals"])

# ---- foundation: ledgers, vouchers, bank reconciliation, audit, year close ----
import json as _j
check("every department has a ledger", owner("select count(*) from acc_depts where ledger_id is null")[0][0] == 0)
check("chart of accounts seeded", owner("select count(*) from acc_ledgers where grp in ('asset','liability')")[0][0] >= 13)
cash = owner("select id from acc_ledgers where code='1000'")[0][0]; exl = owner("select id from acc_ledgers where grp='expense' limit 1")[0][0]
cur = C.cursor()
try:
    cur.execute("begin"); cur.execute("insert into acc_vouchers(vtype,vdate) values ('payment','2026-05-02') returning id"); v = cur.fetchone()[0]
    cur.execute("insert into acc_voucher_lines(voucher_id,ledger_id,dr,cr) values (%s,%s,500,0),(%s,%s,0,400)", (v, exl, v, cash)); cur.execute("update acc_vouchers set status='posted' where id=%s", (v,)); cur.execute("commit"); check("unbalanced voucher refused", False)
except Exception as e: cur.execute("rollback"); check("unbalanced voucher refused", e.diag.message_hint == "accUnbalanced")
cur.execute("begin"); cur.execute("insert into acc_vouchers(vtype,vdate) values ('payment','2026-05-02') returning id"); v = cur.fetchone()[0]
cur.execute("insert into acc_voucher_lines(voucher_id,ledger_id,dr,cr) values (%s,%s,500,0),(%s,%s,0,500)", (v, exl, v, cash)); cur.execute("update acc_vouchers set status='posted' where id=%s", (v,)); cur.execute("commit"); check("balanced voucher posts", True)
bk = as_(A, "insert into acc_banks(name) values ('Test bank') returning id")[0][0]
rows = _j.dumps([{"date": "2026-05-10", "desc": "NEFT GYM", "credit": 24000}, {"date": "2026-05-12", "desc": "CHQ 1001", "debit": 100000}])
r1 = as_(A, "select acc_bank_import(%s,%s::jsonb)", bk, rows)[0][0]; r2 = as_(A, "select acc_bank_import(%s,%s::jsonb)", bk, rows)[0][0]
check("statement import + duplicate skip", r1["added"] == 2 and r2["added"] == 0 and r2["skipped"] == 2, (r1, r2))
owner("insert into acc_actuals(dept_id,kind,month,amount,title) values (%s,'income','2026-05-01',24000,'Gym May bank')", gym)
sug = as_(A, "select acc_bank_suggest(%s)", bk)[0][0]
check("match suggested for income entry", any(s["kind"] == "actual" and float(s["amount"]) == 24000 for s in sug), sug)
ln = owner("select id from acc_bank_lines where bank_id=%s and credit=24000", bk)[0][0]
as_(A, "select acc_bank_set(%s,'matched','actual',%s,null)", ln, sug[0]["match_id"])
check("matched line no longer suggested", not as_(A, "select acc_bank_suggest(%s)", bk)[0][0])
check("resident cannot import statements", err(X, "select acc_bank_import(%s,'[]'::jsonb)", bk) [0] == "denied")
check("audit trail records changes", owner("select count(*) from acc_audit where tbl='acc_bank_lines' and op='UPDATE'")[0][0] >= 1)
owner("insert into acc_fy_close(fy) values ('2025-26')")
check("closed year locked", err(A, "insert into acc_actuals(dept_id,kind,month,amount) values (%s,'income','2025-06-01',1)", gym) [0] == "accClosed")
as_(A, "insert into acc_actuals(dept_id,kind,month,amount) values (%s,'income','2026-06-01',1)", gym); check("open year still editable", True)

# ---- books: bill payments as vouchers, trial balance, members, my dues ----
opts = as_(A, "select acc_pay_options()")[0][0]
check("pay options list cash + bank", any(o["kind"] == "cash" for o in opts) and any(o["kind"] == "bank" for o in opts), opts)
bankl = [o for o in opts if o["kind"] == "bank"][0]["id"]; cashl = [o for o in opts if o["kind"] == "cash"][0]["id"]
check("over-payment refused", err(A, "select acc_bill_pay(%s,'2026-05-20',150000,%s,'NEFT','UTR1',null)", bid, bankl)[0] == "accOverpay")
p1 = as_(A, "select acc_bill_pay(%s,'2026-05-20',60000,%s,'NEFT','UTR1',null)", bid, bankl)[0][0]
check("part payment keeps bill approved", not p1["paid"] and owner("select status from bills where id=%s", bid)[0][0] == "approved" and p1["vno"].startswith("PV/2026-27/"), p1)
p2 = as_(A, "select acc_bill_pay(%s,'2026-05-25',40000,%s,'Cash',null,null)", bid, cashl)[0][0]
check("full payment marks bill paid", p2["paid"] and owner("select status from bills where id=%s", bid)[0][0] == "paid", p2)
check("voucher numbers run in order", p2["vno"].endswith("/0002") or p2["vno"] > p1["vno"], (p1, p2))
bp = as_(A, "select acc_bill_payments(%s)", bid)[0][0]
check("bill shows its payments", float(bp["paid"]) == 100000 and len(bp["vouchers"]) == 2, bp)
as_(A, "select acc_cancel_voucher(%s,'wrong amount')", p2["id"])
check("cancelling a payment re-opens the bill", owner("select status from bills where id=%s", bid)[0][0] == "approved")
check("cancel needs a reason", err(A, "select acc_cancel_voucher(%s,'')", p1["id"])[0] == "accReason")
B = as_(A, "select acc_books('2026-27')")[0][0]; L = {l["code"]: l for l in B["ledgers"]}
check("trial balance agrees (Dr = Cr)", abs(sum(float(l["dr"]) for l in B["ledgers"]) - sum(float(l["cr"]) for l in B["ledgers"])) < 0.01)
check("creditor owes the unpaid 40,000", abs(float(L["2200"]["cb"]) + 40000) < 0.01, L["2200"])
exp = float(owner("select coalesce(sum(billed-received),0) from acc_maint_uploads where not replaced")[0][0])
check("members receivable = MyGate billed − received", abs(float(L["1200"]["cb"]) - exp) < 0.01, (L["1200"], exp))
jv = as_(A, "select acc_save_voucher(%s::jsonb)", json.dumps({"vtype": "journal", "vdate": "2026-06-30", "narration": "Transfer to sinking fund", "lines": [
    {"ledger_id": owner("select ledger_id from acc_depts where name='Sinking / reserve fund'")[0][0], "dr": 50000}, {"ledger_id": owner("select id from acc_ledgers where code='2000'")[0][0], "cr": 50000}]}))[0][0]
check("journal saved with JV number", jv["vno"].startswith("JV/2026-27/"))
acts2 = {(r[0], r[1]): float(r[2]) for r in owner("select dept_id::text, source, sum(amount) from acc_actuals_fy('2026-27') group by 1,2")}
check("voucher on a department counts in the budget", acts2.get((owner("select id::text from acc_depts where name='Sinking / reserve fund'")[0][0], "voucher")) == 50000, acts2)
check("unbalanced journal refused", err(A, "select acc_save_voucher(%s::jsonb)", json.dumps({"vtype": "journal", "vdate": "2026-06-30", "lines": [{"ledger_id": cashl, "dr": 10}, {"ledger_id": bankl, "cr": 9}]}))[0] == "accUnbalanced")
tx = as_(A, "select acc_ledger_txns(%s,'2026-27')", owner("select id from acc_ledgers where code='2200'")[0][0])[0][0]
check("ledger detail lists bill + payment", any(t["src"] == "bill" for t in tx) and any(t["src"] == "voucher" for t in tx), tx)
mem = as_(A, "select acc_members()")[0][0]
check("member ledger sorted by dues, with monthly rows", mem and all(float(mem[i]["out"]) >= float(mem[i+1]["out"]) for i in range(len(mem)-1)) and mem[0]["rows"], mem[:2])
check("resident sees own dues only", len(as_(R, "select acc_my_dues()")[0][0]) >= 1 and all(float(x["b"]) == 1250 for x in as_(R, "select acc_my_dues()")[0][0]))
check("other flat cannot see books", err(X, "select acc_books('2026-27')")[0] == "denied")
check("FD saved (tracking only)", as_(A, "insert into acc_fds(bank,principal,rate,start_date,maturity_date,fund_ledger_id,tracking_only) values ('SBI',500000,7.1,'2026-04-10','2027-04-10',(select id from acc_ledgers where code='2000'),true) returning id") is not None)
print(f"{sum(ok)}/{len(ok)} passed")
