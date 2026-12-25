# Phase 5 — Maintenance billing & payments: switch/pilot, rates, bills, opening balance, penalty, oldest-first allocation, cash vouchers,
# UPI intimations + verify, yearly discount, waivers / reversals, owner-tenant status, MyGate settling, books voucher, reminders, reports, MIS — DB tests (synthetic data)
import psycopg2, json, uuid, datetime
C = psycopg2.connect(host="/tmp", port=5499, user="postgres", dbname="t"); C.autocommit = True
ok = []
def check(n, c, extra=""): ok.append(bool(c)); print(("PASS " if c else "FAIL ") + n, "" if c else extra)
def owner(q, *a):
    with C.cursor() as cur: cur.execute(q, a); return cur.fetchall() if cur.description else None
def as_(u, q, *a):
    with C.cursor() as cur:
        role = "anon" if u is None else "authenticated"
        cur.execute(f"begin; set local role {role}; select set_config('request.jwt.claim.sub', %s, true)", (u or "",)); cur.execute(q, a); r = cur.fetchall() if cur.description else None; cur.execute("commit"); return r
def err(u, q, *a):
    try: as_(u, q, *a); return None
    except Exception as e:
        with C.cursor() as cur: cur.execute("rollback")
        return (e.pgerror or str(e)).split("\n")[0].replace("ERROR:  ", ""), (e.diag.message_hint or ""), (e.diag.message_detail or "")
one = lambda u, q, *a: as_(u, q, *a)[0][0]
o1 = lambda q, *a: owner(q, *a)[0][0]
J = json.dumps
fields = lambda e: {x["f"] for x in json.loads(e[2])} if e and e[2] else set()
bal = lambda u: float(o1("select mt_balance(%s,%s)", *u.split("-")))
dues = lambda u: o1("select mt_dues(%s,%s)", *u.split("-"))

SUP, TRE, SEC, REPE, R1, R2, R3, R4 = [str(uuid.uuid4()) for _ in range(8)]
for i, u in enumerate([SUP, TRE, SEC, REPE, R1, R2, R3, R4]): owner("insert into auth.users(id,email) values (%s,%s)", u, f"m{i}@x.test")
owner("insert into admins(user_id,name,modules,view_modules,is_super) values (%s,'Biren Shah',array[]::text[],array[]::text[],true)", SUP)
one(SUP, "select acl_assign_save(%s::jsonb)", J({"user_id": TRE, "role_id": "treasurer"}))
one(SUP, "select acl_assign_save(%s::jsonb)", J({"user_id": SEC, "role_id": "secretary"}))
one(SUP, "select acl_assign_save(%s::jsonb)", J({"user_id": REPE, "role_id": "block_rep", "block": "E"}))
for u, n, b, f, ro in [(R1, "Kiran Shah", "E", "903", "owner"), (R2, "Asha Shah", "E", "903", "family"), (R3, "Neel Desai", "E", "501", "owner"), (R4, "Om Patel", "C", "101", "owner"), (TRE, "Sachin Patel", "A", "101", "owner")]:
    owner("insert into res_people(block,flat,user_id,name,role,relation,status) values (%s,%s,%s,%s,%s,'Self','active')", b, f, u, n, ro)
owner("update society_flats set status='rented' where block='E' and flat='501'")
owner("insert into pay_config(id, pay_upi, pay_name) values (1, 'serenity@upi', 'Serenity Space CHS') on conflict (id) do update set pay_upi = excluded.pay_upi, pay_name = excluded.pay_name")
M = datetime.date.today().replace(day=1)
prev = (M - datetime.timedelta(days=1)).replace(day=1)
# a MyGate statement before the start month: E-903 owes 2,500, E-501 has 300 advance, A-101 owes 0
up = o1("insert into acc_maint_uploads(month,file_name,rows,billed,received,outstanding) values (%s,'mygate-prev.xlsx',3,0,0,0) returning id", prev)
owner("insert into acc_maint_rows(upload_id,block,flat,name,billed,received,outstanding,overdue_days) values (%s,'E','903','Kiran',1250,0,2500,40),(%s,'E','501','Neel',1450,1750,-300,0),(%s,'A','101','Sachin',1250,1250,0,0)", up, up, up)

# ---- switch, pilot, access ----
check("switch off: residents get pilot_ok false", one(R1, "select mt_res_home()")["pilot_ok"] is False)
e = err(R1, "select mt_intimate(%s::jsonb)", J({"amount": 100, "mode": "upi", "ref": "123456789012", "paid_on": str(datetime.date.today())})); check("switch off: cannot send a payment", e and e[1] == "mpPilot", e)
owner("update app_modules set enabled = true where key = 'mpay'")
check("pilot flat E-903 sees Pay", one(R1, "select mt_res_home()")["pilot_ok"] is True)
check("family member of E-903 sees it too", one(R2, "select mt_res_home()")["pilot_ok"] is True)
check("E-501 (not in pilot) does not", one(R3, "select mt_res_home()")["pilot_ok"] is False)
check("committee flat not in the pilot by default (E-903 only)", one(TRE, "select mt_res_home()")["pilot_ok"] is False)
owner("update app_pilot set committee_sees = true")
check("committee member's flat (Treasurer, A-101) is in the pilot when switched in", one(TRE, "select mt_res_home()")["pilot_ok"] is True)
check("anon cannot call resident or admin functions", err(None, "select mt_res_home()") is not None and err(None, "select mt_admin_home()") is not None)
for f in ["mt_receipt(text,text,uuid,numeric,text,text,date,text,uuid)", "mt_penalty_tick()", "mt_gateway_paid(uuid,text,numeric)", "mt_books_tick()"]:
    check(f"internal {f.split('(')[0]} not callable by users", err(R1, f"select has_function_privilege('authenticated', 'public.{f}', 'execute') and false") is None and not o1(f"select has_function_privilege('authenticated', 'public.{f}', 'execute')"))
e = err(R1, "select mt_admin_home()"); check("resident cannot open the committee screen", e and e[1] == "denied", e)
check("secretary can view", one(SEC, "select mt_admin_home()")["can_admin"] is False)
e = err(SEC, "select mt_generate(%s, true)", str(M)); check("secretary cannot generate bills", e and e[1] == "denied", e)

# ---- rates ----
check("2BHK owner = 1250", float(o1("select mt_rate('E','903','2027-01-01')")) == 1250)
check("3BHK? E-501 rented 2BHK = 1450", float(o1("select mt_rate('E','501','2027-01-01')")) == 1450)
check("shop = 700", float(o1("select mt_rate('SHOP','1','2027-01-01')")) == 700)
check("before the start month the rate is 0 (no bills)", float(o1("select mt_rate('E','903',%s)", str(prev))) == 0)
e = err(TRE, "select mt_master(%s::jsonb)", J({"type": "rate", "unit_type": "2BHK", "occupancy": "owner", "amount": 1300, "from_month": str(prev)})); check("rate cannot start in a past month", fields(e) == {"from_month"}, e)
e = err(TRE, "select mt_master(%s::jsonb)", J({"type": "override", "unit": "E-999", "amount": -1, "reason": "x"})); check("override: flat, amount, reason marked", fields(e) == {"unit", "amount", "reason"}, e)

# start billing from this month for testing
owner("update mt_config set start_month = %s", M)
owner("update mt_rates set from_month = %s", M)
e = err(TRE, "select mt_generate(%s, true)", str(prev)); check("cannot bill before the start month", e and e[1] == "mpMonth", e)

# ---- opening balance from MyGate ----
pv = one(TRE, "select mt_opening(false)")
check("opening preview lists the 2 pilot flats (E-903 + committee A-101)", sorted(r["unit"] for r in pv["rows"]) == ["A-101", "E-903"] and not pv["posted"], pv)
one(TRE, "select mt_opening(true)")
check("E-903 opening ₹2,500 due", bal("E-903") == 2500)
check("opening posted once only", one(TRE, "select mt_opening(true)")["count"] == 0 or bal("E-903") == 2500)

# ---- bills ----
pv = one(TRE, "select mt_generate(%s, false)", str(M))
check("bill preview: 2 flats (2BHK 1,250 + 3BHK 1,450)", pv["count"] == 2 and float(pv["total"]) == 2700 and o1("select count(*) from mt_entries where kind='bill'") == 0, pv)
r = one(TRE, "select mt_generate(%s, true)", str(M))
fy = o1("select hd_fy()")
check("bills posted with number SS/MB/<FY>/0001", r["count"] == 2 and o1("select min(doc_no) from mt_entries where kind='bill'") == f"SS/MB/{fy}/0001", r)
check("running again bills nobody twice", one(TRE, "select mt_generate(%s, true)", str(M))["count"] == 0)
check("E-903 now owes 3,750", bal("E-903") == 3750)

# ---- penalty: from the due day, ₹100/month, once a month ----
owner("update mt_config set due_day = 1")
n = o1("select mt_penalty_tick()")
check("penalty charged to both flats with unpaid bills", n == 2 and o1("select count(*) from mt_entries where kind='penalty' and block='E' and flat='903'") == 1, n)
check("penalty number SS/PB/…", o1("select doc_no from mt_entries where kind='penalty'").startswith(f"SS/PB/{fy}/"))
check("tick again same month: no second penalty", o1("select mt_penalty_tick()") == 0)
check("A-101 owes its bill + penalty", bal("A-101") == 1550)

# ---- oldest first, penalty last ----
d = dues("E-903")
check("dues list: opening, then bill, then penalty", [x["kind"] for x in d["open"]] == ["opening", "bill", "penalty"] and float(d["due"]) == 3850, d)

# ---- cash voucher by the Treasurer ----
e = err(TRE, "select mt_cash_voucher(%s::jsonb)", J({"unit": "E-9", "amount": 0, "mode": "x", "paid_on": "2030-01-01"}))
check("cash voucher empty/wrong: unit, amount, mode, date, received_by marked", {"unit", "amount", "mode", "paid_on", "received_by"} <= fields(e), e)
e = err(TRE, "select mt_cash_voucher(%s::jsonb)", J({"unit": "E-903", "amount": 500, "mode": "cash", "received_by": "Sachin"})); check("cash needs the book receipt number", fields(e) == {"ref"}, e)
r = one(TRE, "select mt_cash_voucher(%s::jsonb)", J({"unit": "E-903", "amount": 3000, "mode": "cash", "ref": "BK-12", "received_by": "Sachin Patel"}))
check("receipt SS/RC/<FY>/0001, balance 850", r["receipt"] == f"SS/RC/{fy}/0001" and float(r["balance"]) == 850, r)
d = dues("E-903")
check("payment cleared opening first, then part of the bill; penalty still due", [x["kind"] for x in d["open"]] == ["bill", "penalty"] and float(d["open"][0]["due"]) == 750, d)
check("flat got a receipt alert", o1("select count(*) from notif_inbox where user_id=%s and title_en like '%%Payment received%%'", R1) >= 1)
e = err(SEC, "select mt_cash_voucher(%s::jsonb)", J({"unit": "E-903", "amount": 10, "mode": "cash", "ref": "1", "received_by": "x"})); check("view-only member cannot enter payments", e and e[1] == "denied", e)

# ---- resident: UPI intimation + verify ----
e = err(R1, "select mt_intimate(%s::jsonb)", J({"amount": 850, "mode": "upi", "ref": "12345", "paid_on": str(datetime.date.today())})); check("UTR must be 12 digits", fields(e) == {"ref"}, e)
e = err(R1, "select mt_intimate(%s::jsonb)", J({"amount": 850, "mode": "cheque", "ref": "004512", "paid_on": str(datetime.date.today())})); check("cheque needs a photo", fields(e) == {"photo"}, e)
i1 = one(R1, "select mt_intimate(%s::jsonb)", J({"amount": 850, "mode": "upi", "ref": "4123 5678 9012", "paid_on": str(datetime.date.today())}))
check("UPI intimation pending", i1["status"] == "pending")
e = err(R2, "select mt_intimate(%s::jsonb)", J({"amount": 850, "mode": "upi", "ref": "412356789012", "paid_on": str(datetime.date.today())})); check("same UTR twice refused", fields(e) == {"ref"}, e)
check("Treasurer alerted", o1("select count(*) from notif_inbox where user_id=%s and title_en like '%%Payment to confirm%%'", TRE) >= 1)
check("committee screen shows 1 pending", one(TRE, "select mt_admin_home()")["kpi"]["pending"] == 1)
e = err(TRE, "select mt_verify(%s, false, 'no')", i1["id"]); check("reject needs a reason", e and e[1] == "mpReason", e)
r = one(TRE, "select mt_verify(%s, true, null)", i1["id"])
check("verified → receipt, E-903 balance 0 (penalty cleared last)", r["status"] == "verified" and bal("E-903") == 0 and float(dues("E-903")["due"]) == 0, r)
e = err(TRE, "select mt_verify(%s, true, null)", i1["id"]); check("cannot verify twice", e and e[1] == "mpGone", e)
i2 = one(R1, "select mt_intimate(%s::jsonb)", J({"amount": 500, "mode": "upi", "ref": "999988887777", "paid_on": str(datetime.date.today())}))
one(TRE, "select mt_verify(%s, false, 'UTR not found in bank statement')", i2["id"])
check("rejected: flat told why, no money added", bal("E-903") == 0 and o1("select count(*) from notif_inbox where user_id=%s and title_en like '%%not confirmed%%'", R1) >= 1)

# ---- advance ----
one(TRE, "select mt_cash_voucher(%s::jsonb)", J({"unit": "E-903", "amount": 1250, "mode": "neft", "ref": "NEFT778899", "received_by": "Bank"}))
check("extra payment shows as advance", bal("E-903") == -1250 and float(dues("E-903")["advance"]) == 1250)
e = err(TRE, "select mt_cash_voucher(%s::jsonb)", J({"unit": "A-101", "amount": 10, "mode": "neft", "ref": "neft778899", "received_by": "Bank"})); check("duplicate NEFT reference refused", fields(e) == {"ref"}, e)

# ---- waiver / credit / reversal (admin only, reason required) ----
pen = o1("select id from mt_entries where kind='penalty' and block='E'")
e = err(TRE, "select mt_adjust(%s::jsonb)", J({"kind": "waiver", "unit": "A-101", "amount": 200, "reason": "Goodwill waiver"})); check("waiver more than penalties refused", fields(e) == {"amount"}, e)
e = err(TRE, "select mt_adjust(%s::jsonb)", J({"kind": "reverse", "entry_id": str(pen), "reason": ""})); check("reversal needs reason", fields(e) == {"reason"}, e)
one(TRE, "select mt_adjust(%s::jsonb)", J({"kind": "reverse", "entry_id": str(pen), "reason": "Bank holiday on due date"}))
check("reversal adds a mirror entry; original kept and marked", o1("select reversed from mt_entries where id=%s", pen) is True and bal("E-903") == -1350)
e = err(TRE, "select mt_adjust(%s::jsonb)", J({"kind": "reverse", "entry_id": str(pen), "reason": "again again"})); check("cannot reverse twice", e and e[1] == "mpGone", e)
check("entries are never deleted (count only grows)", o1("select count(*) from mt_entries where block='E' and flat='903'") >= 7)
e = err(SEC, "select mt_adjust(%s::jsonb)", J({"kind": "credit", "unit": "E-903", "amount": 10, "reason": "test test"})); check("secretary cannot credit", e and e[1] == "denied", e)

# ---- yearly discount window ----
owner("update mt_config set disc_from = to_char(now() at time zone 'Asia/Kolkata', 'MM-DD'), disc_to = to_char(now() at time zone 'Asia/Kolkata', 'MM-DD')")
q = o1("select mt_yearly_quote('A','101')")
check("yearly quote: in window, 5%% off months left in the FY", q["open"] and q["pct"] == 5 and float(q["discount"]) == round(float(q["gross"]) * 0.05), q)
iy = one(TRE, "select mt_intimate(%s::jsonb)", J({"unit": "A-101", "amount": float(q["pay"]), "mode": "upi", "ref": "111122223333", "paid_on": str(datetime.date.today()), "yearly": True}))
one(SUP, "select mt_verify(%s, true, null)", iy["id"])
check("yearly payment gets the discount entry", float(o1("select coalesce(-sum(amount),0) from mt_entries where kind='discount' and block='A' and flat='101'")) == float(q["discount"]))
check("A-101 dues cleared and the year paid ahead", abs(bal("A-101") + float(q["gross"])) < 0.01, (bal("A-101"), q))

# ---- owner / tenant status ----
e = err(R2, "select mt_occ_request(%s::jsonb)", J({"want": "rented"})); check("family member cannot change status", e and e[1] == "denied", e)
e = err(R1, "select mt_occ_request(%s::jsonb)", J({"want": "owner"})); check("asking for the same status is refused", fields(e) == {"want"}, e)
r = one(R1, "select mt_occ_request(%s::jsonb)", J({"want": "rented", "note": "Let out from next month"}))
e = err(R1, "select mt_occ_request(%s::jsonb)", J({"want": "rented"})); check("one request at a time", e and e[1] == "mpDup", e)
one(TRE, "select mt_occ_decide(%s, true, null)", r["id"])
check("approved: E-903 now rented → rate 1450", o1("select status from society_flats where block='E' and flat='903'") == "rented" and float(o1("select mt_rate('E','903',%s)", str(M))) == 1450)
one(SUP, "select mt_master(%s::jsonb)", J({"type": "override", "unit": "E-903", "amount": 1000, "reason": "Committee concession for senior citizen"}))
check("per-flat override wins", float(o1("select mt_rate('E','903',%s)", str(M))) == 1000)

# ---- non-member parties ----
e = err(TRE, "select mt_master(%s::jsonb)", J({"type": "party", "name": "", "kind": "x", "amount": -1, "mobile": "123"})); check("party: name, type, amount, mobile marked", {"name", "kind", "amount", "mobile"} <= fields(e), e)
one(TRE, "select mt_master(%s::jsonb)", J({"type": "party", "name": "Yoga instructor Meera", "kind": "instructor", "amount": 2000, "ledger_code": "4110", "bill_type": "amenity", "mobile": "9825012345"}))
r = one(TRE, "select mt_generate(%s, true)", str(M))
check("party billed with its own series SS/AB/…", r["count"] == 1 and o1("select doc_no from mt_entries where party_id is not null").startswith(f"SS/AB/{fy}/"), r)
pid = o1("select id from mt_parties")
one(TRE, "select mt_cash_voucher(%s::jsonb)", J({"party_id": str(pid), "amount": 2000, "mode": "cash", "ref": "BK-13", "received_by": "Sachin"}))
check("party paid: balance 0", float(o1("select sum(amount) from mt_entries where party_id=%s", pid)) == 0)

# ---- MyGate statement settling (no double counting) ----
up2 = o1("insert into acc_maint_uploads(month,file_name,rows,billed,received,outstanding) values (%s,'mygate-now.xlsx',2,0,0,0) returning id", M)
owner("insert into acc_maint_rows(upload_id,block,flat,name,billed,received,outstanding,overdue_days) values (%s,'E','0903','Kiran',1250,5100,0,0),(%s,'A','101','Sachin',1250,0,0,0)", up2, up2)
pv = one(TRE, "select mt_mygate_sync(%s, false)", up2)
row = [x for x in pv["rows"] if x["unit"] == "E-903"][0]
check("MyGate received 5,100 less 5,100 already in the app → nothing to add", float(row["app_received"]) == 5100 and float(row["apply"]) == 0, row)
owner("update acc_maint_rows set received = 5600 where upload_id=%s and flat='0903'", up2)
r = one(TRE, "select mt_mygate_sync(%s, true)", up2)
check("only the extra ₹500 paid through MyGate is added", r["applied"] == 1 and float(o1("select -sum(amount) from mt_entries where mode='mygate'")) == 500, r)
check("sync again adds nothing", one(TRE, "select mt_mygate_sync(%s, true)", up2)["applied"] == 0)
owner("update mt_config set app_settle_flats = '{A-101}'")
check("flat switched to app payments is not settled from MyGate", [x for x in one(TRE, "select mt_mygate_sync(%s, false)", up2)["rows"] if x["unit"] == "A-101"][0]["app_settles"] is True)
e = err(TRE, "select mt_mygate_sync(%s, true)", up); check("statement before the start month refused", e and e[1] == "mpUpload", e)

# ---- daily summary voucher into the books ----
today = str(datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=5, minutes=30))).date())
r = one(TRE, "select mt_post_books(%s)", today)
check("one journal voucher for the day", r["posted"] and r["voucher"].startswith("JV/"), r)
vid = r["voucher_id"]
check("voucher balances", o1("select sum(dr) = sum(cr) from acc_voucher_lines where voucher_id=%s", vid))
lg = lambda c: float(o1("select coalesce(sum(cr) - sum(dr), 0) from acc_voucher_lines l join acc_ledgers g on g.id = l.ledger_id where voucher_id=%s and g.code=%s", vid, c))
billsF = float(o1("select coalesce(sum(e.amount),0) from mt_entries e where e.kind='bill' and e.party_id is null")) - float(o1("select coalesce(-sum(amount),0) from mt_entries where kind='discount'"))
check("4010 maintenance income = bills less yearly discount", abs(lg("4010") - billsF) < 0.01, (lg("4010"), billsF))
check("4030 penalty = A-101's ₹100 (E-903's was charged and reversed the same day)", lg("4030") == 100)
check("4110 other income = party bill 2,000", lg("4110") == 2000)
check("cash 1000 debited with cash receipts (3,000 + 2,000)", lg("1000") == -5000)
check("MyGate receipt and opening balances are left out of the books", o1("select count(*) from mt_entries where (mode='mygate' or kind='opening') and posted_voucher is not null") == 0)
check("posting again: nothing left", one(TRE, "select mt_post_books(%s)", today)["posted"] is False)
e = err(SEC, "select mt_post_books(%s)", today); check("secretary cannot post to the books", e and e[1] == "denied", e)

# ---- reminders ----
owner("update mt_config set due_day = extract(day from now() at time zone 'Asia/Kolkata')::int, remind = '{\"before\":3,\"on_due\":true,\"after\":[]}'") if datetime.date.today().day <= 28 else None
one(TRE, "select mt_adjust(%s::jsonb)", J({"kind": "refund", "unit": "E-903", "amount": 5000, "reason": "Cheque returned by bank"}))
check("refund / bounced cheque puts the amount back as due", bal("E-903") > 0)
if datetime.date.today().day <= 28:
    n = o1("select mt_remind_tick()")
    check("on the due day, flats with dues get one reminder", n >= 1 and o1("select count(*) from mt_reminders where kind='on_due'") == n, n)
    check("reminder not repeated the same day", o1("select mt_remind_tick()") == 0)
r = one(TRE, "select mt_remind_now(%s)", ["E-903", "A-101", "Z-1"])
check("manual reminder only to flats that owe", r["sent"] == 1, r)

# ---- reports ----
rp = one(SEC, "select mt_reports(%s, %s)", str(M), today)
check("register lists every entry with its voucher", len(rp["entries"]) >= 10 and any(x["voucher"] for x in rp["entries"]), len(rp["entries"]))
ar = one(TRE, "select acc_reports(%s, %s)", str(M), today)
tb = ar["ledgers"]
check("trial balance totals match", abs(sum(float(x["dr"]) for x in tb) - sum(float(x["cr"]) for x in tb)) < 0.01)
check("day book has the summary voucher", any(v["vno"] == r_v for v in ar["vouchers"] for r_v in [o1("select vno from acc_vouchers where id=%s", vid)]))
e = err(R1, "select acc_reports(%s, %s)", str(M), today); check("residents cannot open accounts reports", e and e[1] == "denied", e)
h = one(TRE, "select mt_admin_home()")
check("dashboard: KPIs, ageing, blocks, modes, trend", all(k in h for k in ["kpi", "ageing", "blocks", "modes", "trend", "flats"]) and h["kpi"]["units"] == 2, h["kpi"])
fl = one(SEC, "select mt_flat('E-903')")
check("flat ledger shows entries, MyGate dues, log", len(fl["entries"]) >= 8 and fl["mygate"] is not None and len(fl["log"]) >= 3)

# ---- settings ----
e = err(TRE, "select mt_settings(%s::jsonb)", J({"due_day": 31, "penalty_mode": "x", "disc_from": "4-1", "mis_emails": ["bad"], "pilot_flats": ["Z-9"]}))
check("settings: bad values marked", {"due_day", "penalty_mode", "disc_from", "mis_emails", "pilot_flats"} <= fields(e), e)
e = err(TRE, "select mt_settings(%s::jsonb)", J({"gateway_on": True})); check("only the super admin can switch the gateway on", fields(e) == {"gateway_on"}, e)
one(TRE, "select mt_settings(%s::jsonb)", J({"penalty_mode": "slab", "penalty_slabs": [100, 200, 300], "mis_emails": ["Treasurer@Serenity.test"]}))
check("settings saved (emails lower-cased)", o1("select penalty_mode || '|' || mis_emails[1] from mt_config") == "slab|treasurer@serenity.test")

# ---- gateway switched off ----
e = err(R1, "select mt_gateway_start(%s::jsonb)", J({"amount": 100})); check("gateway off: residents told to pay by UPI", e and e[1] == "mpGateway", e)
owner("update mt_config set gateway_on = true")
g = one(R1, "select mt_gateway_start(%s::jsonb)", J({"amount": 100}))
r = o1("select mt_gateway_paid(%s, 'pay_ABC', 100)", g["intimation"])
check("gateway webhook makes a receipt once", r["ok"] and o1("select mt_gateway_paid(%s, 'pay_ABC', 100)", g["intimation"])["already"] is True)
owner("update mt_config set gateway_on = false")

# ---- MIS email ----
owner("update mt_config set mis_day = extract(day from now() at time zone 'Asia/Kolkata')::int") if datetime.date.today().day <= 28 else None
if datetime.date.today().day <= 28:
    check("MIS email queued once on the MIS day", o1("select mt_mis_tick()") == 1 and o1("select mt_mis_tick()") == 0 and o1("select count(*) from email_outbox where subject like '%%MIS%%'") == 1)

# ---- committee home card ----
owner("update app_modules set enabled = true where key = 'cshell'")
owner("update cshell_config set users = array[%s]::uuid[]", TRE)
try:
    h = one(TRE, "select cshell_home()")
    check("committee home has the payments card", any(x.get("key") == "mpay" for x in h.get("nums", [])), h.get("nums"))
except Exception as ex:
    with C.cursor() as cur: cur.execute("rollback")
    check("committee home has the payments card", False, str(ex)[:200])

print(f"\n{sum(ok)}/{len(ok)} passed")
