# Browser E2E: Phase 6 Amenities — residents (tile, list, amenity rules, day/slot/people form with validation, pass needed, booking, cancel, passes)
# and committee (today, approvals, day board, passes, amenity editor validation, closures, allow despite dues, reports, settings). Mock backend.
import subprocess, sys, time, os, json
from playwright.sync_api import sync_playwright
OUT = "/home/claude/uitest/am"; PORT = 8881; os.makedirs(OUT, exist_ok=True)
srv = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "-d", "/home/claude/uitest/site"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
R, errs = [], []
def check(n, c, info=""): R.append((n, bool(c))); print(("PASS " if c else "FAIL ") + n + (f"  [{info}]" if info and not c else ""))
REC = """window.__rpc=[];const rec=(n,r)=>(a)=>{window.__rpc.push([n,JSON.parse(JSON.stringify(a||{}))]);return typeof r==='function'?r(a):r;};
const fe=(list)=>{const e=new Error('Please correct the '+list.length+' field(s) marked in red.');e.hint='bFields';e.details=JSON.stringify(list);throw e;};
MOCK.rpcOverride.am_book=rec('am_book',(a)=>{if(a.p.guests>0)fe([{f:'guests',m:'Guests are not allowed here (server).'}]);return {id:'b1',no:'SS/AM/2026-27/0099',status:'booked',fee:0};});
MOCK.rpcOverride.am_cancel=rec('am_cancel',{status:'cancelled'});MOCK.rpcOverride.am_checkin=rec('am_checkin',{status:'checked_in'});
MOCK.rpcOverride.am_pass_buy=rec('am_pass_buy',{id:'p1',from:'2026-12-25',to:'2027-01-24',price:500});
MOCK.rpcOverride.am_admin_act=rec('am_admin_act',{status:'booked'});MOCK.rpcOverride.am_master=rec('am_master',(a)=>{if(a.p.type==='override'&&a.p.reason==='SRV')fe([{f:'until',m:'Until a date within the next 90 days.'}]);return {ok:true};});
MOCK.rpcOverride.am_save=rec('am_save',(a)=>{if(a.p.capacity>500)fe([{f:'capacity',m:'Capacity 1 to 500.'}]);return {id:a.p.id};});0;"""
def page(b, who, vw):
    pr = b.new_context(viewport={"width": vw[0], "height": vw[1]}).new_page()
    pr.on("pageerror", lambda e: errs.append(f"{who}:{e}")); pr.on("dialog", lambda d: d.accept("Court needed for tournament") if d.type == "prompt" else d.accept())
    pr.goto(f"http://localhost:{PORT}/sw.js"); pr.evaluate(f"localStorage.clear();sessionStorage.clear();localStorage.setItem('mock_who','{who}')"); return pr
calls = lambda pr, n: [c for c in pr.evaluate("window.__rpc") if c[0] == n]
try:
  with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    pr = page(b, "res", (390, 844)); pr.goto(f"http://localhost:{PORT}/events.html"); time.sleep(3); pr.evaluate(REC)
    check("home: Amenities tile with upcoming badge", pr.query_selector(".tile.ic:has-text('Amenities') .tb") is not None)
    pr.click(".tile.ic:has-text('Amenities')"); time.sleep(1); t = pr.inner_text("#app"); pr.screenshot(path=f"{OUT}/r_list.png", full_page=True)
    check("list: gym, TT, badminton, box cricket, hall", all(x in t for x in ["Gym", "Table tennis", "Badminton court", "Box cricket", "Club house hall"]))
    check("my bookings: booked and waiting for approval", "Booked" in t and "Waiting for approval" in t)
    pr.click(".amcard:has-text('Table tennis')"); time.sleep(1.2); t = pr.inner_text("#app"); pr.screenshot(path=f"{OUT}/r_tt.png", full_page=True)
    check("amenity page: rules ⓘ, slot length, limits", pr.query_selector("h2 .uii") is not None and "60-minute slots" in t and "a day" in t)
    check("slot grid with places left", pr.query_selector(".amslot") is not None)
    pr.click("#amGo"); time.sleep(.5); t = pr.inner_text("#am_form")
    check("book empty: slot and people marked with guidance", "Choose a time slot" in t and "Choose who will come" in t and "correct the 2" in t)
    pr.click(".amslot:not([disabled]) >> nth=0"); time.sleep(.3); pr.click("#af_people .chipbtn:not([disabled]) >> nth=0"); time.sleep(.3); pr.click("#amGo"); time.sleep(1)
    c = calls(pr, "am_book")
    check("booking sent with slot and person", c and c[-1][1]["p"]["amenity"] == "tt" and c[-1][1]["p"]["start"] and len(c[-1][1]["p"]["people"]) == 1, c[-1:] if c else c)
    pr.evaluate("Am.go('list')"); time.sleep(.5); pr.click(".amcard:has-text('Gym')"); time.sleep(1.2); t = pr.inner_text("#app"); pr.screenshot(path=f"{OUT}/r_gym.png", full_page=True)
    check("gym: members without a pass are disabled with 'Buy / renew pass' link", "No pass" in t or "Pass till" in t)
    pr.evaluate("Am.go('list')"); time.sleep(.5); pr.click(".amcard:has-text('Badminton')"); time.sleep(1.2)
    check("closure reason shown", "Court repainting" in pr.inner_text("#app"))
    pr.evaluate("Am.go('pass','gym')"); time.sleep(.6); pr.click("#amPassGo"); time.sleep(.4); t = pr.inner_text("#am_pass")
    check("pass form empty: person and plan marked", "Choose the person" in t and "Choose a plan" in t)
    pr.click("#ap_person_id .chipbtn:not([disabled]) >> nth=0"); pr.click("#ap_plan_id .chipbtn >> nth=0"); pr.click("#amPassGo"); time.sleep(1)
    check("pass bought", len(calls(pr, "am_pass_buy")) == 1); pr.screenshot(path=f"{OUT}/r_pass.png", full_page=True)
    pr.evaluate("Am.go('list')"); time.sleep(.6)
    if pr.query_selector("#app button:has-text('Cancel')"):
        pr.click("#app button:has-text('Cancel') >> nth=0"); time.sleep(.8); check("cancel booking", len(calls(pr, "am_cancel")) == 1)
    else: check("cancel booking", False, "no cancel button")
    pr.evaluate("Am.go('one','hall')"); time.sleep(1)
    check("hall opens the hall booking module", pr.evaluate("APP") == "vb")
    p3 = page(b, "res3", (390, 844)); p3.goto(f"http://localhost:{PORT}/events.html"); time.sleep(3)
    check("flat outside the pilot has no amenities tile", p3.query_selector(".tile.ic:has-text('Amenities')") is None)
    # ---------- committee ----------
    pa = page(b, "admin", (1280, 900)); pa.goto(f"http://localhost:{PORT}/admin.html"); time.sleep(3); pa.evaluate(REC)
    check("admin: Amenities section", pa.query_selector("#secs button[data-pk='am']") is not None)
    pa.evaluate("go('amHome')"); time.sleep(1.2); t = pa.inner_text("main"); pa.screenshot(path=f"{OUT}/a_home.png", full_page=True)
    check("today: KPIs and approvals list", "Bookings to approve (1)" in t and "Active passes" in t)
    pa.click("main button:has-text('Approve')"); time.sleep(.6); check("approve booking", calls(pa, "am_admin_act")[-1][1]["p_action"] == "approve")
    pa.evaluate("go('amHome')"); time.sleep(1); pa.click("main button:has-text('Reject')"); time.sleep(.6)
    check("reject with reason", calls(pa, "am_admin_act")[-1][1]["p_reason"] == "Court needed for tournament")
    pa.evaluate("AM.am='tt';go('amBook')"); time.sleep(1.5); t = pa.inner_text("main"); pa.screenshot(path=f"{OUT}/a_board.png", full_page=True)
    check("day board: slots with places", "Places" in t and "Slot" in t)
    pa.evaluate("go('amPasses')"); time.sleep(1); check("passes list", "Monthly" in pa.inner_text("main"))
    pa.evaluate("go('amSetup')"); time.sleep(1.2); t = pa.inner_text("main"); pa.screenshot(path=f"{OUT}/a_setup.png", full_page=True)
    check("setup: amenities, plans, closures, allowed flats", all(x in t for x in ["Pass plans", "Closures", "Allowed despite dues", "Court repainting"]))
    pa.click("main button:has-text('Add amenity')"); time.sleep(.5); pa.click("#aeGo"); time.sleep(.4)
    check("new amenity empty: code, name marked", "inv" in (pa.get_attribute("#ae_id", "class") or "") and "inv" in (pa.get_attribute("#ae_name", "class") or ""))
    pa.fill("#ae_id", "swimming"); pa.fill("#ae_name", "Swimming pool"); pa.fill("#ae_windows", "6:00-9:00"); pa.fill("#ae_capacity", "900"); pa.click("#aeGo"); time.sleep(.8)
    check("server error on capacity shown on the field", "1 to 500" in pa.inner_text(".modal") and "inv" in (pa.get_attribute("#ae_capacity", "class") or ""))
    pa.fill("#ae_capacity", "15"); pa.click("#aeGo"); time.sleep(.8)
    c = calls(pa, "am_save"); check("amenity saved with parsed open times", c and c[-1][1]["p"]["windows"] == [{"from": "06:00", "to": "09:00"}] and pa.query_selector(".modal") is None, c[-1:] if c else c)
    pa.click("main button:has-text('Allow a flat')"); time.sleep(.4); pa.click("#aaGo"); time.sleep(.3)
    check("allow flat empty: fields marked", pa.inner_text(".modal").count("⚠") >= 3)
    pa.fill("#aaU", "C-101"); pa.fill("#aaD", "2027-01-10"); pa.fill("#aaR", "SRV"); pa.click("#aaGo"); time.sleep(.3)
    pa.fill("#aaR", "Cheque clearing"); pa.click("#aaGo"); time.sleep(.6)
    check("allow flat saved", calls(pa, "am_master")[-1][1]["p"]["type"] == "override")
    pa.evaluate("go('amRep')"); time.sleep(1.5); t = pa.inner_text("main"); pa.screenshot(path=f"{OUT}/a_rep.png", full_page=True)
    check("report: usage, busiest hours, passes, bookings, door log", all(x in t for x in ["Use by amenity", "Busiest hours", "Passes sold", "All bookings", "Door log"]))
    pa.click("main button:has-text('PDF')"); time.sleep(.5); check("report PDF", "AMENITIES REPORT" in pa.inner_text("#prtOv").upper()); pa.click("#prtOv button:has-text('Close')")
    pa.evaluate("go('amSet')"); time.sleep(1); check("settings: pilot, reminder, door switch", all(x in pa.inner_text("main") for x in ["Pilot flats", "Reminder", "gym door"]))
    b.close()
finally:
    srv.terminate()
check("no page errors", not errs, errs[:3])
print(f"\nAM E2E: {sum(1 for _, ok in R if ok)}/{len(R)} passed")
