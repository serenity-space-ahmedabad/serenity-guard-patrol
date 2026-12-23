// Serenity Society Management — EV charging for residents (pilot: committee-verified flats only)
// Read the policy, register a charger (new request or one already installed), see the committee's decision.
const Evc = (() => {
  Object.assign(TX.en, {
    tEvc: "EV charging", tEvcSub: "Register your charger", vPolicy: "EV charging policy", vPolicyRead: "📖 Read the policy", vPolicyFirst: "Please read the EV charging policy before you fill in the form.",
    vPolicyOk: "I have read the policy", vMine: "My chargers", vNone: "No charger registered for your flat yet.", vNew: "➕ Register a charger", vLimit: "Your flat already has {n} charging point(s) – the current limit.",
    vPoints: "Charging points per flat: {n}", vPointsTbc: "(to be confirmed by the committee)", vFee: "Inspection charge: ₹{f}", vFeeLater: "(may be charged later at actual cost)",
    vForm: "Charger registration", vFlat: "Flat", vOcc: "You are", vOwner: "Owner", vTenant: "Tenant", vReq: "This form is for", vReqNew: "A new charger (approval request)", vReqOld: "A charger already installed",
    vVeh: "Vehicle type", v2w: "🛵 Two-wheeler", v3w: "🛺 Three-wheeler", vCar: "🚗 Car", vModel: "Vehicle make and model", vModelPh: "e.g. Tata Nexon EV", vRegNo: "Registration number (optional)",
    vCType: "Charger type", vCPort: "Portable charger (15/16 A)", vCSock: "Fixed 15/16 A socket", vC1: "AC wall box – single-phase", vC3: "AC wall box – three-phase", vKw: "Charger rating (kW)", vKwHint: "Socket/portable up to 3.3 kW · single-phase wall box up to 7.4 kW · three-phase up to 11 kW. DC fast chargers are not allowed.",
    vSup: "Power supply", vSOwn: "Own flat meter", vSSub: "Society sub-meter", vSCom: "Common supply", vSComWarn: "The policy does not allow charging from the society's common meter. The committee will contact you to move it to your own supply.",
    vInst: "Installer (electrician or company)", vDate: "Date installed", vFrom: "Usual charging from", vTo: "to", vUnits: "Monthly units (kWh), if known", vSafety: "Safety items present",
    vRccb: "RCCB / RCD (30 mA) on the charger circuit", vEarth: "Proper earthing", vDed: "Dedicated circuit (no other load)", vSafeWarn: "All three safety items are required by the policy. You can still submit; the committee will guide you.",
    vPhotos: "Photos (1 to 4)", vPhotoHint: "Charger or socket, cable route, and the board with MCB/RCCB", vAddPhoto: "📷 Add photo",
    vUnd: "Undertaking", vUndText: "I confirm the details above are correct. I have read the Serenity Space EV Charging Policy and agree to follow it. I will not draw power from the common supply, will allow inspection by the society electrician, will fix any defect within the notice period, and accept responsibility for damage caused by my charger, wiring or vehicle while charging.",
    vUndOk: "I accept this undertaking", vSubmit: "Submit to committee", vResubmit: "Resubmit to committee", vSent: "Sent to the committee ✓", vEdit: "✏️ Edit and resubmit", vWithdraw: "Withdraw", vSureW: "Withdraw this form?",
    vNote: "Committee note", vApp: "Form #{n}", vEst: "≈ {u} units/month", vHist: "History", vBack: "‹ Back", vUploading: "Uploading photos…",
    eVModel: "Please enter the vehicle make and model.", eVKw: "Please enter the charger rating in kW.", eVDate: "Please enter the date the charger was installed.", eVPhoto: "Please add at least one photo.", eVUnd: "Please accept the undertaking.", eVPol: "Please read the policy first.",
    vStsubmitted: "Waiting for committee", vStchanges: "Sent back for changes", vStapproved: "Approved", vStrejected: "Not approved", vStwithdrawn: "Withdrawn",
  });
  Object.assign(TX.gu, {
    tEvc: "EV ચાર્જિંગ", tEvcSub: "તમારું ચાર્જર નોંધાવો", vPolicy: "EV ચાર્જિંગ નીતિ", vPolicyRead: "📖 નીતિ વાંચો", vPolicyFirst: "ફોર્મ ભરતા પહેલાં કૃપા કરીને EV ચાર્જિંગ નીતિ વાંચો.",
    vPolicyOk: "મેં નીતિ વાંચી છે", vMine: "મારા ચાર્જર", vNone: "તમારા ફ્લેટ માટે હજી કોઈ ચાર્જર નોંધાયું નથી.", vNew: "➕ ચાર્જર નોંધાવો", vLimit: "તમારા ફ્લેટમાં {n} ચાર્જિંગ પોઈન્ટ છે – હાલની મર્યાદા.",
    vPoints: "ફ્લેટ દીઠ ચાર્જિંગ પોઈન્ટ: {n}", vPointsTbc: "(કમિટી દ્વારા નક્કી થવાનું બાકી)", vFee: "તપાસ ચાર્જ: ₹{f}", vFeeLater: "(પછીથી ખરેખર ખર્ચ મુજબ લેવાઈ શકે)",
    vForm: "ચાર્જર નોંધણી", vFlat: "ફ્લેટ", vOcc: "તમે", vOwner: "માલિક", vTenant: "ભાડૂઆત", vReq: "આ ફોર્મ", vReqNew: "નવું ચાર્જર (મંજૂરી માટે)", vReqOld: "પહેલેથી લગાવેલ ચાર્જર",
    vVeh: "વાહનનો પ્રકાર", v2w: "🛵 ટુ-વ્હીલર", v3w: "🛺 થ્રી-વ્હીલર", vCar: "🚗 કાર", vModel: "વાહનની કંપની અને મોડેલ", vModelPh: "દા.ત. Tata Nexon EV", vRegNo: "રજિસ્ટ્રેશન નંબર (જરૂરી નથી)",
    vCType: "ચાર્જરનો પ્રકાર", vCPort: "પોર્ટેબલ ચાર્જર (15/16 A)", vCSock: "ફિક્સ 15/16 A સોકેટ", vC1: "AC વોલ બોક્સ – સિંગલ-ફેઝ", vC3: "AC વોલ બોક્સ – થ્રી-ફેઝ", vKw: "ચાર્જરની ક્ષમતા (kW)", vKwHint: "સોકેટ/પોર્ટેબલ 3.3 kW સુધી · સિંગલ-ફેઝ વોલ બોક્સ 7.4 kW સુધી · થ્રી-ફેઝ 11 kW સુધી. DC ફાસ્ટ ચાર્જરની મંજૂરી નથી.",
    vSup: "વીજ પુરવઠો", vSOwn: "પોતાનું ફ્લેટ મીટર", vSSub: "સોસાયટી સબ-મીટર", vSCom: "કોમન સપ્લાય", vSComWarn: "નીતિ મુજબ સોસાયટીના કોમન મીટરમાંથી ચાર્જિંગની મંજૂરી નથી. કમિટી તમને પોતાના સપ્લાય પર ખસેડવા સંપર્ક કરશે.",
    vInst: "ઇન્સ્ટોલર (ઇલેક્ટ્રિશિયન કે કંપની)", vDate: "લગાવ્યાની તારીખ", vFrom: "સામાન્ય ચાર્જિંગ સમય", vTo: "થી", vUnits: "માસિક યુનિટ (kWh), જો ખબર હોય", vSafety: "સલામતી સાધનો",
    vRccb: "ચાર્જર સર્કિટ પર RCCB / RCD (30 mA)", vEarth: "યોગ્ય અર્થિંગ", vDed: "અલગ સર્કિટ (બીજો લોડ નહીં)", vSafeWarn: "નીતિ મુજબ ત્રણેય સલામતી સાધનો જરૂરી છે. તમે ફોર્મ મોકલી શકો છો; કમિટી માર્ગદર્શન આપશે.",
    vPhotos: "ફોટા (1 થી 4)", vPhotoHint: "ચાર્જર કે સોકેટ, કેબલ રૂટ, અને MCB/RCCB વાળું બોર્ડ", vAddPhoto: "📷 ફોટો ઉમેરો",
    vUnd: "બાંહેધરી", vUndText: "હું પુષ્ટિ કરું છું કે ઉપરની વિગતો સાચી છે. મેં સેરેનિટી સ્પેસ EV ચાર્જિંગ નીતિ વાંચી છે અને તેનું પાલન કરીશ. હું કોમન સપ્લાયમાંથી વીજળી નહીં લઉં, સોસાયટીના ઇલેક્ટ્રિશિયનને તપાસ કરવા દઈશ, નોટિસ સમયમાં ખામી સુધારીશ, અને ચાર્જિંગ દરમિયાન મારા ચાર્જર, વાયરિંગ કે વાહનથી થયેલ નુકસાનની જવાબદારી લઉં છું.",
    vUndOk: "હું આ બાંહેધરી સ્વીકારું છું", vSubmit: "કમિટીને મોકલો", vResubmit: "ફરી કમિટીને મોકલો", vSent: "કમિટીને મોકલ્યું ✓", vEdit: "✏️ સુધારો અને ફરી મોકલો", vWithdraw: "પાછું ખેંચો", vSureW: "આ ફોર્મ પાછું ખેંચવું છે?",
    vNote: "કમિટીની નોંધ", vApp: "ફોર્મ #{n}", vEst: "≈ {u} યુનિટ/મહિને", vHist: "ઇતિહાસ", vBack: "‹ પાછા", vUploading: "ફોટા અપલોડ થાય છે…",
    eVModel: "કૃપા કરીને વાહનની કંપની અને મોડેલ લખો.", eVKw: "કૃપા કરીને ચાર્જરની ક્ષમતા kW માં લખો.", eVDate: "કૃપા કરીને ચાર્જર લગાવ્યાની તારીખ લખો.", eVPhoto: "કૃપા કરીને ઓછામાં ઓછો એક ફોટો ઉમેરો.", eVUnd: "કૃપા કરીને બાંહેધરી સ્વીકારો.", eVPol: "કૃપા કરીને પહેલાં નીતિ વાંચો.",
    vStsubmitted: "કમિટીના નિર્ણયની રાહ", vStchanges: "સુધારા માટે પાછું મોકલ્યું", vStapproved: "મંજૂર", vStrejected: "મંજૂર નથી", vStwithdrawn: "પાછું ખેંચ્યું",
  });
  let D = null, VIEWN = "home", F = null, PH = {};
  const seenKey = () => `evc_policy_seen_${D?.cfg?.policy_version}`;
  const seen = () => { try { return localStorage.getItem(seenKey()) === "1"; } catch (e) { return false; } };
  async function load() { try { const r = await sb.rpc("evc_res_home"); D = r.error ? null : r.data; } catch (e) { D = null; } return D; }
  const open = () => D?.pilot_ok === true;
  const used = () => (D?.mine || []).filter((r) => ["submitted", "changes", "approved"].includes(r.status)).length;
  function go(v) { VIEWN = v || "home"; APP = "evc"; localStorage.setItem("res_app", "evc"); if (VIEWN !== "form") F = null; render(); window.scrollTo({ top: 0 }); }
  const chip = (s) => { const c = { submitted: "#b45309;background:#fef3c7", changes: "#c2410c;background:#ffedd5", approved: "#15803d;background:#dcfce7", rejected: "#b91c1c;background:#fee2e2", withdrawn: "#475569;background:#f1f5f9" }[s];
    return `<span style="display:inline-block;padding:3px 10px;border-radius:99px;font-size:12.5px;font-weight:700;color:${c}">${t("vSt" + s)}</span>`; };
  const dt = (d) => new Date(d).toLocaleDateString(L === "gu" ? "gu-IN" : "en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

  async function render() {
    clearInterval(TICK); setBack();
    if (!D) await load();
    if (!open()) { APP = "home"; localStorage.setItem("res_app", "home"); return CAT?.profile ? openApp("home") : null; }
    document.getElementById("nav").style.display = "none"; app.classList.add("noNav");
    if (VIEWN === "policy") return renderPolicy();
    if (VIEWN === "form") return renderForm();
    const c = D.cfg, full = used() >= c.points_per_flat;
    app.innerHTML = `<div class="rise">
      <div class="card" data-keep style="background:linear-gradient(135deg,#065f46,#0f766e);color:#fff"><div style="font-size:22px;font-weight:800">🔌 ${t("tEvc")}</div>
        <div style="opacity:.85;font-size:13.5px;margin-top:4px">${esc((D.units || []).join(", "))} · ${t("vPoints", { n: c.points_per_flat })} ${c.points_confirmed ? "" : t("vPointsTbc")}</div>
        <div style="margin:10px 0 6px;display:flex;align-items:center;gap:10px"><span class="dig md">${used()}/${c.points_per_flat}</span><div style="flex:1">${UIX.segs(used(), c.points_per_flat, Math.max(4, c.points_per_flat * 2))}</div></div>
        <div style="opacity:.85;font-size:13.5px">${t("vFee", { f: Number(c.inspection_fee).toFixed(0) })} ${Number(c.inspection_fee) ? "" : t("vFeeLater")}</div></div>
      <div class="card"><h2>📖 ${t("vPolicy")}</h2><p class="muted" style="margin:0 0 10px">${t("vPolicyFirst")}</p>
        <button class="btn ${seen() ? "s" : ""}" onclick="Evc.go('policy')">${t("vPolicyRead")}</button>${seen() ? ` <span class="muted">✓ ${t("vPolicyOk")}</span>` : ""}</div>
      <div class="card"><h2>🔌 ${t("vMine")}</h2>${(D.mine || []).length ? D.mine.map(card).join("") : `<p class="muted">${t("vNone")}</p>`}
        ${full ? `<p class="muted" style="margin-top:10px">${t("vLimit", { n: c.points_per_flat })}</p>` : `<button class="btn" style="margin-top:10px;width:100%" onclick="Evc.edit()">${t("vNew")}</button>`}</div></div>`;
  }
  function card(r) {
    return `<div style="border:1px solid var(--line,#e7e5e4);border-radius:14px;padding:12px;margin:10px 0">
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><b>${t("vApp", { n: r.app_no })} · ${esc(r.block)}-${esc(r.flat)}</b>${chip(r.status)}</div>
      ${r.inward_no ? `<div class="apnos">📥 ${t("apIn")} <b>${esc(r.inward_no)}</b>${r.outward_no ? ` · 📤 ${t("apOut")} <b>${esc(r.outward_no)}</b>` : ""}</div>` : ""}
      <div style="margin-top:6px;font-size:14.5px">${esc(EVCH.VT[r.vehicle_type] || "")} · ${esc(r.vehicle_model)}${r.vehicle_no ? ` · ${esc(r.vehicle_no)}` : ""}</div>
      <div class="muted" style="font-size:13.5px">${esc(EVCH.CT[r.charger_type] || "")} · ${Number(r.kw)} kW · ${esc(EVCH.SUP[r.supply] || "")} · ${t("vEst", { u: Math.round(r.est_kwh) })}</div>
      ${r.committee_note ? `<div style="margin-top:8px;background:#fff7ed;border-radius:10px;padding:8px 10px;font-size:14px"><b>${t("vNote")}:</b> ${esc(r.committee_note)}</div>` : ""}
      <details style="margin-top:6px"><summary class="muted" style="font-size:13px">${t("vHist")}</summary>${(r.log || []).map((l) => `<div class="muted" style="font-size:12.5px">${dt(l.at)} · ${esc(t("vSt" + (l.action === "resubmitted" ? "submitted" : l.action)) || l.action)}${l.note ? ` – ${esc(l.note)}` : ""}</div>`).join("")}</details>
      ${["submitted", "changes"].includes(r.status) ? `<div style="display:flex;gap:8px;margin-top:8px"><button class="btn s" onclick="Evc.edit('${r.id}')">${t("vEdit")}</button><button class="btn s" onclick="Evc.withdraw('${r.id}')">${t("vWithdraw")}</button></div>` : ""}
      ${r.status !== "withdrawn" ? `<button class="btn s apprint" data-nobusy onclick="Evc.print('${r.id}')">🖨️ ${t(r.outward_no ? "apPrintL" : "apPrint")}</button>` : ""}</div>`;
  }
  function renderPolicy() {
    const c = D.cfg, toc = EVCH.toc(c.policy_md);
    app.innerHTML = `<div class="rise"><button class="btn s" onclick="Evc.go('home')">${t("vBack")}</button>
      <div class="card" style="margin-top:10px"><div class="muted" style="font-size:12.5px">v${c.policy_version} · ${dt(c.policy_updated_at)}</div>
        ${toc.length ? `<details style="margin:6px 0 10px"><summary><b>Contents</b></summary>${toc.map((h, i) => `<div style="margin:3px 0"><a href="#" onclick="document.getElementById('evc-s${i}')?.scrollIntoView({behavior:'smooth'});return false">${esc(h)}</a></div>`).join("")}</details>` : ""}
        <div class="evc-doc">${EVCH.md(c.policy_md)}</div></div>
      <button class="btn" style="width:100%;margin:6px 0 20px" onclick="Evc.policyDone()">✓ ${t("vPolicyOk")}</button></div>`;
  }
  function policyDone() { try { localStorage.setItem(seenKey(), "1"); } catch (e) {} if (F) { F.policy = true; go("form"); } else go("home"); }

  function edit(id) {
    const r = id ? D.mine.find((x) => x.id === id) : null, u = D.units || [];
    F = r ? { id: r.id, unit: `${r.block}-${r.flat}`, occupant: r.occupant, request_type: r.request_type, vehicle_type: r.vehicle_type, vehicle_model: r.vehicle_model, vehicle_no: r.vehicle_no || "",
              charger_type: r.charger_type, kw: String(Number(r.kw)), supply: r.supply, installer: r.installer || "", installed_on: r.installed_on || "", charge_from: (r.charge_from || "").slice(0, 5),
              charge_to: (r.charge_to || "").slice(0, 5), monthly_units: r.monthly_units ?? "", rccb: r.rccb, earthing: r.earthing, dedicated_circuit: r.dedicated_circuit, photos: [...r.photos], files: [], und: false, note: r.committee_note }
          : { unit: u[0] || "", occupant: "owner", request_type: "existing", vehicle_type: "car", vehicle_model: "", vehicle_no: "", charger_type: "portable", kw: "3.3", supply: "own_meter", installer: "",
              installed_on: "", charge_from: "22:00", charge_to: "06:00", monthly_units: "", rccb: false, earthing: false, dedicated_circuit: false, photos: [], files: [], und: false };
    go("form");
  }
  const val = (id) => document.getElementById(id);
  function grab() {
    if (!F || !val("vfModel")) return;
    for (const [k, id] of [["unit", "vfUnit"], ["vehicle_model", "vfModel"], ["vehicle_no", "vfReg"], ["charger_type", "vfCT"], ["kw", "vfKw"], ["supply", "vfSup"], ["installer", "vfInst"], ["installed_on", "vfDate"], ["charge_from", "vfFrom"], ["charge_to", "vfTo"], ["monthly_units", "vfUnits"], ["vehicle_type", "vfVT"]]) if (val(id)) F[k] = val(id).value;
    for (const [k, id] of [["rccb", "vfRccb"], ["earthing", "vfEarth"], ["dedicated_circuit", "vfDed"], ["und", "vfUnd"]]) if (val(id)) F[k] = val(id).checked;
    F.occupant = document.querySelector("input[name=vfOcc]:checked")?.value || F.occupant; F.request_type = document.querySelector("input[name=vfReq]:checked")?.value || F.request_type;
  }
  function set(k, v) { grab(); F[k] = v; renderForm(); }
  function renderForm() {
    if (!F) return go("home");
    const u = D.units || [], radio = (n, k, opts) => `<div style="display:flex;gap:8px;flex-wrap:wrap">${opts.map(([v, l]) => `<label style="display:flex;gap:6px;align-items:center;border:1px solid var(--line,#e7e5e4);border-radius:12px;padding:8px 12px;font-size:15px;${F[k] === v ? "border-color:#0f766e;background:#f0fdfa" : ""}"><input type="radio" name="${n}" value="${v}" ${F[k] === v ? "checked" : ""} onchange="Evc.set('${k}','${v}')"> ${l}</label>`).join("")}</div>`;
    const sel = (id, k, opts, on = "") => `<select id="${id}" ${on}>${opts.map(([v, l]) => `<option value="${v}" ${String(F[k]) === v ? "selected" : ""}>${l}</option>`).join("")}</select>`;
    const box = (id, k, l) => `<label style="display:flex;gap:8px;align-items:flex-start;margin:6px 0;font-size:15px"><input type="checkbox" id="${id}" ${F[k] ? "checked" : ""} style="width:20px;height:20px;margin-top:2px"> ${l}</label>`;
    const fld = (l, h) => `<div style="margin:12px 0"><label style="display:block;font-weight:700;font-size:14px;margin-bottom:5px">${l}</label>${h}</div>`;
    const pol = F.policy || seen();
    app.innerHTML = `<div class="rise"><button class="btn s" onclick="Evc.go('home')">${t("vBack")}</button>
      <div class="card" style="margin-top:10px"><h2>🔌 ${t("vForm")}</h2>
        ${F.note ? `<div style="background:#fff7ed;border-radius:10px;padding:8px 10px;font-size:14px;margin-bottom:8px"><b>${t("vNote")}:</b> ${esc(F.note)}</div>` : ""}
        ${pol ? "" : `<div style="background:#fef3c7;border-radius:10px;padding:10px;font-size:14px">${t("vPolicyFirst")} <button class="btn s" onclick="Evc.readFromForm()">${t("vPolicyRead")}</button></div>`}
        ${fld(t("vFlat"), sel("vfUnit", "unit", u.map((x) => [x, x])))}
        ${fld(t("vOcc"), radio("vfOcc", "occupant", [["owner", t("vOwner")], ["tenant", t("vTenant")]]))}
        ${fld(t("vReq"), radio("vfReq", "request_type", [["existing", t("vReqOld")], ["new", t("vReqNew")]]))}
        ${fld(t("vVeh"), sel("vfVT", "vehicle_type", [["2w", t("v2w")], ["3w", t("v3w")], ["car", t("vCar")]]))}
        ${fld(t("vModel"), `<input id="vfModel" maxlength="80" placeholder="${esc(t("vModelPh"))}" value="${esc(F.vehicle_model)}">`)}
        ${fld(t("vRegNo"), `<input id="vfReg" maxlength="20" value="${esc(F.vehicle_no)}" style="text-transform:uppercase">`)}
        ${fld(t("vCType"), sel("vfCT", "charger_type", [["portable", t("vCPort")], ["socket", t("vCSock")], ["wallbox_1ph", t("vC1")], ["wallbox_3ph", t("vC3")]], `onchange="Evc.set('charger_type',this.value)"`))}
        ${fld(t("vKw"), `<input id="vfKw" type="number" inputmode="decimal" step="0.1" min="0.5" max="11" value="${esc(F.kw)}"><div class="muted" style="font-size:12.5px;margin-top:4px">${t("vKwHint")}</div>`)}
        ${fld(t("vSup"), sel("vfSup", "supply", [["own_meter", t("vSOwn")], ["sub_meter", t("vSSub")], ["common", t("vSCom")]], `onchange="Evc.set('supply',this.value)"`) + (F.supply === "common" ? `<div style="background:#fee2e2;border-radius:10px;padding:8px 10px;font-size:13.5px;margin-top:6px">${t("vSComWarn")}</div>` : ""))}
        ${fld(t("vInst"), `<input id="vfInst" maxlength="120" value="${esc(F.installer)}">`)}
        ${F.request_type === "existing" ? fld(t("vDate"), `<input id="vfDate" type="date" max="${new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })}" value="${esc(F.installed_on)}">`) : ""}
        ${fld(t("vFrom"), `<div style="display:flex;gap:8px;align-items:center"><input id="vfFrom" type="time" value="${esc(F.charge_from)}"> ${t("vTo")} <input id="vfTo" type="time" value="${esc(F.charge_to)}"></div>`)}
        ${fld(t("vUnits"), `<input id="vfUnits" type="number" inputmode="decimal" min="0" max="3000" value="${esc(F.monthly_units)}">`)}
        ${fld(t("vSafety"), box("vfRccb", "rccb", t("vRccb")) + box("vfEarth", "earthing", t("vEarth")) + box("vfDed", "dedicated_circuit", t("vDed")) + `<div class="muted" style="font-size:12.5px">${t("vSafeWarn")}</div>`)}
        ${fld(t("vPhotos"), `<div class="muted" style="font-size:12.5px;margin-bottom:6px">${t("vPhotoHint")}</div><div id="vfPh" style="display:flex;gap:8px;flex-wrap:wrap">${F.photos.map((p, i) => `<span style="position:relative"><span data-vph="${esc(p)}" style="display:inline-block;width:72px;height:72px;border-radius:10px;background:#f1f5f9"></span><button onclick="Evc.dropPhoto('p',${i})" style="position:absolute;top:-6px;right:-6px;border:0;border-radius:50%;width:22px;height:22px;background:#ef4444;color:#fff">×</button></span>`).join("")}${F.files.map((f, i) => `<span style="position:relative"><img src="${f.url}" style="width:72px;height:72px;object-fit:cover;border-radius:10px"><button onclick="Evc.dropPhoto('f',${i})" style="position:absolute;top:-6px;right:-6px;border:0;border-radius:50%;width:22px;height:22px;background:#ef4444;color:#fff">×</button></span>`).join("")}</div>
          ${F.photos.length + F.files.length < 4 ? `<label class="btn s" style="display:inline-block;margin-top:8px">${t("vAddPhoto")}<input type="file" accept="image/*" style="display:none" onchange="Evc.addPhoto(this.files[0]);this.value=''"></label>` : ""}`)}
        ${fld(t("vUnd"), `<div style="background:#f8fafc;border-radius:10px;padding:10px;font-size:13.5px">${t("vUndText")}</div>${box("vfUnd", "und", t("vUndOk"))}`)}
        <div style="font-size:13.5px;margin:8px 0" class="muted">${t("vFee", { f: Number(D.cfg.inspection_fee).toFixed(0) })} ${Number(D.cfg.inspection_fee) ? "" : t("vFeeLater")}</div>
        <button class="btn" id="vfGo" style="width:100%" onclick="Evc.submit()" ${pol ? "" : "disabled"}>${F.id ? t("vResubmit") : t("vSubmit")}</button></div></div>`;
    photos();
  }
  async function photos() {
    for (const el of document.querySelectorAll("[data-vph]")) {
      const p = el.dataset.vph; if (!PH[p]) { const { data } = await sb.storage.from("evc").createSignedUrl(p, 3600); PH[p] = data?.signedUrl || ""; }
      if (PH[p]) el.outerHTML = `<img src="${PH[p]}" style="width:72px;height:72px;object-fit:cover;border-radius:10px">`;
    }
  }
  function readFromForm() { grab(); VIEWN = "policy"; render(); window.scrollTo({ top: 0 }); }
  function addPhoto(f) { if (!f) return; grab(); F.files.push({ file: f, url: URL.createObjectURL(f) }); renderForm(); }
  function dropPhoto(k, i) { grab(); if (k === "p") F.photos.splice(i, 1); else { URL.revokeObjectURL(F.files[i].url); F.files.splice(i, 1); } renderForm(); }
  async function submit() {
    grab();
    if (!(F.policy || seen())) return toast(t("eVPol"), "err");
    if ((F.vehicle_model || "").trim().length < 2) { val("vfModel")?.focus(); return toast(t("eVModel"), "err"); }
    if (!(Number(F.kw) > 0)) { val("vfKw")?.focus(); return toast(t("eVKw"), "err"); }
    if (F.request_type === "existing" && !F.installed_on) { val("vfDate")?.focus(); return toast(t("eVDate"), "err"); }
    if (F.photos.length + F.files.length < 1) return toast(t("eVPhoto"), "err");
    if (!F.und) return toast(t("eVUnd"), "err");
    const btn = val("vfGo"); if (btn) btn.disabled = true;
    try {
      if (F.files.length) {
        toast(t("vUploading"));
        const { data: { user } } = await sb.auth.getUser();
        for (const f of [...F.files]) {
          const blob = await shrink(f.file), path = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
          const up = await sb.storage.from("evc").upload(path, blob, { contentType: "image/jpeg", upsert: false });
          if (up.error) throw up.error;
          F.photos.push(path); URL.revokeObjectURL(f.url); F.files.splice(F.files.indexOf(f), 1);
        }
      }
      const [block, flat] = String(F.unit).split("-");
      const { error } = await sb.rpc("evc_submit", { p: { id: F.id || null, block, flat, occupant: F.occupant, request_type: F.request_type, vehicle_type: F.vehicle_type, vehicle_model: F.vehicle_model,
        vehicle_no: F.vehicle_no, charger_type: F.charger_type, kw: String(F.kw), supply: F.supply, installer: F.installer, installed_on: F.request_type === "existing" ? F.installed_on : "",
        charge_from: F.charge_from, charge_to: F.charge_to, monthly_units: F.monthly_units === "" ? "" : String(F.monthly_units), rccb: F.rccb, earthing: F.earthing, dedicated_circuit: F.dedicated_circuit,
        photos: F.photos, undertaking: F.und, policy_version: D.cfg.policy_version } });
      if (error) throw error;
      F = null; await load(); toast(t("vSent")); go("home");
    } catch (e) { if (btn) btn.disabled = false; toast(E(e), "err"); }
  }
  async function withdraw(id) { if (!confirm(t("vSureW"))) return; const { error } = await sb.rpc("evc_withdraw", { p_id: id }); if (error) return toast(E(error), "err"); await load(); render(); }
  const print = (id) => { const r = (D?.mine || []).find((x) => x.id === id); if (r) AppPrint.ev(r); };
  const sentBack = () => (D?.mine || []).filter((r) => r.status === "changes");
  const openCount = () => (D?.mine || []).filter((r) => ["submitted", "changes"].includes(r.status)).length;
  return { load, open, go, render, edit, set, submit, withdraw, addPhoto, dropPhoto, policyDone, readFromForm, print, sentBack, openCount };
})();
