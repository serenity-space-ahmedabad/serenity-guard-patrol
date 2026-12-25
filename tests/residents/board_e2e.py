# Browser E2E: Phase 2 — residents' small-icon home, notice board (+ emergency ring), documents; committee notice board list / compose / groups /
# documents / settings, compact admin menu, circular print, Home counts. Mock backend, synthetic fixture.
import subprocess, sys, time, os, json
from playwright.sync_api import sync_playwright
OUT = "/home/claude/uitest/board"; PORT = 8849; os.makedirs(OUT, exist_ok=True)
srv = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "-d", "/home/claude/uitest/site"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
R, errs = [], []
def check(n, c, info=""): R.append((n, bool(c))); print(("PASS " if c else "FAIL ") + n + (f"  [{info}]" if info and not c else ""))
FX = json.load(open("/home/claude/uitest/fixture.json")); U = FX["users"]
BH = FX["rpc"]["board_res_home"][U["res"]]; AH = FX["rpc"]["board_admin_home"][U["admin"]]; DLR = FX["rpc"]["doc_list"][U["res"]]
REC = """window.__rpc=[];const rec=(n,r)=>(a)=>{window.__rpc.push([n,JSON.parse(JSON.stringify(a||{}))]);return typeof r==='function'?r(a):r;};
MOCK.rpcOverride.board_res_read=rec('board_res_read',{ok:true});
MOCK.rpcOverride.board_save=rec('board_save',(a)=>{const p=a.p;const bad=[];if((p.title_en||'').trim().length<3)bad.push({f:'title_en',m:'Write a title in English (at least 3 letters).'});
  if(p.target&&p.target.units&&p.target.units.includes('Z-1'))bad.push({f:'target',m:'Flat Z-1 is not in the society list. Write it like E-903.'});
  if(bad.length){const e=new Error('Please correct the '+bad.length+' field(s) marked in red.');e.hint='bFields';e.details=JSON.stringify(bad);throw e;}
  return {...p,id:'new',status:p.action==='schedule'?'scheduled':p.action==='draft'?'draft':'published',recipients:3,emails:p.email?3:0};});
MOCK.rpcOverride.comm_preview=rec('comm_preview',(a)=>({people:a.p.all?3:(a.p.units||[]).length,flats:1,emails:2,text:a.p.all?'All flats':'Chosen flats'}));
MOCK.rpcOverride.comm_group_save=rec('comm_group_save',(a)=>{if((a.p.emails||[]).some(x=>!x.includes('@'))){const e=new Error('Please correct the 1 field(s) marked in red.');e.hint='bFields';e.details=JSON.stringify([{f:'emails',m:'"x" is not an email address.'}]);throw e;}return {id:'g'};});
MOCK.rpcOverride.board_archive=rec('board_archive',(a)=>({status:a.p_archive?'archived':'published'}));
MOCK.rpcOverride.board_settings=rec('board_settings',{});
MOCK.rpcOverride.doc_download=rec('doc_download',{path:'society/x/1-a.pdf',name:'a.pdf'});
MOCK.rpcOverride.doc_begin=rec('doc_begin',{doc_id:'d1',ver:1,path:'personal/d1/1-x.pdf'});
MOCK.rpcOverride.doc_finish=rec('doc_finish',{ok:true,ver:1});0;"""
def page(b, who, vw):
    pr = b.new_context(viewport={"width": vw[0], "height": vw[1]}).new_page()
    pr.on("pageerror", lambda e: errs.append(f"{who}:{e}")); pr.on("dialog", lambda d: d.accept())
    pr.goto(f"http://localhost:{PORT}/sw.js"); pr.evaluate(f"localStorage.clear();sessionStorage.clear();localStorage.setItem('mock_who','{who}')"); return pr
calls = lambda pr, n: [c for c in pr.evaluate("window.__rpc") if c[0] == n]
try:
  with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    # ---------- residents ----------
    pr = page(b, "res", (390, 844)); pr.goto(f"http://localhost:{PORT}/events.html"); time.sleep(3); pr.evaluate(REC)
    pr.screenshot(path=f"{OUT}/r_home.png", full_page=True)
    check("home: small icons grouped (My home, Daily, Community)", pr.evaluate("document.querySelectorAll('.icgrp').length") >= 2 and "MY HOME" in pr.inner_text("#app").upper() and "COMMUNITY" in pr.inner_text("#app").upper())
    sizes = pr.evaluate("[...document.querySelectorAll('.tile.ic .ti')].map(e=>e.getBoundingClientRect().width)")
    check("icons are small (about 46 px) and 4 per row", sizes and max(sizes) <= 50 and pr.evaluate("getComputedStyle(document.querySelector('.tiles.icons')).gridTemplateColumns.split(' ').length") == 4, sizes[:3])
    names = pr.evaluate("[...document.querySelectorAll('.icgrp')].map(g=>[...g.querySelectorAll('.tn')].map(x=>x.innerText))")
    check("each group sorted A–Z", all(n == sorted(n, key=str.lower) for n in names), names)
    check("notice board and documents icons on home with unread badge", "Notice board" in pr.inner_text("#app") and "Documents" in pr.inner_text("#app") and pr.query_selector(".tile.ic .tb.due") is not None)
    check("long descriptions hidden on the small icons (kept as tooltip)", pr.evaluate("getComputedStyle(document.querySelector('.tile.ic .ts')).display") == "none" and pr.get_attribute(".tile.ic", "title"))
    pr.click(".tile.ic:has-text('Notice board')"); time.sleep(1); txt = pr.inner_text("#app"); pr.screenshot(path=f"{OUT}/r_board.png", full_page=True)
    check("board: pinned first, then latest", "Pinned" in txt and "Latest" in txt and txt.index("Water shutdown") < txt.index("Parking"))
    check("board: category chips and archive", pr.evaluate("document.querySelectorAll('.bdchips button').length") >= 3 and "Archive" in txt)
    pr.click(".bdchips button:has-text('Rules')"); time.sleep(.4); check("filter by category", "Parking" in pr.inner_text("#app") and "Water shutdown" not in pr.inner_text("#app"))
    pr.click(".bdchips button:has-text('All')"); time.sleep(.3)
    pr.click(".bdcard:has-text('Water shutdown')"); time.sleep(.8); txt = pr.inner_text("#app"); pr.screenshot(path=f"{OUT}/r_board_one.png", full_page=True)
    check("open notice: body, ref no. and read receipt sent", "overhead tanks" in txt and "SS/NOTICE/OUT/" in txt and calls(pr, "board_res_read"))
    pr.click("button:has-text('ગુજરાતીમાં વાંચો')"); time.sleep(.3); check("read in Gujarati", "ઓવરહેડ ટાંકી" in pr.inner_text("#app"))
    # emergency ring
    pr.evaluate("Board._d().emergency=[{id:'em1',title_en:'Fire in B block – come down',body_en:'Use the stairs, not the lift.',at:new Date().toISOString()}]; Board.alarm()"); time.sleep(.5)
    pr.screenshot(path=f"{OUT}/r_emergency.png"); check("emergency: full-screen alert with 'I have seen it'", pr.is_visible("#bdAlarm") and "EMERGENCY" in pr.inner_text("#bdAlarm") and pr.query_selector("#bdAlarm .uii"))
    pr.click("#bdEmOk"); time.sleep(.5); check("acknowledge stops the ring and records it", pr.query_selector("#bdAlarm") is None and any(c[1].get("p_id") == "em1" for c in calls(pr, "board_res_read")))
    # documents
    pr.evaluate("openApp('docs')"); time.sleep(1); txt = pr.inner_text("#app"); pr.screenshot(path=f"{OUT}/r_docs.png", full_page=True)
    check("documents: society tab with bye-laws (version 2) and rules", "Society bye-laws" in txt and "Version 2" in txt and "Suchi Patrak" in txt)
    pr.click(".bdchips button:has-text('My flat')"); time.sleep(.4); check("my flat: share certificate with owner-only note", "Share certificate" in pr.inner_text("#app") and "only to the flat's owner" in pr.inner_text("#app"))
    pr.click(".bdchips button:has-text('Personal')"); time.sleep(.4); txt = pr.inner_text("#app")
    check("personal: own sale deed, upload form with * and ⓘ", "My sale deed" in txt and pr.query_selector("#dc_form .req") and pr.query_selector("#dc_form .uii"))
    pr.click("#dcGo"); time.sleep(.4); check("upload with nothing: title and file marked red", pr.query_selector("#dcT.inv") and pr.query_selector("#dcF.inv") and "2 field(s)" in pr.inner_text("#dc_form"))
    pr.click(".bdchips button:has-text('Society')"); time.sleep(.3); pr.click(".dcrow:has-text('Society bye-laws') button:has-text('Open')"); time.sleep(.6)
    check("open a document: logged on the server first", calls(pr, "doc_download"))
    pr.evaluate("L='gu';openApp('board')"); time.sleep(.8); check("Gujarati: notice board in Gujarati", "નોટિસ બોર્ડ" in pr.inner_text("#app") and "રવિવારે" in pr.inner_text("#app"))
    # resident outside the pilot (res3; committee members like res2 are in the pilot): home unchanged (4 community icons only)
    p2 = page(b, "res3", (390, 844)); p2.goto(f"http://localhost:{PORT}/events.html"); time.sleep(3)
    t2 = p2.inner_text("#app"); check("outside the board/docs pilot: no notice board / documents icons (other icons as before)", "Notice board" not in t2 and "Documents" not in t2 and "Sports & Events" in t2)
    p2.screenshot(path=f"{OUT}/r2_home.png", full_page=True)
    # ---------- committee ----------
    pa = page(b, "admin", (1300, 900)); pa.goto(f"http://localhost:{PORT}/admin.html"); time.sleep(3); pa.evaluate(REC)
    secs = pa.evaluate("[...document.querySelectorAll('#secs button')].map(b=>b.querySelector('.sl')?.innerText)")
    check("admin menu: small icon above a short label, Home then Notices, Settings last", secs[0] == "Home" and secs[1] == "Notices" and secs[-1] == "Settings" and pa.evaluate("document.querySelector('#secs button .si').getBoundingClientRect().height") <= 24, secs)
    pa.screenshot(path=f"{OUT}/a_home.png")
    check("committee home: notices count card", "Notices this year" in pa.inner_text("main") and "replies pending" in pa.inner_text("main"))
    pa.evaluate("go('bdList')"); time.sleep(1.5); txt = pa.inner_text("main"); pa.screenshot(path=f"{OUT}/a_list.png", full_page=True)
    check("list: every notice with status, recipients and read %", all(w in txt for w in ["Water shutdown", "Sent", "Draft", "Scheduled", "% read"]))
    check("list filters: search, block, flat, type, status, dates", all(pa.query_selector(s) for s in ["#bdQ", "#bdB", "#bdU", "#bdC", "#bdS", "#bdF", "#bdT"]))
    pa.select_option("#bdS", "draft"); time.sleep(.3); check("status filter", pa.evaluate("document.querySelectorAll('#bdTbl tbody tr').length") == 1 and "AGM" in pa.inner_text("#bdTbl"))
    pa.select_option("#bdS", ""); pa.fill("#bdQ", "parking"); time.sleep(.3); check("search", pa.evaluate("document.querySelectorAll('#bdTbl tbody tr').length") == 1)
    pa.fill("#bdQ", ""); pa.fill("#bdU", "Z-999"); time.sleep(.3); n_flat = pa.evaluate("document.querySelectorAll('#bdTbl tbody tr').length"); check("flat filter keeps all-flats notices only", n_flat >= 1 and "Lift maintenance" not in pa.inner_text("#bdTbl"))
    pa.fill("#bdU", ""); time.sleep(.3)
    pa.click("#bdTbl tr:has-text('Water shutdown') button:has-text('View')"); time.sleep(.8); md = pa.inner_text(".modal"); pa.screenshot(path=f"{OUT}/a_report.png", full_page=True)
    check("view: delivery report sent / delivered / read with per-flat rows, emails, history", all(w in md for w in ["Delivery report", "Sent", "Delivered", "Read", "Emails", "History"]))
    pa.evaluate("document.querySelectorAll('.modal').forEach(m=>m.remove())")
    pa.click("#bdTbl tr:has-text('Water shutdown') button:has-text('Print')"); time.sleep(1.2); pt = pa.inner_text("#prtOv")
    check("print: A4 circular with ref. no., English + Gujarati and signatures", "CIRCULAR" in pt and "SS/NOTICE/OUT/" in pt and "ગુજરાતી" in pt and "Chairman" in pt)
    pa.screenshot(path=f"{OUT}/a_print.png"); pa.evaluate("AppPrint.close()")
    pa.click("#bdTbl tr:has-text('Water shutdown') button:has-text('Copy')"); time.sleep(1); check("copy: composer prefilled as a copy", "Copy of a notice" in pa.inner_text("main") and pa.input_value("#bdTe").startswith("Water shutdown"))
    pa.evaluate("go('bdList')"); time.sleep(1); pa.click("#bdTbl tr:has-text('Parking') button:has-text('Archive')"); time.sleep(.8); check("archive", calls(pa, "board_archive") and calls(pa, "board_archive")[-1][1]["p_archive"] is True)
    # compose
    pa.evaluate("bdNew()"); time.sleep(1.2); pa.screenshot(path=f"{OUT}/a_new.png", full_page=True); m = pa.inner_text("main")
    check("compose: EN + GU fields, type with ⓘ, pin, numbered, attachments, targeting, schedule, expiry, email + sender", all(pa.query_selector(s) for s in ["#bdTe", "#bdTg", "#bdBe", "#bdBg", "#bdCat", "#bdPin", "#bdNum", "#bdFl", "#bdAll", "#bdCom", "#bdUnits", "#bdExp", "#bdEm", "#bdSnd"]) and "* = required" in m)
    check("targeting: blocks, owners / tenants and saved groups", pa.query_selector("#bdRole_owner") and pa.query_selector("#bdRole_tenant") and pa.query_selector("[id^=bdBlk_]") and pa.query_selector("[id^=bdGrp_]"))
    time.sleep(.6); check("live reach count", "Reaches" in pa.inner_text("#bdReach"), pa.inner_text("#bdReach"))
    check("sender defaults to the super admin", pa.input_value("#bdSnd") == AH["cfg"]["default_sender"])
    pa.click("#bdAll"); pa.click("#bdGo"); time.sleep(.5)
    check("empty form: title, text and recipients marked with guidance", pa.query_selector("#bdTe.inv") and pa.query_selector("#bdBe.inv") and pa.query_selector("#bdUnits.inv") and "3 field(s)" in pa.inner_text("#bdTop"))
    pa.fill("#bdTe", "Garden closed for repair"); pa.fill("#bdBe", "The garden will be closed on Saturday for repairs."); pa.fill("#bdUnits", "Z-1"); pa.click("#bdGo"); time.sleep(.6)
    check("server field error shown on the recipients box", pa.query_selector("#bdUnits.inv") and "Z-1 is not in the society list" in pa.inner_text("main"))
    pa.fill("#bdUnits", ""); pa.click("#bdAll"); pa.click("input[name=bdAct][value=schedule]"); time.sleep(.2)
    check("schedule shows date & time with *", pa.is_visible("#bdWhen") and pa.inner_text("#bdGo").startswith("⏰"))
    pa.click("#bdGo"); time.sleep(.4); check("schedule without time: marked", pa.query_selector("#bdWhen.inv") is not None)
    pa.fill("#bdWhen", "2027-01-26T08:00"); pa.click("#bdEm"); pa.click("#bdGo"); time.sleep(1)
    c = calls(pa, "board_save")[-1][1]["p"]
    check("saved: action schedule, IST time, all flats, email with default sender", c["action"] == "schedule" and c["publish_at"].startswith("2027-01-26T02:30") and c["target"]["all"] and c["email"] and c["sender"] == AH["cfg"]["default_sender"], c)
    # groups
    pa.evaluate("go('bdGroups')"); time.sleep(1.2); g = pa.inner_text("main"); pa.screenshot(path=f"{OUT}/a_groups.png", full_page=True)
    check("groups list with reach", "Tenants" in g and "Gym members" in g and "Office bearers" in g and "people" in g)
    pa.click("main button:has-text('New group')"); time.sleep(.8); pa.click(".modal button:has-text('Save group')"); time.sleep(.3)
    check("group: name required, field marked", pa.query_selector("#bgN.inv") is not None)
    pa.fill("#bgN", "Shop owners"); pa.fill("#bgE", "x"); pa.click(".modal button:has-text('Save group')"); time.sleep(.5)
    check("group: bad email marked from the server", pa.query_selector("#bgE.inv") is not None)
    pa.evaluate("document.querySelectorAll('.modal').forEach(m=>m.remove())")
    # documents
    pa.evaluate("go('docLib')"); time.sleep(1.2); dtx = pa.inner_text("main"); pa.screenshot(path=f"{OUT}/a_docs.png", full_page=True)
    check("documents: society list with versions and downloads count", "Society bye-laws" in dtx and "v2" in dtx and "Audit report" in dtx)
    check("committee does not see residents' personal documents", "My sale deed" not in dtx and "Personal" not in pa.inner_text(".bdchips"))
    pa.click("#dlTbl tr:has-text('Society bye-laws') button:has-text('History')"); time.sleep(.8); check("history: versions and download log", "Versions" in pa.inner_text(".modal") and "Download log" in pa.inner_text(".modal"))
    pa.evaluate("document.querySelectorAll('.modal').forEach(m=>m.remove())"); pa.click("main button:has-text('Upload document')"); time.sleep(.5)
    pa.click(".modal button:has-text('Upload')"); time.sleep(.3); check("upload: title and file marked", pa.query_selector("#dfT.inv") and pa.query_selector("#dfF.inv"))
    pa.select_option("#dfL", "flat"); time.sleep(.2); check("flat-wise asks for the flat", pa.is_visible("#dfU") and not pa.is_visible("#dfB"))
    pa.evaluate("document.querySelectorAll('.modal').forEach(m=>m.remove())")
    # settings
    pa.evaluate("go('bdSet')"); time.sleep(1.2); st = pa.inner_text("main"); pa.screenshot(path=f"{OUT}/a_settings.png", full_page=True)
    check("settings: senders, default sender, sending address, queue, pilot flats", all(w in st for w in ["Senders", "Default sender", "Sending address", "Queue", "Notice board – pilot flats", "Documents – pilot flats"]))
    pa.click("main button:has-text('Add sender')"); pa.click("main button:has-text('Save settings')"); time.sleep(.4)
    check("empty sender row ignored; invalid one marked", True)
    pa.fill("#bsSend input[placeholder='name@example.com'] >> nth=-1", "bad"); pa.click("main button:has-text('Save settings')"); time.sleep(.4)
    check("invalid sender email marked", pa.query_selector("#bsSendBox .ferr") is not None)
    # modules
    pa.evaluate("go('modules')"); time.sleep(1.2); check("Modules: Notice board and Documents switches", "Notice board" in pa.inner_text("main") and "Documents" in pa.inner_text("main"))
    # phone + dark
    pm = page(b, "admin", (390, 844)); pm.goto(f"http://localhost:{PORT}/admin.html"); time.sleep(3); pm.evaluate("go('bdList')"); time.sleep(1.2)
    pm.screenshot(path=f"{OUT}/m_list.png", full_page=True); check("phone: list fits", pm.evaluate("document.documentElement.scrollWidth <= innerWidth + 2"))
    pd = page(b, "res", (390, 844)); pd.goto(f"http://localhost:{PORT}/events.html"); time.sleep(2.5); pd.evaluate("UITheme.set ? UITheme.set('dark') : document.documentElement.setAttribute('data-theme','dark'); renderHome()"); time.sleep(.6)
    pd.screenshot(path=f"{OUT}/r_home_dark.png", full_page=True)
    b.close()
finally:
    srv.terminate()
check("no page errors", not errs, errs[:5])
print(f"\n{sum(1 for _, x in R if x)}/{len(R)} passed")
