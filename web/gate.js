// Serenity Space — Gate (guard side): visitors, delivery / cab, pre-approved passes, daily help
// Big buttons, pictures and three languages, like the rest of the guard app.
//  * New visitor → the flat gets a phone request (Approve / Deny / Leave at gate).
//    No answer after a minute → 📞 call the flat, then press what they said.
//  * 6-digit code → resident's pass or a daily help (in / out).
//  * Inside now → mark out; overstay is shown in red.

const GT = {
  en: { title: "Gate", newGuest: "Guest / visitor", delivery: "Delivery", cab: "Cab", help: "Service / repair", code: "Enter code", addStaff: "Add daily help",
        waiting: "Waiting for flat's answer", inside: "Inside now", staffIn: "Daily help inside", none: "Nobody waiting", noneIn: "Nobody inside",
        block: "Block", flat: "Flat", name: "Name", mobile: "Mobile", company: "Company", vehicle: "Vehicle no.", purpose: "Purpose", photo: "Take photo", retake: "Photo ✓ (tap to change)",
        send: "Ask the flat", sent: "Request sent to the flat", call: "Call the flat", callOk: "Allowed on call", callNo: "Not allowed", noAnswerYet: "No answer for {s} sec",
        approved: "APPROVED by {n}", denied: "NOT ALLOWED by {n}", atGate: "Leave at gate – {n}", letIn: "Let in", sendBack: "Send back", done: "Done", out: "Out",
        since: "in since {t}", over: "Over time!", typeCode: "Type the 6-digit code", check: "Check", valid: "Valid pass", useIt: "Let in now", blWarn: "⛔ BLACKLISTED by the committee – do not let in", blReason: "Reason: {r}", blSure: "This person is BLACKLISTED by the committee. Let in anyway? The committee will be told.", pendWarn: "⏳ Not yet approved by the committee – check with the flat before letting in", rejWarn: "✖ Not approved by the committee – call the flat", addFlatSt: "Add a flat", flatAdded: "Flat added ✓", flatBad: "Type the flat as block-number, e.g. E-903", staffInNow: "Mark IN", staffOutNow: "Mark OUT",
        forFlat: "For {f}", left: "{n} more can enter", private: "Silent entry (flat not disturbed)", kind: "Work", flats: "Flats (e.g. E-903)", addFlat: "Add",
        save: "Save", saved: "Saved ✓", codeIs: "Code for {n}: {c}", members: "On the app: {n}", noMembers: "No one from this flat is on the app – call or ask the flat",
        noPhones: "No phone numbers saved for this flat", home: "Home", visitor: "Visitor", cancel: "Cancel", wentOut: "{n} marked out", cameIn: "{n} let in",
        pickFlat: "Please choose the block and flat", needName: "Please enter the visitor's name", needPhoto: "Please take the visitor's photo", enterCode: "Please type the 6-digit code",
        today: "Entries today", staffK: "Daily help", tileWait: "{n} waiting", tileIn: "{n} inside", gateNew: "New answer from a flat" },
  hi: { title: "गेट", newGuest: "मेहमान / विज़िटर", delivery: "डिलीवरी", cab: "कैब", help: "सर्विस / रिपेयर", code: "कोड डालें", addStaff: "घरेलू स्टाफ जोड़ें",
        waiting: "फ्लैट के जवाब का इंतज़ार", inside: "अभी अंदर", staffIn: "अंदर घरेलू स्टाफ", none: "कोई इंतज़ार में नहीं", noneIn: "कोई अंदर नहीं",
        block: "ब्लॉक", flat: "फ्लैट", name: "नाम", mobile: "मोबाइल", company: "कंपनी", vehicle: "गाड़ी नंबर", purpose: "काम", photo: "फोटो लें", retake: "फोटो ✓ (बदलने के लिए दबाएं)",
        send: "फ्लैट से पूछें", sent: "फ्लैट को रिक्वेस्ट भेजी", call: "फ्लैट को कॉल करें", callOk: "कॉल पर हाँ", callNo: "मना किया", noAnswerYet: "{s} सेकंड से जवाब नहीं",
        approved: "मंज़ूर – {n}", denied: "मना – {n}", atGate: "गेट पर छोड़ें – {n}", letIn: "अंदर जाने दें", sendBack: "वापस भेजें", done: "हो गया", out: "बाहर",
        since: "{t} से अंदर", over: "ज़्यादा समय!", typeCode: "6 अंकों का कोड लिखें", check: "जाँचें", valid: "सही पास", useIt: "अभी अंदर जाने दें", blWarn: "⛔ कमेटी ने ब्लैकलिस्ट किया है – अंदर न जाने दें", blReason: "कारण: {r}", blSure: "यह व्यक्ति कमेटी द्वारा ब्लैकलिस्ट है। फिर भी अंदर जाने दें? कमेटी को सूचना जाएगी।", pendWarn: "⏳ कमेटी ने अभी मंज़ूरी नहीं दी – फ्लैट से पूछकर ही अंदर जाने दें", rejWarn: "✖ कमेटी ने मंज़ूरी नहीं दी – फ्लैट को फ़ोन करें", addFlatSt: "फ्लैट जोड़ें", flatAdded: "फ्लैट जुड़ गया ✓", flatBad: "फ्लैट ऐसे लिखें: E-903", staffInNow: "अंदर दर्ज करें", staffOutNow: "बाहर दर्ज करें",
        forFlat: "{f} के लिए", left: "{n} और आ सकते हैं", private: "चुपचाप एंट्री (फ्लैट को परेशान नहीं)", kind: "काम", flats: "फ्लैट (जैसे E-903)", addFlat: "जोड़ें",
        save: "सेव करें", saved: "सेव हो गया ✓", codeIs: "{n} का कोड: {c}", members: "ऐप पर: {n}", noMembers: "इस फ्लैट से कोई ऐप पर नहीं – कॉल करें",
        noPhones: "इस फ्लैट का कोई नंबर नहीं", home: "होम", visitor: "विज़िटर", cancel: "रद्द", wentOut: "{n} बाहर दर्ज", cameIn: "{n} अंदर",
        pickFlat: "ब्लॉक और फ्लैट चुनें", needName: "विज़िटर का नाम लिखें", needPhoto: "विज़िटर की फोटो लें", enterCode: "6 अंकों का कोड लिखें",
        today: "आज की एंट्री", staffK: "घरेलू स्टाफ", tileWait: "{n} इंतज़ार में", tileIn: "{n} अंदर", gateNew: "फ्लैट से नया जवाब" },
  gu: { title: "ગેટ", newGuest: "મહેમાન / મુલાકાતી", delivery: "ડિલિવરી", cab: "કેબ", help: "સર્વિસ / રિપેર", code: "કોડ નાખો", addStaff: "ઘરકામ સ્ટાફ ઉમેરો",
        waiting: "ફ્લેટના જવાબની રાહ", inside: "હમણાં અંદર", staffIn: "અંદર ઘરકામ સ્ટાફ", none: "કોઈ રાહ જોતું નથી", noneIn: "કોઈ અંદર નથી",
        block: "બ્લોક", flat: "ફ્લેટ", name: "નામ", mobile: "મોબાઇલ", company: "કંપની", vehicle: "વાહન નંબર", purpose: "કામ", photo: "ફોટો લો", retake: "ફોટો ✓ (બદલવા દબાવો)",
        send: "ફ્લેટને પૂછો", sent: "ફ્લેટને વિનંતી મોકલી", call: "ફ્લેટને ફોન કરો", callOk: "ફોન પર હા", callNo: "ના પાડી", noAnswerYet: "{s} સેકન્ડથી જવાબ નથી",
        approved: "મંજૂર – {n}", denied: "ના પાડી – {n}", atGate: "ગેટ પર મૂકો – {n}", letIn: "અંદર જવા દો", sendBack: "પાછા મોકલો", done: "થઈ ગયું", out: "બહાર",
        since: "{t} થી અંદર", over: "વધુ સમય!", typeCode: "6 આંકડાનો કોડ લખો", check: "તપાસો", valid: "સાચો પાસ", useIt: "હમણાં અંદર જવા દો", blWarn: "⛔ કમિટીએ બ્લેકલિસ્ટ કરેલ છે – અંદર ન જવા દો", blReason: "કારણ: {r}", blSure: "આ વ્યક્તિ કમિટીએ બ્લેકલિસ્ટ કરેલ છે. છતાં અંદર જવા દેવી છે? કમિટીને જાણ થશે.", pendWarn: "⏳ કમિટીની મંજૂરી બાકી – ફ્લેટને પૂછીને જ અંદર જવા દો", rejWarn: "✖ કમિટીએ મંજૂરી આપી નથી – ફ્લેટને ફોન કરો", addFlatSt: "ફ્લેટ ઉમેરો", flatAdded: "ફ્લેટ ઉમેરાયો ✓", flatBad: "ફ્લેટ આ રીતે લખો: E-903", staffInNow: "અંદર નોંધો", staffOutNow: "બહાર નોંધો",
        forFlat: "{f} માટે", left: "હજી {n} આવી શકે", private: "ચૂપચાપ એન્ટ્રી (ફ્લેટને તકલીફ નહીં)", kind: "કામ", flats: "ફ્લેટ (જેમ કે E-903)", addFlat: "ઉમેરો",
        save: "સેવ કરો", saved: "સેવ થઈ ગયું ✓", codeIs: "{n} નો કોડ: {c}", members: "એપ પર: {n}", noMembers: "આ ફ્લેટમાંથી કોઈ એપ પર નથી – ફોન કરો",
        noPhones: "આ ફ્લેટનો કોઈ નંબર નથી", home: "હોમ", visitor: "મુલાકાતી", cancel: "રદ", wentOut: "{n} બહાર નોંધ્યા", cameIn: "{n} અંદર",
        pickFlat: "બ્લોક અને ફ્લેટ પસંદ કરો", needName: "મુલાકાતીનું નામ લખો", needPhoto: "મુલાકાતીનો ફોટો લો", enterCode: "6 આંકડાનો કોડ લખો",
        today: "આજની એન્ટ્રી", staffK: "ઘરકામ સ્ટાફ", tileWait: "{n} રાહમાં", tileIn: "{n} અંદર", gateNew: "ફ્લેટ તરફથી નવો જવાબ" },
};
Object.assign(GT.en, { movesT: "Moves today (lift & gate)", mvIn: "Move-in", mvOut: "Move-out", mvDone: "✓ Done", mvDoneOk: "Marked done ✓", mvLab: "{n} labourers", mvLeaving: "Leaving: {n}", mvFinished: "Completed" });
Object.assign(GT.hi, { movesT: "आज के मूव (लिफ्ट और गेट)", mvIn: "आना (मूव-इन)", mvOut: "जाना (मूव-आउट)", mvDone: "✓ पूरा", mvDoneOk: "पूरा किया ✓", mvLab: "{n} मज़दूर", mvLeaving: "जा रहे: {n}", mvFinished: "पूरा" });
Object.assign(GT.gu, { movesT: "આજના સ્થળાંતર (લિફ્ટ અને ગેટ)", mvIn: "રહેવા આવે છે", mvOut: "ખાલી કરે છે", mvDone: "✓ પૂરું", mvDoneOk: "પૂરું નોંધ્યું ✓", mvLab: "{n} મજૂર", mvLeaving: "જાય છે: {n}", mvFinished: "પૂરું" });
const gt = (k, v) => { let s = (GT[lang] && GT[lang][k]) || GT.en[k] || k; if (v) for (const x in v) s = s.replace(`{${x}}`, v[x]); return s; };
const G_KIND = { guest: "🧑", delivery: "🛵", cab: "🚕", help: "🔧", staff: "🧹", other: "🚶", group: "👷", vehicle: "🚗" };
const G_KTXT = (k) => ({ guest: gt("visitor"), delivery: gt("delivery"), cab: gt("cab"), help: gt("help"), staff: gt("staffK"), other: gt("visitor"), group: typeof g2t === "function" ? g2t("group") : "Group", vehicle: typeof g2t === "function" ? g2t("vehicleE") : "Vehicle" }[k] || k);

let GB2 = null, GMOVES = [], GB = null, GF = null, GTIMER = null, GFLATS = null, gSeen = null;
const gBlocks = () => [...new Set((GFLATS || []).map((f) => f.block))].sort();
const gFlatsOf = (b) => (GFLATS || []).filter((f) => f.block === b).map((f) => f.flat).sort((a, c) => Number(a) - Number(c));
const gAgo = (d) => Math.max(0, Math.round((SSP.serverNow() - new Date(d)) / 1000));
const gErr = (e) => (typeof SSPERR !== "undefined" ? SSPERR.msg(e, lang === "gu" ? "gu" : "en") : e?.message || String(e));

async function refreshGate() {
  try {
    const [{ data, error }, mv, b2] = await Promise.all([sb.rpc("gate_board"), sb.rpc("res_moves_guard").then((r) => r, () => ({ data: [] })), sb.rpc("gate_board2").then((r) => r, () => ({}))]);
    GB2 = b2?.data || null; if (typeof g2After === "function") g2After();
    GMOVES = Array.isArray(mv?.data) ? mv.data : [];
    if (error) { GB = null; return; }
    GB = data; SSP.syncServer(data.server_now); gDetect();
  } catch (e) {}
}
// a flat answered → ring once so the guard looks at the phone
function gDetect() {
  const keys = new Set((GB?.open || []).filter((v) => v.status !== "waiting" && v.status !== "inside").map((v) => v.id + v.status));
  if (gSeen && [...keys].some((k) => !gSeen.has(k))) { beep(); navigator.vibrate?.([300, 150, 300]); const b = $("banner"); if (b) { b.textContent = "🚪 " + gt("gateNew"); b.style.display = "block"; setTimeout(() => (b.style.display = "none"), 6000); } }
  gSeen = keys;
}
function gateTile() {
  if (!GB) return "";
  const w = GB.open.filter((v) => v.status === "waiting").length, ans = GB.open.filter((v) => ["approved", "denied", "at_gate"].includes(v.status)).length;
  return homeTile({ cls: ans ? "now" : w ? "now late" : "", on: "openGate()", ic: "🚪", lbl: gt("title"),
    st: ans ? `✅ ${ans}` : w ? "⏳ " + gt("tileWait", { n: w }) : gt("tileIn", { n: GB.counts.inside }), extra: `<span class="due">${gt("today")}: ${GB.counts.in_today}</span>` });
}

async function openGate() {
  hidePanels(); $("gate").style.display = "block";
  if (!GFLATS) { const f = await sb.from("society_flats").select("block, flat").limit(5000); GFLATS = f.data || []; }
  await refreshGate(); GF = null; drawGate();
  clearInterval(GTIMER); GTIMER = setInterval(async () => { if ($("gate").style.display !== "block") return clearInterval(GTIMER); if (!GF) { await refreshGate(); drawGate(); } else gTicks(); }, 5000);
}
function closeGate() { clearInterval(GTIMER); $("gate").style.display = "none"; renderHome(); }

function drawGate() {
  const el = $("gateIn"); if (!el) return;
  const head = `<div class="shead"><button data-nobusy class="mid" onclick="${GF ? "GF=null;drawGate()" : "closeGate()"}">${GF ? "⬅ " + gt("cancel") : "🏠 " + gt("home")}</button><div class="stitle">🚪 ${gt("title")}</div></div>`;
  if (GF) return (el.innerHTML = head + (String(GF.mode).startsWith("g2") && typeof g2Form === "function" ? g2Form() : gForm()));
  const open = GB?.open || [], cfg = GB?.cfg || {};
  const ask = open.filter((v) => ["waiting", "approved", "denied", "at_gate"].includes(v.status));
  const inside = open.filter((v) => v.status === "inside" && v.kind !== "staff");
  const staff = Object.values(open.filter((v) => v.status === "inside" && v.kind === "staff").reduce((a, v) => ((a[v.staff_id] ||= { ...v, flats: [] }).flats.push(`${v.block}-${v.flat}`), a), {}));
  el.innerHTML = head + `
    <div class="gGrid">
      <button class="gBtn" onclick="gNew('guest')"><span>🧑</span>${gt("newGuest")}</button>
      <button class="gBtn" onclick="gNew('delivery')"><span>🛵</span>${gt("delivery")}</button>
      <button class="gBtn" onclick="gNew('cab')"><span>🚕</span>${gt("cab")}</button>
      <button class="gBtn" onclick="gNew('help')"><span>🔧</span>${gt("help")}</button>
      <button class="gBtn code" onclick="gCodeForm()"><span>🔢</span>${gt("code")}</button>
      <button class="gBtn" onclick="gStaffForm()"><span>🧹</span>${gt("addStaff")}</button>
      ${typeof g2Buttons === "function" ? g2Buttons() : ""}
    </div>
    ${typeof g2Top === "function" ? g2Top() : ""}
    <h3 class="gH">⏳ ${gt("waiting")} (${ask.length})</h3>
    ${ask.length ? ask.map((v) => gCard(v, cfg)).join("") : `<p class="gNone">${gt("none")}</p>`}
    ${GMOVES.length ? `<h3 class="gH">🚚 ${gt("movesT")} (${GMOVES.length})</h3>${GMOVES.map((m) => `<div class="gCard"><div class="gTop"><span class="gIc">🚚</span>
        <div class="gTx"><b>${esc(m.unit)} · ${gt(m.kind === "in" ? "mvIn" : "mvOut")}</b><small>⏰ ${esc(m.slot_txt || m.slot)}${m.vehicle ? " · 🚚 " + esc(m.vehicle) : ""}${m.labourers ? " · " + gt("mvLab", { n: m.labourers }) : ""}${m.names ? " · " + esc(m.names) : ""}${m.leaving ? " · " + gt("mvLeaving", { n: esc(m.leaving) }) : ""}</small></div>
        ${m.status === "done" ? `<span class="gIc" title="${gt("mvFinished")}">✅</span>` : `<button class="gAct out" onclick="gMoveDone('${m.id}')">${gt("mvDone")}</button>`}</div></div>`).join("")}` : ""}
    <h3 class="gH">🏠 ${gt("inside")} (${inside.length})</h3>
    ${inside.length ? inside.map((v) => { v.over = GB2?.ext?.[v.id]?.over ?? v.over; const gs = GB2?.ext?.[v.id]?.group_size; return `<div class="gCard ${v.over ? "over" : ""}"><div class="gTop"><span class="gIc">${G_KIND[v.kind]}</span>
        <div class="gTx"><b>${esc(v.name || v.company || G_KTXT(v.kind))}${gs ? ` (${gs})` : ""}</b>${v.company && v.name ? ` · ${esc(v.company)}` : ""}<small>${esc(v.block)}-${esc(v.flat)} · ${gt("since", { t: fmtTime(v.in_at) })}${v.over ? ` · <b class="red">⏰ ${gt("over")}</b>` : ""}${v.vehicle ? ` · 🚗 ${esc(v.vehicle)}` : ""}</small></div>
        <button class="gAct out" onclick="gSet('${v.id}','out')">🚪 ${gt("out")}</button></div></div>`; }).join("") : `<p class="gNone">${gt("noneIn")}</p>`}
    ${typeof g2Sections === "function" ? g2Sections() : ""}
    <h3 class="gH">🧹 ${gt("staffIn")} (${staff.length})</h3>
    ${staff.map((v) => `<div class="gCard"><div class="gTop"><span class="gIc">🧹</span><div class="gTx"><b>${esc(v.name)}</b><small>${v.flats.map(esc).join(", ")} · ${gt("since", { t: fmtTime(v.in_at) })}</small></div>
        <button class="gAct out" onclick="gStaffOut('${v.staff_id}')">🚪 ${gt("out")}</button></div></div>`).join("") || `<p class="gNone">${gt("noneIn")}</p>`}`;
  gTicks();
}
async function gMoveDone(id) { const { error } = await sb.rpc("res_move_guard_done", { p_id: id }); if (error) return toast(gErr(error), "err"); toast(gt("mvDoneOk")); await refreshGate(); drawGate(); }
function gCard(v, cfg) {
  const who = esc(v.name || v.company || G_KTXT(v.kind)), sub = `${esc(v.block)}-${esc(v.flat)}${v.company && v.name ? " · " + esc(v.company) : ""}${v.vehicle ? " · 🚗 " + esc(v.vehicle) : ""}`;
  let body = "";
  if (v.status === "waiting") {
    body = `<div class="gWait" data-at="${v.created_at}" data-call="${cfg.call_after_sec || 60}" data-id="${v.id}" data-b="${esc(v.block)}" data-f="${esc(v.flat)}">
      <div class="gSec">${v.members ? gt("members", { n: v.members }) : `<b class="red">${gt("noMembers")}</b>`}</div>
      <div class="gCall" style="display:${v.members ? "none" : "block"}"><button class="gAct call" onclick="gCall('${esc(v.block)}','${esc(v.flat)}','${v.id}')">📞 ${gt("call")}</button>
        <div class="gRow"><button class="gAct ok" onclick="gSet('${v.id}','call_ok')">✅ ${gt("callOk")}</button><button class="gAct no" onclick="gSet('${v.id}','call_no')">❌ ${gt("callNo")}</button></div></div></div>`;
  } else if (v.status === "approved") {
    body = `<div class="gAns ok">✅ ${gt("approved", { n: esc(v.decided_name || "") })}</div><button class="gAct ok big" onclick="gSet('${v.id}','in')">🚪 ${gt("letIn")}</button>`;
  } else if (v.status === "denied") {
    body = `<div class="gAns no">❌ ${gt("denied", { n: esc(v.decided_name || "") })}</div><button class="gAct no big" onclick="gSet('${v.id}','cancel')">↩ ${gt("sendBack")}</button>`;
  } else if (v.status === "at_gate") {
    body = `<div class="gAns at">📦 ${gt("atGate", { n: esc(v.decided_name || "") })}</div><button class="gAct big" onclick="gSet('${v.id}','in')">✓ ${gt("done")}</button>`;
  }
  return `<div class="gCard ${v.status}"><div class="gTop"><span class="gIc">${G_KIND[v.kind]}</span><div class="gTx"><b>${who}</b><small>${sub}</small></div>
    ${v.status === "waiting" ? `<button class="gX" onclick="gSet('${v.id}','cancel')" aria-label="${gt("cancel")}">✕</button>` : ""}</div>${body}</div>`;
}
// seconds waiting; after N seconds show the call buttons
function gTicks() {
  document.querySelectorAll(".gWait").forEach((w) => {
    const s = gAgo(w.dataset.at), c = w.querySelector(".gCall"), sec = w.querySelector(".gSec");
    if (s >= Number(w.dataset.call)) { c.style.display = "block"; if (!sec.querySelector(".red")) sec.innerHTML = `⏰ ${gt("noAnswerYet", { s })}`; }
  });
}
async function gCall(b, f, vid) {
  const { data } = await sb.rpc("gate_call_list", { p_block: b, p_flat: f });
  const list = (data || []).filter((x) => x.tel);
  if (!list.length) return toast(gt("noPhones"), "err");
  if (vid) sb.rpc("gate_call_log", { p_visit: vid });
  const m = document.createElement("div"); m.className = "gModal";   // numbers stay hidden on screen: only the last 4 digits show
  m.innerHTML = `<div class="gBox"><h3>📞 ${esc(b)}-${esc(f)}</h3>${list.map((x) => `<a class="gAct call" href="tel:${esc(x.tel)}">📞 ${esc(x.name)} (${esc(x.role)}) · ${esc(x.show)}</a>`).join("")}
    <button class="gAct" onclick="this.closest('.gModal').remove()">✕ ${gt("cancel")}</button></div>`;
  document.body.appendChild(m);
}
async function gSet(id, st) {
  const { error } = await sb.rpc("gate_guard_set", { p_visit: id, p_status: st, p_note: null });
  if (error) return toast(gErr(error), "err");
  await refreshGate(); drawGate();
}
async function gStaffOut(staffId) {
  const rows = (GB?.open || []).filter((v) => v.staff_id === staffId && v.status === "inside");
  for (const v of rows) await sb.rpc("gate_guard_set", { p_visit: v.id, p_status: "out", p_note: null });
  toast(gt("wentOut", { n: rows[0]?.name || "" })); await refreshGate(); drawGate();
}

// ---------- forms ----------
function gNew(kind) { GF = { mode: "visit", kind, block: "", flat: "", photo: null, flats: [] }; drawGate(); }
function gCodeForm() { GF = { mode: "code", info: null }; drawGate(); setTimeout(() => $("gCode")?.focus(), 50); }
function gStaffForm() { GF = { mode: "staff", flats: [], photo: null }; drawGate(); }
const gFlatPick = (b, f) => `<div class="gRow"><div><label>${gt("block")}</label><select id="gB" onchange="GF.block=this.value;GF.flat='';document.getElementById('gFw').innerHTML=gFlatSel()"><option value="">–</option>${gBlocks().map((x) => `<option ${x === b ? "selected" : ""}>${x}</option>`).join("")}</select></div>
  <div><label>${gt("flat")}</label><span id="gFw">${gFlatSel()}</span></div></div>`;
function gFlatSel() { return `<select id="gF" onchange="GF.flat=this.value"><option value="">–</option>${gFlatsOf(GF.block).map((x) => `<option ${x === GF.flat ? "selected" : ""}>${x}</option>`).join("")}</select>`; }
const gPhotoBtn = () => `<label class="gPhoto">${GF.photo ? `<img src="${GF.photoUrl}" alt="">` : "📷"} <span>${GF.photo ? gt("retake") : gt("photo")}</span>
  <input type="file" accept="image/*" capture="environment" style="display:none" onchange="gTakePhoto(this)"></label>`;
function gForm() {
  const cfg = GB?.cfg || {};
  if (GF.mode === "visit") {
    const comp = GF.kind === "delivery" ? cfg.delivery_companies : GF.kind === "cab" ? cfg.cab_companies : GF.kind === "help" ? cfg.help_categories : GF.kind === "group" ? GB2?.labour_kinds || ["Labour"] : null;
    const needPhoto = (GB2?.photo_rules || {})[GF.kind] || (GF.kind === "delivery" || GF.kind === "cab" ? cfg.photo_delivery : cfg.photo_guest);
    return `<div class="gFormT">${G_KIND[GF.kind]} ${GF.kind === "guest" ? gt("newGuest") : GF.kind === "group" ? g2t("group") : GF.kind === "vehicle" ? g2t("vehicleE") : gt(GF.kind === "help" ? "help" : GF.kind)}</div>
      ${GF.kind === "delivery" && GB2?.night ? `<div class="gAns bad" role="alert">🌙 ${g2t("nightWarn", { a: String(GB2.night_from).slice(0, 5), b: String(GB2.night_to).slice(0, 5) })}</div>` : ""}
      ${gFlatPick(GF.block, GF.flat)}<button class="gAct" onclick="gAddFlat()">➕ ${g2t("moreFlat")}</button>
      ${(GF.flats || []).length ? `<div class="gChips">${GF.flats.map((f, i) => `<span class="gChip on">${esc(f)} <a href="#" onclick="GF.flats.splice(${i},1);drawGate();return false">✕</a></span>`).join("")}</div>` : ""}
      ${comp ? `<label>${GF.kind === "help" ? gt("purpose") : gt("company")}</label><div class="gChips">${comp.map((c) => `<button class="gChip ${GF.company === c ? "on" : ""}" onclick="GF.company='${esc(c)}';this.parentElement.querySelectorAll('.gChip').forEach(b=>b.classList.toggle('on',b===this))">${esc(c)}</button>`).join("")}</div>` : ""}
      <label>${gt("name")}</label><input id="gN" autocomplete="off">
      ${GF.kind === "group" ? `<label>${g2t("groupSize")} <span class="req">*</span></label><input id="gGs" type="number" min="2" max="200" inputmode="numeric">` : ""}
      <label>${gt("mobile")}</label><input id="gM" type="tel" inputmode="tel" maxlength="14">
      <label>${gt("vehicle")}</label><input id="gV" style="text-transform:uppercase" autocomplete="off">
      ${GF.kind === "guest" ? `<label>${gt("purpose")}</label><input id="gP">` : ""}
      ${needPhoto !== "off" ? gPhotoBtn() : ""}
      <button class="big" onclick="gSendVisit()">🔔 ${gt("send")}</button>`;
  }
  if (GF.mode === "code") {
    const i = GF.info;
    return `<div class="gFormT">🔢 ${gt("typeCode")}</div>
      <input id="gCode" class="gCodeIn" inputmode="numeric" maxlength="6" value="${esc(GF.code || "")}" oninput="GF.code=this.value.replace(/\\D/g,'');this.value=GF.code;if(GF.code.length===6)gCheckCode()">
      <button class="big" onclick="gCheckCode()">${gt("check")}</button>
      ${i ? i.type === "staff" ? `<div class="gCard ${i.blacklisted ? "over" : "approved"}">${i.blacklisted ? `<div class="gAns bad" role="alert">${gt("blWarn")}${i.bl_reason ? `<br><small>${gt("blReason", { r: esc(i.bl_reason) })}</small>` : ""}</div>` : i.rejected ? `<div class="gAns bad">${gt("rejWarn")}</div>` : i.pending ? `<div class="gAns warn">${gt("pendWarn")}</div>` : ""}<div class="gTop"><span class="gIc">🧹</span><div class="gTx"><b>${esc(i.name)}</b> · ${esc(i.kind)}<small>${esc(i.flats || "")}${i.inside ? " · " + gt("since", { t: fmtTime(i.in_at) }) : ""}</small></div></div>
            ${!i.inside && (GB?.cfg?.photo_staff || "optional") !== "off" ? gPhotoBtn() : ""}
            <button class="gAct ${i.inside ? "out" : i.blacklisted ? "bad" : "ok"} big" onclick="gUseCode()">${i.inside ? "🚪 " + gt("staffOutNow") : "✅ " + gt("staffInNow")}</button>
            ${i.staff_id ? `<div class="row" style="margin-top:8px;gap:6px"><input id="gStF" placeholder="E-903" style="flex:1;text-transform:uppercase"><button class="btn s" onclick="gStaffFlat('${i.staff_id}')">➕ ${gt("addFlatSt")}</button></div>` : ""}</div>`
        : `<div class="gCard approved"><div class="gAns ok">✅ ${gt("valid")} – ${G_KIND[i.kind] || "🧑"} ${esc(i.name || i.company || i.category || "")}</div>
            <div class="gSec">${gt("forFlat", { f: `${esc(i.block)}-${esc(i.flat)}` })}${i.left != null ? " · " + gt("left", { n: i.left }) : ""}${i.private ? " · 🤫 " + gt("private") : ""}${i.note ? " · " + esc(i.note) : ""}</div>
            ${i.kind === "group" || !i.name ? `<label>${gt("name")}</label><input id="gN">` : ""}<label>${gt("vehicle")}</label><input id="gV" style="text-transform:uppercase">
            <button class="gAct ok big" onclick="gUseCode()">🚪 ${gt("useIt")}</button></div>` : ""}`;
  }
  return `<div class="gFormT">🧹 ${gt("addStaff")}</div>
    <label>${gt("name")}</label><input id="gN"><label>${gt("mobile")}</label><input id="gM" type="tel" inputmode="tel" maxlength="14">
    <label>${gt("kind")}</label><select id="gK">${(GB?.cfg?.staff_kinds || ["Maid"]).map((k) => `<option>${esc(k)}</option>`).join("")}</select>
    <label>${gt("flats")}</label>${gFlatPick(GF.block, GF.flat)}<button class="gAct" onclick="gAddFlat()">➕ ${gt("addFlat")}</button>
    <div class="gChips">${GF.flats.map((f, i) => `<span class="gChip on">${esc(f)} <a href="#" onclick="GF.flats.splice(${i},1);drawGate();return false">✕</a></span>`).join("")}</div>
    ${gPhotoBtn()}<button class="big" onclick="gSaveStaff()">💾 ${gt("save")}</button>`;
}
function gKeep() { ["gN", "gM", "gV", "gP", "gGs"].forEach((k) => { const e = $(k); if (e) GF["v_" + k] = e.value; }); }
function gRestore() { ["gN", "gM", "gV", "gP", "gGs"].forEach((k) => { const e = $(k); if (e && GF["v_" + k] != null) e.value = GF["v_" + k]; }); }
function gAddFlat() { gKeep(); if (!GF.block || !GF.flat) return toast(gt("pickFlat"), "err"); const k = `${GF.block}-${GF.flat}`; if (!GF.flats.includes(k)) GF.flats.push(k); GF.flat = ""; drawGate(); gRestore(); }
async function gTakePhoto(inp) {
  const f = inp.files?.[0]; if (!f) return; gKeep();
  const img = await createImageBitmap(f), s = Math.min(1, 900 / Math.max(img.width, img.height)), c = document.createElement("canvas");
  c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  GF.photo = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.72)); GF.photoUrl = URL.createObjectURL(GF.photo); drawGate(); gRestore();
}
async function gUpload(folder) {
  if (!GF.photo) return null;
  const path = `${folder}/${crypto.randomUUID()}.jpg`;
  const { error } = await sb.storage.from("gate").upload(path, GF.photo, { contentType: "image/jpeg" });
  return error ? null : path;
}
async function gSendVisit() {
  gKeep(); const v = (k) => ($(k)?.value || "").trim();
  const flats = [...(GF.flats || [])]; if (GF.block && GF.flat && !flats.includes(`${GF.block}-${GF.flat}`)) flats.unshift(`${GF.block}-${GF.flat}`);
  if (!flats.length) return toast(gt("pickFlat"), "err");
  if (["guest", "help", "group"].includes(GF.kind) && !v("gN")) { $("gN")?.classList.add("inv"); return toast(gt("needName"), "err"); }
  const rule = (GB2?.photo_rules || {})[GF.kind] || (GF.kind === "delivery" || GF.kind === "cab" ? GB?.cfg?.photo_delivery : GB?.cfg?.photo_guest);
  if (rule === "required" && !GF.photo) return toast(gt("needPhoto"), "err");
  const p = { kind: GF.kind, name: v("gN") || null, mobile: v("gM") || null, company: GF.company || null, vehicle: v("gV") || null, purpose: v("gP") || null, flats, group_size: GF.kind === "group" ? Number(v("gGs")) || null : null };
  if (!navigator.onLine) { if (typeof g2Queue === "function") { g2Queue(p); GF = null; return drawGate(); } }
  p.photo = await gUpload(flats[0]);
  const { data, error } = await sb.rpc("gate_new_visit2", { p });
  if (error) {
    if (error.hint === "bFields") { try { const fe = JSON.parse(error.details || "[]"); fe.forEach((x) => $({ name: "gN", mobile: "gM", vehicle: "gV", group_size: "gGs" }[x.f])?.classList.add("inv")); return toast(fe.map((x) => x.m).join(" · "), "err"); } catch (_) {} }
    if (/fetch|network/i.test(error.message || "") && typeof g2Queue === "function") { g2Queue(p); GF = null; return drawGate(); }
    return toast(gErr(error), "err");
  }
  const st = data.visits.map((x) => x.status);
  toast(st.every((x) => x === "inside") ? "✅ " + gt("cameIn", { n: p.company || p.name || "" }) : "🔔 " + gt("sent") + (data.visits.length > 1 ? ` (${data.visits.length})` : ""));
  GF = null; await refreshGate(); drawGate();
}
async function gCheckCode() {
  const c = (GF.code || "").trim(); if (c.length !== 6) return toast(gt("enterCode"), "err");
  const { data, error } = await sb.rpc("gate_code", { p_code: c, p_use: false, p_name: null, p_vehicle: null, p_photo: null });
  if (error) { GF.info = null; drawGate(); return toast(gErr(error), "err"); }
  GF.info = data; drawGate();
}
async function gUseCode() {
  gKeep(); const i = GF.info;
  if (i.type === "staff" && !i.inside && i.blacklisted && !confirm(gt("blSure"))) return;
  const photo = i.type === "staff" && !i.inside ? await gUpload("staff") : null;
  const { data, error } = await sb.rpc("gate_code", { p_code: GF.code, p_use: true, p_name: GF.v_gN || null, p_vehicle: GF.v_gV || null, p_photo: photo });
  if (error) return toast(gErr(error), "err");
  toast(data.action === "out" ? "🚪 " + gt("wentOut", { n: data.name }) : "✅ " + gt("cameIn", { n: data.name || data.visit?.name || "" }));
  GF = null; await refreshGate(); drawGate();
}
async function gStaffFlat(id) {
  const u = ($("gStF")?.value || "").trim().toUpperCase().replace(/\s+/g, "").replace(/^([A-I])(\d)/, "$1-$2");
  if (!/^[A-I]-\d{2,4}$/.test(u)) { $("gStF")?.classList.add("inv"); return toast(gt("flatBad"), "err"); }
  const { error } = await sb.rpc("staff_set_flat", { p_staff: id, p_unit: u, p_add: true });
  if (error) return toast(gErr(error), "err");
  toast(gt("flatAdded")); await gCheckCode();
}
async function gSaveStaff() {
  gKeep(); const v = (k) => ($(k)?.value || "").trim();
  if (GF.block && GF.flat && !GF.flats.includes(`${GF.block}-${GF.flat}`)) GF.flats.push(`${GF.block}-${GF.flat}`);
  if (!v("gN")) return toast(gt("needName"), "err");
  if (!GF.flats.length) return toast(gt("pickFlat"), "err");
  const photo = await gUpload("staff");
  const { data, error } = await sb.rpc("gate_guard_add_staff", { p_name: v("gN"), p_mobile: v("gM"), p_kind: v("gK"), p_photo: photo, p_flats: GF.flats });
  if (error) return toast(gErr(error), "err");
  GF = null; drawGate();
  const m = document.createElement("div"); m.className = "gModal";
  m.innerHTML = `<div class="gBox"><h3>✅ ${gt("saved")}</h3><p style="font-size:20px">${gt("codeIs", { n: esc(data.name), c: `<b style="font-size:32px;letter-spacing:4px">${data.code}</b>` })}</p>
    <button class="gAct ok big" onclick="this.closest('.gModal').remove()">OK</button></div>`;
  document.body.appendChild(m);
}
