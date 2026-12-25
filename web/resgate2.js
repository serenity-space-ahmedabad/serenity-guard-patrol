// Serenity Space — Gate go-live additions (residents): SOS button, parcels with collection code, material gatepass (request, owner approval),
// child exit alert list, wrong-entry report, and the extra pre-approval options (frequent days / times, delivery once / always, cab frequent).
const GateX = (() => {
  Object.assign(TX.en, {
    xSos: "🆘 SOS", xSosT: "Emergency – SOS", xSosInfo: "Rings all guards on duty, the committee and your family at once. After sending, you can also send it to your emergency contacts on WhatsApp.",
    xSosK: { fire: "🔥 Fire", medical: "🚑 Medical", theft: "🚨 Theft", lift: "🛗 Lift stuck", other: "🆘 Other" }, xSosPlace: "Where exactly (optional)", xSosNote: "Note (optional)", xSosSend: "Send SOS now",
    xSosSent: "SOS sent ✓ Guards and committee are alerted.", xSosWa: "💬 Send to my emergency contacts", xSosOpen: "SOS open – {k}", xSosAck: "✅ {n} is coming", xSosDone: "Close (we are safe)", xSosNoCont: "No emergency contacts saved – add them in your profile.",
    xParcels: "📦 Parcels at the gate", xParcelCode: "Code {c}", xParcelInfo: "Give this 4-digit code to whoever collects the parcel from the guard.", xCollected: "Collected by {n}",
    xGp: "📤 Material gatepass", xGpNew: "➕ Ask for a gatepass", xGpInfo: "Taking furniture or big items out? The guard lets them out only with an approved gatepass. Tenants' gatepasses need the owner's approval.",
    xGpItems: "Items going out", xGpItemsPh: "e.g. 1 sofa, 2 cartons of books", xGpDate: "Date", xGpWho: "Carried by", xGpWhoK: { resident: "Our family", staff: "Our daily help", mover: "Movers / tempo", other: "Someone else" },
    xGpCarrier: "Name of the person carrying", xGpPhoto: "Photo of the items (optional)", xGpSend: "Send", xGpSent: "Gatepass {n} – {s}", xGpApprove: "Gatepasses to approve (you are the owner)",
    xGpSt: { owner: "Waiting for owner", approved: "Approved", rejected: "Not approved", cancelled: "Cancelled", closed: "Went out", stopped: "Stopped at gate" }, xGpCancel: "Cancel", xGpReason: "Reason for not approving",
    xKids: "🧒 Child exit alert", xKidsInfo: "Tick children who should not leave alone. If the guard sees them going out alone, you get an alert at once.", xKidsNone: "No family members in your flat record. Ask the committee to add them.", xKidsLog: "Recent alerts",
    xWrong: "⚠️ Wrong entry?", xWrongQ: "What was wrong with this entry? (e.g. We did not allow this visitor)", xWrongDone: "Reported to the committee ✓", xWrongSent: "⚠️ Reported",
    xWd: "On these days", xTf: "From", xTt: "To", xTimeInfo: "Leave days and times empty for any time.", xMode: "How often", xModeK: { once: "Once", multiple: "Many times in this window", frequent: "Every day for some days" },
    eGTime: "The end time must be after the start time.", fXItems: "List the items going out.", fXDate: "Choose a date from today to 30 days ahead.", fXCarrier: "Write the name of the person carrying it.",
  });
  Object.assign(TX.gu, {
    xSos: "🆘 SOS", xSosT: "કટોકટી – SOS", xSosInfo: "ફરજ પરના બધા ગાર્ડ, કમિટી અને આપના પરિવારને તરત જાણ થાય છે. પછી WhatsApp પર ઇમરજન્સી સંપર્કોને પણ મોકલી શકો.",
    xSosK: { fire: "🔥 આગ", medical: "🚑 મેડિકલ", theft: "🚨 ચોરી", lift: "🛗 લિફ્ટ અટકી", other: "🆘 અન્ય" }, xSosPlace: "બરાબર ક્યાં (મરજિયાત)", xSosNote: "નોંધ (મરજિયાત)", xSosSend: "હમણાં SOS મોકલો",
    xSosSent: "SOS મોકલ્યું ✓ ગાર્ડ અને કમિટીને જાણ થઈ.", xSosWa: "💬 ઇમરજન્સી સંપર્કોને મોકલો", xSosOpen: "SOS ચાલુ – {k}", xSosAck: "✅ {n} આવે છે", xSosDone: "બંધ કરો (અમે સલામત છીએ)", xSosNoCont: "કોઈ ઇમરજન્સી સંપર્ક નથી – પ્રોફાઇલમાં ઉમેરો.",
    xParcels: "📦 ગેટ પર પાર્સલ", xParcelCode: "કોડ {c}", xParcelInfo: "પાર્સલ લેવા જનારને આ 4 આંકડાનો કોડ આપો.", xCollected: "{n} લઈ ગયા",
    xGp: "📤 સામાન ગેટપાસ", xGpNew: "➕ ગેટપાસ માંગો", xGpInfo: "ફર્નિચર કે મોટો સામાન બહાર લઈ જાઓ છો? મંજૂર ગેટપાસ વગર ગાર્ડ જવા નહીં દે. ભાડૂતના ગેટપાસ માટે માલિકની મંજૂરી જરૂરી.",
    xGpItems: "બહાર જતો સામાન", xGpItemsPh: "દા.ત. 1 સોફા, પુસ્તકોના 2 બોક્સ", xGpDate: "તારીખ", xGpWho: "કોણ લઈ જશે", xGpWhoK: { resident: "અમારો પરિવાર", staff: "અમારા ઘરકામ સ્ટાફ", mover: "મુવર્સ / ટેમ્પો", other: "બીજું કોઈ" },
    xGpCarrier: "લઈ જનારનું નામ", xGpPhoto: "સામાનનો ફોટો (મરજિયાત)", xGpSend: "મોકલો", xGpSent: "ગેટપાસ {n} – {s}", xGpApprove: "મંજૂર કરવાના ગેટપાસ (આપ માલિક છો)",
    xGpSt: { owner: "માલિકની રાહ", approved: "મંજૂર", rejected: "નામંજૂર", cancelled: "રદ", closed: "બહાર ગયો", stopped: "ગેટ પર રોક્યો" }, xGpCancel: "રદ કરો", xGpReason: "નામંજૂરીનું કારણ",
    xKids: "🧒 બાળક બહાર જાય તો જાણ", xKidsInfo: "જે બાળકો એકલા બહાર ન જવા જોઈએ તે પસંદ કરો. ગાર્ડ તેમને એકલા જતા જુએ તો તરત જાણ થશે.", xKidsNone: "ફ્લેટના રેકોર્ડમાં પરિવારના સભ્ય નથી.", xKidsLog: "તાજેતરની જાણ",
    xWrong: "⚠️ ખોટી એન્ટ્રી?", xWrongQ: "આ એન્ટ્રીમાં શું ખોટું હતું?", xWrongDone: "કમિટીને જણાવ્યું ✓", xWrongSent: "⚠️ જણાવ્યું",
    xWd: "આ દિવસોમાં", xTf: "થી", xTt: "સુધી", xTimeInfo: "કોઈ પણ સમય માટે દિવસ અને સમય ખાલી રાખો.", xMode: "કેટલી વાર", xModeK: { once: "એક વાર", multiple: "આ સમયમાં ઘણી વાર", frequent: "થોડા દિવસ રોજ" },
    eGTime: "અંતનો સમય શરૂઆત પછી હોવો જોઈએ.", fXItems: "બહાર જતો સામાન લખો.", fXDate: "આજથી 30 દિવસમાં તારીખ પસંદ કરો.", fXCarrier: "લઈ જનારનું નામ લખો.",
  });
  let X = null, GPF = null, ERR = {};
  const fdt = (d) => (d ? new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }) : "");
  async function load() { try { const r = await sb.rpc("gate_res_extra"); X = r.error ? null : r.data; } catch (_) { X = null; } return X; }
  const redraw = async () => { await load(); Gate.render(); };
  // ---------- gate tab: SOS + parcels + gatepasses ----------
  function top() {
    if (!X) { load().then(() => X && Gate.render()); return ""; }
    const open = (X.sos || []).filter((s) => s.status !== "closed");
    return `${open.map((s) => `<div class="card" role="alert" style="border:2px solid #dc2626"><b>🆘 ${t("xSosOpen", { k: t("xSosK")[s.kind] })}</b><div class="muted">${fdt(s.created_at)}${s.ack_by ? " · " + t("xSosAck", { n: esc(s.ack_by) }) : ""}</div>
        <button class="btn s sm" onclick="GateX.sosClose('${s.id}')">${t("xSosDone")}</button></div>`).join("")}
      <button class="btn sosbtn" id="gxSos" style="width:100%;min-height:56px;font-size:18px;margin-bottom:10px" onclick="GateX.sos()">${t("xSos")}</button>
      ${(X.parcels || []).filter((p) => p.status === "waiting").map((p) => `<div class="card" style="border:2px solid #f59e0b"><b>📦 ${esc(p.company || t("xParcels"))}${p.count > 1 ? " ×" + p.count : ""}</b> ${UIInfo.i(t("xParcelInfo"))}
        <div style="font-size:28px;font-weight:900;letter-spacing:6px">${t("xParcelCode", { c: esc(p.otp) })}</div><div class="muted">${fdt(p.at)}</div></div>`).join("")}`;
  }
  function cards() {
    if (!X) return "";
    const gp = X.gatepasses || [], ap = X.to_approve || [];
    return `${ap.length ? `<div class="card" style="border:2px solid #f59e0b"><h2>✅ ${t("xGpApprove")}</h2>${ap.map((g) => `<div class="gPass"><div style="flex:1"><b>${esc(g.no)} · ${esc(g.by_name || "")}</b><div>${esc(g.items)}</div><div class="muted">${esc(g.carry_on)}${g.carrier ? " · " + esc(g.carrier) : ""}</div>
        <div class="g3" style="margin-top:6px"><button class="btn ok sm" onclick="GateX.gpDecide('${g.id}',true)">✅ ${t("gApprove")}</button><button class="btn s sm" onclick="GateX.gpDecide('${g.id}',false)">${t("gReject")}</button></div></div></div>`).join("")}</div>` : ""}
      <div class="card" id="gx_gp"><h2>${t("xGp")} ${UIInfo.i(t("xGpInfo"))}</h2>${GPF ? gpForm() : `<button class="btn s" onclick="GateX.gpNew()">${t("xGpNew")}</button>`}
        ${gp.slice(0, 6).map((g) => `<div class="gPass"><div style="flex:1"><b>${esc(g.no)}</b> <span class="chip ${g.status === "approved" || g.status === "closed" ? "ok" : g.status === "owner" ? "due" : g.status === "rejected" || g.status === "stopped" ? "bad" : ""}">${t("xGpSt")[g.status]}</span>
          <div>${esc(g.items)}</div><div class="muted">${esc(g.carry_on)}${g.reason ? " · " + esc(g.reason) : ""}${g.guard_note ? " · " + esc(g.guard_note) : ""}</div>
          ${["owner", "approved"].includes(g.status) ? `<button class="btn s sm" style="width:auto;margin-top:4px" onclick="GateX.gpCancel('${g.id}')">${t("xGpCancel")}</button>` : ""}</div></div>`).join("")}</div>
      ${(X.parcels || []).filter((p) => p.status !== "waiting").length ? `<div class="card"><h2>${t("xParcels")}</h2>${X.parcels.filter((p) => p.status !== "waiting").slice(0, 5).map((p) => `<div class="muted">📦 ${esc(p.company || "")} · ${fdt(p.at)} · ${t("xCollected", { n: esc(p.collected_by || "") })}</div>`).join("")}</div>` : ""}`;
  }
  const er = (k) => (ERR[k] ? `<div class="ferr" role="alert">⚠ ${ERR[k]}</div>` : ""), inv = (k) => (ERR[k] ? ' class="inv" aria-invalid="true"' : "");
  function gpForm() {
    const tdy = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    return `<p class="muted" style="font-size:12.5px;margin:0 0 6px"><span class="req">*</span> = ${t("hdReqd") || "required"}</p>
      <div data-f><label for="gxI">${t("xGpItems")} ${UIInfo.req()}</label><textarea id="gxI" rows="2" maxlength="1000" placeholder="${esc(t("xGpItemsPh"))}"${inv("items")}>${esc(GPF.items || "")}</textarea>${er("items")}</div>
      <div class="g2"><div data-f><label for="gxD">${t("xGpDate")} ${UIInfo.req()}</label><input id="gxD" type="date" min="${tdy}" value="${esc(GPF.carry_on || tdy)}"${inv("carry_on")}>${er("carry_on")}</div>
        <div data-f><label for="gxW">${t("xGpWho")} ${UIInfo.req()}</label><select id="gxW" onchange="GateX.gpKeep();GateX.gpSet('carrier_kind',this.value)">${Object.entries(t("xGpWhoK")).map(([k, l]) => `<option value="${k}" ${GPF.carrier_kind === k ? "selected" : ""}>${l}</option>`).join("")}</select></div></div>
      ${GPF.carrier_kind !== "resident" ? `<div data-f><label for="gxC">${t("xGpCarrier")} ${UIInfo.req()}</label><input id="gxC" maxlength="80" value="${esc(GPF.carrier || "")}"${inv("carrier")}>${er("carrier")}</div>` : ""}
      <div data-f><label for="gxP">${t("xGpPhoto")}</label><input id="gxP" type="file" accept="image/*"></div>
      <div class="g3"><button class="btn" id="gxGo" onclick="GateX.gpSend()">${t("xGpSend")}</button><button class="btn s" onclick="GateX.gpNew(true)">${t("back")}</button></div>`;
  }
  function gpNew(close) { GPF = close ? null : { carrier_kind: "resident" }; ERR = {}; Gate.render(); setTimeout(() => document.getElementById("gx_gp")?.scrollIntoView({ block: "center" }), 50); }
  function gpKeep() { const v = (id) => document.getElementById(id); if (!GPF) return; if (v("gxI")) GPF.items = v("gxI").value; if (v("gxD")) GPF.carry_on = v("gxD").value; if (v("gxC")) GPF.carrier = v("gxC").value; if (v("gxW")) GPF.carrier_kind = v("gxW").value; }
  function gpSet(k, v) { GPF[k] = v; Gate.render(); }
  async function gpSend() {
    gpKeep(); ERR = {};
    if ((GPF.items || "").trim().length < 3) ERR.items = t("fXItems");
    if (GPF.carrier_kind !== "resident" && (GPF.carrier || "").trim().length < 2) ERR.carrier = t("fXCarrier");
    if (Object.keys(ERR).length) { Gate.render(); return document.querySelector("#gx_gp .inv")?.focus(); }
    let photo = null; const f = document.getElementById("gxP")?.files?.[0];
    if (f) { const blob = (await UICam.shrink(f, 1200)) || f, u = X.people?.[0]?.unit || (Gate.member_() ? `${Gate.member_().block}-${Gate.member_().flat}` : "x"); const path = `${u}/gp-${Date.now()}.jpg`; const up = await sb.storage.from("gate").upload(path, blob, { contentType: "image/jpeg" }); if (!up.error) photo = path; }
    const { data, error } = await sb.rpc("gate_gp_request", { p: { items: GPF.items, carry_on: GPF.carry_on || new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }), carrier_kind: GPF.carrier_kind, carrier: GPF.carrier || null, photo } });
    if (error) { if (error.hint === "bFields") { try { JSON.parse(error.details || "[]").forEach((x) => (ERR[x.f] = x.m)); } catch (_) {} return Gate.render(); } return toast(E(error), "err"); }
    toast(t("xGpSent", { n: data.no, s: t("xGpSt")[data.status] })); GPF = null; await redraw();
  }
  async function gpDecide(id, okk) {
    let reason = null; if (!okk) { reason = prompt(t("xGpReason")); if (!reason || reason.trim().length < 5) return; }
    const { error } = await sb.rpc("gate_gp_decide", { p_id: id, p_ok: okk, p_reason: reason }); if (error) return toast(E(error), "err"); await redraw();
  }
  async function gpCancel(id) { const { error } = await sb.rpc("gate_gp_cancel", { p_id: id }); if (error) return toast(E(error), "err"); await redraw(); }
  // ---------- SOS ----------
  function sos() {
    const m = document.createElement("div"); m.className = "modal"; m.id = "gxSosM";
    m.innerHTML = `<div class="card" style="max-width:440px;margin:auto;border:3px solid #dc2626"><h2 style="color:#dc2626">${t("xSosT")} ${UIInfo.i(t("xSosInfo"))}</h2>
      <div class="gtypes" role="radiogroup">${Object.entries(t("xSosK")).map(([k, l]) => `<button type="button" role="radio" data-k="${k}" style="min-height:56px;font-size:17px" onclick="this.parentElement.querySelectorAll('button').forEach(b=>{b.classList.toggle('on',b===this);b.setAttribute('aria-checked',b===this)})">${l}</button>`).join("")}</div>
      <label for="gxSp">${t("xSosPlace")}</label><input id="gxSp" maxlength="80"><label for="gxSn">${t("xSosNote")}</label><input id="gxSn" maxlength="200">
      <button class="btn sosbtn" id="gxSosGo" style="width:100%;min-height:56px;font-size:18px;margin-top:10px">${t("xSosSend")}</button><button class="btn s" onclick="this.closest('.modal').remove()">${t("mClose")}</button></div>`;
    document.body.appendChild(m);
    m.querySelector("#gxSosGo").onclick = async () => {
      const k = m.querySelector(".gtypes .on")?.dataset.k || "other";
      const { data, error } = await sb.rpc("gate_sos_raise", { p: { kind: k, place: m.querySelector("#gxSp").value, note: m.querySelector("#gxSn").value } });
      if (error) return toast(E(error), "err");
      navigator.vibrate?.(300);
      const c = (data.contacts || []).filter((x) => x.mobile);
      m.querySelector(".card").innerHTML = `<h2>✅ ${t("xSosSent")}</h2>${c.length ? c.map((x) => `<a class="btn" style="text-decoration:none;margin-bottom:6px" target="_blank" rel="noopener" href="https://wa.me/${x.mobile.length === 10 ? "91" + x.mobile : x.mobile}?text=${encodeURIComponent(data.text)}">${t("xSosWa")} · ${esc(x.name)}</a>`).join("") : `<p class="muted">${t("xSosNoCont")}</p>`}
        <button class="btn s" onclick="this.closest('.modal').remove()">${t("mClose")}</button>`;
      load().then(() => Gate.render());
    };
  }
  async function sosClose(id) { const { error } = await sb.rpc("gate_sos_act", { p_id: id, p_action: "close", p_note: null }); if (error) return toast(E(error), "err"); await redraw(); }
  // ---------- flat tab: children ----------
  function kids() {
    if (!X) return "";
    const ppl = X.people || [];
    return `<div class="card"><h2>${t("xKids")} ${UIInfo.i(t("xKidsInfo"))}</h2>${ppl.length ? ppl.map((p) => `<label class="gchk" style="min-height:44px"><input type="checkbox" ${p.child_alert ? "checked" : ""} onchange="GateX.kid('${p.id}',this.checked)"> ${esc(p.name)} <span class="muted">· ${esc(p.relation || "")}</span></label>`).join("") : `<p class="muted">${t("xKidsNone")}</p>`}
      ${(X.children_log || []).length ? `<h3>${t("xKidsLog")}</h3>${X.children_log.map((c) => `<div class="muted">🧒 ${esc(c.name)} · ${fdt(c.at)}${c.note ? " · " + esc(c.note) : ""}</div>`).join("")}` : ""}</div>`;
  }
  async function kid(id, on) { const { error } = await sb.rpc("gate_child_set", { p_person: id, p_on: on }); if (error) return toast(E(error), "err"); toast(t("gDone")); await load(); }
  // ---------- log: wrong entry ----------
  const wrongBtn = (v) => (["guest", "delivery", "cab", "help", "group", "vehicle", "other"].includes(v.kind) && ["inside", "left"].includes(v.status)
    ? (v.wrong ? `<div class="muted">${t("xWrongSent")}</div>` : `<button class="btn s sm" style="width:auto;margin-top:6px" onclick="GateX.wrong('${v.id}')">${t("xWrong")}</button>`) : "");
  async function wrong(id) {
    const n = prompt(t("xWrongQ")); if (!n || n.trim().length < 5) return;
    const { error } = await sb.rpc("gate_wrong_entry", { p_visit: id, p_note: n.trim() }); if (error) return toast(E(error), "err"); toast(t("xWrongDone"));
    const v = (Gate.D()?.today || []).find((x) => x.id === id); if (v) v.wrong = true; Gate.render();
  }
  // ---------- pre-approval form extras ----------
  function freqFields() {
    const F2 = window.F || {};
    return `<label>${t("xWd")} ${UIInfo.i(t("xTimeInfo"))}</label><div class="gchips2">${[1, 2, 3, 4, 5, 6, 7].map((d) => `<button type="button" class="${(F2.wd || []).includes(d) ? "on" : ""}" aria-pressed="${(F2.wd || []).includes(d)}" onclick="Gate.keep();F.wd=(F.wd||[]).includes(${d})?F.wd.filter(x=>x!==${d}):[...(F.wd||[]),${d}];Gate.redraw()">${["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][d]}</button>`).join("")}</div>
      <div class="g2"><div><label for="gfTf">${t("xTf")}</label><input id="gfTf" type="time" value="${esc(F2.tf || "")}"></div><div><label for="gfTt">${t("xTt")}</label><input id="gfTt" type="time" value="${esc(F2.tt || "")}"></div></div>`;
  }
  function modeFields(k) {
    const F2 = window.F || {}, opts = k === "delivery" ? ["once", "multiple"] : ["once", "frequent"];
    return `<label>${t("xMode")}</label><div class="gchips2">${opts.map((m) => `<button type="button" class="${(F2.mode || "once") === m ? "on" : ""}" onclick="Gate.keep();F.mode='${m}';Gate.redraw()">${t("xModeK")[m]}</button>`).join("")}</div>`;
  }
  return { load, top, cards, kids, kid, wrongBtn, wrong, sos, sosClose, gpNew, gpKeep, gpSet, gpSend, gpDecide, gpCancel, freqFields, modeFields, _x: () => X };
})();
