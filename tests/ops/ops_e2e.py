# Browser E2E: Phase 8 — guard phone (attendance tile, selfie check-in with the live front camera, kiosk staff, store issue with validation)
# and committee (overview, day board + correction, roster, monthly sheet vs bill, staff list form, vendors form, purchases flow, assets + QR, store, settings). Mock backend.
import subprocess, sys, time, os, json
from playwright.sync_api import sync_playwright
OUT = "/home/claude/uitest/ops"; PORT = 8893; os.makedirs(OUT, exist_ok=True)
srv = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "-d", "/home/claude/uitest/site"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
FX = json.load(open("/home/claude/uitest/fixture.json"))
R, errs = [], []
def check(n, c, info=""): R.append((n, bool(c))); print(("PASS " if c else "FAIL ") + n + (f"  [{info}]" if info and not c else ""))
REC = """window.__rpc=[];const rec=(n,r)=>(a)=>{window.__rpc.push([n,JSON.parse(JSON.stringify(a||{}))]);return typeof r==='function'?r(a):r;};
const fe=(list)=>{const e=new Error(list[0].m);e.hint='bFields';e.details=JSON.stringify(list);throw e;};
MOCK.rpcOverride.op_checkin=rec('op_checkin',(a)=>({ok:true,dir:a.p.dir,flags:[],att:{}}));
MOCK.rpcOverride.op_move=rec('op_move',(a)=>{if(a.p.kind==='out'&&+a.p.qty>500)fe([{f:'qty',m:'Only 34 litre in stock.'}]);return {ok:true,stock:10,low:false};});
MOCK.rpcOverride.op_att_fix=rec('op_att_fix',(a)=>{if((a.p.reason||'').length<5)fe([{f:'reason',m:'Write the reason for the correction (at least 5 letters).'}]);return {ok:true};});
MOCK.rpcOverride.op_roster_save=rec('op_roster_save',{ok:true,n:1});MOCK.rpcOverride.op_shift_save=rec('op_shift_save',{ok:true,id:'s9'});
MOCK.rpcOverride.op_staff_save=rec('op_staff_save',(a)=>{if(!a.p.name)fe([{f:'name',m:'Write the name.'}]);return {ok:true,id:'st9'};});
MOCK.rpcOverride.op_vendor_save=rec('op_vendor_save',(a)=>{const e=[];if(!a.p.name)e.push({f:'name',m:'Write the vendor name.'});if(a.p.gstin&&a.p.gstin.length!==15)e.push({f:'gstin',m:'GSTIN has 15 characters, e.g. 24ABCDE1234F1Z5.'});if(e.length)fe(e);return {ok:true,id:'v9'};});
MOCK.rpcOverride.op_pr_save=rec('op_pr_save',(a)=>{if(!a.p.head_id)fe([{f:'head_id',m:'Choose the expense head (it decides where the bill goes).'}]);return Object.assign({},window.__FXPR,{id:window.__FXPR.id});});
MOCK.rpcOverride.op_pr_act=rec('op_pr_act',(a)=>{if(a.p_action==='submit')fe([{f:'quotes',m:'Above ₹10,000, 3 quotations are needed (you have 1).'}]);return Object.assign({},window.__FXPR,{status:'approved'});});
MOCK.rpcOverride.op_quote_save=rec('op_quote_save',(a)=>{if(!a.p.choose&&!a.p.delete&&!(+a.p.amount>0))fe([{f:'amount',m:'Enter the quoted amount before GST.'}]);return window.__FXPR;});
MOCK.rpcOverride.op_asset_save=rec('op_asset_save',(a)=>{if(!a.p.location)fe([{f:'location',m:'Write where it is, e.g. E block lift room.'}]);return {id:'a9'};});
MOCK.rpcOverride.op_service_save=rec('op_service_save',{id:'a9'});MOCK.rpcOverride.op_item_save=rec('op_item_save',{ok:true});
MOCK.rpcOverride.op_settings=rec('op_settings',(a)=>{if(a.p.slabs.length&&a.p.slabs[a.p.slabs.length-1].upto!==null)fe([{f:'slabs',m:'The last slab must have no upper limit.'}]);return {ok:true};});0;"""
def page(b, who, vw, perms=None):
    ctx = b.new_context(viewport={"width": vw[0], "height": vw[1]}, permissions=perms or [], geolocation={"latitude": 23.0226, "longitude": 72.5715} if perms else None)
    pr = ctx.new_page(); pr.on("pageerror", lambda e: errs.append(f"{who}:{e}"))
    pr.on("dialog", lambda d: d.accept("Approved after checking quotes" if "approval" in d.message.lower() else "Need one more quotation from a local shop") if d.type == "prompt" else d.accept())
    pr.goto(f"http://localhost:{PORT}/sw.js"); pr.evaluate(f"localStorage.clear();sessionStorage.clear();localStorage.setItem('mock_who','{who}')"); return pr
calls = lambda pr, n: [c for c in pr.evaluate("window.__rpc") if c[0] == n]
H = FX["rpc"]["op_admin_home"][FX["users"]["admin"]]
PRS = {r["title"]: r for r in H["prs"]}
try:
  with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"])
    # ---------- guard phone ----------
    pg = page(b, "guard", (390, 844), ["camera", "geolocation"]); pg.goto(f"http://localhost:{PORT}/index.html"); time.sleep(3); pg.evaluate(REC)
    pg.evaluate("(typeof GB2!=='undefined'&&GB2&&(GB2.sos||[]).forEach(s=>g2SosSeen.add(s.id)));clearInterval(typeof g2Ring!=='undefined'?g2Ring:0);document.getElementById('g2Sos')?.remove();lang='en';renderHome()"); time.sleep(.5)
    check("guard home: Attendance tile", pg.query_selector(".tile:has-text('Attendance')") is not None, pg.inner_text("body")[:300])
    pg.click(".tile:has-text('Attendance')"); time.sleep(1); t = pg.inner_text("#opsIn"); pg.screenshot(path=f"{OUT}/g_att.png", full_page=True)
    check("own duty card (checked in) + kiosk staff", "My duty" in t and "Mahesh Parmar" in t and "Check out" in t and "Staff without a login" in t and "Raju Thakor" in t and "Mohan Rathod" in t, t[:400])
    pg.click("#opsIn button.big:has-text('Check in') >> nth=0"); time.sleep(1.5)
    check("live front camera opens (no gallery)", pg.query_selector("#opsCam video") is not None and pg.evaluate("document.querySelector('#opsCam video').srcObject !== null"))
    pg.screenshot(path=f"{OUT}/g_cam.png"); pg.click("#opsShut"); time.sleep(2)
    c = calls(pg, "op_checkin"); check("selfie uploaded and check-in sent with photo, fingerprint and location", c and c[-1][1]["p"]["dir"] == "in" and "/att/" in c[-1][1]["p"]["photo_path"] and len(c[-1][1]["p"]["hash"]) == 16 and c[-1][1]["p"]["lat"], c[-1:] if c else c)
    pg.evaluate("lang='gu';drawOps()"); check("Gujarati on the staff screen", "હાજરી" in pg.inner_text("#opsIn")); pg.evaluate("lang='en';drawOps()")
    hk = json.dumps(FX["rpc"]["op_staff_home"][FX["users"]["hksup"]])
    pg.evaluate(f"MOCK.rpcOverride.op_staff_home=()=>({hk});closeOps()"); time.sleep(.5)
    pg.evaluate("refreshOps().then(()=>openOps('store'))"); time.sleep(1.2); t = pg.inner_text("#opsIn"); pg.screenshot(path=f"{OUT}/g_store.png", full_page=True)
    check("supervisor store: cleaning items with stock, given today", "Phenyl" in t and "left" in t and "Given today" in t and "Kanta ben" in t, t[:400])
    pg.click("#opsSave"); time.sleep(.4); t = pg.inner_text("#opsIn"); check("give without item / qty / person: three warnings", t.count("⚠") >= 3, t[:300])
    pg.click("#opsIn .tile:has-text('Phenyl')"); time.sleep(.3); pg.fill("#opsQty", "999"); pg.click("#opsIn button.mid:has-text('Kanta ben')"); time.sleep(.3); pg.click("#opsSave"); time.sleep(.8)
    check("server error (more than stock) shown on the quantity", "Only 34" in pg.inner_text("#opsIn"))
    pg.fill("#opsQty", "2"); pg.fill("#opsFor", "D block"); pg.click("#opsSave"); time.sleep(.8)
    c = calls(pg, "op_move"); check("issue sent: item, 2, Kanta ben, purpose", c and c[-1][1]["p"]["qty"] == "2" and c[-1][1]["p"]["issued_to"] == "Kanta ben" and c[-1][1]["p"]["purpose"] == "D block", c[-1:] if c else c)
    # ---------- committee ----------
    pa = page(b, "admin", (1300, 900)); pa.goto(f"http://localhost:{PORT}/admin.html"); time.sleep(3); pa.evaluate(REC)
    pa.evaluate(f"window.__FXPR={json.dumps(PRS['New 5 HP pressure pump for the water plant'])}")
    check("admin: Staff, vendors & assets section", pa.query_selector("#secs button[data-pk='ops']") is not None)
    pa.evaluate("go('opHome')"); time.sleep(1.2); t = pa.inner_text("main"); pa.screenshot(path=f"{OUT}/a_home.png", full_page=True)
    check("overview: KPIs, approvals, low stock, due soon", all(x in t for x in ["Staff on duty today", "Waiting for your approval", "Low stock", "Due soon", "E block lift"]), t[:500])
    pa.evaluate("go('opAtt')"); time.sleep(1.2); t = pa.inner_text("main"); pa.screenshot(path=f"{OUT}/a_att.png", full_page=True)
    check("day board: staff, shifts, marks, housekeeping line", "Mahesh Parmar" in t and "Day" in t and "housekeeping" in t.lower())
    pa.click("main button:has-text('Correct') >> nth=0"); time.sleep(.4); pa.select_option("#of_mark", "LV"); pa.click("#ofGo"); time.sleep(.6)
    check("correction without reason: field marked", "inv" in (pa.get_attribute("#of_reason", "class") or ""))
    pa.fill("#of_reason", "Approved leave, wedding in family"); pa.click("#ofGo"); time.sleep(.6); check("correction saved with mark and reason", calls(pa, "op_att_fix")[-1][1]["p"]["mark"] == "LV")
    pa.evaluate("go('opRoster')"); time.sleep(1.2); pa.screenshot(path=f"{OUT}/a_roster.png", full_page=True)
    check("roster grid with shifts list", pa.query_selector("#opRos select") is not None and "Shifts" in pa.inner_text("main"))
    pa.select_option("#opRos select >> nth=0", "off"); pa.click("main button:has-text('Save roster')"); time.sleep(.6)
    c = calls(pa, "op_roster_save"); check("roster change sent (one day off)", c and list(c[-1][1]["p"]["rows"][0]["cells"].values()) == ["off"], c)
    pa.evaluate("go('opSheet')"); time.sleep(1.2); t = pa.inner_text("main"); pa.screenshot(path=f"{OUT}/a_sheet.png", full_page=True)
    check("monthly sheet: bill check, day grid, amounts", "Bill head" in t and "In-house guards" in t and "Mahesh Parmar" in t and "Kanta ben" in t and "₹" in t)
    pa.click("main button:has-text('Print')"); time.sleep(.6); check("sheet print", "STAFF ATTENDANCE" in pa.inner_text("#prtOv").upper()); pa.click("#prtOv button:has-text('Close')")
    pa.evaluate("go('opStaff')"); time.sleep(1.2); pa.click("main button:has-text('Add person')"); time.sleep(.4); pa.click("#ofGo"); time.sleep(.5)
    check("staff form: server error on name", "inv" in (pa.get_attribute("#of_name", "class") or ""))
    check("staff form: info icons and own-login choice", pa.query_selector(".modal #of_guard_id") is not None and pa.query_selector(".modal .uiinfo, .modal [data-info], .modal .ii") is not None)
    pa.evaluate("closeModal();go('opVendors')"); time.sleep(1.2); t = pa.inner_text("main"); pa.screenshot(path=f"{OUT}/a_vendors.png", full_page=True)
    check("vendors list with AMC chip", "Otis Elevator" in t and "AMC" in t)
    pa.click("main button:has-text('Vendor')"); time.sleep(.4); pa.fill("#of_gstin", "24ABC"); pa.click("#ofGo"); time.sleep(.5)
    check("vendor form: name and GSTIN errors on fields", "inv" in (pa.get_attribute("#of_name", "class") or "") and "inv" in (pa.get_attribute("#of_gstin", "class") or ""))
    pa.evaluate("closeModal();go('opBuy')"); time.sleep(1.2); t = pa.inner_text("main"); pa.screenshot(path=f"{OUT}/a_buy.png", full_page=True)
    check("purchases: approval rule shown, list with statuses", "up to ₹5,000" in t and "Waiting for approval" in t and "Received" in t and "pressure pump" in t)
    pa.click("main button:has-text('New purchase request')"); time.sleep(.4); pa.fill("#of_title", "Test buy"); pa.click("#ofGo"); time.sleep(.5)
    check("new request: head error on field", "inv" in (pa.get_attribute("#of_head_id", "class") or ""))
    pa.evaluate("closeModal()"); pa.evaluate(f"opPr('{PRS['New 5 HP pressure pump for the water plant']['id']}')"); time.sleep(.6); t = pa.inner_text(".modal"); pa.screenshot(path=f"{OUT}/a_pr.png", full_page=True)
    check("request view: 3 quotes, chosen, approval needs Chairman + Treasurer", t.count("₹") > 6 and "Chairman + Treasurer" in t and "Approve as" in t, t[:600])
    pa.click(".modal button:has-text('Approve as')"); time.sleep(.6); c = calls(pa, "op_pr_act"); check("approve with note", c and c[-1][1]["p_action"] == "approve" and c[-1][1]["p"]["note"])
    pa.evaluate(f"closeModal();opPr('{PRS['Lift lobby light repair – E block']['id']}')"); time.sleep(.6)
    pa.click(".modal button:has-text('Send for approval')"); time.sleep(.6); check("submit refused: quotation rule shown in the dialog", "3 quotations" in pa.inner_text(".modal"))
    pa.click(".modal button:has-text('Add quotation')"); time.sleep(.4); pa.click("#ofGo"); time.sleep(.5); check("quotation form: amount error on field", "inv" in (pa.get_attribute("#of_amount", "class") or ""))
    pa.evaluate(f"closeModal();window.__FXPR={json.dumps(PRS['Phenyl and floor cleaner – January'])};opPr(window.__FXPR.id)"); time.sleep(.6); t = pa.inner_text(".modal")
    check("received order: PO and inward numbers, print PO, make bill", "SS/PO/OUT/" in t and "SS/PO/IN/" in t and "Make the vendor bill" in t)
    pa.click(".modal button:has-text('Print PO')"); time.sleep(.6); pt = pa.inner_text("#prtOv").upper(); pa.screenshot(path=f"{OUT}/a_po.png", full_page=True)
    check("PO print: number, vendor, terms", "PURCHASE ORDER" in pt and "SHREE TRADERS" in pt and "QUOTE THIS PO NUMBER" in pt); pa.click("#prtOv button:has-text('Close')")
    pa.evaluate("closeModal();go('opAssets')"); time.sleep(1.2); t = pa.inner_text("main"); pa.screenshot(path=f"{OUT}/a_assets.png", full_page=True)
    check("assets: register with due chips (licence, AMC ended)", "E block lift" in t and "Licence" in t and "ended" in t)
    pa.click("main tr:has-text('E block lift') button:has-text('Open')"); time.sleep(.8); t = pa.inner_text(".modal"); pa.screenshot(path=f"{OUT}/a_asset.png", full_page=True)
    check("asset view: details and service history", "Service history" in t and "Door sensor" in t and "Otis" in t)
    with pa.expect_popup() as pop: pa.click(".modal button:has-text('QR sticker')")
    w = pop.value; time.sleep(.6); check("QR sticker page with a code", w.query_selector("svg") is not None and "SS/AST/" in w.inner_text("body")); w.close()
    pa.evaluate("closeModal()"); pa.click("main button:has-text('Asset')"); time.sleep(.4); pa.fill("#of_name", "Pool pump"); pa.click("#ofGo"); time.sleep(.5)
    check("asset form: location error on field", "inv" in (pa.get_attribute("#of_location", "class") or ""))
    pa.evaluate("closeModal();go('opStore')"); time.sleep(1.2); t = pa.inner_text("main"); pa.screenshot(path=f"{OUT}/a_store.png", full_page=True)
    check("store: stock, low chip, consumption and movements", "Phenyl" in t and "Consumption" in t and "Kanta ben" in t and "Movements" in t)
    pa.click("main button:has-text('Issue')"); time.sleep(.4); pa.select_option("#of_item_id", index=1); pa.fill("#of_qty", "1"); pa.fill("#of_issued_to", "Arti Electric"); pa.click("#ofGo"); time.sleep(.6)
    check("issue from the committee screen", calls(pa, "op_move")[-1][1]["p"]["issued_to"] == "Arti Electric")
    pa.evaluate("go('opSet')"); time.sleep(1.2); pa.screenshot(path=f"{OUT}/a_set.png", full_page=True)
    check("settings: three approval slabs as decided", pa.locator(".opslab").count() == 3)
    pa.fill(".opslab >> nth=2 >> input[type=number]", "90000"); pa.click("main button:has-text('Save settings')"); time.sleep(.6)
    check("settings: last-slab error shown", "no upper limit" in pa.inner_text("main"))
    b.close()
finally:
    srv.terminate()
check("no page errors", not errs, errs[:3])
print(f"\nOPS E2E: {sum(1 for _, ok in R if ok)}/{len(R)} passed")
