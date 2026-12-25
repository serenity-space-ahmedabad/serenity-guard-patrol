// Serenity Society Management — My flat (residents core, part b; pilot flats, module switch "residents")
// Join a flat or confirm my role (owner → committee; tenant / family → owner, then committee), approve my tenant / family,
// move-in / move-out requests, and a unit switcher when one login holds several flats.
const MyFlat = (() => {
  Object.assign(TX.en, {
    tMyFlat: "My flat", tMyFlatSub: "Members, approvals and move-in / move-out", mfIntro: "Your flat's members, requests to join, and move-in / move-out bookings. The committee approves each step.",
    mfUnit: "Flat", mfSwitch: "You are in several flats – choose one", mfReqd: "Required", mfFix: "Please correct the {n} field(s) marked in red.", mfBack: "‹ Back",
    mfRoleT: "Confirm your role in {u}", mfRoleTxt: "Tell the committee how you live in {u}. Until it is approved you keep using the app as now.", mfLater: "Later",
    mfJoinT: "Join a flat", mfJoinBtn: "➕ Join another flat", mfJoinInfo: "Owners are approved by the committee. Tenants and family are approved first by an owner of the flat in the app, then by the committee.",
    mfBlock: "Block / shop", mfFlatNo: "Flat / shop no.", mfRole: "I am the", mfR: { owner: "Owner", tenant: "Tenant", family: "Family member" }, mfRel: "Relation", mfRelInfo: "Your relation to the owner, e.g. Self, Spouse, Son, Daughter, Father, Co-owner. Tenants choose Tenant.",
    mfRels: ["Self", "Spouse", "Son", "Daughter", "Father", "Mother", "Brother", "Sister", "Co-owner", "Tenant", "Other"],
    mfNote: "Note for the approver (optional)", mfNotePh: "e.g. Rent agreement from 1-Jan; I am Rakesh Shah's son", mfSend: "Send for approval", mfSending: "Sending…",
    mfSentOwner: "Sent ✓ An owner of {u} approves first, then the committee.", mfSentFam: "Sent ✓ An owner of {u} or the committee will approve it – whoever answers first.", mfSentComm: "Sent ✓ The committee will approve it.",
    mfReqT: "My requests", mfStage: { owner: "Waiting for the owner", committee: "Waiting for the committee", approved: "Approved", rejected: "Not approved", cancelled: "Cancelled" },
    mfCancel: "Cancel", mfCancelled: "Cancelled ✓", mfApproveT: "Approve members of your flat", mfApproveInfo: "Only approve people you know. After you approve, the committee checks it too (unless the committee has set owner-only approval).",
    mfAsks: "{n} asks to join {u} as {r} ({rel})", mfYes: "✓ Approve", mfNo: "✗ Not approve", mfWhy: "Why not? (they will see this)", mfWhyPh: "e.g. I do not know this person", mfDone: "Done ✓",
    mfPeopleT: "Members of {u}", mfMe: "you", mfNotJoined: "not in the app yet", mfDues: "Dues pending for {u}: ₹{a}",
    mfMovesT: "Move-in / move-out", mfMoveBtn: "🚚 Book a move", mfMoveInfo: "Book the lift and gate for shifting. The committee approves; the guard sees approved moves on the gate screen. On the move-out date, people leaving lose this flat's app access (their login stays).",
    mfKind: "Type", mfK: { in: "Move-in", out: "Move-out" }, mfDate: "Date", mfSlot: "Time slot", mfLab: "Number of labourers", mfVeh: "Vehicle", mfVehPh: "e.g. Tempo GJ01AB1234",
    mfNames: "Who is moving in", mfNamesPh: "e.g. Rakesh Shah and family (4)", mfAsTen: "A tenant is moving in", mfAsTenInfo: "A tenant's move-in needs the owner's NOC for rent (📝 Applications) or a rent agreement recorded by the committee.",
    mfLeaving: "Who is leaving", mfLeavingInfo: "Tick tenants or family members who leave. Their access to this flat ends on the move-out date. Owners stay owners – a sale goes through an NOC.",
    mfNoneLeaving: "Nobody leaves for good (only goods are shifted)", mfMoveSent: "Sent ✓ The committee will approve it.", mfWarnDues: "Dues of ₹{a} are pending. The committee approves a move-out after dues are cleared.",
    mfWarnNoc: "No NOC for rent or rent agreement found yet. The committee can approve after it is added.", mfMS: { pending: "Waiting for approval", approved: "Approved", rejected: "Not approved", cancelled: "Cancelled", done: "Completed at the gate" },
    mfNoMoves: "No moves booked.", mfStatusT: "Status", mfTo: "to",
    fMfUnit: "Please choose your block and flat number.", fMfRole: "Please choose owner, tenant or family member.", fMfRel: "Please choose your relation.", fMfKind: "Please choose move-in or move-out.",
    fMfDate: "Please choose the date (today or later).", fMfDateFar: "Moves can be booked up to {n} days ahead.", fMfBlocked: "Moves are not allowed on this date. Please choose another date.",
    fMfSlot: "Please choose a time slot.", fMfLab: "Number of labourers must be between 0 and {n}.", fMfNames: "Please write who is moving in.", fMfWhy: "Please write the reason (at least 5 letters).",
  });
  Object.assign(TX.gu, {
    tMyFlat: "મારો ફ્લેટ", tMyFlatSub: "સભ્યો, મંજૂરી અને આવવું / ખાલી કરવું", mfIntro: "આપના ફ્લેટના સભ્યો, જોડાવાની વિનંતી અને આવવા / ખાલી કરવાનું બુકિંગ. દરેક પગલું કમિટી મંજૂર કરે છે.",
    mfUnit: "ફ્લેટ", mfSwitch: "આપ એકથી વધુ ફ્લેટમાં છો – એક પસંદ કરો", mfReqd: "જરૂરી", mfFix: "કૃપા કરીને લાલ નિશાનવાળા {n} ખાના સુધારો.", mfBack: "‹ પાછા",
    mfRoleT: "{u} માં આપની ભૂમિકા જણાવો", mfRoleTxt: "આપ {u} માં કઈ રીતે રહો છો તે કમિટીને જણાવો. મંજૂરી સુધી આપ હાલની જેમ એપ વાપરી શકો છો.", mfLater: "પછી",
    mfJoinT: "ફ્લેટમાં જોડાઓ", mfJoinBtn: "➕ બીજા ફ્લેટમાં જોડાઓ", mfJoinInfo: "માલિકને કમિટી મંજૂર કરે છે. ભાડૂત અને પરિવારજનને પહેલા ફ્લેટના માલિક એપમાં મંજૂર કરે છે, પછી કમિટી.",
    mfBlock: "બ્લોક / દુકાન", mfFlatNo: "ફ્લેટ / દુકાન નં.", mfRole: "હું છું", mfR: { owner: "માલિક", tenant: "ભાડૂત", family: "પરિવારજન" }, mfRel: "સંબંધ", mfRelInfo: "માલિક સાથે આપનો સંબંધ, દા.ત. પોતે, પતિ/પત્ની, પુત્ર, પુત્રી, પિતા, સહ-માલિક. ભાડૂત 'ભાડૂત' પસંદ કરે.",
    mfRels: ["પોતે", "પતિ / પત્ની", "પુત્ર", "પુત્રી", "પિતા", "માતા", "ભાઈ", "બહેન", "સહ-માલિક", "ભાડૂત", "અન્ય"],
    mfNote: "મંજૂર કરનાર માટે નોંધ (વૈકલ્પિક)", mfNotePh: "દા.ત. 1-જાન્યુઆરીથી ભાડા કરાર; હું રાકેશ શાહનો પુત્ર છું", mfSend: "મંજૂરી માટે મોકલો", mfSending: "મોકલાય છે…",
    mfSentOwner: "મોકલ્યું ✓ પહેલા {u} ના માલિક મંજૂર કરશે, પછી કમિટી.", mfSentFam: "મોકલ્યું ✓ {u} ના માલિક અથવા કમિટી – જે પહેલા જુએ તે મંજૂર કરશે.", mfSentComm: "મોકલ્યું ✓ કમિટી મંજૂર કરશે.",
    mfReqT: "મારી વિનંતીઓ", mfStage: { owner: "માલિકની મંજૂરી બાકી", committee: "કમિટીની મંજૂરી બાકી", approved: "મંજૂર", rejected: "નામંજૂર", cancelled: "રદ" },
    mfCancel: "રદ કરો", mfCancelled: "રદ ✓", mfApproveT: "આપના ફ્લેટના સભ્યોને મંજૂરી આપો", mfApproveInfo: "ફક્ત ઓળખીતી વ્યક્તિને મંજૂરી આપો. આપની મંજૂરી પછી કમિટી પણ તપાસે છે (કમિટીએ ફક્ત-માલિક મંજૂરી રાખી હોય તો નહીં).",
    mfAsks: "{n} {u} માં {r} ({rel}) તરીકે જોડાવા માંગે છે", mfYes: "✓ મંજૂર", mfNo: "✗ નામંજૂર", mfWhy: "કેમ નહીં? (તેમને દેખાશે)", mfWhyPh: "દા.ત. હું આ વ્યક્તિને ઓળખતો નથી", mfDone: "થઈ ગયું ✓",
    mfPeopleT: "{u} ના સભ્યો", mfMe: "આપ", mfNotJoined: "હજી એપમાં નથી", mfDues: "{u} નું બાકી લેણું: ₹{a}",
    mfMovesT: "આવવું / ખાલી કરવું", mfMoveBtn: "🚚 બુક કરો", mfMoveInfo: "સામાન ખસેડવા માટે લિફ્ટ અને ગેટ બુક કરો. કમિટી મંજૂર કરે છે; ગાર્ડ ગેટ સ્ક્રીન પર મંજૂર બુકિંગ જુએ છે. ખાલી કરવાની તારીખે જનારાઓની આ ફ્લેટની એપ ઍક્સેસ પૂરી થાય છે (લૉગિન રહે છે).",
    mfKind: "પ્રકાર", mfK: { in: "રહેવા આવવું", out: "ખાલી કરવું" }, mfDate: "તારીખ", mfSlot: "સમય", mfLab: "મજૂરોની સંખ્યા", mfVeh: "વાહન", mfVehPh: "દા.ત. ટેમ્પો GJ01AB1234",
    mfNames: "કોણ રહેવા આવે છે", mfNamesPh: "દા.ત. રાકેશ શાહ અને પરિવાર (4)", mfAsTen: "ભાડૂત રહેવા આવે છે", mfAsTenInfo: "ભાડૂતના આગમન માટે માલિકનું ભાડા માટેનું NOC (📝 અરજીઓ) અથવા કમિટીએ નોંધેલ ભાડા કરાર જરૂરી છે.",
    mfLeaving: "કોણ જાય છે", mfLeavingInfo: "જતા ભાડૂત કે પરિવારજન પસંદ કરો. ખાલી કરવાની તારીખે તેમની આ ફ્લેટની ઍક્સેસ પૂરી થશે. માલિક માલિક જ રહે છે – વેચાણ NOC દ્વારા થાય છે.",
    mfNoneLeaving: "કોઈ કાયમ માટે જતું નથી (ફક્ત સામાન)", mfMoveSent: "મોકલ્યું ✓ કમિટી મંજૂર કરશે.", mfWarnDues: "₹{a} લેણું બાકી છે. લેણું ભરાયા પછી કમિટી ખાલી કરવાની મંજૂરી આપે છે.",
    mfWarnNoc: "ભાડા માટેનું NOC કે ભાડા કરાર હજી મળ્યો નથી. તે ઉમેરાયા પછી કમિટી મંજૂર કરી શકે.", mfMS: { pending: "મંજૂરી બાકી", approved: "મંજૂર", rejected: "નામંજૂર", cancelled: "રદ", done: "ગેટ પર પૂર્ણ" },
    mfNoMoves: "કોઈ બુકિંગ નથી.", mfStatusT: "સ્થિતિ", mfTo: "થી",
    fMfUnit: "કૃપા કરીને આપનો બ્લોક અને ફ્લેટ નંબર પસંદ કરો.", fMfRole: "કૃપા કરીને માલિક, ભાડૂત કે પરિવારજન પસંદ કરો.", fMfRel: "કૃપા કરીને આપનો સંબંધ પસંદ કરો.", fMfKind: "કૃપા કરીને આવવું કે ખાલી કરવું પસંદ કરો.",
    fMfDate: "કૃપા કરીને તારીખ પસંદ કરો (આજ કે પછીની).", fMfDateFar: "વધુમાં વધુ {n} દિવસ આગળ બુક કરી શકાય.", fMfBlocked: "આ તારીખે મંજૂરી નથી. બીજી તારીખ પસંદ કરો.",
    fMfSlot: "કૃપા કરીને સમય પસંદ કરો.", fMfLab: "મજૂરોની સંખ્યા 0 થી {n} વચ્ચે હોવી જોઈએ.", fMfNames: "કૃપા કરીને કોણ રહેવા આવે છે તે લખો.", fMfWhy: "કૃપા કરીને કારણ લખો (ઓછામાં ઓછા 5 અક્ષર).",
  });
  // server checks in Gujarati (English shows the server's own sentence)
  Object.assign(SSPERR.X.gu, {
    rjUnit: "કૃપા કરીને આપનો બ્લોક અને ફ્લેટ / દુકાન નંબર પસંદ કરો.", rjPilot: "એપમાં ફ્લેટમાં જોડાવાનું હાલ થોડા ફ્લેટ સાથે ચકાસાય છે. કૃપા કરીને કમિટીનો સંપર્ક કરો.",
    rjRole: "કૃપા કરીને માલિક, ભાડૂત કે પરિવારજન પસંદ કરો.", rjRelation: "કૃપા કરીને આપનો સંબંધ પસંદ કરો.", rjAlready: "આપ આ ફ્લેટના મંજૂર સભ્ય છો.", rjDup: "આ ફ્લેટ માટે આપની વિનંતી મંજૂરી માટે બાકી છે.",
    rjMax: "એક લૉગિનમાં વધુમાં વધુ 5 ફ્લેટ. કમિટીનો સંપર્ક કરો.", rjReason: "કૃપા કરીને કારણ લખો (ઓછામાં ઓછા 5 અક્ષર).", rjGone: "આ વિનંતીનો નિર્ણય થઈ ગયો છે – પેજ રિફ્રેશ કરો.",
    rmKind: "કૃપા કરીને આવવું કે ખાલી કરવું પસંદ કરો.", rmDate: "તારીખ તપાસો: આજ કે પછીની, મંજૂર દિવસોમાં.", rmSlot: "કૃપા કરીને સમય પસંદ કરો.", rmLab: "મજૂરોની સંખ્યા તપાસો.",
    rmVeh: "વાહનની વિગત ટૂંકી રાખો (40 અક્ષર સુધી).", rmNames: "કૃપા કરીને કોણ રહેવા આવે છે તે લખો.", rmPeople: "ફક્ત ભાડૂત કે પરિવારજનને જનાર તરીકે પસંદ કરી શકાય. માલિક માલિક જ રહે છે.",
    rmDup: "આ તારીખે આ ફ્લેટની વિનંતી પહેલેથી છે.", rmGone: "આ બુકિંગ હવે બદલી શકાતું નથી – કમિટીનો સંપર્ક કરો.", rmNote: "નોંધ ટૂંકી રાખો (300 અક્ષર સુધી).", rjNote: "નોંધ ટૂંકી રાખો (300 અક્ષર સુધી).",
  });
  const FIELD = { rjUnit: "unit", rjPilot: "unit", rjRole: "role", rjRelation: "relation", rjNote: "note", rjAlready: "unit", rjDup: "unit", rmKind: "kind", rmDate: "date", rmSlot: "slot", rmLab: "lab", rmVeh: "veh", rmNames: "names", rmPeople: "people", rmNote: "note", rmDup: "date" };
  let D = null, VIEW = "home", F = {}, ERR = {}, LATER = false, BUSY = false;
  const fd = (d) => (d ? new Date(String(d).length === 10 ? d + "T00:00:00" : d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "");
  const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const addDays = (n) => { const d = new Date(today() + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const rs = (k) => t("mfR")[k] || k;
  try { LATER = sessionStorage.getItem("mf_later") === "1"; } catch (_) {}
  async function load() { try { const r = await sb.rpc("res_res_home"); D = r.error ? null : r.data; } catch (_) { D = null; } return D; }
  const open = () => D?.pilot_ok === true;
  const members = () => (D?.units || []).filter((u) => u.state === "member");
  const roleNeeded = () => (D?.units || []).filter((u) => u.state === "role_needed" && u.pilot);
  const needs = () => (D?.to_approve || []).length + (LATER ? 0 : roleNeeded().length);
  function unit() { const m = members(); let u = null; try { u = localStorage.getItem("res_unit"); } catch (_) {} return m.find((x) => x.unit === u) || m[0] || null; }
  function pick(u) { try { localStorage.setItem("res_unit", u); } catch (_) {} render(); }
  function later() { LATER = true; try { sessionStorage.setItem("mf_later", "1"); } catch (_) {} if (APP === "home") renderHome(); else render(); }
  // home banner: asked once per sign-in until the role is sent
  function banner() {
    if (!open() || LATER) return ""; const r = roleNeeded()[0]; if (!r) return "";
    return `<div class="card" role="status" style="border:2px solid #f59e0b"><b>🏠 ${t("mfRoleT", { u: esc(r.unit) })}</b><div class="muted" style="font-size:13.5px;margin-top:4px">${t("mfRoleTxt", { u: esc(r.unit) })}</div>
      <div class="row" style="gap:8px;margin-top:10px"><button class="btn" onclick="MyFlat.go('role','${esc(r.unit)}')">${t("mfSend")}</button><button class="btn s" onclick="MyFlat.later()">${t("mfLater")}</button></div></div>`;
  }
  function go(v, u) {
    APP = "myflat"; localStorage.setItem("res_app", "myflat"); VIEW = v || "home"; ERR = {};
    if (VIEW === "role") F = { unit: u || roleNeeded()[0]?.unit || "", role: "", relation: "", note: "" };
    if (VIEW === "join") F = { block: "", flat: "", role: "", relation: "", note: "" };
    if (VIEW === "move") F = { kind: "", on_date: "", slot: "", labourers: "0", vehicle: "", names: "", as_tenant: false, people: [], note: "" };
    render(); window.scrollTo({ top: 0 });
  }
  const er = (k) => (ERR[k] ? `<div class="ferr" role="alert">⚠ ${esc(ERR[k])}</div>` : "");
  const inv = (k) => (ERR[k] ? ' class="inv" aria-invalid="true"' : "");
  const sumErr = () => (Object.keys(ERR).length ? `<div class="vbav bad" role="alert">⚠ ${t("mfFix", { n: Object.keys(ERR).length })}</div>` : "");
  const head = (title, info) => `<button class="btn s" onclick="MyFlat.go()">${t("mfBack")}</button><div class="card" id="mf_form" style="margin-top:10px"><h3>${title} ${info ? UIInfo.i(info) : ""}</h3><p class="muted" style="font-size:12.5px;margin:0 0 6px"><span class="req">*</span> = ${t("mfReqd")}</p>${sumErr()}`;
  const chips = (name, list, cur, on) => `<div class="chipsrow ${ERR[name] ? "inv" : ""}" role="radiogroup">${list.map(([k, l]) => `<button type="button" role="radio" aria-checked="${cur === k}" class="chipbtn ${cur === k ? "on" : ""}" onclick="${on}'${k}')">${l}</button>`).join("")}</div>`;
  function roleFields() {
    return `<div id="mf_role" style="margin-top:10px"><label>${t("mfRole")} ${UIInfo.req()} ${UIInfo.i(t("mfJoinInfo"))}</label>${chips("role", ["owner", "tenant", "family"].map((k) => [k, rs(k)]), F.role, "MyFlat.set('role',")}${er("role")}</div>
      <div id="mf_relation" style="margin-top:10px"><label for="mfRel">${t("mfRel")} ${UIInfo.req()} ${UIInfo.i(t("mfRelInfo"))}</label><select id="mfRel"${inv("relation")}><option value="">–</option>${TX.en.mfRels.map((r, i) => `<option value="${r}" ${F.relation === r ? "selected" : ""}>${t("mfRels")[i]}</option>`).join("")}</select>${er("relation")}</div>
      <div id="mf_note" style="margin-top:10px"><label for="mfNote">${t("mfNote")}</label><textarea id="mfNote" rows="2" maxlength="300" placeholder="${esc(t("mfNotePh"))}"${inv("note")}>${esc(F.note)}</textarea>${er("note")}</div>`;
  }
  function keep() { const g = (id) => document.getElementById(id); if (g("mfRel")) F.relation = g("mfRel").value; if (g("mfNote")) F.note = g("mfNote").value;
    if (g("mfB")) F.block = g("mfB").value; if (g("mfF")) F.flat = g("mfF").value; if (g("mfDate")) F.on_date = g("mfDate").value; if (g("mfLab")) F.labourers = g("mfLab").value;
    if (g("mfVeh")) F.vehicle = g("mfVeh").value; if (g("mfNames")) F.names = g("mfNames").value; if (g("mfTen")) F.as_tenant = g("mfTen").checked;
    if (document.querySelector("[name=mfPpl]")) F.people = [...document.querySelectorAll("[name=mfPpl]:checked")].map((x) => x.value); }
  function set(k, v) { keep(); F[k] = v; delete ERR[k]; render(); }
  function blockFlat() {
    const bl = [...new Set((FLATS || []).map((f) => f.block))].sort((a, b) => (a === "SHOP") - (b === "SHOP") || a.localeCompare(b));
    const fl = (FLATS || []).filter((f) => f.block === F.block).map((f) => f.flat).sort((a, b) => a - b);
    return `<div class="g2" id="mf_unit"><div><label for="mfB">${t("mfBlock")} ${UIInfo.req()}</label><select id="mfB" onchange="MyFlat.set('block',this.value)"${inv("unit")}><option value="">–</option>${bl.map((b) => `<option value="${b}" ${F.block === b ? "selected" : ""}>${b === "SHOP" ? "Shop" : b}</option>`).join("")}</select></div>
      <div><label for="mfF">${t("mfFlatNo")} ${UIInfo.req()}</label><select id="mfF"${inv("unit")}><option value="">–</option>${fl.map((f) => `<option ${F.flat === f ? "selected" : ""}>${f}</option>`).join("")}</select></div></div>${er("unit")}`;
  }
  function stageChip(s) { const c = { approved: "ok", rejected: "bad", cancelled: "off" }[s] ?? "pend"; return `<span class="st ${c}">${(t("mfStage")[s] || s)}</span>`; }
  function moveChip(s) { const c = { approved: "ok", done: "ok", rejected: "bad", cancelled: "off" }[s] ?? "pend"; return `<span class="st ${c}">${(t("mfMS")[s] || s)}</span>`; }
  async function render() {
    clearInterval(TICK); setBack();
    if (!D) await load();
    if (!open()) { APP = "home"; localStorage.setItem("res_app", "home"); return CAT?.profile ? openApp("home") : null; }
    document.getElementById("nav").style.display = "none"; app.classList.add("noNav");
    if (VIEW === "role") return renderRole();
    if (VIEW === "join") return renderJoin();
    if (VIEW === "move") return renderMove();
    const u = unit(), ms = members();
    const sw = ms.length > 1 ? `<div class="card"><div class="muted" style="font-size:12.5px">${t("mfSwitch")}</div><div class="chipsrow" role="tablist" style="margin-top:6px">${ms.map((m) => `<button type="button" role="tab" aria-selected="${m.unit === u?.unit}" class="chipbtn ${m.unit === u?.unit ? "on" : ""}" onclick="MyFlat.pick('${esc(m.unit)}')">${esc(m.unit)} · ${rs(m.role)}</button>`).join("")}</div></div>` : "";
    const ppl = u ? (D.people || []).filter((p) => p.unit === u.unit) : [];
    const mv = u ? (D.moves || []).filter((m) => m.unit === u.unit) : [];
    const due = u && Number(D.dues?.[u.unit]) > 0 ? `<div class="vbav bad" style="margin-top:8px">💳 ${t("mfDues", { u: esc(u.unit), a: Number(D.dues[u.unit]).toLocaleString("en-IN") })}</div>` : "";
    app.innerHTML = `<div class="rise"><div class="card" data-keep style="background:linear-gradient(135deg,#0f766e,#1e3a8a);color:#fff"><div style="font-size:22px;font-weight:800">🏠 ${t("tMyFlat")}${u ? " · " + esc(u.unit) : ""}</div><div style="opacity:.9;font-size:13.5px;margin-top:6px">${t("mfIntro")}</div></div>
      ${sw}${roleNeeded().map((r) => `<div class="card" style="border:2px solid #f59e0b"><b>${t("mfRoleT", { u: esc(r.unit) })}</b><div class="muted" style="font-size:13.5px;margin-top:4px">${t("mfRoleTxt", { u: esc(r.unit) })}</div><button class="btn" style="margin-top:8px" onclick="MyFlat.go('role','${esc(r.unit)}')">${t("mfSend")}</button></div>`).join("")}
      ${(D.to_approve || []).length ? `<div class="card"><h3>✅ ${t("mfApproveT")} ${UIInfo.i(t("mfApproveInfo"))}</h3>${D.to_approve.map((r) => `<div style="border-top:1px solid var(--line,#e7e5e4);padding:10px 0">
          <div>${t("mfAsks", { n: `<b>${esc(r.name)}</b>`, u: esc(r.unit), r: rs(r.role), rel: esc(r.relation) })}</div>${r.note ? `<div class="muted" style="font-size:13px">“${esc(r.note)}”</div>` : ""}
          <div class="muted" style="font-size:12.5px">📱 ${esc(r.mobile || "")} · ${fd(r.created_at)}</div>
          <div id="mf_why_${r.id}" style="margin-top:6px"><label for="mfWhy_${r.id}" style="font-size:13px">${t("mfWhy")}</label><input id="mfWhy_${r.id}" maxlength="200" placeholder="${esc(t("mfWhyPh"))}"${ERR["why_" + r.id] ? ' class="inv" aria-invalid="true"' : ""}>${er("why_" + r.id)}</div>
          <div class="row" style="gap:8px;margin-top:8px"><button class="btn" onclick="MyFlat.decide('${r.id}',true)">${t("mfYes")}</button><button class="btn s" onclick="MyFlat.decide('${r.id}',false)">${t("mfNo")}</button></div></div>`).join("")}</div>` : ""}
      ${u ? `<div class="card"><h3>👪 ${t("mfPeopleT", { u: esc(u.unit) })}</h3>${due}${ppl.map((p) => `<div style="padding:6px 0;border-top:1px solid var(--line,#e7e5e4)"><b>${esc(p.name)}</b>${p.me ? ` <span class="st info">${t("mfMe")}</span>` : ""} <span class="muted" style="font-size:13px">· ${rs(p.role)} · ${esc(p.relation || "")}${p.joined ? "" : " · " + t("mfNotJoined")}</span></div>`).join("")}</div>
        <div class="card"><h3>🚚 ${t("mfMovesT")} ${UIInfo.i(t("mfMoveInfo"))}</h3><button class="btn" style="width:100%" onclick="MyFlat.go('move')">${t("mfMoveBtn")}</button>
          ${mv.length ? mv.map((m) => `<div style="border-top:1px solid var(--line,#e7e5e4);padding:8px 0;margin-top:6px"><b>${t("mfK")[m.kind]}</b> · ${fd(m.on_date)} · ${esc(m.slot_txt || m.slot)} ${moveChip(m.status)}
              <div class="muted" style="font-size:13px">${m.kind === "in" ? esc(m.names || "") : (m.leaving || []).map((x) => esc(x.name)).join(", ") || t("mfNoneLeaving")}${m.labourers ? " · 👷 " + m.labourers : ""}${m.vehicle ? " · 🚚 " + esc(m.vehicle) : ""}</div>
              ${m.reason ? `<div class="muted" style="font-size:13px">“${esc(m.reason)}”</div>` : ""}${["pending", "approved"].includes(m.status) && !m.access_ended_at && m.on_date >= today() ? `<button class="btn s sm" style="margin-top:4px" onclick="MyFlat.cancelMove('${m.id}')">${t("mfCancel")}</button>` : ""}</div>`).join("") : `<p class="muted" style="margin-top:8px">${t("mfNoMoves")}</p>`}</div>` : ""}
      ${(D.requests || []).length ? `<div class="card"><h3>📨 ${t("mfReqT")}</h3>${D.requests.map((r) => `<div style="border-top:1px solid var(--line,#e7e5e4);padding:8px 0"><b>${esc(r.unit)}</b> · ${rs(r.role)} ${stageChip(r.stage)}
          <div class="muted" style="font-size:13px">${fd(r.created_at)}${r.owner_by_name ? " · ✓ " + esc(r.owner_by_name) : ""}${r.reason ? " · “" + esc(r.reason) + "”" : ""}</div>
          ${["owner", "committee"].includes(r.stage) ? `<button class="btn s sm" style="margin-top:4px" onclick="MyFlat.cancelReq('${r.id}')">${t("mfCancel")}</button>` : ""}</div>`).join("")}</div>` : ""}
      <button class="btn s" style="width:100%" onclick="MyFlat.go('join')">${t("mfJoinBtn")}</button></div>`;
  }
  function renderRole() { app.innerHTML = `<div class="rise">${head(t("mfRoleT", { u: esc(F.unit) }), t("mfJoinInfo"))}<p class="muted" style="font-size:13.5px">${t("mfRoleTxt", { u: esc(F.unit) })}</p>${roleFields()}
      <button class="btn" id="mfGo" style="width:100%;margin-top:12px" onclick="MyFlat.sendJoin()">${t("mfSend")}</button></div></div>`; }
  function renderJoin() { app.innerHTML = `<div class="rise">${head("➕ " + t("mfJoinT"), t("mfJoinInfo"))}${blockFlat()}${roleFields()}
      <button class="btn" id="mfGo" style="width:100%;margin-top:12px" onclick="MyFlat.sendJoin()">${t("mfSend")}</button></div></div>`; }
  function renderMove() {
    const u = unit(), c = D.cfg || {}, slots = (c.slots || []).map((s) => [s.k, `${s.from}–${s.to}`]);
    const ppl = (D.people || []).filter((p) => p.unit === u?.unit && ["tenant", "family"].includes(p.role));
    app.innerHTML = `<div class="rise">${head("🚚 " + t("mfMovesT") + " · " + esc(u?.unit || ""), t("mfMoveInfo"))}
      <div id="mf_kind"><label>${t("mfKind")} ${UIInfo.req()}</label>${chips("kind", [["in", t("mfK").in], ["out", t("mfK").out]], F.kind, "MyFlat.set('kind',")}${er("kind")}</div>
      <div class="g2" style="margin-top:10px"><div id="mf_date"><label for="mfDate">${t("mfDate")} ${UIInfo.req()}</label><input id="mfDate" type="date" min="${today()}" max="${addDays(c.days_ahead || 90)}" value="${esc(F.on_date)}"${inv("date")}>${er("date")}</div>
        <div id="mf_lab"><label for="mfLab">${t("mfLab")}</label><input id="mfLab" type="number" inputmode="numeric" min="0" max="${c.max_labourers ?? 20}" value="${esc(F.labourers)}"${inv("lab")}>${er("lab")}</div></div>
      <div id="mf_slot" style="margin-top:10px"><label>${t("mfSlot")} ${UIInfo.req()}</label>${chips("slot", slots, F.slot, "MyFlat.set('slot',")}${er("slot")}</div>
      <div id="mf_veh" style="margin-top:10px"><label for="mfVeh">${t("mfVeh")}</label><input id="mfVeh" maxlength="40" placeholder="${esc(t("mfVehPh"))}" value="${esc(F.vehicle)}"${inv("veh")}>${er("veh")}</div>
      ${F.kind === "in" ? `<div id="mf_names" style="margin-top:10px"><label for="mfNames">${t("mfNames")} ${UIInfo.req()}</label><input id="mfNames" maxlength="200" placeholder="${esc(t("mfNamesPh"))}" value="${esc(F.names)}"${inv("names")}>${er("names")}</div>
        <label style="display:flex;gap:8px;align-items:center;margin-top:10px;min-height:44px"><input id="mfTen" type="checkbox" ${F.as_tenant ? "checked" : ""} style="width:22px;height:22px"> ${t("mfAsTen")} ${UIInfo.i(t("mfAsTenInfo"))}</label>` : ""}
      ${F.kind === "out" ? `<div id="mf_people" style="margin-top:10px"><label>${t("mfLeaving")} ${UIInfo.i(t("mfLeavingInfo"))}</label>${ppl.length ? ppl.map((p) => `<label style="display:flex;gap:8px;align-items:center;min-height:44px"><input type="checkbox" name="mfPpl" value="${p.id}" ${F.people.includes(p.id) ? "checked" : ""} style="width:22px;height:22px"> ${esc(p.name)} <span class="muted">· ${rs(p.role)}</span></label>`).join("") : `<p class="muted">${t("mfNoneLeaving")}</p>`}${er("people")}</div>` : ""}
      <div id="mf_note" style="margin-top:10px"><label for="mfNote">${t("mfNote")}</label><textarea id="mfNote" rows="2" maxlength="300"${inv("note")}>${esc(F.note)}</textarea>${er("note")}</div>
      <button class="btn" id="mfGo" style="width:100%;margin-top:12px" onclick="MyFlat.sendMove()">${t("mfSend")}</button></div></div>`;
  }
  function showErr() { render(); toast(t("mfFix", { n: Object.keys(ERR).length }), "err"); document.querySelector("#mf_form .ferr")?.parentElement?.scrollIntoView({ behavior: "smooth", block: "center" }); }
  function serverErr(e) { const f = FIELD[e?.hint?.split("|")[0]]; if (f) { ERR = { [f]: E(e) }; return showErr(); } toast(E(e), "err"); }
  async function busy(fn) { if (BUSY) return; BUSY = true; const b = document.getElementById("mfGo"); if (b) { b.disabled = true; b.textContent = t("mfSending"); } try { await fn(); } finally { BUSY = false; const b2 = document.getElementById("mfGo"); if (b2) { b2.disabled = false; b2.textContent = t("mfSend"); } } }
  async function sendJoin() {
    keep(); ERR = {}; const u = VIEW === "role" ? F.unit : F.block && F.flat ? `${F.block}-${F.flat}` : "";
    if (!u) ERR.unit = t("fMfUnit"); if (!F.role) ERR.role = t("fMfRole"); if (!F.relation) ERR.relation = t("fMfRel");
    if (Object.keys(ERR).length) return showErr();
    await busy(async () => {
      const { data, error } = await sb.rpc("res_req_submit", { p: { unit: u, role: F.role, relation: F.relation, note: F.note.trim() } });
      if (error) return serverErr(error);
      toast(data.stage === "owner" ? t(F.role === "family" ? "mfSentFam" : "mfSentOwner", { u }) : t("mfSentComm")); await load(); go();
    });
  }
  async function sendMove() {
    keep(); ERR = {}; const c = D.cfg || {}, n = Number(F.labourers || 0);
    if (!F.kind) ERR.kind = t("fMfKind");
    if (!F.on_date || F.on_date < today()) ERR.date = t("fMfDate"); else if (F.on_date > addDays(c.days_ahead || 90)) ERR.date = t("fMfDateFar", { n: c.days_ahead || 90 }); else if ((c.blocked_dates || []).includes(F.on_date)) ERR.date = t("fMfBlocked");
    if (!F.slot) ERR.slot = t("fMfSlot");
    if (!Number.isInteger(n) || n < 0 || n > (c.max_labourers ?? 20)) ERR.lab = t("fMfLab", { n: c.max_labourers ?? 20 });
    if (F.kind === "in" && F.names.trim().length < 2) ERR.names = t("fMfNames");
    if (Object.keys(ERR).length) return showErr();
    await busy(async () => {
      const p = { unit: unit().unit, kind: F.kind, on_date: F.on_date, slot: F.slot, labourers: n, vehicle: F.vehicle.trim(), note: F.note.trim() };
      if (F.kind === "in") Object.assign(p, { names: F.names.trim(), as_tenant: F.as_tenant }); else p.people = F.people;
      const { data, error } = await sb.rpc("res_move_submit", { p });
      if (error) return serverErr(error);
      const w = data.warnings || [];
      toast([t("mfMoveSent"), w.includes("dues") ? t("mfWarnDues", { a: Number(data.checks.dues).toLocaleString("en-IN") }) : "", w.includes("noc") ? t("mfWarnNoc") : ""].filter(Boolean).join(" "), "");
      await load(); go();
    });
  }
  async function decide(id, yes) {
    const why = document.getElementById("mfWhy_" + id)?.value?.trim() || ""; ERR = {};
    if (!yes && why.length < 5) { ERR["why_" + id] = t("fMfWhy"); render(); return toast(t("fMfWhy"), "err"); }
    const { error } = await sb.rpc("res_req_owner_decide", { p_id: id, p_approve: yes, p_reason: why || null });
    if (error) { if (error.hint === "rjReason") { ERR["why_" + id] = E(error); render(); } return toast(E(error), "err"); }
    toast(t("mfDone")); await load(); render();
  }
  async function cancelReq(id) { const { error } = await sb.rpc("res_req_cancel", { p_id: id }); if (error) return toast(E(error), "err"); toast(t("mfCancelled")); await load(); render(); }
  async function cancelMove(id) { const { error } = await sb.rpc("res_move_cancel", { p_id: id }); if (error) return toast(E(error), "err"); toast(t("mfCancelled")); await load(); render(); }
  return { load, open, needs, banner, unit, pick, later, go, render, set, sendJoin, sendMove, decide, cancelReq, cancelMove };
})();
