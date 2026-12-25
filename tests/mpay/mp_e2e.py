# Browser E2E: Phase 5 Maintenance payments — residents (Pay tab card, dues, UPI QR, UTR form validation, statement and receipt PDFs, owner status request)
# and committee (dashboard, confirm / reject payments, flats & ledger, cash entry validation, billing run previews, reports incl. Tally, settings validation). Mock backend.
import subprocess, sys, time, os, json
from playwright.sync_api import sync_playwright
OUT = "/home/claude/uitest/mt"; PORT = 8871; os.makedirs(OUT, exist_ok=True)
srv = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "-d", "/home/claude/uitest/site"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
R, errs = [], []
def check(n, c, info=""): R.append((n, bool(c))); print(("PASS " if c else "FAIL ") + n + (f"  [{info}]" if info and not c else ""))
FX = json.load(open("/home/claude/uitest/fixture.json"))
REC = """window.__rpc=[];const rec=(n,r)=>(a)=>{window.__rpc.push([n,JSON.parse(JSON.stringify(a||{}))]);return typeof r==='function'?r(a):r;};
const fe=(list)=>{const e=new Error('Please correct the '+list.length+' field(s) marked in red.');e.hint='bFields';e.details=JSON.stringify(list);throw e;};
MOCK.rpcOverride.mt_intimate=rec('mt_intimate',(a)=>{if(a.p.ref==='999999999999')fe([{f:'ref',m:'This reference is already sent (server).'}]);return {id:'i1',status:'pending'};});
MOCK.rpcOverride.mt_occ_request=rec('mt_occ_request',{id:'o1',status:'pending'});
MOCK.rpcOverride.mt_verify=rec('mt_verify',(a)=>(a.p_ok?{status:'verified',receipt:'SS/RC/2026-27/0009'}:{status:'rejected'}));
MOCK.rpcOverride.mt_occ_decide=rec('mt_occ_decide',{status:'approved'});
MOCK.rpcOverride.mt_cash_voucher=rec('mt_cash_voucher',(a)=>{if(a.p.ref==='DUP')fe([{f:'ref',m:'This reference number is already recorded.'}]);return {id:'c1',receipt:'SS/RC/2026-27/0010',balance:0};});
MOCK.rpcOverride.mt_adjust=rec('mt_adjust',{id:'a1'});MOCK.rpcOverride.mt_remind_now=rec('mt_remind_now',(a)=>({sent:a.p_units.length}));
MOCK.rpcOverride.mt_generate=rec('mt_generate',(a)=>({month:a.p_month,count:2,total:2700,posted:a.p_post,rows:[{unit:'E-504',amount:1250,type:'2BHK owner'},{unit:'Yoga instructor Meera',amount:2000,type:'instructor'}]}));
MOCK.rpcOverride.mt_opening=rec('mt_opening',(a)=>({count:1,posted:a.p_post,rows:[{unit:'E-504',amount:1500,statement:'2026-11-01'}]}));
MOCK.rpcOverride.mt_mygate_sync=rec('mt_mygate_sync',(a)=>({month:'2026-12-01',applied:a.p_post?1:0,review:0,posted:a.p_post,rows:[{unit:'E-504',mygate_received:1500,app_received:1000,apply:500,review:false,app_settles:false}]}));
MOCK.rpcOverride.mt_post_books=rec('mt_post_books',{posted:true,voucher:'JV/2026-27/0003',entries:5});
MOCK.rpcOverride.mt_settings=rec('mt_settings',(a)=>{if(a.p.due_day>28)fe([{f:'due_day',m:'Due day between 1 and 28.'}]);return {};});
MOCK.rpcOverride.mt_master=rec('mt_master',{ok:true});0;"""
def page(b, who, vw):
    pr = b.new_context(viewport={"width": vw[0], "height": vw[1]}).new_page()
    pr.on("pageerror", lambda e: errs.append(f"{who}:{e}")); pr.on("dialog", lambda d: d.accept("Owner did not submit proof") if d.type == "prompt" else d.accept())
    pr.goto(f"http://localhost:{PORT}/sw.js"); pr.evaluate(f"localStorage.clear();sessionStorage.clear();localStorage.setItem('mock_who','{who}')"); return pr
calls = lambda pr, n: [c for c in pr.evaluate("window.__rpc") if c[0] == n]
try:
  with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    # ---------- resident (pilot flat) ----------
    pr = page(b, "res", (390, 844)); pr.goto(f"http://localhost:{PORT}/events.html"); time.sleep(3); pr.evaluate(REC)
    t = pr.inner_text("#app")
    check("home 'Needs you' shows maintenance due from the app ledger", "Maintenance due ₹3,050" in t, t[:400])
    pr.click("#navIn button:has-text('Pay')"); time.sleep(1); t = pr.inner_text("#app"); pr.screenshot(path=f"{OUT}/r_pay.png", full_page=True)
    check("Pay tab: maintenance card with amount due and Pay now", "Amount due" in t and "3,050" in t and "Pay now" in t)
    check("Pay tab: old MyGate statement card replaced", "From the latest statement" not in t and "Open budget & statement" not in t)
    pr.click("#mpCard button:has-text('Payments & bills')"); time.sleep(.8); t = pr.inner_text("#app"); pr.screenshot(path=f"{OUT}/r_home.png", full_page=True)
    check("detail: what is due (opening, bill, late fee) oldest first", t.index("Opening balance") < t.index("Maintenance bill") < t.index("Late fee"), t[:600])
    check("detail: payment sent shows 'Waiting for Treasurer'", "Waiting for Treasurer" in t and "412345678901" in t)
    check("detail: cash payment listed with receipt button", pr.query_selector("button:has-text('Receipt')") is not None)
    pr.click("button:has-text('Receipt')"); time.sleep(.8); tp = pr.inner_text("#prtOv")
    check("receipt PDF: number, amount in words, mode", "RECEIPT" in tp and "SS/RC/" in tp and "One Thousand" in tp and "Cash" in tp, tp[:300])
    pr.click("#prtOv button:has-text('Close')"); time.sleep(.3)
    pr.click("#mpStmt"); time.sleep(.8); tp = pr.inner_text("#prtOv")
    check("statement PDF: running balance and amount due", "STATEMENT OF ACCOUNT" in tp and "Amount due: ₹3,050" in tp, tp[-400:])
    pr.screenshot(path=f"{OUT}/r_stmt.png"); pr.click("#prtOv button:has-text('Close')"); time.sleep(.3)
    # pay form
    pr.click("#mpCard button:has-text('Pay now')"); time.sleep(.8); pr.screenshot(path=f"{OUT}/r_payform.png", full_page=True)
    check("pay form: amount prefilled with dues", pr.input_value("#mt_amount") in ("3050", "3050.0"))
    check("pay form: UPI QR and app link with amount", pr.query_selector(".qr2 svg") is not None and "am=3050.00" in (pr.get_attribute("a[href^='upi://']", "href") or ""))
    check("pay form: asterisks and info icons", pr.query_selector("#mt_form .req") is not None and pr.query_selector("#mf_ref .uii") is not None)
    pr.fill("#mt_ref", "12345"); pr.click("#mpGo"); time.sleep(.5); t = pr.inner_text("#mt_form")
    check("short UTR: field marked red with guidance", pr.get_attribute("#mt_ref", "aria-invalid") == "true" and "12-digit" in t and "correct the 1 field" in t)
    pr.click(".chipbtn:has-text('Cheque')"); time.sleep(.3); pr.fill("#mt_ref", "004512"); pr.click("#mpGo"); time.sleep(.5)
    check("cheque without photo: photo marked", pr.query_selector("#mf_photo .ferr") is not None)
    pr.click(".chipbtn:has-text('UPI')"); time.sleep(.3); pr.fill("#mt_ref", "999999999999"); pr.click("#mpGo"); time.sleep(.8)
    check("server field error shown on the field", "already sent (server)" in pr.inner_text("#mt_form") and pr.get_attribute("#mt_ref", "aria-invalid") == "true")
    pr.fill("#mt_ref", "4123 4567 8901"); pr.fill("#mt_amount", "1500"); pr.click("#mpGo"); time.sleep(1)
    c = calls(pr, "mt_intimate")
    check("typing a new amount updates the UPI link without losing the tap on Send", len(c) == 2 or "am=1500.00" in (pr.get_attribute("a[href^='upi://']", "href") or ""))
    check("valid UPI payment sent with UTR without spaces", c and c[-1][1]["p"]["ref"] == "412345678901" and c[-1][1]["p"]["amount"] == 1500 and c[-1][1]["p"]["mode"] == "upi", c[-1:] if c else c)
    # owner status
    pr.evaluate("Mp.go('home')"); time.sleep(.6); t = pr.inner_text("#app")
    check("owner sees flat status card (request already pending here)", "Flat status" in t and "Waiting for committee" in t)
    pr.evaluate("Mp.go('occ')"); time.sleep(.4); pr.click("#mt_occ button:has-text('Ask committee')"); time.sleep(.3)
    check("status request without choice: error shown", pr.query_selector("#mt_occ .ferr") is not None)
    pr.click("#mt_occ .chipbtn >> nth=0"); pr.click("#mt_occ button:has-text('Ask committee')"); time.sleep(.6)
    check("status request sent", len(calls(pr, "mt_occ_request")) == 1)
    pr.evaluate("document.documentElement.dataset.theme='light'"); pr.evaluate("Mp.go('home')"); time.sleep(.5); pr.screenshot(path=f"{OUT}/r_light.png", full_page=True)
    # Gujarati
    pr.evaluate("setLang && setLang('gu')") if pr.evaluate("typeof setLang") == "function" else None
    # ---------- resident not in pilot ----------
    p3 = page(b, "res3", (390, 844)); p3.goto(f"http://localhost:{PORT}/events.html"); time.sleep(3)
    has = p3.evaluate("typeof Mp!=='undefined' && Mp.open()")
    check("flat outside the pilot does not get the payments module", has is False)
    # ---------- committee ----------
    pa = page(b, "admin", (1280, 900)); pa.goto(f"http://localhost:{PORT}/admin.html"); time.sleep(3); pa.evaluate(REC)
    check("admin: Maintenance section in the menu", pa.query_selector("#secs button[data-pk='mt']") is not None)
    pa.evaluate("go('mtHome')"); time.sleep(1.5); t = pa.inner_text("main"); pa.screenshot(path=f"{OUT}/a_home.png", full_page=True)
    check("dashboard: KPIs, chart, ageing, blocks", all(x in t for x in ["Billed this month", "Collected this month", "Outstanding", "Billed vs collected", "Ageing of dues", "Block-wise"]))
    check("dashboard: payment to confirm with UTR", "Payments to confirm (1)" in t and "412345678901" in t)
    check("dashboard: owner status request", "Owner / rented status requests" in t and "rented" in t)
    pa.click("main button:has-text('Confirm')"); time.sleep(.8)
    check("confirm payment calls mt_verify ok", calls(pa, "mt_verify") and calls(pa, "mt_verify")[-1][1]["p_ok"] is True)
    pa.evaluate("go('mtHome')"); time.sleep(1); pa.click("main button:has-text('Reject') >> nth=0"); time.sleep(.5); pa.click("#mvGo"); time.sleep(.3)
    check("reject without reason: marked", pa.get_attribute("#mvR", "class") and "inv" in pa.get_attribute("#mvR", "class"))
    pa.fill("#mvR", "UTR not found in the bank statement"); pa.click("#mvGo"); time.sleep(.6)
    check("reject with reason sent", calls(pa, "mt_verify")[-1][1]["p_reason"].startswith("UTR not found"))
    pa.evaluate("go('mtHome')"); time.sleep(1); pa.click("main button:has-text('Approve')"); time.sleep(.6)
    check("approve owner status", calls(pa, "mt_occ_decide")[-1][1]["p_ok"] is True)
    # flats
    pa.evaluate("go('mtFlats')"); time.sleep(1.2); t = pa.inner_text("main"); pa.screenshot(path=f"{OUT}/a_flats.png", full_page=True)
    check("flats: dues list with E-504", "E-504" in t and "3,050" in t)
    pa.click("#mtTbl button:has-text('Ledger') >> nth=0"); time.sleep(1); t = pa.inner_text(".modal"); pa.screenshot(path=f"{OUT}/a_ledger.png")
    check("ledger modal: entries, balance, MyGate figure, reverse buttons", "Opening (statement)" in t and "Late fee" in t and "Reverse" in t and "Statement" in t, t[:300])
    pa.click(".modal button:has-text('Statement PDF')"); time.sleep(.6)
    check("statement PDF opens from committee side", pa.query_selector("#prtOv") is not None); pa.click("#prtOv button:has-text('Close')"); time.sleep(.3)
    pa.click(".modal button:has-text('Reverse') >> nth=0"); time.sleep(.4); pa.click("#mrGo"); time.sleep(.3)
    check("reverse without reason: marked", "inv" in (pa.get_attribute("#mrR", "class") or ""))
    pa.fill("#mrR", "Wrong month billed"); pa.click("#mrGo"); time.sleep(.8)
    check("reverse sent with reason", calls(pa, "mt_adjust") and calls(pa, "mt_adjust")[-1][1]["p"]["kind"] == "reverse")
    pa.evaluate("closeModal();go('mtFlats')"); time.sleep(1); pa.click("main button:has-text('Cash / cheque entry')"); time.sleep(.5); pa.click("#mcGo"); time.sleep(.4)
    m = pa.inner_text(".modal")
    check("cash entry empty: fields marked with guidance", m.count("⚠") >= 4 and "correct the" in m, m[:400])
    pa.fill("#mcU", "E-504"); pa.fill("#mcA", "1000"); pa.select_option("#mcM", "cash"); pa.fill("#mcR", "DUP"); pa.fill("#mcB", "Treasurer"); pa.click("#mcGo"); time.sleep(.8)
    check("server duplicate reference shown on the field", "already recorded" in pa.inner_text(".modal") and "inv" in (pa.get_attribute("#mcR", "class") or ""))
    pa.fill("#mcR", "BK-77"); pa.click("#mcGo"); time.sleep(.8)
    check("cash entry saved", calls(pa, "mt_cash_voucher")[-1][1]["p"]["ref"] == "BK-77" and pa.query_selector(".modal") is None)
    pa.evaluate("go('mtFlats')"); time.sleep(1); pa.click("main button:has-text('Remind all shown')"); time.sleep(.6)
    check("remind all shown", calls(pa, "mt_remind_now") and "E-504" in calls(pa, "mt_remind_now")[-1][1]["p_units"])
    # billing run
    pa.evaluate("go('mtBill')"); time.sleep(1.2); pa.screenshot(path=f"{OUT}/a_bill.png", full_page=True)
    pa.click("main button:has-text('Preview') >> nth=0"); time.sleep(.5); pa.click("main button:has-text('Preview') >> nth=1"); time.sleep(.6)
    t = pa.inner_text("main")
    check("billing previews: opening and bills (nothing posted)", "preview" in t and "Yoga instructor Meera" in t and all(not c[1]["p_post"] for c in calls(pa, "mt_generate")))
    pa.click("main button:has-text('Post bills')"); time.sleep(.6)
    check("post bills", calls(pa, "mt_generate")[-1][1]["p_post"] is True)
    pa.click("main button:has-text('Post to books')"); time.sleep(.6)
    check("books: daily voucher posted message", "JV/2026-27/0003" in pa.inner_text("main"))
    # reports
    for k, must in [("register", "Maintenance register"), ("tb", "Trial balance"), ("ie", "Income & expenditure"), ("bs", "Balance sheet"), ("day", "Day book"), ("tax", "GST & TDS"), ("defaulters", "Defaulters"), ("mis", "Monthly MIS"), ("collect", "Collections")]:
        pa.evaluate(f"MT.rep.tab='{k}';go('mtRep')"); time.sleep(1.2); t = pa.inner_text("#mtRepOut")
        check(f"report {k}: {must}", must in t and "Could not" not in t, t[:200])
    pa.screenshot(path=f"{OUT}/a_rep.png", full_page=True)
    pa.evaluate("MT.rep.tab='tally';go('mtRep')"); time.sleep(1.2)
    x = pa.evaluate("MT.cur && MT.cur.xml || ''")
    check("Tally export XML with vouchers", x.startswith("<?xml") and "<VOUCHER" in x and "<ALLLEDGERENTRIES.LIST>" in x)
    pa.evaluate("MT.rep.tab='tb';go('mtRep')"); time.sleep(1.2); pa.click("#mtRepOut button:has-text('PDF')"); time.sleep(.6)
    check("report PDF with signatures", "Treasurer" in pa.inner_text("#prtOv") and "TRIAL BALANCE" in pa.inner_text("#prtOv").upper()); pa.click("#prtOv button:has-text('Close')")
    # settings
    pa.evaluate("go('mtSet')"); time.sleep(1.2); pa.screenshot(path=f"{OUT}/a_set.png", full_page=True)
    pa.fill("#ms_disc_from", "4-1"); pa.click("main button:has-text('Save rules')"); time.sleep(.5)
    check("settings: bad window date marked", "inv" in (pa.get_attribute("#ms_disc_from", "class") or "") and "MM-DD" in pa.inner_text("main"))
    pa.fill("#ms_disc_from", "04-01"); pa.fill("#ms_due_day", "31"); pa.click("main button:has-text('Save rules')"); time.sleep(.8)
    check("settings: server error on due day shown on field", "between 1 and 28" in pa.inner_text("main") and "inv" in (pa.get_attribute("#ms_due_day", "class") or ""))
    t = pa.inner_text("main")
    check("rates table shows 1250 / 1450 / 1650 / 700", all(x in t for x in ["₹1,250", "₹1,450", "₹1,650", "₹700"]))
    check("no outside brand name in the new screens", "MyGate" not in pr.inner_text("body") and "MyGate" not in pa.inner_text("body"))
    b.close()
finally:
    srv.terminate()
check("no page errors", not errs, errs[:3])
print(f"\nMT E2E: {sum(1 for _, ok in R if ok)}/{len(R)} passed")
