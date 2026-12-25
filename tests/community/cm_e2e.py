# Browser E2E: Phase 9 — residents (Parking, Groups, Buy & sell, Pets, Local services), guard phone (vehicle lookup, vehicle round),
# committee (Parking overview / slots / flats / requests / rounds, Community moderation, groups, posts, pets, services, settings, MIS report + print). Mock backend.
import subprocess, sys, time, os, json
from playwright.sync_api import sync_playwright
OUT = "/home/claude/uitest/cm"; PORT = 8894; os.makedirs(OUT, exist_ok=True)
srv = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "-d", "/home/claude/uitest/site"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
FX = json.load(open("/home/claude/uitest/fixture.json"))
R, errs = [], []
def check(n, c, info=""): R.append((n, bool(c))); print(("PASS " if c else "FAIL ") + n + (f"  [{info}]" if info and not c else ""))
REC = """window.__rpc=[];const rec=(n,r)=>(a)=>{window.__rpc.push([n,JSON.parse(JSON.stringify(a||{}))]);return typeof r==='function'?r(a):r;};
const fe=(list)=>{const e=new Error(list[0].m);e.hint='bFields';e.details=JSON.stringify(list);throw e;};
MOCK.rpcOverride.pk_vehicle_save=rec('pk_vehicle_save',(a)=>{if(a.p.number&&a.p.number.replace(/\\W/g,'').toUpperCase()==='GJ01KP4321')fe([{f:'number',m:'This number is already registered. Ask the committee if it is yours.'}]);return {ok:true,id:'v9'};});
MOCK.rpcOverride.pk_request=rec('pk_request',{ok:true});MOCK.rpcOverride.cm_group_act=rec('cm_group_act',{ok:true});
MOCK.rpcOverride.cm_ad_save=rec('cm_ad_save',(a)=>{if(a.p.kind==='sell'&&(a.p.price===null||a.p.price===''))fe([{f:'price',m:'Enter the price (0 if you will discuss).'}]);return {ok:true,id:'a9'};});
MOCK.rpcOverride.cm_ad_act=rec('cm_ad_act',{ok:true});MOCK.rpcOverride.cm_pet_save=rec('cm_pet_save',(a)=>{if(a.p.vax&&a.p.vax.next_due&&a.p.vax.next_due<=a.p.vax.given_on)fe([{f:'next_due',m:'Next due must be after the date given.'}]);return {ok:true,id:'p9'};});
MOCK.rpcOverride.cm_svc_rate=rec('cm_svc_rate',{ok:true});
MOCK.rpcOverride.pk_round_act=rec('pk_round_act',(a)=>a.p.action==='seen'?{ok:true,result:a.p.number.toUpperCase().startsWith('GJ18')?'unknown':'ok',number:a.p.number.toUpperCase(),unit:'E-903',times_unknown:2}:{ok:true,round:{id:'r9'}});
MOCK.rpcOverride.pk_admin_act=rec('pk_admin_act',(a)=>{if(a.p.action==='allot'&&!/^[A-I]-\\d+$/.test(a.p.unit||''))fe([{f:'unit',m:'Write the flat as E-903.'}]);if(a.p.action==='slot'&&a.p.kind==='tw'&&!(+a.p.capacity>0))fe([{f:'capacity',m:'How many two-wheelers fit here?'}]);return {ok:true,n:5};});
MOCK.rpcOverride.cm_admin_act=rec('cm_admin_act',{ok:true});MOCK.rpcOverride.cm_settings=rec('cm_settings',(a)=>{if(a.p.round_times.some(t=>!/^\\d\\d:\\d\\d$/.test(t)))fe([{f:'round_times',m:'Times as HH:MM, e.g. 19:50, 07:50.'}]);return {ok:true};});
MOCK.rpcOverride.mis_make=rec('mis_make',{ok:true,sent_to:4});0;"""
def page(b, who, vw):
    pr = b.new_context(viewport={"width": vw[0], "height": vw[1]}).new_page(); pr.on("pageerror", lambda e: errs.append(f"{who}:{e}"))
    pr.on("dialog", lambda d: d.accept("Guest of E-501, told to park outside") if d.type == "prompt" else d.accept())
    pr.goto(f"http://localhost:{PORT}/sw.js"); pr.evaluate(f"localStorage.clear();sessionStorage.clear();localStorage.setItem('mock_who','{who}')"); return pr
calls = lambda pr, n: [c for c in pr.evaluate("window.__rpc") if c[0] == n]
try:
  with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    # ---------- residents ----------
    pr = page(b, "res", (390, 844)); pr.goto(f"http://localhost:{PORT}/events.html"); time.sleep(3); pr.evaluate(REC)
    tiles = pr.evaluate("[...document.querySelectorAll('.tile.ic')].map(x=>x.innerText)")
    check("home: Parking, Groups, Buy & sell, Pets, Local services tiles", all(any(n in x for x in tiles) for n in ["Parking", "Groups", "Buy & sell", "Pets", "Local services"]), tiles)
    pr.click(".tile.ic:has-text('Parking')"); time.sleep(1); t = pr.inner_text("#app"); pr.screenshot(path=f"{OUT}/r_park.png", full_page=True)
    check("parking: slot, vehicles with sticker / zone, rules, request", "B1-014" in t and "GJ01KP4321" in t and "SS-C-0903" in t and "TW-1" in t and "visitors park outside" in t and "Second car" in t, t[:500])
    pr.click("button:has-text('Add a vehicle')"); time.sleep(.4); pr.click("#cmGo"); time.sleep(.3)
    check("add vehicle empty: type and number errors", pr.inner_text("#app").count("⚠") == 2)
    pr.select_option("#cf_type", "car"); pr.fill("#cf_number", "gj01kp4321"); pr.click("#cmGo"); time.sleep(.6)
    check("duplicate number: server error on the field", "already registered" in pr.inner_text("#app") and "inv" in (pr.get_attribute("#cf_number", "class") or ""))
    pr.fill("#cf_number", "GJ01ZZ5555"); pr.click("#cmGo"); time.sleep(.6); c = calls(pr, "pk_vehicle_save"); check("vehicle saved", c[-1][1]["p"]["number"] == "GJ01ZZ5555" and c[-1][1]["p"]["type"] == "car")
    pr.evaluate("Cm.go('park','req')"); time.sleep(.4); pr.select_option("#cf_kind", "sticker"); pr.fill("#cf_note", "For my new scooter"); pr.click("#cmGo"); time.sleep(.6)
    check("request sent", calls(pr, "pk_request")[-1][1]["p"]["kind"] == "sticker")
    pr.evaluate("Cm.go('groups')"); time.sleep(.6); t = pr.inner_text("#app"); check("groups: member group listed and others", "Morning yoga" in t and "Sunday cricket" in t and "Member" in t)
    pr.click(".bdcard:has-text('Morning yoga')"); time.sleep(.5); t = pr.inner_text("#app"); pr.screenshot(path=f"{OUT}/r_group.png", full_page=True)
    check("group page: posts visible to members", "6:15" in t)
    pr.click("#cmGo"); time.sleep(.3); check("empty post: error", "⚠" in pr.inner_text("#gr_post"))
    pr.fill("#cf_body", "See you all tomorrow"); pr.click("#cmGo"); time.sleep(.6); check("post sent", calls(pr, "cm_group_act")[-1][1]["p"]["action"] == "post")
    pr.evaluate("Cm.go('groups')"); time.sleep(.4); pr.click(".bdcard:has-text('Sunday cricket')"); time.sleep(.4); pr.click("#app button:has-text('Join')"); time.sleep(.6)
    check("join a group", calls(pr, "cm_group_act")[-1][1]["p"]["action"] == "join")
    pr.evaluate("Cm.go('ads')"); time.sleep(.6); t = pr.inner_text("#app"); pr.screenshot(path=f"{OUT}/r_ads.png", full_page=True)
    check("buy & sell: posts with price and free", "study table" in t and "₹3,500" in t and "Free" in t and "Only residents" in t)
    pr.click("#app button:has-text('New post')"); time.sleep(.4); pr.click("#cmGo"); time.sleep(.3); check("new post empty: type, category, title errors", pr.inner_text("#app").count("⚠") >= 3)
    pr.click(".chipbtn:has-text('For sale')"); time.sleep(.3); pr.select_option("#cf_category", "electronics"); pr.fill("#cf_title", "Mixer grinder 750 W"); pr.click("#cmGo"); time.sleep(.6)
    check("sell without price: server error on the price", "inv" in (pr.get_attribute("#cf_price", "class") or ""))
    pr.fill("#cf_price", "1200"); pr.click("#cmGo"); time.sleep(.6); check("post saved", calls(pr, "cm_ad_save")[-1][1]["p"]["price"] == "1200")
    pr.evaluate("Cm.go('pets')"); time.sleep(.6); t = pr.inner_text("#app"); pr.screenshot(path=f"{OUT}/r_pets.png", full_page=True)
    check("pets: Bruno with next vaccination due", "Bruno" in t and "Anti-rabies" in t)
    pr.click("#app button:has-text('Add vaccination')"); time.sleep(.4); pr.fill("#cf_vaccine", "Deworming"); pr.fill("#cf_given_on", "2026-12-20"); pr.fill("#cf_next_due", "2026-12-01"); pr.click("#cmGo"); time.sleep(.6)
    check("vaccination: next-due error on the field", "inv" in (pr.get_attribute("#cf_next_due", "class") or ""))
    pr.evaluate("Cm.go('pets','add')"); time.sleep(.4); pr.click("#cmGo"); time.sleep(.3); check("add pet empty: name and animal errors", pr.inner_text("#app").count("⚠") == 2)
    pr.evaluate("Cm.go('svc')"); time.sleep(.6); t = pr.inner_text("#app"); pr.screenshot(path=f"{OUT}/r_svc.png", full_page=True)
    check("local services by trade with call and rate", "Raju Prajapati" in t and "Imran Shaikh" in t and "Call" in t and "Rate" in t)
    pr.click("#app .bdcard:has-text('Imran') button:has-text('Rate')"); time.sleep(.4); pr.click("#cmGo"); time.sleep(.3); check("rate without stars: error", "⚠" in pr.inner_text("#app"))
    pr.click(".chipbtn >> nth=3"); pr.click("#cmGo"); time.sleep(.6); check("rating sent (4 stars)", calls(pr, "cm_svc_rate")[-1][1]["p_stars"] == 4)
    pr.evaluate("L='gu';Cm.go('park')"); time.sleep(.5); check("Gujarati", "પાર્કિંગ" in pr.inner_text("#app"))
    p3 = page(b, "res3", (390, 844)); p3.goto(f"http://localhost:{PORT}/events.html"); time.sleep(3)
    check("other flats: no Phase 9 tiles (pilot E-903 only)", p3.query_selector(".tile.ic:has-text('Parking')") is None and p3.query_selector(".tile.ic:has-text('Pets')") is None)
    # ---------- guard ----------
    pg = page(b, "guard", (390, 844)); pg.goto(f"http://localhost:{PORT}/index.html"); time.sleep(3); pg.evaluate(REC)
    pg.evaluate("(typeof GB2!=='undefined'&&GB2&&(GB2.sos||[]).forEach(s=>g2SosSeen.add(s.id)));clearInterval(typeof g2Ring!=='undefined'?g2Ring:0);document.getElementById('g2Sos')?.remove();lang='en';renderHome()"); time.sleep(.5)
    check("guard home: Vehicles tile", pg.query_selector(".tile:has-text('Vehicles')") is not None)
    pg.click(".tile:has-text('Vehicles')"); time.sleep(1); pg.fill("#pkQ", "GJ"); pg.click("#pkIn button:has-text('Find')"); time.sleep(.4)
    check("lookup: needs 3+ characters", "⚠" in pg.inner_text("#pkIn"))
    pg.fill("#pkQ", "KP4321"); pg.click("#pkIn button:has-text('Find')"); time.sleep(.8); t = pg.inner_text("#pkIn"); pg.screenshot(path=f"{OUT}/g_lookup.png", full_page=True)
    check("lookup result: flat, sticker, slot, call button", "GJ01KP4321" in t and "SS-C-0903" in t and "B1-014" in t and "Call the flat" in t, t[:400])
    flat = json.dumps(FX["pk_flat"]); pg.evaluate(f"MOCK.rpcOverride.pk_lookup=()=>({flat})"); pg.fill("#pkQ", "E903"); pg.click("#pkIn button:has-text('Find')"); time.sleep(.8)
    check("flat lookup shows the pet (Bruno)", "Bruno" in pg.inner_text("#pkIn"))
    pg.evaluate("MOCK.rpcOverride.pk_guard_home=()=>Object.assign({}, PKG, {open:{id:'r9'}});"); pg.click("#pkIn button:has-text('Start vehicle round')"); time.sleep(1)
    check("round started: number box", pg.query_selector("#pkN") is not None)
    pg.fill("#pkN", "GJ"); pg.click("#pkAdd"); time.sleep(.3); check("short number refused", "⚠" in pg.inner_text("#pkIn"))
    pg.fill("#pkN", "gj18xy4321"); pg.click("#pkAdd"); time.sleep(.6); t = pg.inner_text("#pkIn"); pg.screenshot(path=f"{OUT}/g_round.png", full_page=True)
    check("unknown vehicle marked with repeat count", "Unknown vehicle" in t and "2 times" in t, t[-400:])
    pg.evaluate("MOCK.rpcOverride.pk_guard_home=()=>Object.assign({}, PKG, {open:null});"); pg.click("#pkIn button:has-text('Finish round')"); time.sleep(.8)
    check("round finished", calls(pg, "pk_round_act")[-1][1]["p"]["action"] == "finish")
    # ---------- committee ----------
    pa = page(b, "admin", (1300, 900)); pa.goto(f"http://localhost:{PORT}/admin.html"); time.sleep(3); pa.evaluate(REC)
    check("admin: Parking, Community, MIS sections", all(pa.query_selector(f"#secs button[data-pk='{k}']") for k in ("pk", "cm", "mis")))
    pa.evaluate("go('pkHome')"); time.sleep(1.2); t = pa.inner_text("main"); pa.screenshot(path=f"{OUT}/a_pk.png", full_page=True)
    check("parking overview: KPIs and slot map", "Car slots given" in t and "Two-wheeler zones" in t and "B1-014" in t)
    pa.click("main button.chip:has-text('free') >> nth=0"); time.sleep(.4); pa.fill("#of_unit", "E903"); pa.click("#ofGo"); time.sleep(.6)
    check("give slot: flat format error on field", "inv" in (pa.get_attribute("#of_unit", "class") or ""))
    pa.fill("#of_unit", "E-501"); pa.click("#ofGo"); time.sleep(.6); check("slot given", calls(pa, "pk_admin_act")[-1][1]["p"]["unit"] == "E-501")
    pa.evaluate("go('pkSlots')"); time.sleep(1); pa.click("main button:has-text('Slot / zone')"); time.sleep(.4); pa.fill("#of_code", "E-TW-2"); pa.select_option("#of_kind", "tw"); pa.fill("#of_capacity", ""); pa.click("#ofGo"); time.sleep(.6)
    check("zone without capacity: error on field", "inv" in (pa.get_attribute("#of_capacity", "class") or ""))
    pa.evaluate("closeModal();go('pkFlats')"); time.sleep(1); t = pa.inner_text("main"); check("flats with vehicles and missing stickers", "Without sticker" in t)
    pa.evaluate("go('pkReq')"); time.sleep(1); t = pa.inner_text("main"); check("requests list", "Second car" in t)
    pa.evaluate("go('pkRounds')"); time.sleep(1.2); t = pa.inner_text("main"); pa.screenshot(path=f"{OUT}/a_rounds.png", full_page=True)
    check("vehicle rounds: unknown with repeats, wrong place, rounds", "GJ18XY4321" in t and "Wrong place" in t and "Rounds" in t)
    pa.click("main tr:has-text('GJ18XY4321') button:has-text('Sorted')"); time.sleep(.6); check("unknown marked sorted with a note", calls(pa, "pk_admin_act")[-1][1]["p"]["action"] == "clear")
    pa.evaluate("go('cmHome')"); time.sleep(1.2); t = pa.inner_text("main"); pa.screenshot(path=f"{OUT}/a_cm.png", full_page=True)
    check("community: switches, groups to approve, reported posts, pets due", "Switches" in t and "Reported posts" in t and "Bruno" in t)
    pa.evaluate("go('cmGroups')"); time.sleep(1); check("groups list", "Morning yoga" in pa.inner_text("main"))
    pa.evaluate("go('cmAds')"); time.sleep(1); check("posts list", "study table" in pa.inner_text("main"))
    pa.evaluate("go('cmPets')"); time.sleep(1); check("pets register", "AMC/PET/2291" in pa.inner_text("main"))
    pa.evaluate("go('cmSvc')"); time.sleep(1); check("local services ratings", "Raju Prajapati" in pa.inner_text("main"))
    pa.evaluate("go('cmSet')"); time.sleep(1); pa.fill("#of_round_times", "7:5"); pa.click("main button:has-text('Save settings')"); time.sleep(.6)
    check("settings: time format error on field", "inv" in (pa.get_attribute("#of_round_times", "class") or ""))
    pa.evaluate("go('misMonth')"); time.sleep(1.5); t = pa.inner_text("main"); pa.screenshot(path=f"{OUT}/a_mis.png", full_page=True)
    check("MIS: five areas with figures", all(x in t for x in ["Security", "Community", "Accounts", "Facilities", "Operations", "Gate entries", "Collection"]), t[:400])
    pa.click("main button:has-text('Print')"); time.sleep(.6); pt = pa.inner_text("#prtOv").upper(); check("MIS one-page print", "MONTHLY MIS REPORT" in pt and "SECURITY" in pt); pa.click("#prtOv button:has-text('Close')")
    b.close()
finally:
    srv.terminate()
check("no page errors", not errs, errs[:3])
print(f"\nCM E2E: {sum(1 for _, ok in R if ok)}/{len(R)} passed")
