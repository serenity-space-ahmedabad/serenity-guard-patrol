# Browser E2E: Phase 3 Helpdesk — residents (raise with validation, track, me-too, confirm), guard / staff app (photos to resolve),
# committee (list, filters, view, assign, WhatsApp link, categories, reports, settings, job card), vendor page. Mock backend, synthetic fixture.
import subprocess, sys, time, os, json
from playwright.sync_api import sync_playwright
OUT = "/home/claude/uitest/hd"; PORT = 8861; os.makedirs(OUT, exist_ok=True)
srv = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "-d", "/home/claude/uitest/site"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
R, errs = [], []
def check(n, c, info=""): R.append((n, bool(c))); print(("PASS " if c else "FAIL ") + n + (f"  [{info}]" if info and not c else ""))
FX = json.load(open("/home/claude/uitest/fixture.json")); U = FX["users"]; IDS = FX["hd_ids"]
REC = """window.__rpc=[];const rec=(n,r)=>(a)=>{window.__rpc.push([n,JSON.parse(JSON.stringify(a||{}))]);return typeof r==='function'?r(a):r;};
const fe=(list)=>{const e=new Error('Please correct the '+list.length+' field(s) marked in red.');e.hint='bFields';e.details=JSON.stringify(list);throw e;};
MOCK.rpcOverride.hd_raise=rec('hd_raise',(a)=>{if(a.p.description.includes('SERVER'))fe([{f:'area',m:'Write where it is (server).'}]);return {id:'n1',no:'SS/HD/2026-27/0099',status:'new'};});
MOCK.rpcOverride.hd_metoo_toggle=rec('hd_metoo_toggle',{on:true,metoo:2});
MOCK.rpcOverride.hd_confirm=rec('hd_confirm',{status:'closed'});MOCK.rpcOverride.hd_comment=rec('hd_comment',{ok:true});MOCK.rpcOverride.hd_cancel=rec('hd_cancel',{status:'cancelled'});
MOCK.rpcOverride.hd_work=rec('hd_work',(a)=>({status:a.p.action==='resolve'?'resolved':a.p.action==='hold'?'on_hold':'in_progress'}));
MOCK.rpcOverride.hd_assign=rec('hd_assign',(a)=>({...window.__FX.hd_get[a.p_id]}));
MOCK.rpcOverride.hd_vendor_msg=rec('hd_vendor_msg',{phone:'919825011111',text:'Serenity Space – complaint SS/HD\\nhttps://x/hdv.html?t=abc'});
MOCK.rpcOverride.hd_cat_save=rec('hd_cat_save',(a)=>{if(!a.p.name)fe([{f:'name',m:'Write the category name.'}]);return {cats:[]};});
MOCK.rpcOverride.hd_settings=rec('hd_settings',(a)=>{if(a.p.sla.urgent<1)fe([{f:'sla_urgent',m:'Between 1 and 720 hours.'}]);return {};});
MOCK.rpcOverride.hd_link=rec('hd_link',(a)=>({...window.__FX.hd_get[a.p_id]}));0;"""
def page(b, who, vw):
    pr = b.new_context(viewport={"width": vw[0], "height": vw[1]}).new_page()
    pr.on("pageerror", lambda e: errs.append(f"{who}:{e}")); pr.on("dialog", lambda d: d.accept())
    pr.goto(f"http://localhost:{PORT}/sw.js"); pr.evaluate(f"localStorage.clear();sessionStorage.clear();localStorage.setItem('mock_who','{who}')"); return pr
calls = lambda pr, n: [c for c in pr.evaluate("window.__rpc") if c[0] == n]
try:
  with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    # ---------- resident ----------
    pr = page(b, "res", (390, 844)); pr.goto(f"http://localhost:{PORT}/events.html"); time.sleep(3); pr.evaluate(REC)
    t = pr.inner_text("#app")
    check("home: Helpdesk icon in My home with 'to confirm' badge", "Helpdesk" in t and pr.query_selector(".tile.ic:has-text('Helpdesk') .tb") is not None)
    check("home: quick action 'Raise a complaint'", pr.query_selector(".shquick button:has-text('Raise a complaint')") is not None or "Raise a complaint" in t)
    pr.click(".tile.ic:has-text('Helpdesk')"); time.sleep(1); t = pr.inner_text("#app"); pr.screenshot(path=f"{OUT}/r_list.png", full_page=True)
    check("list: my flat's complaints with status chips", "Plumbing" in t and "Resolved" in t and "Assigned" in t and "My flat" in t)
    pr.click(".bdchips button:has-text('In my block')"); time.sleep(.5); t = pr.inner_text("#app")
    check("in my block tab lists common complaints of others (none here: all raised by this flat)", "In my block" in t)
    pr.click(".bdchips button:has-text('My flat')"); time.sleep(.3)
    # raise
    pr.click("#hdNewBtn"); time.sleep(.6); pr.screenshot(path=f"{OUT}/r_new.png", full_page=True)
    check("form: * and ⓘ, category grid", pr.query_selector("#hd_form .req") and pr.query_selector("#hd_form .uii") and pr.evaluate("document.querySelectorAll('.hdcat').length") >= 10)
    pr.click("#hdGo"); time.sleep(.4)
    check("empty send: kind, category, description marked + summary", "3 field(s)" in pr.inner_text("#hd_form") and pr.query_selector("#hf_kind .ferr") and pr.query_selector("#hdDesc.inv"))
    pr.click("button.chipbtn:has-text('Common area')"); time.sleep(.2); pr.click(".hdcat:has-text('Lift')"); time.sleep(.2)
    check("category shows sub-categories, safety ones marked 🚨", "🚨" in pr.inner_text("#hf_subcat"))
    pr.click("#hf_subcat .chipbtn:has-text('Noise')"); time.sleep(.2)
    pr.fill("#hdDesc", "Noisy"); pr.click("#hdGo"); time.sleep(.3)
    check("common area: block + place + longer description marked", pr.query_selector("#hf_area_block .ferr") and pr.query_selector("#hdArea.inv") and pr.query_selector("#hdDesc.inv"))
    pr.click("#hf_area_block .chipbtn:has-text('E')"); pr.fill("#hdArea", "E lift lobby"); pr.fill("#hdDesc", "SERVER check: lift makes grinding noise"); pr.click("#hdGo"); time.sleep(.8)
    check("server field error shown on the place box", pr.query_selector("#hdArea.inv") and "(server)" in pr.inner_text("#hd_form"))
    pr.fill("#hdDesc", "Lift makes a grinding noise between floors"); pr.click("#hdGo"); time.sleep(1)
    c = calls(pr, "hd_raise")[-1][1]["p"]
    check("sent with kind, category, block, place", c["kind"] == "common" and c["category"] == "lift" and c["area_block"] == "E" and c["area"] == "E lift lobby", c)
    # detail + confirm
    pr.evaluate(f"Hd.go('{IDS['0001']}')"); time.sleep(.8); t = pr.inner_text("#app"); pr.screenshot(path=f"{OUT}/r_one.png", full_page=True)
    check("detail: steps, resolution, before/after photos, updates", "Washer replaced" in t and "Before" in t and "After" in t and "Updates" in t and pr.query_selector(".hdsteps li.done"))
    check("confirm card for a resolved complaint", pr.query_selector("#hd_cf") is not None)
    pr.click("#hd_cf button:has-text('Yes, fixed')"); time.sleep(.3); pr.click("#hd_cf button.btn:has-text('Yes, fixed') >> nth=-1"); time.sleep(.3)
    check("confirm without stars: asks for stars", "1 to 5 stars" in pr.inner_text("#hd_cf"))
    pr.click(".hdstars button[aria-label='4']"); pr.click("#hd_cf button.btn:has-text('Yes, fixed') >> nth=-1"); time.sleep(.6)
    c = calls(pr, "hd_confirm"); check("confirmed with 4 stars", c and c[-1][1]["p_rating"] == 4 and c[-1][1]["p_ok"] is True, c)
    pr.evaluate(f"Hd._d().mine.find(x=>x.id==='{IDS['0001']}').status='resolved';Hd.go('{IDS['0001']}')"); time.sleep(.4)
    pr.click("#hd_cf button:has-text('Not fixed')"); time.sleep(.2); pr.click("#hd_cf button.btn:has-text('Not fixed') >> nth=-1"); time.sleep(.3)
    check("reopen needs a reason", pr.query_selector("#hdCfNote.inv") is not None)
    pr.evaluate(f"Hd.go('{IDS['0003']}')"); time.sleep(.6)
    pr.fill("#hdMsg", "Please come after 6 pm"); pr.click("button:has-text('Send')"); time.sleep(.5)
    check("message sent", calls(pr, "hd_comment") and calls(pr, "hd_comment")[-1][1]["p_body"] == "Please come after 6 pm")
    check("internal committee note not shown to resident", "AMC covers" not in pr.inner_text("#app"))
    pr.evaluate("L='gu';Hd.go('mine')"); time.sleep(.6); check("Gujarati", "હેલ્પડેસ્ક" in pr.inner_text("#app"))
    # me too from a committee member's home (res2, other flat)
    p2 = page(b, "res2", (390, 844)); p2.goto(f"http://localhost:{PORT}/events.html"); time.sleep(3); p2.evaluate(REC)
    p2.evaluate("openApp('helpdesk')"); time.sleep(.8); p2.click(".bdchips button:has-text('In my block')"); time.sleep(.4); t2 = p2.inner_text("#app")
    if FX["rpc"]["hd_res_home"].get(U["res2"], {}).get("block"):
        p2.click(".hdcard >> nth=0"); time.sleep(.5); p2.click("#hdMeToo"); time.sleep(.5)
        check("me too on a common complaint", calls(p2, "hd_metoo_toggle"))
    else: check("committee member sees In my block tab", "In my block" in t2 or "મારા બ્લોકમાં" in t2)
    p3 = page(b, "res3", (390, 844)); p3.goto(f"http://localhost:{PORT}/events.html"); time.sleep(3)
    check("outside the pilot: no Helpdesk icon", "Helpdesk" not in p3.inner_text("#app"))
    # ---------- guard / staff ----------
    pg = page(b, "guard", (390, 844)); pg.goto(f"http://localhost:{PORT}/index.html"); time.sleep(3); pg.evaluate(REC)
    pg.evaluate("(typeof GB2!=='undefined'&&GB2&&(GB2.sos||[]).forEach(s=>g2SosSeen.add(s.id)));clearInterval(typeof g2Ring!=='undefined'?g2Ring:0);document.getElementById('g2Sos')?.remove();lang='en';renderHome()"); time.sleep(.5)   # an open SOS in the fixture rings first
    check("guard home: Complaints tile", pg.query_selector(".tile:has-text('Complaints')") is not None, pg.inner_text("body")[:300])
    pg.click(".tile:has-text('Complaints')"); time.sleep(1); pg.screenshot(path=f"{OUT}/g_list.png", full_page=True)
    check("staff list: urgent leak first with place and fix-by", "Water leakage" in pg.inner_text("#hdIn") and ("URGENT" in pg.inner_text("#hdIn") or "तुरंत" in pg.inner_text("#hdIn") or "તાત્કાલિક" in pg.inner_text("#hdIn")))
    pg.click("#hdIn .tile >> nth=0"); time.sleep(.5); pg.click("#hdDone"); time.sleep(.3); pg.click("#hdSaveBtn"); time.sleep(.3)
    t = pg.inner_text("#hdIn"); check("resolve without photos and note: three warnings", t.count("⚠") == 3, t[-300:])
    pg.set_input_files("#hdIn input[type=file] >> nth=0", files=[{"name": "b.jpg", "mimeType": "image/jpeg", "buffer": b"\xff\xd8\xff\xd9"}]); time.sleep(.3)
    pg.set_input_files("#hdIn input[type=file] >> nth=1", files=[{"name": "a.jpg", "mimeType": "image/jpeg", "buffer": b"\xff\xd8\xff\xd9"}]); time.sleep(.3)
    pg.fill("#hdNote", "Pipe joint sealed"); pg.click("#hdSaveBtn"); time.sleep(1)
    c = calls(pg, "hd_work"); check("resolved with before and after photo paths", c and c[-1][1]["p"]["action"] == "resolve" and c[-1][1]["p"].get("before_photo") and c[-1][1]["p"].get("after_photo"), c)
    pg.screenshot(path=f"{OUT}/g_done.png", full_page=True)
    # ---------- committee ----------
    pa = page(b, "admin", (1300, 900)); pa.goto(f"http://localhost:{PORT}/admin.html"); time.sleep(3); pa.evaluate(REC)
    secs = pa.evaluate("[...document.querySelectorAll('#secs button .sl')].map(x=>x.innerText)")
    check("menu: Helpdesk right after Notices", secs.index("Helpdesk") == secs.index("Notices") + 1, secs)
    check("committee home: open complaints card", "Open complaints" in pa.inner_text("main"))
    pa.evaluate("go('hdList')"); time.sleep(1.5); t = pa.inner_text("main"); pa.screenshot(path=f"{OUT}/a_list.png", full_page=True)
    check("KPI cards: open, overdue, not assigned, escalated", all(w in t for w in ["Open", "Overdue", "Not assigned", "Escalated", "Fixed in time"]))
    check("filters: search, status, category, block, priority, assignee, dates, overdue", all(pa.query_selector(s) for s in ["#hdQ", "#hdS", "#hdC", "#hdB", "#hdP", "#hdA", "#hdF", "#hdT", "#hdO"]))
    n_open = pa.evaluate("document.querySelectorAll('#hdTbl tbody tr').length")
    pa.select_option("#hdS", ""); time.sleep(.3); n_all = pa.evaluate("document.querySelectorAll('#hdTbl tbody tr').length")
    check("default shows open; 'All' adds resolved/closed", n_all > n_open >= 3, (n_open, n_all))
    pa.check("#hdO"); time.sleep(.3); check("overdue filter", pa.evaluate("document.querySelectorAll('#hdTbl tbody tr').length") >= 1 and pa.evaluate("document.querySelectorAll('#hdTbl tbody tr.hdlate').length") == pa.evaluate("document.querySelectorAll('#hdTbl tbody tr').length"))
    pa.uncheck("#hdO"); pa.select_option("#hdA", "-"); time.sleep(.3); check("not-assigned filter", "Not assigned" in pa.inner_text("#hdTbl"))
    pa.select_option("#hdA", ""); pa.fill("#hdQ", "gate light"); time.sleep(.3); check("search", pa.evaluate("document.querySelectorAll('#hdTbl tbody tr').length") == 1)
    pa.fill("#hdQ", ""); time.sleep(.2)
    pa.click(f"#hdTbl tr:has-text('{FX['hd_get'][IDS['0003']]['no']}') button:has-text('View')"); time.sleep(.8); md = pa.inner_text(".modal"); pa.screenshot(path=f"{OUT}/a_view.png", full_page=True)
    check("view: details, internal note, vendor link button", "Lift" in md and "internal" in md and "Send WhatsApp link" in md)
    pa.click(".modal button:has-text('Send WhatsApp link')"); time.sleep(.5); check("WhatsApp message built", calls(pa, "hd_vendor_msg"))
    pa.evaluate("document.querySelectorAll('.modal').forEach(m=>m.remove())")
    pa.click(f"#hdTbl tr:has-text('{FX['hd_get'][IDS['0005']]['no']}') button:has-text('Assign')"); time.sleep(.8)
    pa.click(".modal button:has-text('Save') >> nth=0"); time.sleep(.3); check("assign without person: marked", pa.query_selector("#hdAs.inv") is not None)
    opts = pa.evaluate("[...document.querySelectorAll('#hdAs optgroup')].map(g=>g.label)"); check("assignee groups: staff, workers, vendors, committee", len(opts) >= 3, opts)
    pa.select_option("#hdAs", index=1); pa.select_option("#hdPr", "high"); pa.click(".modal button:has-text('Save') >> nth=0"); time.sleep(.8)
    c = calls(pa, "hd_assign"); check("assigned with priority", c and c[-1][1]["p"]["priority"] == "high" and c[-1][1]["p"]["assignee"]["kind"], c)
    pa.evaluate("document.querySelectorAll('.modal').forEach(m=>m.remove())")
    pa.click(f"#hdTbl tr:has-text('{FX['hd_get'][IDS['0002']]['no']}') button:has-text('Job card')"); time.sleep(1.2)
    pt = pa.inner_text("#prtOv"); check("job card print with complaint no. and signatures", "JOB CARD" in pt and FX['hd_get'][IDS['0002']]['no'] in pt and "Resident" in pt); pa.screenshot(path=f"{OUT}/a_job.png"); pa.evaluate("AppPrint.close()")
    # categories
    pa.evaluate("go('hdCats')"); time.sleep(1.2); t = pa.inner_text("main"); pa.screenshot(path=f"{OUT}/a_cats.png", full_page=True)
    check("categories: default person, SLA, safety marks", "Mahesh Parmar" in t and "🚨" in t and "8 · 48 · 72 · 168" in t)
    pa.click("main button:has-text('New category')"); time.sleep(.5); pa.click("#hcGo"); time.sleep(.5)
    check("new category: name marked from server", pa.query_selector("#hcN.inv") is not None)
    pa.evaluate("document.querySelectorAll('.modal').forEach(m=>m.remove())")
    # reports
    pa.evaluate("go('hdRep')"); time.sleep(1.5); t = pa.inner_text("main"); pa.screenshot(path=f"{OUT}/a_rep.png", full_page=True)
    check("reports: SLA %, average hours, rating, by category / block / person, age", all(w in t for w in ["Fixed in time", "Avg. hours", "By category", "By block", "By person", "Over 7 days"]))
    # settings
    pa.evaluate("go('hdSet')"); time.sleep(1.2); t = pa.inner_text("main"); pa.screenshot(path=f"{OUT}/a_set.png", full_page=True)
    check("settings: SLA defaults from decision, 4 levels, reopen days, defaulters off", pa.input_value("#hs_urgent") == "8" and pa.input_value("#hs_low") == "168" and pa.input_value("#hsL1") == "block_rep" and not pa.is_checked("#hsDef"))
    pa.fill("#hs_urgent", "0"); pa.click("#hsGo"); time.sleep(.5); check("settings validated (server)", pa.query_selector("#hs_urgent.inv") is not None)
    pa.evaluate("go('modules')"); time.sleep(1.2); check("Modules: Helpdesk switch", "Helpdesk" in pa.inner_text("main"))
    # vendor page
    pv = b.new_context(viewport={"width": 390, "height": 844}).new_page(); pv.on("pageerror", lambda e: errs.append(f"vendor:{e}"))
    pv.goto(f"http://localhost:{PORT}/sw.js"); pv.evaluate("localStorage.clear();localStorage.setItem('mock_who','none')")
    pv.add_init_script("let __M;Object.defineProperty(window,'MOCK',{configurable:true,get:()=>__M,set:(v)=>{__M=v;setTimeout(()=>0);(()=>{MOCK_SET(v)})()}});window.MOCK_SET=(M)=>{const MOCK=M;MOCK.rpcOverride.hd_vendor_get=()=>({ok:true,no:'SS/HD/2026-27/0003',cat:'Lift',sub:'Noise / jerks',place:'E block lift, floor 5',description:'Lift makes a loud grinding noise',status:'assigned',priority:'high',due_at:new Date().toISOString(),photos:1,vendor:'Shree Lifts',society:'Serenity Space'});window.__done=0;MOCK.rpcOverride.hd_vendor_sign=()=>({dir:'vendor-x/y'});MOCK.rpcOverride.hd_vendor_done=()=>{window.__done++;return {ok:true};};}")
    pv.goto(f"http://localhost:{PORT}/hdv.html?t={'a1' * 18}"); time.sleep(2); t = pv.inner_text("body"); pv.screenshot(path=f"{OUT}/v_page.png", full_page=True)
    check("vendor page: job without login", "grinding noise" in t and "Mark as done" in t)
    pv.click("#go"); time.sleep(.3); check("vendor must add photo and note", pv.inner_text("body").count("⚠") == 2)
    pv.set_input_files("#ph", files=[{"name": "a.jpg", "mimeType": "image/jpeg", "buffer": b"\xff\xd8\xff\xd9"}]); time.sleep(.3); pv.fill("#nt", "Rollers greased"); pv.click("#go"); time.sleep(1)
    check("vendor done → thank-you", "Thank you" in pv.inner_text("body") and pv.evaluate("window.__done") == 1)
    pb = b.new_context(viewport={"width": 390, "height": 844}).new_page(); pb.goto(f"http://localhost:{PORT}/hdv.html?t=bad"); time.sleep(1.5)
    check("bad vendor link: friendly message", "not valid" in pb.inner_text("body"))
    # phone + dark
    pm = page(b, "admin", (390, 844)); pm.goto(f"http://localhost:{PORT}/admin.html"); time.sleep(3); pm.evaluate("go('hdList')"); time.sleep(1.2)
    pm.screenshot(path=f"{OUT}/m_list.png", full_page=True); check("phone: list fits", pm.evaluate("document.documentElement.scrollWidth <= innerWidth + 2"))
    b.close()
finally:
    srv.terminate()
check("no page errors", not errs, errs[:5])
print(f"\n{sum(1 for _, x in R if x)}/{len(R)} passed")
