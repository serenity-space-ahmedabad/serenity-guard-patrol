# Browser E2E: Notices & Correspondence (residents + committee). Mock backend, synthetic fixture.
import subprocess, sys, time, os
from playwright.sync_api import sync_playwright
OUT = "/home/claude/uitest/notices"; PORT = 8835; os.makedirs(OUT, exist_ok=True)
srv = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "-d", "/home/claude/uitest/site"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
R, errs = [], []
def check(n, c, info=""): R.append((n, bool(c))); print(("PASS " if c else "FAIL ") + n + (f"  [{info}]" if info and not c else ""))
REC = """window.__rpc=[];const rec=(n,r)=>(a)=>{window.__rpc.push([n,JSON.parse(JSON.stringify(a||{}))]);return typeof r==='function'?r(a):r;};
for (const n of ['notice_res_read','notice_delivery_add','notice_unblock','notice_close','notice_settings']) MOCK.rpcOverride[n]=rec(n,null);
MOCK.rpcOverride.notice_res_reply=rec('notice_res_reply',{id:'i9',in_no:'SS/NOTICE/IN/2026-27/0009'});
MOCK.rpcOverride.notice_inward_add=rec('notice_inward_add',{id:'i8',in_no:'SS/NOTICE/IN/2026-27/0008'});
MOCK.rpcOverride.notice_block_apply=rec('notice_block_apply',2);
MOCK.rpcOverride.notice_flat_info=rec('notice_flat_info',(a)=>a.p_units.map(u=>({unit:u,owner:'Biren Shah',dues:{out:6250,days:150},owners:1,tenants:0,in_app:u==='E-504',blocks:[]})));
MOCK.rpcOverride.notice_send=rec('notice_send',(a)=>a.p.units.map((u,i)=>({unit:u,id:'n'+i,out_no:'SS/NOTICE/OUT/2026-27/00'+(10+i),recipients:u==='E-504'?2:0})));0;"""
def page(b, who, vw):
    pr = b.new_context(viewport={"width": vw[0], "height": vw[1]}).new_page()
    pr.on("pageerror", lambda e: errs.append(f"{who}:{e}")); pr.on("dialog", lambda d: d.accept())
    pr.goto(f"http://localhost:{PORT}/sw.js"); pr.evaluate(f"localStorage.clear();localStorage.setItem('mock_who','{who}')"); return pr
calls = lambda pr, n: [c for c in pr.evaluate("window.__rpc") if c[0] == n]
try:
  with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    # ---------- residents ----------
    pr = page(b, "res", (390, 844)); pr.goto(f"http://localhost:{PORT}/events.html"); time.sleep(2.5); pr.evaluate(REC)
    txt = pr.inner_text("body")
    check("home: Notices tile with unread badge", "Notices" in txt and "1 new" in txt, txt[:400])
    pr.evaluate("openApp('notices')"); time.sleep(.7); txt = pr.inner_text("body"); pr.screenshot(path=f"{OUT}/r_list.png", full_page=True)
    check("list: both notices with outward numbers", "SS/NOTICE/OUT/2026-27/0006" in txt and "SS/NOTICE/OUT/2026-27/0004" in txt)
    check("list: unread one highlighted, read one not", pr.evaluate("document.querySelectorAll('.ntcard.unread').length") == 1)
    check("on-hold banner names facility and notice", "On hold for your flat" in txt and "Hall / common-area booking" in txt and "SS/NOTICE/OUT/2026-27/0004" in txt and "never stopped" in txt, txt[:900])
    nid = pr.evaluate("window.__FX.rpc.notice_res_home[window.__FX.users.res].notices.find(n=>n.out_no.endsWith('0004')).id")
    pr.evaluate(f"Notices.view('{nid}')"); time.sleep(.7); txt = pr.inner_text("body"); pr.screenshot(path=f"{OUT}/r_view.png", full_page=True)
    check("opening marks read", calls(pr, "notice_res_read") and calls(pr, "notice_res_read")[0][1]["p_id"] == nid)
    check("notice text filled for the flat (owner, amount, notice number)", "Dear" in txt and "₹" in txt and "SS/NOTICE/OUT/2026-27/0004" in txt and "{" not in pr.inner_text(".ntbody"), txt[:900])
    check("attachment button shown", "dues-statement.pdf" in txt)
    check("reply form: * and info icon", pr.evaluate("document.querySelectorAll('#nt_form .req').length") >= 2 and pr.query_selector("#nt_form .uii") is not None)
    pr.click("#ntGo"); time.sleep(.4); txt = pr.inner_text("body"); pr.screenshot(path=f"{OUT}/r_reply_err.png", full_page=True)
    check("reply without type and text: both errors, highlighted, nothing sent", "choose reply, objection or payment proof" in txt and "write your message" in txt and pr.query_selector(".ntkinds.inv") and not calls(pr, "notice_res_reply"))
    pr.evaluate("Notices.kind('payment_proof')"); time.sleep(.2); pr.fill("#ntMsg", "Paid ₹6,250 by UPI on 20-Dec"); pr.click("#ntGo"); time.sleep(.4)
    check("payment proof without file: asked to attach", "attach the payment receipt" in pr.inner_text("body") and not calls(pr, "notice_res_reply"))
    pr.set_input_files("#ntFl", files=[{"name": "upi.pdf", "mimeType": "application/pdf", "buffer": b"%PDF-1.4 test"}]); pr.click("#ntGo"); time.sleep(.8)
    c = calls(pr, "notice_res_reply"); q_ = c[-1][1]["p"] if c else {}
    check("reply sent with kind, text and uploaded file", c and q_["kind"] == "payment_proof" and "UPI" in q_["summary"] and len(q_["files"]) == 1 and q_["files"][0]["name"] == "upi.pdf", q_)
    pr.evaluate(f"Notices.print('{nid}')"); time.sleep(.8); pt = pr.inner_text("#prtOv"); pr.screenshot(path=f"{OUT}/r_print.png")
    check("printable notice: letterhead, outward no., acknowledgement, 3 signatories", "SS/NOTICE/OUT/2026-27/0004" in pt and "ACKNOWLEDGEMENT" in pt and all(x in pt for x in ["Chairman", "Secretary", "Treasurer"]) and "REG/AHD" in pt, pt[:800])
    check("print: essential services line", "never stopped" in pt)
    pr.evaluate("AppPrint.close()"); pr.evaluate("Notices.go();toggleLang()"); time.sleep(.5)
    check("Gujarati screen", "નોટિસ" in pr.inner_text("body"))
    # ---------- committee ----------
    pa = page(b, "admin", (1300, 900)); pa.goto(f"http://localhost:{PORT}/admin.html"); time.sleep(3); pa.evaluate(REC)
    pa.evaluate("go('ntcDash')"); time.sleep(1); txt = pa.inner_text("body"); pa.screenshot(path=f"{OUT}/a_dash.png", full_page=True)
    check("dashboard: counts", all(w in txt for w in ["Notices sent", "Read in the app", "Pending reply", "Replies & letters received", "Flats with facilities on hold"]) and "SS/NOTICE/OUT/2026-27/0001" in txt, txt[:800])
    check("no platform name", "mygate" not in pa.content().lower())
    pa.evaluate("go('ntcNew')"); time.sleep(.8); pa.screenshot(path=f"{OUT}/a_new.png", full_page=True)
    check("new: dues template prefilled with blanks", "{owner}" in pa.evaluate("document.getElementById('ntB').value") and pa.evaluate("document.querySelectorAll('.ntFac:checked').length") == 3)
    pa.click("#ntGo"); time.sleep(.4); txt = pa.inner_text("body")
    check("send with no flat and no date: errors named and highlighted", "add at least one flat" in txt and "uses {reply_by}" in txt and "correct the 2 field" in txt and not calls(pa, "notice_send"), txt[:1200])
    pa.fill("#ntU", "x99"); pa.click("text=Add >> nth=0"); time.sleep(.3)
    check("bad flat number explained", "block-number, e.g. E-903" in pa.inner_text("body"))
    pa.fill("#ntU", "e504"); pa.evaluate("ntAddUnit()"); time.sleep(.5); pa.fill("#ntU", "A-104"); pa.evaluate("ntAddUnit()"); time.sleep(.5)
    txt = pa.inner_text("#ntUnits")
    check("flats added with owner, dues and app / print marker", "E-504" in txt and "A-104" in txt and "Biren Shah" in txt and "₹6,250" in txt and "📱" in txt and "🖨️" in txt, txt)
    pa.select_option("#ntT", "final"); time.sleep(.5)
    check("final template: all 4 facilities ticked", pa.evaluate("document.querySelectorAll('.ntFac:checked').length") == 4)
    pa.evaluate("document.getElementById('ntB').value += ' {amonut}'"); pa.fill("#ntR", "2099-01-31"); pa.click("#ntGo"); time.sleep(.4)
    check("unknown blank caught", "“{amonut}” is not a known blank" in pa.inner_text("body") and not calls(pa, "notice_send"))
    pa.evaluate("document.getElementById('ntB').value = document.getElementById('ntB').value.replace(' {amonut}','')")
    pa.evaluate("ntPreview()"); time.sleep(.8); pt = pa.inner_text("#prtOv"); pa.screenshot(path=f"{OUT}/a_preview.png")
    check("preview: filled for the first flat", "Biren Shah" in pt and "6,250" in pt and "FINAL NOTICE" in pt and "ACKNOWLEDGEMENT" in pt, pt[:600])
    pa.evaluate("AppPrint.close()"); time.sleep(.2)
    pa.check("#ntHold"); pa.click("#ntGo"); time.sleep(.8)
    c = calls(pa, "notice_send"); q_ = c[-1][1]["p"] if c else {}
    check("sent: flats, template, facilities, hold now, reply date", c and q_["units"] == ["E-504", "A-104"] and q_["template"] == "final" and len(q_["facilities"]) == 4 and q_["block_now"] is True and q_["reply_by"] == "2099-01-31", q_)
    txt = pa.inner_text(".modal"); pa.screenshot(path=f"{OUT}/a_sent.png")
    check("result: outward numbers and app / print per flat", "SS/NOTICE/OUT/2026-27/0010" in txt and "📱 2 person(s)" in txt and "print & deliver" in txt, txt)
    pa.evaluate("document.querySelector('.modal').remove()")
    # thread
    n1 = pa.evaluate("NTC.d.notices.find(n=>n.unit==='B-104').id")
    pa.evaluate(f"ntOpen('{n1}')"); time.sleep(.5); txt = pa.inner_text(".modal"); pa.screenshot(path=f"{OUT}/a_thread.png")
    check("thread: outward, delivery and inward in order", "Communication chain" in txt and "OUT" in txt and "Objection" in txt and "SS/NOTICE/IN/" in txt, txt[:900])
    pa.evaluate("ntDelivForm(arguments[0])", n1) if False else pa.evaluate(f"ntDelivForm('{n1}')"); time.sleep(.3)
    pa.select_option("#ndM", "post"); pa.evaluate(f"ntDeliv('{n1}', document.querySelector('#ntSub .btn'))"); time.sleep(.3); txt = pa.inner_text(".modal")
    check("post delivery: who and receipt required", "who delivered it" in txt and "receipt number" in txt and not calls(pa, "notice_delivery_add"))
    pa.fill("#ndB", "Akash"); pa.fill("#ndR", "RG987654321IN"); pa.evaluate(f"ntDeliv('{n1}', document.querySelector('#ntSub .btn'))"); time.sleep(.6)
    c = calls(pa, "notice_delivery_add"); check("post delivery saved", c and c[-1][1]["p"]["mode"] == "post" and c[-1][1]["p"]["ref"] == "RG987654321IN", c)
    pa.evaluate(f"ntInForm('{n1}')"); time.sleep(.3); pa.select_option("#niK", "payment_proof"); pa.evaluate(f"ntIn('{n1}', document.querySelector('#ntSub .btn'))"); time.sleep(.3); txt = pa.inner_text(".modal")
    check("inward: from, summary and receipt required", "who it is from" in txt and "short summary" in txt and "attach the payment receipt" in txt and not calls(pa, "notice_inward_add"))
    pa.fill("#niF", "Resident B104"); pa.fill("#niS", "Cash receipt 4521 for ₹3,000"); pa.set_input_files("#niFl", files=[{"name": "r.jpg", "mimeType": "image/jpeg", "buffer": b"\xff\xd8\xff"}])
    pa.evaluate(f"ntIn('{n1}', document.querySelector('#ntSub .btn'))"); time.sleep(.6)
    c = calls(pa, "notice_inward_add"); check("inward saved with file", c and c[-1][1]["p"]["kind"] == "payment_proof" and len(c[-1][1]["p"]["files"]) == 1, c)
    pa.evaluate(f"ntOpen('{n1}')"); time.sleep(.4); pa.evaluate(f"ntHoldForm('{n1}')"); time.sleep(.3)
    pa.evaluate("document.querySelectorAll('.nhF').forEach(x=>{if(!x.disabled)x.checked=false})"); pa.evaluate(f"ntHold('{n1}', document.querySelector('#ntSub .btn'))"); time.sleep(.3)
    check("hold: facility needed", "Tick at least one facility" in pa.inner_text(".modal") and not calls(pa, "notice_block_apply"))
    pa.evaluate("document.querySelector('.nhF[value=hall]').checked=true"); pa.evaluate(f"ntHold('{n1}', document.querySelector('#ntSub .btn'))"); time.sleep(.6)
    c = calls(pa, "notice_block_apply"); check("hold applied", c and c[-1][1]["p_facs"] == ["hall"], c)
    for k in ["water", "electric", "lift", "garbage"]:
        pass
    check("water / electricity / lift / security / garbage not offered", pa.evaluate("[...document.querySelectorAll('.ntFac,.nhF')].every(x=>['hall','evc','meal','gym'].includes(x.value))"))
    pa.evaluate("document.querySelectorAll('.modal').forEach(m=>m.remove())")
    for v, w in [("ntcList", "Outward register"), ("ntcIn", "Inward register"), ("ntcHolds", "Facilities on hold now"), ("ntcSet", "Who signs printed notices")]:
        pa.evaluate(f"go('{v}')"); time.sleep(.8); check(f"{v} renders", w in pa.inner_text("body")); pa.screenshot(path=f"{OUT}/a_{v}.png", full_page=True)
    pa.evaluate("go('ntcHolds')"); time.sleep(.6)
    check("holds list: owner, facility, notice, amount", "Hall / common-area booking" in pa.inner_text("body") and "SS/NOTICE/OUT/" in pa.inner_text("body"))
    bid = pa.evaluate("NTC.d.blocks[0].id"); pa.evaluate(f"ntRestore('{bid}','')"); time.sleep(.3); pa.fill("#nrI", "SS/NOTICE/IN/2026-27/0999"); pa.fill("#nrR", "Dues cleared"); pa.evaluate(f"ntRestoreGo('{bid}','',document.querySelector('#ntSub .btn'))"); time.sleep(.3)
    check("restore: unknown inward number explained", "not in this year's inward register" in pa.inner_text("body") and not calls(pa, "notice_unblock"))
    pa.fill("#nrI", ""); pa.evaluate(f"ntRestoreGo('{bid}','',document.querySelector('#ntSub .btn'))"); time.sleep(.6)
    check("restore sent", calls(pa, "notice_unblock") and calls(pa, "notice_unblock")[-1][1]["p_reason"] == "Dues cleared")
    pa.evaluate("document.querySelectorAll('.modal').forEach(m=>m.remove())")
    pa.evaluate("go('ntcList')"); time.sleep(.6); pa.evaluate("NTC.st='overdue';go('ntcList')"); time.sleep(.5)
    check("register filter works (no overdue yet)", "No notices yet." in pa.inner_text("body") or "(0)" in pa.inner_text("body"))
    pa.evaluate("NTC.st='';NTC.bl='E';go('ntcList')"); time.sleep(.5)
    check("block filter E", pa.evaluate("[...document.querySelectorAll('.btable tbody tr td:nth-child(3) b')].every(b=>b.textContent.startsWith('E-'))") and pa.evaluate("document.querySelectorAll('.btable tbody tr').length") >= 1)
    pa.evaluate("NTC.bl='';NTC.hist='';go('ntcFlat')"); time.sleep(.5); unit = pa.evaluate("window.__FX.rpc.notice_flat_history[window.__FX.users.admin].unit"); pa.fill("#nhU", unit); pa.evaluate("ntHist()"); time.sleep(.6)
    check("flat history shows threads", "SS/NOTICE/OUT/" in pa.inner_text("#nhOut") and "Reply" in pa.inner_text("#nhOut"), pa.inner_text("#nhOut")[:300])
    pa.evaluate("go('ntcSet')"); time.sleep(.5); pa.fill("#nsN1", ""); pa.evaluate("ntSetSave(document.querySelector('.card .btn'))"); time.sleep(.3)
    check("settings: role without name explained", "please give both the role and the name" in pa.inner_text("body") and not calls(pa, "notice_settings"))
    pa.evaluate("go('modules')"); time.sleep(.6); check("Notices in modules on/off", "Notices" in pa.inner_text("body"))
    check("no page errors", not errs, errs[:5])
finally:
    srv.terminate()
print(f"\n{sum(1 for _, c in R if c)}/{len(R)} passed")
