// Serenity Society Management — Gate for residents (tile in the residents' app)
// Approve / deny visitors at the gate, pre-approve guests, deliveries, cabs and visiting help (6-digit code + QR),
// manage daily help, see who came and went, and manage the members of the flat. like the big society apps, free.
const Gate = (() => {
  Object.assign(TX.en, {
    tGate: "Gate", tGateSub: "Visitors, passes, daily help", gHome: "Gate", gHelp: "Daily help", gLog: "Activity", gFlat: "My flat",
    gJoinT: "Join your flat", gJoinP: "Connect to {f} to approve visitors at the gate. The committee or a family member already on the app will approve you.",
    gRole: "You are", rOwner: "Owner", rTenant: "Tenant", rFamily: "Family member", gJoin: "Send request", gPending: "Waiting for approval to join {f}. A family member on the app or the committee will approve you.",
    gRejected: "Your request to join {f} was not approved. Please contact the committee.", gChange: "Change flat",
    gAt: "At the gate now", gAllow: "Allow", gDeny: "Deny", gLeave: "Leave at gate", gAnswered: "Answered by {n}", gWaitFor: "waiting {m} min",
    gPre: "Pre-approve", gGuest: "Guest", gCab: "Cab", gDelivery: "Delivery", gVisit: "Visiting help", gPasses: "Active passes", gNoPass: "No active passes.",
    gQuick: "Quick (once)", gGroup: "Party / group", gFreq: "Frequent", gQuickS: "One visit, for a few hours", gGroupS: "One code for many guests", gFreqS: "Long-term code (nurse, tutor, relative)",
    gPrivate: "Private – let them in without disturbing family", gSurprise: "Surprise – don't tell family members", gWhen: "Date", gStart: "From", gHours: "Valid for", gDays: "Valid for (days)",
    gMax: "How many guests", gName: "Name", gMob: "Mobile (optional)", gCompany: "Company", gAny: "Any company", gCat: "Type of work", gNote: "Note for the guard",
    gWithin: "Allow entry in the next", gHr: "{n} hours", gHr1: "1 hour", gDay: "{n} days", gCreate: "Create pass", gCode: "Entry code", gShareWa: "Share on WhatsApp", gCopy: "Copy code",
    gCopied: "Code copied", gCancelPass: "Cancel pass", gSureCancel: "Cancel this pass?", gValidTill: "valid till {d}", gUses: "{a}/{b} used", gUsesU: "used {a} times",
    gWa: "Entry pass for Serenity Space, {f}: code {c}. {v}. Show this code at the main gate.", gWaStaff: "Your Serenity Space gate code: {c} ({f}). Show it at the gate every day.",
    gStaffNone: "No daily help added yet.", gAddStaff: "Add daily help", gFind: "Find by mobile or code", gFindBtn: "Find", gNotFound: "Not found – add as new",
    gLink: "Add to my flat", gKind: "Work", gRemove: "Remove from my flat", gSureRemove: "Remove {n} from your flat?", gInsideNow: "Inside now", gLastIn: "Last came {d}",
    gDaysMonth: "{n} days this month", gStaffMore: "Services, rate & rating", gStaffCode: "Gate code", gHouses: "works in {n} homes",
    gNoLog: "No entries in the last 7 days.", gToday: "Today", gYesterday: "Yesterday", sInside: "INSIDE", sLeft: "LEFT", sWaiting: "WAITING", sApproved: "APPROVED", sDenied: "DENIED", sExpired: "NO ANSWER", sAt_gate: "AT GATE",
    vApp: "Allowed by {n}", vCall: "Allowed on phone", vPass: "Pre-approved", vStaff: "Daily help", vGuard: "By guard",
    gMembers: "Members on the app", gApprove: "Approve", gReject: "Reject", gRemoveM: "Remove", gYou: "you", gPendingM: "wants to join",
    gAlertsOn: "🔔 Turn on gate alerts", gAlertsOk: "Gate alerts are on for this phone ✓", gAlertsNo: "Alerts are blocked on this phone. Allow notifications for this app in phone settings.",
    gInstallFirst: "Install the app on the home screen to get gate alerts.", gDone: "Done ✓", gWho: "Who", gKindGuest: "Guest", gKindDelivery: "Delivery", gKindCab: "Cab", gKindHelp: "Visiting help", gKindStaff: "Daily help", gKindOther: "Visitor",
    eGName: "Please enter the guest's name.", eGMax: "Please enter how many guests can come (2 or more).",
  });
  Object.assign(TX.gu, {
    tGate: "ગેટ", tGateSub: "મુલાકાતી, પાસ, ઘરકામ સ્ટાફ", gHome: "ગેટ", gHelp: "ઘરકામ સ્ટાફ", gLog: "આવન-જાવન", gFlat: "મારો ફ્લેટ",
    gJoinT: "તમારા ફ્લેટ સાથે જોડાઓ", gJoinP: "ગેટ પર મુલાકાતીને મંજૂરી આપવા {f} સાથે જોડાઓ. કમિટી અથવા એપ પરના પરિવારના સભ્ય તમને મંજૂર કરશે.",
    gRole: "તમે", rOwner: "માલિક", rTenant: "ભાડૂઆત", rFamily: "પરિવારના સભ્ય", gJoin: "વિનંતી મોકલો", gPending: "{f} માં જોડાવાની મંજૂરી બાકી છે. એપ પરના પરિવારના સભ્ય અથવા કમિટી મંજૂર કરશે.",
    gRejected: "{f} માં જોડાવાની વિનંતી મંજૂર ન થઈ. કમિટીનો સંપર્ક કરો.", gChange: "ફ્લેટ બદલો",
    gAt: "હમણાં ગેટ પર", gAllow: "મંજૂર", gDeny: "ના", gLeave: "ગેટ પર મૂકો", gAnswered: "{n} એ જવાબ આપ્યો", gWaitFor: "{m} મિનિટથી રાહ",
    gPre: "પહેલેથી મંજૂરી", gGuest: "મહેમાન", gCab: "કેબ", gDelivery: "ડિલિવરી", gVisit: "સર્વિસ / રિપેર", gPasses: "ચાલુ પાસ", gNoPass: "કોઈ ચાલુ પાસ નથી.",
    gQuick: "ઝડપી (એક વાર)", gGroup: "પાર્ટી / ગ્રુપ", gFreq: "વારંવાર", gQuickS: "થોડા કલાક માટે એક મુલાકાત", gGroupS: "ઘણા મહેમાન માટે એક કોડ", gFreqS: "લાંબા સમયનો કોડ (નર્સ, ટ્યુટર, સગા)",
    gPrivate: "ખાનગી – પરિવારને તકલીફ આપ્યા વગર અંદર", gSurprise: "સરપ્રાઇઝ – પરિવારને જાણ ન કરો", gWhen: "તારીખ", gStart: "થી", gHours: "કેટલા સમય માટે", gDays: "કેટલા દિવસ માટે",
    gMax: "કેટલા મહેમાન", gName: "નામ", gMob: "મોબાઇલ (જરૂરી નથી)", gCompany: "કંપની", gAny: "કોઈ પણ કંપની", gCat: "કામનો પ્રકાર", gNote: "ગાર્ડ માટે નોંધ",
    gWithin: "આગળના આટલા સમયમાં આવવા દો", gHr: "{n} કલાક", gHr1: "1 કલાક", gDay: "{n} દિવસ", gCreate: "પાસ બનાવો", gCode: "એન્ટ્રી કોડ", gShareWa: "WhatsApp પર મોકલો", gCopy: "કોડ કોપી કરો",
    gCopied: "કોડ કોપી થયો", gCancelPass: "પાસ રદ કરો", gSureCancel: "આ પાસ રદ કરવો છે?", gValidTill: "{d} સુધી માન્ય", gUses: "{a}/{b} વપરાયા", gUsesU: "{a} વાર વપરાયો",
    gWa: "સેરેનિટી સ્પેસ, {f} માટે એન્ટ્રી પાસ: કોડ {c}. {v}. મુખ્ય ગેટ પર આ કોડ બતાવો.", gWaStaff: "તમારો સેરેનિટી સ્પેસ ગેટ કોડ: {c} ({f}). દરરોજ ગેટ પર બતાવો.",
    gStaffNone: "હજી કોઈ ઘરકામ સ્ટાફ ઉમેર્યો નથી.", gAddStaff: "ઘરકામ સ્ટાફ ઉમેરો", gFind: "મોબાઇલ અથવા કોડથી શોધો", gFindBtn: "શોધો", gNotFound: "મળ્યા નહીં – નવા ઉમેરો",
    gLink: "મારા ફ્લેટમાં ઉમેરો", gKind: "કામ", gRemove: "મારા ફ્લેટમાંથી કાઢો", gSureRemove: "{n} ને તમારા ફ્લેટમાંથી કાઢવા છે?", gInsideNow: "હમણાં અંદર", gLastIn: "છેલ્લે {d} આવ્યા",
    gDaysMonth: "આ મહિને {n} દિવસ", gStaffMore: "સેવાઓ, દર અને રેટિંગ", gStaffCode: "ગેટ કોડ", gHouses: "{n} ઘરમાં કામ કરે છે",
    gNoLog: "છેલ્લા 7 દિવસમાં કોઈ એન્ટ્રી નથી.", gToday: "આજે", gYesterday: "ગઈકાલે", sInside: "અંદર", sLeft: "ગયા", sWaiting: "રાહમાં", sApproved: "મંજૂર", sDenied: "ના પાડી", sExpired: "જવાબ નહીં", sAt_gate: "ગેટ પર",
    vApp: "{n} એ મંજૂરી આપી", vCall: "ફોન પર મંજૂરી", vPass: "પહેલેથી મંજૂર", vStaff: "ઘરકામ સ્ટાફ", vGuard: "ગાર્ડ દ્વારા",
    gMembers: "એપ પરના સભ્યો", gApprove: "મંજૂર", gReject: "ના", gRemoveM: "કાઢો", gYou: "તમે", gPendingM: "જોડાવા માંગે છે",
    gAlertsOn: "🔔 ગેટ અલર્ટ ચાલુ કરો", gAlertsOk: "આ ફોન પર ગેટ અલર્ટ ચાલુ છે ✓", gAlertsNo: "આ ફોન પર અલર્ટ બંધ છે. ફોન સેટિંગમાં આ એપની નોટિફિકેશન ચાલુ કરો.",
    gInstallFirst: "ગેટ અલર્ટ માટે એપને હોમ સ્ક્રીન પર ઇન્સ્ટોલ કરો.", gDone: "થઈ ગયું ✓", gWho: "કોણ", gKindGuest: "મહેમાન", gKindDelivery: "ડિલિવરી", gKindCab: "કેબ", gKindHelp: "સર્વિસ / રિપેર", gKindStaff: "ઘરકામ સ્ટાફ", gKindOther: "મુલાકાતી",
    eGName: "કૃપા કરીને મહેમાનનું નામ લખો.", eGMax: "કેટલા મહેમાન આવી શકે તે લખો (2 કે વધુ).",
  });
  let D = null, GT2 = localStorage.getItem("gt_tab") || "gate", F = null, POLL = null, PHOTOS = {};
  const IC = { guest: "🧑", delivery: "🛵", cab: "🚕", help: "🔧", staff: "🧹", other: "🚶", group: "🎉", frequent: "🔁", vehicle: "🚗" };
  const kTxt = (k) => t("gKind" + ({ guest: "Guest", delivery: "Delivery", cab: "Cab", help: "Help", staff: "Staff", group: "Guest", frequent: "Guest" }[k] || "Other"));
  const flatTxt = () => (D?.member ? `${D.member.block}-${D.member.flat}` : `${CAT.profile.block}-${CAT.profile.flat}`);
  const fmtDT = (d) => new Date(d).toLocaleString(L === "gu" ? "gu-IN" : "en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
  const fmtT = (d) => new Date(d).toLocaleTimeString(L === "gu" ? "gu-IN" : "en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
  const dayKey = (d) => new Date(d).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const isMember = () => D?.member?.status === "approved" && D.waiting;

  async function load() {
    try { const r = await sb.rpc("gate_res_home"); if (!r.error) D = r.data; } catch (e) {}
    return D;
  }
  const waitingCount = () => (isMember() ? D.waiting.length : 0);
  // pilot: Gate shows only for the flats the committee chose (empty list = everyone)
  // hidden unless the server said this flat may use it (no answer = hidden)
  const open = () => D?.pilot_ok === true;   // the server decides: committee-verified pilot flats only
  function nav() {
    const n = document.getElementById("nav"); n.style.display = ""; app.classList.remove("noNav");
    document.getElementById("navIn").innerHTML = [["home", "🏠", "home"], ["gate", "🚪", "gHome"], ["help", "🧹", "gHelp"], ["log", "📜", "gLog"], ["flat", "👨‍👩‍👧", "gFlat"]].map(([k, e, l]) =>
      `<button class="${GT2 === k ? "on" : ""}" data-nobusy onclick="${k === "home" ? "openApp('home')" : `Gate.go('${k}')`}"><span class="e">${e}</span>${t(l)}${k === "gate" && waitingCount() ? `<span class="dot">${waitingCount()}</span>` : ""}</button>`).join("");
  }
  function go(tab) { GT2 = tab || GT2; localStorage.setItem("gt_tab", GT2); APP = "gate"; localStorage.setItem("res_app", "gate"); F = null; render(); window.scrollTo({ top: 0, behavior: "smooth" }); }
  async function render() {
    clearInterval(TICK); setBack();
    if (!D) await load();
    if (!open()) { APP = "home"; localStorage.setItem("res_app", "home"); return CAT?.profile ? openApp("home") : null; }
    nav();
    const p = CAT.profile;
    app.innerHTML = `<div class="hello"><span>${t("hi", { n: `<b style="color:var(--text)">${esc(p.name.split(" ")[0])}</b>` })} · ${esc(flatTxt())}</span><a href="#" onclick="renderProfile();return false">✏️ ${t("edit")}</a></div><div id="body" class="rise"></div>`;
    const b = document.getElementById("body");
    if (!isMember()) return renderJoin(b);
    if (F) return renderForm(b);
    if (GT2 === "help") renderHelp(b); else if (GT2 === "log") renderLog(b); else if (GT2 === "flat") renderFlat(b); else renderGate(b);
    clearInterval(POLL); POLL = setInterval(async () => { if (APP !== "gate" || F || document.hidden) return; const before = JSON.stringify(D?.waiting); await load(); if (JSON.stringify(D?.waiting) !== before) render(); }, 8000);
    photos();
  }
  // visitor photos come from private storage – signed links, loaded after drawing
  async function photos() {
    for (const el of document.querySelectorAll("[data-ph]")) {
      const p = el.dataset.ph; if (!PHOTOS[p]) { PHOTOS[p] = await UICam.sign(p); }
      if (PHOTOS[p]) el.innerHTML = `<img src="${PHOTOS[p]}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:inherit">`;
    }
  }
  const ph = (v, size = 52) => `<span class="gph" style="width:${size}px;height:${size}px" ${v.photo_path ? `data-ph="${esc(v.photo_path)}"` : ""}>${IC[v.kind] || "🚶"}</span>`;

  // ---------- not a member yet ----------
  function renderJoin(b) {
    const m = D?.member, f = flatTxt();
    if (m && m.status === "pending") return (b.innerHTML = `<div class="card"><h2>⏳ ${t("gJoinT")}</h2><p class="info">${t("gPending", { f: esc(`${m.block}-${m.flat}`) })}</p>
      <button class="btn s" onclick="Gate.join()">${t("gChange")}</button></div>`);
    b.innerHTML = `<div class="card"><h2>🚪 ${t("gJoinT")}</h2>${m && m.status === "rejected" ? `<p class="err">${t("gRejected", { f: esc(`${m.block}-${m.flat}`) })}</p>` : ""}
      <p>${t("gJoinP", { f: `<b>${esc(`${CAT.profile.block}-${CAT.profile.flat}`)}</b>` })}</p>
      <label>${t("gRole")}</label><div class="seg" id="gRole">${["owner", "tenant", "family"].map((r, i) => `<button class="${i === 0 ? "on" : ""}" data-r="${r}" onclick="this.parentElement.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===this))">${t("r" + r[0].toUpperCase() + r.slice(1))}</button>`).join("")}</div>
      <button class="btn" onclick="Gate.join()">${t("gJoin")}</button><p class="muted" style="margin-top:10px">✏️ ${t("edit")}: ${t("profile")}</p></div>`;
  }
  async function join() {
    const r = document.querySelector("#gRole .on")?.dataset.r || "family";
    const { error } = await sb.rpc("gate_join", { p_block: CAT.profile.block, p_flat: CAT.profile.flat, p_role: r });
    if (error) return toast(E(error), "err");
    await load(); render();
  }

  // ---------- gate: requests, pre-approve, passes ----------
  function renderGate(b) {
    const w = D.waiting, now = new Date(D.server_now || Date.now());
    b.innerHTML = `${typeof GateX !== "undefined" ? GateX.top() : ""}${w.length ? `<div class="card gwait"><h2>🔔 ${t("gAt")}</h2>${w.map((v) => `<div class="gReq">${ph(v, 64)}<div style="flex:1"><b>${esc(v.name || v.company || kTxt(v.kind))}</b>
          <div class="muted">${kTxt(v.kind)}${v.company && v.name ? " · " + esc(v.company) : ""}${v.vehicle ? " · 🚗 " + esc(v.vehicle) : ""}${v.purpose ? " · " + esc(v.purpose) : ""}</div>
          <div class="muted">${t("gWaitFor", { m: Math.max(0, Math.round((now - new Date(v.created_at)) / 60000)) })}</div></div></div>
        <div class="g3"><button class="btn ok" onclick="Gate.decide('${v.id}','approve')">✅ ${t("gAllow")}</button><button class="btn no" onclick="Gate.decide('${v.id}','deny')">❌ ${t("gDeny")}</button>
          ${D.cfg?.allow_leave_at_gate && ["delivery"].includes(v.kind) ? `<button class="btn s" onclick="Gate.decide('${v.id}','leave')">📦 ${t("gLeave")}</button>` : ""}</div>`).join("<hr>")}</div>` : ""}
      ${alertsRow()}
      <div class="card"><h2>➕ ${t("gPre")}</h2><div class="gqa">
        ${[["guest", "🧑", "gGuest"], ["cab", "🚕", "gCab"], ["delivery", "🛵", "gDelivery"], ["help", "🔧", "gVisit"]].map(([k, e, l]) => `<button onclick="Gate.form('${k}')"><span>${e}</span>${t(l)}</button>`).join("")}</div></div>
      <div class="card"><h2>🎫 ${t("gPasses")}</h2>${D.passes.length ? D.passes.map(passRow).join("") : `<p class="muted">${t("gNoPass")}</p>`}</div>${typeof GateX !== "undefined" ? GateX.cards() : ""}`;
  }
  const passRow = (p) => `<div class="gPass"><div class="gCodeB">${esc(p.code)}</div><div style="flex:1"><b>${IC[p.kind] || "🧑"} ${esc(p.name || p.company || p.category || kTxt(p.kind))}</b>${p.private ? " 🤫" : ""}
      <div class="muted">${t(p.kind === "group" ? "gGroup" : p.kind === "frequent" ? "gFreq" : p.kind === "guest" ? "gQuick" : p.kind === "delivery" ? "gDelivery" : p.kind === "cab" ? "gCab" : "gVisit")} · ${t("gValidTill", { d: fmtDT(p.valid_to) })} · ${p.max_uses ? t("gUses", { a: p.used, b: p.max_uses }) : t("gUsesU", { a: p.used })}</div>
      ${p.days ? `<div class="muted">📅 ${p.days.map((d) => ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][d]).join(", ")}${p.time_from ? " · " + String(p.time_from).slice(0, 5) + "–" + String(p.time_to || "23:59").slice(0, 5) : ""}</div>` : ""}
      <div class="g3" style="margin-top:6px"><a class="btn s sm" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(waText(p))}">💬 WhatsApp</a><button class="btn s sm" style="color:var(--red)" onclick="Gate.cancelPass('${p.id}')">✖ ${t("cancelS")}</button></div></div></div>`;
  const waText = (p) => t("gWa", { f: flatTxt(), c: p.code, v: t("gValidTill", { d: fmtDT(p.valid_to) }) + (p.name ? ` (${p.name})` : "") });
  async function decide(id, d) {
    const { data, error } = await sb.rpc("gate_decide", { p_visit: id, p_decision: d });
    if (error) return toast(E(error), "err");
    if (data && data.ok === false) toast(t("gAnswered", { n: data.by || "" }));
    else toast(t("gDone"));
    await load(); render();
  }
  async function cancelPass(id) { if (!confirm(t("gSureCancel"))) return; const { error } = await sb.rpc("gate_cancel_pass", { p_id: id }); if (error) return toast(E(error), "err"); await load(); render(); }

  // ---------- pre-approval forms ----------
  function form(kind) { F = { kind, sub: kind === "guest" ? "guest" : kind, hours: kind === "delivery" ? 2 : kind === "cab" ? 1 : 8, days: kind === "cab" || kind === "delivery" ? 7 : 30, company: "", private: false, mode: "once", wd: [], tf: "", tt: "" }; render(); window.scrollTo({ top: 0 }); }
  const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const nowHM = () => new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
  const chips = (list, cur, set) => `<div class="gchips2">${list.map((c) => `<button class="${cur === c ? "on" : ""}" onclick="${set}='${esc(c).replace(/'/g, "\\'")}';Gate.keep();Gate.redraw()">${esc(c)}</button>`).join("")}</div>`;
  function renderForm(b) {
    const k = F.kind, cfg = D.cfg || {};
    const hoursSel = (opts) => `<select id="gfH" onchange="F_set('hours',this.value)">${opts.map((h) => `<option value="${h}" ${Number(F.hours) === h ? "selected" : ""}>${h === 1 ? t("gHr1") : t("gHr", { n: h })}</option>`).join("")}</select>`;
    let body = "";
    if (k === "guest") {
      body = `<div class="gtypes">${[["guest", "gQuick", "gQuickS", "🧑"], ["group", "gGroup", "gGroupS", "🎉"], ["frequent", "gFreq", "gFreqS", "🔁"]].map(([s, l, d, e]) =>
          `<button class="${F.sub === s ? "on" : ""}" onclick="Gate.keep();F_set('sub','${s}')"><span>${e}</span><b>${t(l)}</b><small>${t(d)}</small></button>`).join("")}</div>
        <label>${F.sub === "group" ? t("gNote") : t("gName")}</label><input id="gfN" value="${esc(F.name || "")}">
        ${F.sub !== "group" ? `<label>${t("gMob")}</label><input id="gfM" type="tel" inputmode="tel" value="${esc(F.mobile || "")}">` : `<label>${t("gMax")}</label><input id="gfX" type="number" min="2" max="500" inputmode="numeric" value="${esc(F.max || "")}">`}
        ${F.sub === "frequent" ? `<label>${t("gDays")}</label><select id="gfD">${[7, 15, 30, 60, 90, 180, 365].map((d) => `<option value="${d}" ${Number(F.days) === d ? "selected" : ""}>${t("gDay", { n: d })}</option>`).join("")}</select>${typeof GateX !== "undefined" ? GateX.freqFields() : ""}`
          : `<div class="g2"><div><label>${t("gWhen")}</label><input id="gfDate" type="date" min="${today()}" value="${esc(F.date || today())}"></div><div><label>${t("gStart")}</label><input id="gfTime" type="time" value="${esc(F.time || nowHM())}"></div></div>
             <label>${t("gHours")}</label>${hoursSel([2, 4, 8, 12, 24, 48])}`}
        <label class="gchk"><input type="checkbox" id="gfP" ${F.private ? "checked" : ""}> 🤫 ${t("gPrivate")}</label>`;
    } else if (k === "delivery" || k === "cab") {
      const list = k === "delivery" ? cfg.delivery_companies || [] : cfg.cab_companies || [];
      body = `<label>${t("gCompany")}</label>${chips([t("gAny"), ...list.filter((c) => c !== "Other")], F.company || t("gAny"), "F.company")}
        ${typeof GateX !== "undefined" ? GateX.modeFields(k) : ""}
        ${F.mode === "frequent" ? `<label>${t("gDays")}</label><select id="gfD">${[7, 15, 30, 60, 90].map((d) => `<option value="${d}" ${Number(F.days) === d ? "selected" : ""}>${t("gDay", { n: d })}</option>`).join("")}</select>` : `<label>${t("gWithin")}</label>${hoursSel(k === "cab" ? [1, 2, 4] : [1, 2, 4, 8, 12, 24])}`}
        ${k === "delivery" ? `<label class="gchk"><input type="checkbox" id="gfP" ${F.private ? "checked" : ""}> 🎁 ${t("gSurprise")}</label>` : ""}`;
    } else {
      body = `<label>${t("gCat")}</label>${chips(cfg.help_categories || [], F.company, "F.company")}
        <label>${t("gName")}</label><input id="gfN" value="${esc(F.name || "")}"><label>${t("gMob")}</label><input id="gfM" type="tel" inputmode="tel" value="${esc(F.mobile || "")}">
        <div class="g2"><div><label>${t("gWhen")}</label><input id="gfDate" type="date" min="${today()}" value="${esc(F.date || today())}"></div><div><label>${t("gStart")}</label><input id="gfTime" type="time" value="${esc(F.time || nowHM())}"></div></div>
        <label>${t("gHours")}</label>${hoursSel([1, 2, 4, 8, 12])}`;
    }
    b.innerHTML = `<div class="card"><button class="btn s sm" data-nobusy onclick="Gate.close()">${t("back")}</button>
      <h2 style="margin-top:12px">${IC[k]} ${t(k === "guest" ? "gGuest" : k === "cab" ? "gCab" : k === "delivery" ? "gDelivery" : "gVisit")}</h2>${body}
      <button class="btn" onclick="Gate.create()">✅ ${t("gCreate")}</button></div>`;
  }
  function keep() { const v = (id) => document.getElementById(id); if (!F) return;
    if (v("gfN")) F.name = v("gfN").value; if (v("gfM")) F.mobile = v("gfM").value; if (v("gfX")) F.max = v("gfX").value; if (v("gfD")) F.days = v("gfD").value;
    if (v("gfDate")) F.date = v("gfDate").value; if (v("gfTime")) F.time = v("gfTime").value; if (v("gfH")) F.hours = v("gfH").value; if (v("gfP")) F.private = v("gfP").checked;
    if (v("gfTf")) F.tf = v("gfTf").value; if (v("gfTt")) F.tt = v("gfTt").value; }
  window.F_set = (k, v) => { keep(); F[k] = v; render(); };
  Object.defineProperty(window, "F", { get: () => F, configurable: true });
  async function create() {
    keep(); const k = F.kind;
    const sub = k === "guest" ? F.sub : k;
    if (sub === "guest" && !String(F.name || "").trim()) return fieldErr("gfN", t("eGName"));
    if (sub === "frequent" && !String(F.name || "").trim()) return fieldErr("gfN", t("eGName"));
    if (sub === "group" && !(Number(F.max) >= 2)) return fieldErr("gfX", t("eGMax"));
    if (F.mobile && !MOB_OK(F.mobile)) return fieldErr("gfM", t("eProfMob"));
    const from = sub === "frequent" || k === "delivery" || k === "cab" ? null : new Date(`${F.date || today()}T${F.time || nowHM()}:00+05:30`).toISOString();
    const company = k === "help" ? null : F.company && F.company !== t("gAny") ? F.company : null;
    if (sub === "frequent" && F.tf && F.tt && F.tt <= F.tf) return fieldErr("gfTt", t("eGTime"));
    const { data, error } = await sb.rpc("gate_create_pass2", { p: { kind: sub, name: F.name || null, mobile: F.mobile || null, company, category: k === "help" ? F.company || null : null,
      from, hours: Number(F.hours) || 8, days: Number(F.days) || 30, max_uses: sub === "group" ? Number(F.max) : null, private: k !== "delivery" && !!F.private, surprise: k === "delivery" && !!F.private,
      note: sub === "group" ? F.name || null : null, mode: k === "delivery" || k === "cab" ? F.mode : null, weekdays: sub === "frequent" ? F.wd : null, time_from: sub === "frequent" ? F.tf || null : null, time_to: sub === "frequent" ? F.tt || null : null } });
    if (error) {
      if (error.hint === "bFields") { try { const fe = JSON.parse(error.details || "[]"); const id = { name: "gfN", mobile: "gfM", max_uses: "gfX", days: "gfD", time_to: "gfTt", hours: "gfH" }[fe[0]?.f]; if (id) return fieldErr(id, fe[0].m); return toast(fe.map((x) => x.m).join(" · "), "err"); } catch (_) {} }
      return toast(E(error), "err");
    }
    F = null; await load(); render(); showPass(data);
  }
  function showPass(p) {
    let qr = ""; try { const q = qrcode(0, "M"); q.addData("SSGATE:" + p.code); q.make(); qr = q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); } catch (_) {}
    const m = document.createElement("div"); m.className = "modal";
    m.innerHTML = `<div class="card" style="max-width:420px;margin:auto;text-align:center"><h2>✅ ${t("gCode")}</h2>
      <div style="font-size:44px;font-weight:900;letter-spacing:8px;margin:6px 0">${esc(p.code)}</div><div style="max-width:200px;margin:0 auto">${qr}</div>
      <p class="muted">${esc(p.name || p.company || p.category || "")} · ${t("gValidTill", { d: fmtDT(p.valid_to) })}</p>
      <a class="btn" style="text-decoration:none" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(waText(p))}">💬 ${t("gShareWa")}</a>
      <button class="btn s" onclick="navigator.clipboard?.writeText('${esc(p.code)}');toast(t('gCopied'))">📋 ${t("gCopy")}</button>
      <button class="btn s" onclick="this.closest('.modal').remove()">${t("mClose")}</button></div>`;
    document.body.appendChild(m);
  }

  // ---------- daily help ----------
  function renderHelp(b) {
    const s = D.staff;
    b.innerHTML = `<div class="card"><h2>🧹 ${t("gHelp")}</h2>${s.length ? s.map((x) => `<div class="gStaff">${ph({ kind: "staff", photo_path: x.photo_path }, 56)}<div style="flex:1">
        <b>${esc(x.name)}</b> ${x.inside ? `<span class="chip ok">${t("gInsideNow")}</span>` : ""}<div class="muted">${esc(x.kind)} · ${t("gDaysMonth", { n: x.days })}${x.flats > 1 ? " · " + t("gHouses", { n: x.flats }) : ""}</div>
        <div class="muted">${x.last_in ? t("gLastIn", { d: fmtDT(x.last_in) }) : ""}</div><div class="muted">${t("gStaffCode")}: <b>${esc(x.code)}</b></div>
        <div class="g3" style="margin-top:6px">${x.mobile ? `<a class="btn s sm" href="tel:${esc(x.mobile)}">📞</a>` : ""}<a class="btn s sm" target="_blank" rel="noopener" href="https://wa.me/${x.mobile ? "91" + esc(String(x.mobile).replace(/\D/g, "").slice(-10)) : ""}?text=${encodeURIComponent(t("gWaStaff", { c: x.code, f: flatTxt() }))}">💬</a>
          ${typeof Staff !== "undefined" && Staff.open() && Staff.byId(x.id) ? `<button class="btn s sm" onclick="Staff.profile('${x.id}')">⭐ ${t("gStaffMore")}</button>` : ""}
          <button class="btn s sm" style="color:var(--red)" onclick="Gate.removeStaff('${x.id}','${esc(x.name).replace(/'/g, "")}')">✖ ${t("gRemove")}</button></div></div></div>`).join("") : `<p class="muted">${t("gStaffNone")}</p>`}</div>
      ${D.cfg?.resident_can_add_staff !== false ? `<div class="card"><h2>➕ ${t("gAddStaff")}</h2><label>${t("gFind")}</label><div class="g2"><input id="gsQ" inputmode="tel" placeholder="98250 12345 / 123456"><button class="btn s" style="margin-top:0" onclick="Gate.findStaff()">${t("gFindBtn")}</button></div>
        <div id="gsRes"></div></div>` : ""}`;
  }
  async function findStaff() {
    const q = document.getElementById("gsQ").value.trim(), isCode = /^\d{6}$/.test(q);
    const { data, error } = await sb.rpc("gate_res_staff", { p_action: "find", p_staff: null, p_name: null, p_mobile: isCode ? null : q, p_kind: null, p_code: isCode ? q : null });
    if (error) return toast(E(error), "err");
    const r = document.getElementById("gsRes");
    r.innerHTML = data.found ? `<div class="gStaff" style="margin-top:10px">${ph({ kind: "staff", photo_path: data.photo_path }, 52)}<div style="flex:1"><b>${esc(data.name)}</b><div class="muted">${esc(data.kind)}</div>
        <button class="btn" onclick="Gate.linkStaff('${data.id}')">➕ ${t("gLink")}</button></div></div>`
      : typeof Staff !== "undefined" && Staff.open() ? `<p class="info" style="margin-top:10px">${t("gNotFound")}</p><button class="btn" onclick="Staff.newP()">${t("stAddNew")}</button>`
      : `<p class="info" style="margin-top:10px">${t("gNotFound")}</p><label>${t("gName")}</label><input id="gsN"><label>${t("mobile")}</label><input id="gsM" type="tel" inputmode="tel" value="${isCode ? "" : esc(q)}">
         <label>${t("gKind")}</label><select id="gsK">${(D.cfg?.staff_kinds || ["Maid"]).map((k) => `<option>${esc(k)}</option>`).join("")}</select><button class="btn" onclick="Gate.addStaff()">➕ ${t("gAddStaff")}</button>`;
    photos();
  }
  async function linkStaff(id) { const { error } = await sb.rpc("gate_res_staff", { p_action: "link", p_staff: id, p_name: null, p_mobile: null, p_kind: null, p_code: null }); if (error) return toast(E(error), "err"); await load(); render(); toast(t("gDone")); }
  async function addStaff() {
    const v = (k) => document.getElementById(k).value.trim();
    if (!v("gsN")) return fieldErr("gsN", t("eProfName"));
    if (!MOB_OK(v("gsM"))) return fieldErr("gsM", t("eProfMob"));
    const { data, error } = await sb.rpc("gate_res_staff", { p_action: "add", p_staff: null, p_name: v("gsN"), p_mobile: v("gsM"), p_kind: v("gsK"), p_code: null });
    if (error) return toast(E(error), "err");
    await load(); render(); toast(`${t("gStaffCode")}: ${data.code}`);
  }
  async function removeStaff(id, n) { if (!confirm(t("gSureRemove", { n }))) return; const { error } = await sb.rpc("gate_res_staff", { p_action: "remove", p_staff: id, p_name: null, p_mobile: null, p_kind: null, p_code: null }); if (error) return toast(E(error), "err"); await load(); render(); }

  // ---------- activity log ----------
  function renderLog(b) {
    const list = D.today; if (!list.length) return (b.innerHTML = `<div class="card empty"><div class="big">📜</div>${t("gNoLog")}</div>`);
    const td = dayKey(new Date()), yd = dayKey(Date.now() - 864e5); let last = "";
    b.innerHTML = list.map((v) => {
      const k = dayKey(v.in_at || v.created_at), head = k !== last ? `<h3 class="gday">${k === td ? t("gToday") : k === yd ? t("gYesterday") : fmtDT(k + "T12:00:00+05:30").split(",")[0]}</h3>` : ""; last = k;
      const st = { inside: "ok", left: "", waiting: "due", approved: "ok", denied: "bad", expired: "", at_gate: "due" }[v.status];
      const via = v.via === "app" ? t("vApp", { n: esc(v.decided_name || "") }) : v.via === "call" ? t("vCall") : v.via === "pass" ? t("vPass") : v.via === "staff" ? t("vStaff") : "";
      return `${head}<div class="card gLog">${ph(v, 48)}<div style="flex:1"><div style="display:flex;justify-content:space-between;gap:6px"><b>${esc(v.name || v.company || kTxt(v.kind))}</b><span class="chip ${st}">${t("s" + v.status[0].toUpperCase() + v.status.slice(1))}</span></div>
        <div class="muted">${kTxt(v.kind)}${v.company && v.name ? " · " + esc(v.company) : ""} · ${v.in_at ? "⬅ " + fmtT(v.in_at) : fmtT(v.created_at)}${v.out_at ? " · ➡ " + fmtT(v.out_at) : ""}</div>
        ${via ? `<div class="muted">✔ ${via}</div>` : ""}${typeof GateX !== "undefined" ? GateX.wrongBtn(v) : ""}</div></div>`;
    }).join("");
  }

  // ---------- my flat ----------
  function renderFlat(b) {
    b.innerHTML = `<div class="card"><h2>👨‍👩‍👧 ${esc(flatTxt())} · ${t("gMembers")}</h2>${D.members.map((m) => `<div class="gStaff"><span class="gph" style="width:44px;height:44px">${m.status === "pending" ? "⏳" : "👤"}</span><div style="flex:1">
        <b>${esc(m.name)}</b>${m.me ? ` <span class="muted">(${t("gYou")})</span>` : ""}<div class="muted">${t("r" + m.role[0].toUpperCase() + m.role.slice(1))}${m.status === "pending" ? " · " + t("gPendingM") : ""}${m.mobile ? " · " + esc(m.mobile) : ""}</div>
        ${m.status === "pending" ? `<div class="g3" style="margin-top:6px"><button class="btn sm ok" onclick="Gate.member('${m.user_id}','approved')">✅ ${t("gApprove")}</button><button class="btn s sm" onclick="Gate.member('${m.user_id}','rejected')">${t("gReject")}</button></div>`
          : !m.me ? `<button class="btn s sm" style="color:var(--red);margin-top:6px;width:auto" onclick="Gate.member('${m.user_id}','removed')">✖ ${t("gRemoveM")}</button>` : ""}</div></div>`).join("")}</div>${typeof GateX !== "undefined" ? GateX.kids() : ""}${alertsRow()}`;
  }
  async function member(u, st) { const { error } = await sb.rpc("gate_member_decide", { p_user: u, p_status: st }); if (error) return toast(E(error), "err"); await load(); render(); }

  // ---------- phone alerts ----------
  let PUSH = null;
  function alertsRow() {
    if (!("Notification" in window) || !("serviceWorker" in navigator) || !window.SSP_CONFIG?.VAPID_PUBLIC_KEY) return "";
    if (Notification.permission === "denied") return `<p class="warnbox">${t("gAlertsNo")}</p>`;
    if (PUSH) return `<p class="muted" style="margin:0 0 12px">${t("gAlertsOk")}</p>`;
    return `<button class="btn s" style="margin:0 0 14px" onclick="Gate.alerts(true)">${t("gAlertsOn")}</button>`;
  }
  const b64u = (s) => { const p = "=".repeat((4 - (s.length % 4)) % 4); const x = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(x, (c) => c.charCodeAt(0)); };
  async function alerts(ask) {
    try {
      if (!("serviceWorker" in navigator) || !window.SSP_CONFIG?.VAPID_PUBLIC_KEY) return;
      if (ask && Notification.permission !== "granted" && (await Notification.requestPermission()) !== "granted") return render();
      if (Notification.permission !== "granted") return;
      const reg = await navigator.serviceWorker.ready; let sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(SSP_CONFIG.VAPID_PUBLIC_KEY) });
      const j = sub.toJSON(); await sb.rpc("gate_save_push", { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_lang: L });
      PUSH = true; if (ask) render();
    } catch (e) { if (ask) toast(t("gInstallFirst"), "err"); }
  }
  // opened from a notification: events.html?gate=<visit id>&do=approve|deny
  async function fromLink() {
    const u = new URL(location.href), g = u.searchParams.get("gate"), d = u.searchParams.get("do");
    if (!g) return false;
    history.replaceState(null, "", location.pathname);
    await load(); if (!open()) return false; GT2 = "gate";
    if (d && g !== "home" && isMember()) { await sb.rpc("gate_decide", { p_visit: g, p_decision: d === "approve" ? "approve" : "deny" }); await load(); toast(t("gDone")); }
    go("gate"); return true;
  }
  return { load, D: () => D, go, render, join, decide, cancelPass, form, create, keep, redraw: () => render(), close: () => { F = null; render(); }, findStaff, linkStaff, addStaff, removeStaff, member, alerts, fromLink, waiting: waitingCount, open, member_: () => D?.member };
})();
