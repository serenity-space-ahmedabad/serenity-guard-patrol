# Browser E2E: Phase 4 gate go-live — guard (new tiles, group entry for 2 flats, night warning, call list with hidden numbers, parcels, gatepass, tanker,
# child exit, SOS alarm, offline queue), residents (SOS + WhatsApp, parcel code, gatepass request with field errors, frequent pass days/times,
# child alert list, wrong entry), committee (reports tabs, Excel, entry rules). Mock backend, synthetic fixture.
import subprocess, sys, time, os, json
from playwright.sync_api import sync_playwright
OUT = "/home/claude/uitest/gate2"; PORT = 8871; os.makedirs(OUT, exist_ok=True)
srv = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "-d", "/home/claude/uitest/site"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
R, errs = [], []
def check(n, c, info=""): R.append((n, bool(c))); print(("PASS " if c else "FAIL ") + n + (f"  [{info}]" if info and not c else ""))
FX = json.load(open("/home/claude/uitest/fixture.json")); U = FX["users"]; IDS = FX["gate_ids"]
REC = """window.__rpc=[];const rec=(n,r)=>(a)=>{window.__rpc.push([n,JSON.parse(JSON.stringify(a||{}))]);return typeof r==='function'?r(a):r;};
const fe=(list)=>{const e=new Error('Please correct the '+list.length+' field(s) marked in red.');e.hint='bFields';e.details=JSON.stringify(list);throw e;};
MOCK.rpcOverride.gate_new_visit2=rec('gate_new_visit2',(a)=>({batch:'b',visits:a.p.flats.map(u=>({id:'v'+u,unit:u,status:'waiting'})),night:false}));
MOCK.rpcOverride.gate_parcel_new=rec('gate_parcel_new',{id:'p',unit:'x'});MOCK.rpcOverride.gate_parcel_collect=rec('gate_parcel_collect',(a)=>{if(a.p_otp!=='1234'){const e=new Error('The collection code does not match.');e.hint='gOtp';throw e;}return {ok:true};});
MOCK.rpcOverride.gate_gp_check=rec('gate_gp_check',{status:'closed'});MOCK.rpcOverride.gate_util=rec('gate_util',{id:'u'});MOCK.rpcOverride.gate_child_exit=rec('gate_child_exit',{ok:true});
MOCK.rpcOverride.gate_sos_act=rec('gate_sos_act',{status:'ack'});MOCK.rpcOverride.gate_call_log=rec('gate_call_log',null);MOCK.rpcOverride.gate_offline_sync=rec('gate_offline_sync',(a)=>({saved:a.p.length}));
MOCK.rpcOverride.gate_sos_raise=rec('gate_sos_raise',{id:'s',contacts:[{name:'Mahendra Shah',relation:'Brother',mobile:'9898989898'}],text:'🛗 LIFT STUCK from E-504'});
MOCK.rpcOverride.gate_gp_request=rec('gate_gp_request',(a)=>{if(a.p.items.length<3)fe([{f:'items',m:'List the items going out.'}]);return {id:'g',no:'SS/GP/2026-27/0009',status:'owner'};});
MOCK.rpcOverride.gate_create_pass2=rec('gate_create_pass2',(a)=>({id:'x',code:'654321',kind:a.p.kind,valid_from:new Date().toISOString(),valid_to:new Date(Date.now()+864e5).toISOString(),share:'code 654321'}));
MOCK.rpcOverride.gate_child_set=rec('gate_child_set',{ok:true});MOCK.rpcOverride.gate_wrong_entry=rec('gate_wrong_entry',{ok:true});
MOCK.rpcOverride.gate_settings2=rec('gate_settings2',(a)=>{if(a.p.call_after_sec<15)fe([{f:'call_after_sec',m:'Between 15 and 600 seconds.'}]);return {};});0;"""
def page(b, who, vw, prompts=None):
    pr = b.new_context(viewport={"width": vw[0], "height": vw[1]}).new_page()
    pr.on("pageerror", lambda e: errs.append(f"{who}:{e}"))
    pr.on("dialog", lambda d: d.accept(prompts.pop(0) if prompts else "Checked, all fine"))
    pr.goto(f"http://localhost:{PORT}/sw.js"); pr.evaluate(f"localStorage.clear();sessionStorage.clear();localStorage.setItem('mock_who','{who}');localStorage.setItem('ssp_lang','en')"); return pr
calls = lambda pr, n: [c for c in pr.evaluate("window.__rpc") if c[0] == n]
try:
  with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    # ---------- guard ----------
    pg = page(b, "guard", (390, 844)); pg.goto(f"http://localhost:{PORT}/index.html"); time.sleep(3.5)
    check("SOS alarm rings on the guard phone (full screen)", pg.query_selector("#g2Sos") is not None and "LIFT STUCK" in pg.inner_text("#g2Sos"))
    pg.screenshot(path=f"{OUT}/g_sos.png"); pg.evaluate(REC); pg.click("#g2SosAck"); time.sleep(.8)
    check("guard taps 'I am going' → acknowledged", calls(pg, "gate_sos_act") and calls(pg, "gate_sos_act")[0][1]["p_action"] == "ack" and pg.query_selector("#g2Sos") is None)
    pg.evaluate("lang='en';openGate()"); time.sleep(1.5); t = pg.inner_text("#gateIn"); pg.screenshot(path=f"{OUT}/g_gate.png", full_page=True)
    check("gate screen: new tiles (group, vehicle, parcel, tanker, child)", all(w in t for w in ["Group / labour", "Vehicle", "Parcel", "Tanker / garbage", "Child going out"]))
    check("sections: gatepasses today, parcels, tanker inside, SOS card", all(w in t for w in ["Gatepasses today", "Parcels at the gate", "Utility vehicles inside", "LIFT STUCK"]))
    check("group entry shows head-count on the inside list or waiting", "Ramesh painters" in t)
    # group entry for two flats
    pg.click(".gBtn:has-text('Group / labour')"); time.sleep(.4)
    check("group form: size field and labour chips", pg.query_selector("#gGs") is not None and "Painter" in pg.inner_text("#gateIn"))
    pg.select_option("#gB", "E"); pg.evaluate("GF.block='E';document.getElementById('gFw').innerHTML=gFlatSel()"); pg.select_option("#gF", index=1); pg.evaluate("GF.flat=document.getElementById('gF').value")
    pg.click("button:has-text('Another flat')"); time.sleep(.2); pg.select_option("#gB", "E"); pg.evaluate("GF.block='E';document.getElementById('gFw').innerHTML=gFlatSel()"); pg.select_option("#gF", index=2); pg.evaluate("GF.flat=document.getElementById('gF').value")
    pg.fill("#gN", "Mason team"); pg.fill("#gGs", "3"); pg.click("button.big:has-text('Ask the flat')"); time.sleep(1)
    c = calls(pg, "gate_new_visit2"); check("sent for two flats with group size", c and len(c[-1][1]["p"]["flats"]) == 2 and c[-1][1]["p"]["group_size"] == 3, c)
    # night warning
    pg.evaluate("GB2.night=true;gNew('delivery')"); time.sleep(.3); check("night warning on delivery form", "Night time" in pg.inner_text("#gateIn")); pg.evaluate("GB2.night=false;GF=null;drawGate()")
    # call list: hidden numbers
    pg.evaluate(f"gCall('{FX['rpc']['gate_call_list'][U['guard']] and 'E'}','504','v1')"); time.sleep(.6)
    mt = pg.inner_text(".gModal") if pg.query_selector(".gModal") else ""
    check("call list shows only last 4 digits (tel link has full number)", "xxxxxx" in mt and pg.evaluate("[...document.querySelectorAll('.gModal a')].every(a=>a.href.startsWith('tel:'))"), mt[:120])
    pg.evaluate("document.querySelectorAll('.gModal').forEach(x=>x.remove())")
    # parcel collect with code
    pg.click("#gateIn button:has-text('Hand over') >> nth=0"); time.sleep(.3); pg.fill("#g2O", "9999"); pg.fill("#g2W", "Asha"); pg.click("button.big:has-text('Hand over')"); time.sleep(.5)
    check("wrong code marked", pg.query_selector("#g2O.inv") is not None)
    pg.fill("#g2O", "1234"); pg.click("button.big:has-text('Hand over')"); time.sleep(.6); check("parcel handed over", any(x[1]["p_otp"] == "1234" for x in calls(pg, "gate_parcel_collect")))
    # new parcel needs flat + photo
    pg.click(".gBtn:has-text('Parcel')"); time.sleep(.3); pg.click("button.big:has-text('Save')"); time.sleep(.3)
    check("new parcel without flat/photo refused", not calls(pg, "gate_parcel_new")); pg.evaluate("GF=null;drawGate()")
    # gatepass check
    pg.click("#gateIn button:has-text('Items match')"); time.sleep(.6); c = calls(pg, "gate_gp_check"); check("gatepass closed by guard", c and c[-1][1]["p_ok"] is True)
    # tanker
    pg.click(".gBtn:has-text('Tanker / garbage')"); time.sleep(.3); pg.fill("#g2V", "GJ01TT1"); pg.click("button.big:has-text('Save')"); time.sleep(.3)
    check("tanker without litres refused", pg.query_selector("#g2L.inv") is not None)
    pg.fill("#g2L", "12000"); pg.click("button.big:has-text('Save')"); time.sleep(.6); c = calls(pg, "gate_util"); check("tanker saved with litres", c and c[-1][1]["p"]["litres"] == 12000)
    # child exit
    pg.click(".gBtn:has-text('Child going out')"); time.sleep(.3); pg.evaluate("GF.block='E';GF.flat='504'"); pg.click("button:has-text('Choose')"); time.sleep(.6)
    pg.click("#g2Kids button >> nth=0"); time.sleep(.5); check("child exit → parents told", calls(pg, "gate_child_exit"))
    # offline queue
    pg.evaluate("Object.defineProperty(navigator,'onLine',{get:()=>false,configurable:true});gNew('cab');GF.block='E';GF.flat='504';"); pg.click("button.big:has-text('Ask the flat')"); time.sleep(.6)
    check("offline: entry saved on the phone", pg.evaluate("JSON.parse(localStorage.getItem('ssp_gate_offline')||'[]').length") == 1)
    pg.evaluate("drawGate()"); time.sleep(.3); check("offline banner with count", "Offline – 1 entries waiting" in pg.inner_text("#gateIn"))
    pg.evaluate("Object.defineProperty(navigator,'onLine',{get:()=>true,configurable:true});g2Sync()"); time.sleep(.8)
    check("back online: synced and cleared", calls(pg, "gate_offline_sync") and pg.evaluate("localStorage.getItem('ssp_gate_offline')") is None)
    pg.screenshot(path=f"{OUT}/g_after.png", full_page=True)
    # ---------- resident ----------
    pr = page(b, "res", (390, 844), prompts=["We did not allow this visitor"]); pr.goto(f"http://localhost:{PORT}/events.html"); time.sleep(3); pr.evaluate(REC)
    pr.evaluate("Gate.go('gate')"); time.sleep(1.5); t = pr.inner_text("#app"); pr.screenshot(path=f"{OUT}/r_gate.png", full_page=True)
    check("resident gate: SOS button, parcel code, gatepass card, open SOS", "SOS" in t and "Code " in t and "Material gatepass" in t and "SOS open" in t)
    pr.click("#gxSos"); time.sleep(.4); pr.click("#gxSosM .gtypes button[data-k='lift']"); pr.fill("#gxSp", "E lift"); pr.click("#gxSosGo"); time.sleep(.8)
    check("SOS sent; WhatsApp button for emergency contact", calls(pr, "gate_sos_raise") and pr.query_selector("#gxSosM a[href*='wa.me/919898989898']") is not None)
    pr.screenshot(path=f"{OUT}/r_sos.png"); pr.evaluate("document.querySelectorAll('.modal').forEach(m=>m.remove())")
    pr.click("button:has-text('Ask for a gatepass')"); time.sleep(.4); pr.click("#gxGo"); time.sleep(.3)
    check("gatepass: items marked with guidance", pr.query_selector("#gxI.inv") is not None and "List the items" in pr.inner_text("#gx_gp"))
    pr.fill("#gxI", "1 sofa"); pr.select_option("#gxW", "mover"); time.sleep(.3); pr.click("#gxGo"); time.sleep(.3)
    check("movers need a name", pr.query_selector("#gxC.inv") is not None)
    pr.fill("#gxC", "Shree Movers"); pr.click("#gxGo"); time.sleep(.8); c = calls(pr, "gate_gp_request"); check("gatepass sent", c and c[-1][1]["p"]["carrier"] == "Shree Movers")
    # frequent pass with days/time
    pr.evaluate("Gate.form('guest')"); time.sleep(.4); pr.evaluate("F_set('sub','frequent')"); time.sleep(.3)
    check("frequent: weekday chips and time window", pr.query_selector("#gfTf") is not None and "Mon" in pr.inner_text("#app"))
    pr.fill("#gfN", "Tutor Meena"); pr.click(".gchips2 button:has-text('Mon')"); time.sleep(.2); pr.fill("#gfTf", "18:00"); pr.fill("#gfTt", "17:00"); pr.click("button:has-text('Create')"); time.sleep(.4)
    check("time window checked on the phone", not calls(pr, "gate_create_pass2"))
    pr.fill("#gfTt", "19:00"); pr.click("button:has-text('Create')"); time.sleep(.8)
    c = calls(pr, "gate_create_pass2"); check("frequent pass sent with weekdays + times", c and c[-1][1]["p"]["weekdays"] == [1] and c[-1][1]["p"]["time_from"] == "18:00", c)
    pr.evaluate("document.querySelectorAll('.modal').forEach(m=>m.remove())")
    pr.evaluate("Gate.form('delivery')"); time.sleep(.4); check("delivery: once / many times", "Many times" in pr.inner_text("#app"))
    pr.evaluate("Gate.form('cab')"); time.sleep(.4); pr.click(".gchips2 button:has-text('Every day')"); time.sleep(.3); check("cab: frequent shows days", pr.query_selector("#gfD") is not None)
    pr.evaluate("Gate.close();Gate.go('flat')"); time.sleep(.8); t = pr.inner_text("#app")
    check("flat tab: child alert list with Riya ticked + recent alert", "Child exit alert" in t and "Riya" in t and pr.is_checked(".gchk input >> nth=0"))
    pr.evaluate("(()=>{const d=Gate.D();if(d.today.length){d.today[0].status='left';d.today[0].kind='delivery';d.today[0].in_at=new Date().toISOString();}Gate.go('log')})()"); time.sleep(.8)
    btn = pr.query_selector("button:has-text('Wrong entry?')")
    if btn: btn.click(); time.sleep(.6); check("wrong entry reported", calls(pr, "gate_wrong_entry"))
    else: check("log has wrong-entry buttons", False)
    # ---------- committee ----------
    pa = page(b, "admin", (1300, 900)); pa.goto(f"http://localhost:{PORT}/admin.html"); time.sleep(3); pa.evaluate(REC)
    pa.evaluate("go('gateReports')"); time.sleep(1.5); t = pa.inner_text("main"); pa.screenshot(path=f"{OUT}/a_rep.png", full_page=True)
    check("reports: KPIs (answer time, empty flats, wrong entries, night, offline) and entries", all(w in t for w in ["Flat answered in", "Visits to empty flats", "Wrong entries", "Night deliveries", "Entered offline", "All entries"]))
    for tab, word in [("parcels", "Parcels ("), ("gatepasses", "Material gatepasses"), ("sos", "SOS & incidents ("), ("utility", "Water tanker litres")]:
        pa.click(f".bdchips button[onclick*=\"'{tab}'\"]"); time.sleep(.4); check(f"reports tab: {tab}", word in pa.inner_text("main"))
    pa.screenshot(path=f"{OUT}/a_util.png", full_page=True)
    pa.evaluate("go('gateRules2')"); time.sleep(1.2); pa.screenshot(path=f"{OUT}/a_rules.png", full_page=True)
    check("entry rules: per-type photo + overstay, call seconds, night rule on 00:00–06:00", pa.query_selector("#g2P_group") and pa.input_value("#g2O_delivery") == "30" and pa.is_checked("#g2Nb") and pa.input_value("#g2Nf") == "00:00")
    pa.fill("#g2Cs", "5"); pa.click("#g2Go"); time.sleep(.5); check("rules validated (server)", pa.query_selector("#g2Cs.inv") is not None)
    b.close()
finally:
    srv.terminate()
check("no page errors", not errs, errs[:5])
print(f"\n{sum(1 for _, x in R if x)}/{len(R)} passed")
