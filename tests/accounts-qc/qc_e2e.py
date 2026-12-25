# QC browser E2E smoke tests for Accounts / billing / resident views (mock backend, synthetic fixture).
import subprocess, sys, time, json
from playwright.sync_api import sync_playwright
OUT = "/home/claude/uitest/qc"; PORT = 8824
import os; os.makedirs(OUT, exist_ok=True)
srv = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "-d", "/home/claude/uitest/site"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
R, errs = [], []
def check(name, cond, info=""):
    R.append((name, bool(cond), info)); print(("PASS " if cond else "FAIL ") + name + (f"  [{info}]" if info and not cond else ""))
STUB = """
window.__rpc = [];
const rec = (n, r) => (a) => { window.__rpc.push([n, JSON.parse(JSON.stringify(a || {}))]); return typeof r === 'function' ? r(a) : r; };
MOCK.rpcOverride.acc_fd_place = rec('acc_fd_place', {id:'x'});
MOCK.rpcOverride.acc_fd_close = rec('acc_fd_close', {interest: 250.5, loss: 0});
MOCK.rpcOverride.acc_fd_renew = rec('acc_fd_renew', {id:'y'});
MOCK.rpcOverride.acc_fd_payout = rec('acc_fd_payout', {vno:'J-1'});
MOCK.rpcOverride.acc_fd_settings = rec('acc_fd_settings', {});
MOCK.rpcOverride.acc_bank_book = rec('acc_bank_book', {vno:'R-9'});
MOCK.rpcOverride.acc_maint_upload = rec('acc_maint_upload', {rows: 3, received: 1});
MOCK.rpcOverride.acc_bill_pay = rec('acc_bill_pay', {paid:false, vno:'P-7'});
0;
"""
def page(b, who, vw):
    pr = b.new_context(viewport={"width": vw[0], "height": vw[1]}).new_page()
    pr.on("pageerror", lambda e: errs.append(f"{who}:{e}"))
    pr.goto(f"http://localhost:{PORT}/sw.js"); pr.evaluate(f"localStorage.clear();localStorage.setItem('mock_who','{who}')")
    return pr
def calls(pr, n=None): return [c for c in pr.evaluate("window.__rpc") if n is None or c[0] == n]
def closeall(pr): pr.evaluate("document.querySelectorAll('.modal').forEach(x=>x.remove())")
try:
  with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    for vw, tag in [((390, 844), "m"), ((1280, 900), "d")]:
        pr = page(b, "admin", vw); pr.goto(f"http://localhost:{PORT}/admin.html"); time.sleep(2.5); pr.evaluate(STUB)
        # every accounts tab renders without a load error
        bad = []
        for tab in ["accDash", "accBudget", "accIncome", "accActuals", "accVouchers", "accBank", "accBooks", "accMembers", "accFunds", "accSettings"]:
            pr.evaluate(f"AC.fy='2026-27';go('{tab}')"); time.sleep(1.2)
            txt = pr.inner_text("#main")
            if "Could not load" in txt or len(txt) < 40: bad.append(tab)
            pr.screenshot(path=f"{OUT}/{tag}_{tab}.png", full_page=True)
        check(f"{tag}: all 10 Accounts tabs render", not bad, ",".join(bad))
        if tag == "m":
            sw = pr.evaluate("document.documentElement.scrollWidth"); check("m: no horizontal overflow on Funds tab (390px)", sw <= 392, sw)
        # dashboard cash card
        pr.evaluate("go('accDash')"); time.sleep(1.5); txt = pr.inner_text("#main")
        check(f"{tag}: dashboard cash card shows statement-based estimate", "estimate" in txt.lower() and ("March" in txt or "Mar" in txt), txt[:200])
        check(f"{tag}: cash card shows stress scenario", "10" in txt and ("stress" in txt.lower() or "if collection" in txt.lower()))
        # FD place
        pr.evaluate("go('accFunds')"); time.sleep(1); pr.evaluate("bkFd()"); time.sleep(1)
        for k, v in {"fdB": "GSC Bank", "fdN": "1234", "fdP": "100000.25", "fdR": "7.1", "fdE": "2027-12-31"}.items(): pr.fill(f"#{k}", v)
        pr.check("#fdAr"); pr.click("text=💾 Save"); time.sleep(1)
        c = calls(pr, "acc_fd_place"); a = c[-1][1]["p"] if c else {}
        check(f"{tag}: FD place → acc_fd_place with key, exact principal string, auto_renew", c and a.get("key") and a.get("principal") == "100000.25" and a.get("auto_renew") is True and a.get("from_ledger"), json.dumps(a)[:200])
        # FD close / renew / payout / settings on first FD
        fid = pr.evaluate("(MOCK.T.acc_fds||[])[0]?.id"); closeall(pr)
        pr.evaluate(f"bkFdClose('{fid}')"); time.sleep(1); pr.fill("#fcA", "99500.37"); pr.fill("#fcT", "12.5")
        pr.evaluate("const b=[...document.querySelectorAll('.modal .btn')].find(x=>x.textContent.includes('Save')); b.click(); b.click();"); time.sleep(1)
        c = calls(pr, "acc_fd_close")
        check(f"{tag}: FD close sends paise + TDS as strings, double-click sends 1 call", len(c) == 1 and c[0][1]["p"]["received"] == "99500.37" and c[0][1]["p"]["tds"] == "12.5" and c[0][1]["p"]["key"], f"{len(c)} {c[:1]}")
        closeall(pr); pr.evaluate(f"bkFdRenew('{fid}')"); time.sleep(1); pr.fill("#frA", "107250.63"); pr.click(".modal >> text=💾 Save"); time.sleep(1)
        c = calls(pr, "acc_fd_renew"); check(f"{tag}: FD renew → acc_fd_renew (no bank ledger, amount string)", c and c[-1][1]["p"]["amount"] == "107250.63" and "into_ledger" not in c[-1][1]["p"])
        closeall(pr); pr.evaluate(f"bkFdPayout('{fid}')"); time.sleep(1); pr.fill("#fpA", "1775.00"); pr.click(".modal >> text=💾 Save"); time.sleep(1)
        c = calls(pr, "acc_fd_payout"); check(f"{tag}: FD payout → acc_fd_payout", c and c[-1][1]["p"]["amount"] == "1775.00" and c[-1][1]["p"]["key"])
        closeall(pr); pr.evaluate(f"bkFdEdit('{fid}')"); time.sleep(1); pr.click(".modal >> text=💾 Save"); time.sleep(1)
        check(f"{tag}: FD settings → acc_fd_settings", calls(pr, "acc_fd_settings"))
        # Funds tab: no direct table writes to acc_fds
        direct = pr.evaluate("MOCK.calls.filter(c=>c[0]!=='rpc' && String(c[1]).includes('acc_fds') && /insert|update|delete/.test(String(c[2]))).length")
        check(f"{tag}: Funds screens make no direct insert/update/delete on acc_fds", direct == 0, direct)
        closeall(pr)
        # bank line booking
        lid = pr.evaluate("(MOCK.T.acc_bank_lines||[]).find(l=>l.status!=='matched')?.id")
        if lid:
            pr.evaluate(f"acBankBook('{lid}')"); time.sleep(1.2)
            pr.evaluate("const b=[...document.querySelectorAll('.modal .btn')].find(x=>x.textContent.includes('Save')); b.click(); b.click();"); time.sleep(1)
            c = calls(pr, "acc_bank_book"); check(f"{tag}: bank line book → one acc_bank_book call with key (double-click safe)", len(c) == 1 and c[0][1]["p"]["key"].startswith("bb-"), c)
        else: check(f"{tag}: bank line available for booking", False)
        closeall(pr)
        # MyGate upload validation (synthetic rows)
        pr.evaluate("acUpload()"); time.sleep(.5)
        pr.evaluate("""window._acUp={head:['Flat','Name','Billed','Received','Outstanding','Overdue days'],file:'t.csv',hash:'abc',rows:[
          ['E-903','A','1250','1250','0',''],['E/0904','B','1,250','0','1250','40'],['E-903','C','1250','0','1250',''],['Shop','D','abc','0','0',''],['Grand total','','3750','1250','2500','']]};
          document.getElementById('auMap').innerHTML='<div class=fgrid>'+['unit','block','name','billed','received','outstanding','days'].map(k=>`<select id="au_${k}"><option value="-1">-</option>${_acUp.head.map((h,i)=>`<option value="${i}">${h}</option>`).join('')}</select>`).join('')+'</div><div id=auPrev></div>';
          [['unit',0],['name',1],['billed',2],['received',3],['outstanding',4],['days',5]].forEach(([k,i])=>document.getElementById('au_'+k).value=String(i)); acPreview();""")
        time.sleep(.4); prev = pr.inner_text("#auPrev"); errs_n = pr.evaluate("acRowsMapped().errors.length"); good = pr.evaluate("acRowsMapped().map(r=>r.block+'-'+r.flat+':'+r.billed+':'+r.overdue_days)")
        check(f"{tag}: MyGate preview flags repeated unit + bad number + bad unit", errs_n == 2 and "cannot be read" in prev, f"{errs_n} {prev[:150]}")
        check(f"{tag}: MyGate parser reads 'E/0904' and '1,250', skips totals", good == ["E-903:1250:null", "E-904:1250:40"], good)
        pr.evaluate("document.getElementById('auM').value='2026-11'; acSaveUpload()"); time.sleep(.6)
        check(f"{tag}: MyGate save refused while errors exist", not calls(pr, "acc_maint_upload"))
        closeall(pr)
        # budget version picker
        pr.evaluate("AC.Y=null;go('accBudget')"); time.sleep(1.2)
        vers = pr.evaluate("(AC.Y&&AC.Y.versions||[]).length")
        pr.evaluate("AC.Y.versions=[{id:'a',version:1,status:'agm'},{id:'b',version:2,status:'draft'}]"); html = pr.evaluate("acVersionPick(AC.Y)")
        check(f"{tag}: budget version picker lists versions (acc_year returns {vers})", "v2" in html.lower() or "2" in html and "<select" in html, html[:150])
        acall = pr.evaluate("MOCK.calls.filter(c=>c[0]==='rpc'&&c[1]==='acc_year').slice(-1)[0]?.[2]")
        check(f"{tag}: acc_year called with p_budget", acall and "p_budget" in acall, acall)
        # line editor 'Not cash' checkbox
        pr.evaluate("acLine()"); time.sleep(.5); check(f"{tag}: budget line editor has 'Not cash' option", pr.query_selector("#alX") is not None); closeall(pr)
        # billing pay
        pr.evaluate("go('bills')"); time.sleep(1.5)
        bid = pr.evaluate("(MOCK.T.bills||[]).find(b=>b.status==='approved')?.id")
        if bid:
            pr.evaluate(f"blOpen('{bid}')"); time.sleep(1.5); pr.evaluate("blPay()"); time.sleep(.6); pr.fill("#pyA", "6000.10")
            pr.evaluate("const b=[...document.querySelectorAll('.modal .btn')].find(x=>x.textContent.includes('Save payment')); b.click(); b.click();"); time.sleep(1.2)
            c = calls(pr, "acc_bill_pay"); check(f"{tag}: bill pay sends amount as string + key, double-click = 1 call", len(c) == 1 and c[0][1]["p_amount"] == "6000.10" and c[0][1]["p_key"], c)
            pr.screenshot(path=f"{OUT}/{tag}_billpay.png", full_page=True)
        else: check(f"{tag}: approved bill present", False)
        closeall(pr)
        # failed RPC re-enables the button
        pr.evaluate("MOCK.rpcOverride.acc_fd_payout=()=>{throw {message:'Amount must be in paise', hint:'accAmt'}};0")
        pr.evaluate(f"bkFdPayout('{fid}')"); time.sleep(1); pr.fill("#fpA", "10"); pr.click(".modal >> text=💾 Save"); time.sleep(1)
        en = pr.evaluate("[...document.querySelectorAll('.modal .btn')].find(x=>x.textContent.includes('Save'))?.disabled")
        check(f"{tag}: after a failed save the button is enabled again", en is False, en)
        closeall(pr)
    # resident (pilot flat, verified unit) – resident summary only
    pr = page(b, "res", (390, 844)); pr.goto(f"http://localhost:{PORT}/events.html"); time.sleep(2.5)
    pr.evaluate("openApp('acc')"); time.sleep(1.5); pr.screenshot(path=f"{OUT}/r_acc.png", full_page=True)
    used = pr.evaluate("MOCK.calls.filter(c=>c[0]==='rpc').map(c=>c[1])")
    check("resident: uses acc_year_resident, never acc_year", "acc_year_resident" in used and "acc_year" not in used, used)
    txt = pr.inner_text("body")
    check("resident: summary renders (no load error)", "Could not load" not in txt and ("Where the money goes" in txt or "budget" in txt.lower()), txt[:150])
    check("resident: no vendor/bank details on screen", not any(w in txt for w in ["UTR", "4417", "Society savings", "SA/1121"]))
    # non-pilot resident: no tile
    pr2 = page(b, "res2", (390, 844)); pr2.goto(f"http://localhost:{PORT}/events.html"); time.sleep(2.5)
    txt2 = pr2.inner_text("body"); pr2.screenshot(path=f"{OUT}/r2_home.png", full_page=True)
    check("other resident: signed in and home renders", "Neha" in txt2 or len(txt2) > 200, txt2[:120])
    check("other resident: no accounts tile (Gate shows: res2 is a committee member, in the gate pilot since 25-Dec)", not pr2.query_selector("text=Where the money goes"))
    b.close()
finally: srv.kill()
print("JS ERRORS:", errs or "none")
print(f"\nE2E: {sum(1 for r in R if r[1])}/{len(R)} passed")
