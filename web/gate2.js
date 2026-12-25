// Serenity Space — Gate go-live additions (guard side): group / labour and vehicle entries, parcels (leave at gate), material gatepass check,
// tanker / garbage / supply vehicles, child exit alert, SOS alarm, and offline entries ("Offline – N entries waiting", synced later).
const GT2 = {
  en: { group: "Group / labour", vehicleE: "Vehicle", groupSize: "How many people", moreFlat: "Another flat", nightWarn: "Night time ({a}–{b}): no delivery entry without the flat's live approval. Ask the flat; if nobody answers, do not let in.",
        parcel: "Parcel", parcels: "Parcels at the gate", parcelNew: "Keep a parcel", parcelPhoto: "Photo of the parcel", count: "How many", company: "From (company)", note: "Note",
        collect: "Hand over", otp: "4-digit code from the resident", collector: "Collected by (name)", saved: "Saved ✓", given: "Handed over ✓",
        gatepass: "Gatepass", gatepasses: "Gatepasses today", gpOk: "✅ Items match – let out", gpStop: "⛔ Stop – does not match", gpWhy: "What did not match?", carrier: "Carried by",
        util: "Tanker / garbage", utils: "Utility vehicles inside", utilKind: { tanker: "💧 Water tanker", garbage: "🗑️ Garbage", supply: "📦 Supply", other: "🚚 Other" }, litres: "Litres", vendor: "Vendor", vno: "Vehicle no.", utilOut: "🚪 Out",
        child: "Child going out", childT: "Child going out alone", childNone: "No children on the alert list for this flat.", childSend: "Tell the parents", childSent: "Parents told ✓", childNote: "Note (e.g. with a friend)",
        sosT: "SOS – EMERGENCY", sosAck: "✅ I am going", sosClose: "Close with a note", sosNote: "What happened?", sosKinds: { fire: "🔥 FIRE", medical: "🚑 MEDICAL", theft: "🚨 THEFT", lift: "🛗 LIFT STUCK", other: "🆘 SOS" },
        offline: "📶 Offline – {n} entries waiting (they will be sent when the internet is back)", offSaved: "📶 No internet – entry saved on this phone", offSynced: "{n} offline entries sent ✓",
        needUnit: "Choose the block and flat.", needPhoto: "Take the photo.", needVno: "Enter the vehicle number.", needLitres: "Enter the tanker litres.", flat: "Flat", pick: "Choose" },
  gu: { group: "ગ્રુપ / મજૂર", vehicleE: "વાહન", groupSize: "કેટલા લોકો", moreFlat: "બીજો ફ્લેટ", nightWarn: "રાત્રિ ({a}–{b}): ફ્લેટની હાલની મંજૂરી વગર ડિલિવરી અંદર નહીં. ફ્લેટને પૂછો; કોઈ જવાબ ન આપે તો અંદર ન જવા દો.",
        parcel: "પાર્સલ", parcels: "ગેટ પર પાર્સલ", parcelNew: "પાર્સલ રાખો", parcelPhoto: "પાર્સલનો ફોટો", count: "કેટલા", company: "કંપની", note: "નોંધ",
        collect: "આપો", otp: "રહેવાસીનો 4 આંકડાનો કોડ", collector: "કોણ લઈ ગયું (નામ)", saved: "સેવ થયું ✓", given: "આપી દીધું ✓",
        gatepass: "ગેટપાસ", gatepasses: "આજના ગેટપાસ", gpOk: "✅ સામાન બરાબર – જવા દો", gpStop: "⛔ રોકો – મેળ નથી", gpWhy: "શું મેળ નથી?", carrier: "લઈ જનાર",
        util: "ટેન્કર / કચરો", utils: "અંદર યુટિલિટી વાહન", utilKind: { tanker: "💧 પાણી ટેન્કર", garbage: "🗑️ કચરો", supply: "📦 સપ્લાય", other: "🚚 અન્ય" }, litres: "લિટર", vendor: "વેન્ડર", vno: "વાહન નંબર", utilOut: "🚪 બહાર",
        child: "બાળક બહાર જાય છે", childT: "બાળક એકલું બહાર જાય છે", childNone: "આ ફ્લેટના કોઈ બાળક યાદીમાં નથી.", childSend: "માતા-પિતાને જણાવો", childSent: "જણાવી દીધું ✓", childNote: "નોંધ (દા.ત. મિત્ર સાથે)",
        sosT: "SOS – કટોકટી", sosAck: "✅ હું જાઉં છું", sosClose: "નોંધ લખી બંધ કરો", sosNote: "શું થયું?",
        offline: "📶 ઇન્ટરનેટ નથી – {n} એન્ટ્રી બાકી (ઇન્ટરનેટ આવે ત્યારે જશે)", offSaved: "📶 ઇન્ટરનેટ નથી – એન્ટ્રી ફોનમાં સેવ", offSynced: "{n} ઓફલાઇન એન્ટ્રી મોકલી ✓",
        needUnit: "બ્લોક અને ફ્લેટ પસંદ કરો.", needPhoto: "ફોટો લો.", needVno: "વાહન નંબર લખો.", needLitres: "ટેન્કરના લિટર લખો.", flat: "ફ્લેટ", pick: "પસંદ કરો" },
};
const g2t = (k, v) => { let s = (GT2[lang] && GT2[lang][k]) || GT2.en[k] || k; if (v && typeof s === "string") for (const x in v) s = s.replace(`{${x}}`, v[x]); return s; };
const G2OFF = "ssp_gate_offline";
const g2Off = () => { try { return JSON.parse(localStorage.getItem(G2OFF) || "[]"); } catch (_) { return []; } };
let g2SosSeen = new Set(), g2Ring = null, g2Audio = null;

// ---------- offline queue ----------
function g2Queue(p) {
  const q = g2Off(); (p.flats || []).forEach((u) => q.push({ kind: p.kind, name: p.name, mobile: p.mobile, company: p.company, vehicle: p.vehicle, unit: u, group_size: p.group_size, at: new Date(SSP.serverNow()).toISOString() }));
  localStorage.setItem(G2OFF, JSON.stringify(q)); toast(g2t("offSaved"), "err");
}
async function g2Sync() {
  const q = g2Off(); if (!q.length || !navigator.onLine) return;
  const { data, error } = await sb.rpc("gate_offline_sync", { p: q });
  if (error) return;
  localStorage.removeItem(G2OFF); toast(g2t("offSynced", { n: data?.saved ?? q.length }), "ok");
}
addEventListener("online", () => { g2Sync().then(() => { if (typeof refreshGate === "function" && $("gate")?.style.display === "block") refreshGate().then(drawGate); }); });

// ---------- board hooks ----------
function g2After() {
  if (navigator.onLine && g2Off().length) g2Sync();
  const open = (GB2?.sos || []).filter((s) => s.status === "open");
  if (open.some((s) => !g2SosSeen.has(s.id))) g2Alarm(open[0]);
}
function g2Buttons() {
  return `<button class="gBtn" onclick="gNew('group')"><span>👷</span>${g2t("group")}</button>
    <button class="gBtn" onclick="gNew('vehicle')"><span>🚗</span>${g2t("vehicleE")}</button>
    <button class="gBtn" onclick="g2Open('parcel')"><span>📦</span>${g2t("parcel")}</button>
    <button class="gBtn" onclick="g2Open('util')"><span>💧</span>${g2t("util")}</button>
    ${GB2?.children ? `<button class="gBtn" onclick="g2Open('child')"><span>🧒</span>${g2t("child")}</button>` : ""}`;
}
function g2Top() {
  const n = g2Off().length, sos = (GB2?.sos || []);
  return `${n ? `<div class="gAns at" role="status">${g2t("offline", { n })}</div>` : ""}
    ${sos.map((s) => `<div class="gCard over" role="alert"><div class="gTop"><span class="gIc">🆘</span><div class="gTx"><b>${(GT2.en.sosKinds[s.kind])} · ${esc(s.block)}-${esc(s.flat)}</b><small>${esc(s.raised_by || "")}${s.place ? " · " + esc(s.place) : ""}${s.note ? " · " + esc(s.note) : ""} · ${fmtTime(s.created_at)}${s.ack_by ? " · ✅ " + esc(s.ack_by) : ""}</small></div></div>
      <div class="gRow">${s.status === "open" ? `<button class="gAct ok" onclick="g2Sos('${s.id}','ack')">${g2t("sosAck")}</button>` : ""}<button class="gAct" onclick="g2SosClose('${s.id}')">${g2t("sosClose")}</button></div></div>`).join("")}`;
}
function g2Sections() {
  const P = GB2?.parcels || [], G = GB2?.gatepasses || [], U = GB2?.utility || [];
  return `${G.length ? `<h3 class="gH">📤 ${g2t("gatepasses")} (${G.length})</h3>${G.map((g) => `<div class="gCard approved"><div class="gTop"><span class="gIc">📤</span><div class="gTx"><b>${esc(g.unit)} · ${esc(g.no)}</b>
        <small>${esc(g.items)}${g.carrier ? " · " + g2t("carrier") + ": " + esc(g.carrier) : ""} · ${esc(g.carry_on)}</small></div></div>
        <div class="gRow"><button class="gAct ok" onclick="g2Gp('${g.id}',true)">${g2t("gpOk")}</button><button class="gAct no" onclick="g2Gp('${g.id}',false)">${g2t("gpStop")}</button></div></div>`).join("")}` : ""}
    ${P.length ? `<h3 class="gH">📦 ${g2t("parcels")} (${P.length})</h3>${P.map((x) => `<div class="gCard"><div class="gTop"><span class="gIc">📦</span><div class="gTx"><b>${esc(x.unit)}${x.count > 1 ? " · ×" + x.count : ""}</b><small>${esc(x.company || "")} · ${fmtTime(x.at)}</small></div>
        <button class="gAct out" onclick="g2Open('collect','${x.id}')">🤝 ${g2t("collect")}</button></div></div>`).join("")}` : ""}
    ${U.length ? `<h3 class="gH">💧 ${g2t("utils")} (${U.length})</h3>${U.map((u) => `<div class="gCard"><div class="gTop"><span class="gIc">${g2t("utilKind")[u.kind].split(" ")[0]}</span><div class="gTx"><b>${esc(u.vehicle)}</b><small>${esc(g2t("utilKind")[u.kind])}${u.litres ? " · " + u.litres + " L" : ""}${u.vendor ? " · " + esc(u.vendor) : ""} · ${fmtTime(u.in_at)}</small></div>
        <button class="gAct out" onclick="g2UtilOut('${u.id}')">${g2t("utilOut")}</button></div></div>`).join("")}` : ""}`;
}

// ---------- forms ----------
function g2Open(mode, id) { GF = { mode: "g2" + mode, id, block: "", flat: "", photo: null, kind: "tanker" }; drawGate(); }
function g2Form() {
  const m = GF.mode.slice(2);
  if (m === "parcel") return `<div class="gFormT">📦 ${g2t("parcelNew")}</div>${gFlatPick(GF.block, GF.flat)}
      <label>${g2t("company")}</label><div class="gChips">${(GB?.cfg?.delivery_companies || []).map((c) => `<button class="gChip ${GF.company === c ? "on" : ""}" onclick="GF.company='${esc(c)}';this.parentElement.querySelectorAll('.gChip').forEach(b=>b.classList.toggle('on',b===this))">${esc(c)}</button>`).join("")}</div>
      <label>${g2t("count")}</label><input id="g2C" type="number" min="1" max="50" value="1" inputmode="numeric"><label>${g2t("note")}</label><input id="g2N">
      <div><b>${g2t("parcelPhoto")} <span class="req">*</span></b></div>${gPhotoBtn()}<button class="big" onclick="g2SaveParcel()">💾 ${gt("save")}</button>`;
  if (m === "collect") { const x = (GB2?.parcels || []).find((y) => y.id === GF.id) || {};
    return `<div class="gFormT">🤝 ${g2t("collect")} · ${esc(x.unit || "")}</div><label>${g2t("otp")} <span class="req">*</span></label><input id="g2O" class="gCodeIn" inputmode="numeric" maxlength="4">
      <label>${g2t("collector")} <span class="req">*</span></label><input id="g2W"><button class="big" onclick="g2Collect()">✅ ${g2t("collect")}</button>`; }
  if (m === "util") return `<div class="gFormT">💧 ${g2t("util")}</div><div class="gChips">${Object.entries(g2t("utilKind")).map(([k, l]) => `<button class="gChip ${GF.kind === k ? "on" : ""}" onclick="GF.kind='${k}';drawGate()">${l}</button>`).join("")}</div>
      <label>${g2t("vno")} <span class="req">*</span></label><input id="g2V" style="text-transform:uppercase"><label>${g2t("vendor")}</label><input id="g2Vd">
      ${GF.kind === "tanker" ? `<label>${g2t("litres")} <span class="req">*</span></label><input id="g2L" type="number" inputmode="numeric" placeholder="10000">` : `<label>${g2t("note")}</label><input id="g2Q">`}
      <button class="big" onclick="g2SaveUtil()">💾 ${gt("save")}</button>`;
  if (m === "child") return `<div class="gFormT">🧒 ${g2t("childT")}</div>${gFlatPick(GF.block, GF.flat)}<button class="gAct" onclick="g2Kids()">🔍 ${g2t("pick")}</button>
      <div id="g2Kids">${GF.kids ? GF.kids.length ? GF.kids.map((k) => `<button class="gAct big" onclick="g2Child('${k.id}','${esc(k.name)}')">🧒 ${esc(k.name)} · ${esc(k.unit)}</button>`).join("") : `<p class="gNone">${g2t("childNone")}</p>` : ""}</div>
      <label>${g2t("childNote")}</label><input id="g2CN">`;
  return "";
}
async function g2SaveParcel() {
  if (!GF.block || !GF.flat) return toast(g2t("needUnit"), "err");
  if (!GF.photo) return toast(g2t("needPhoto"), "err");
  const photo = await gUpload(`${GF.block}-${GF.flat}`);
  const { error } = await sb.rpc("gate_parcel_new", { p: { unit: `${GF.block}-${GF.flat}`, company: GF.company || null, count: Number($("g2C").value) || 1, note: $("g2N").value || null, photo } });
  if (error) return toast(gErr(error), "err");
  toast(g2t("saved")); GF = null; await refreshGate(); drawGate();
}
async function g2Collect() {
  const { error } = await sb.rpc("gate_parcel_collect", { p_id: GF.id, p_otp: $("g2O").value.trim(), p_name: $("g2W").value.trim() });
  if (error) { $(error.hint === "gOtp" ? "g2O" : "g2W")?.classList.add("inv"); return toast(gErr(error), "err"); }
  toast(g2t("given")); GF = null; await refreshGate(); drawGate();
}
async function g2SaveUtil() {
  const v = $("g2V").value.trim(); if (v.length < 4) { $("g2V").classList.add("inv"); return toast(g2t("needVno"), "err"); }
  const L = GF.kind === "tanker" ? Number($("g2L").value) : null; if (GF.kind === "tanker" && !(L >= 500)) { $("g2L").classList.add("inv"); return toast(g2t("needLitres"), "err"); }
  const { error } = await sb.rpc("gate_util", { p: { kind: GF.kind, vehicle: v, vendor: $("g2Vd").value || null, litres: L, qty: $("g2Q")?.value || null } });
  if (error) return toast(gErr(error), "err");
  toast(g2t("saved")); GF = null; await refreshGate(); drawGate();
}
async function g2UtilOut(id) { const { error } = await sb.rpc("gate_util", { p: { action: "out", id } }); if (error) return toast(gErr(error), "err"); await refreshGate(); drawGate(); }
async function g2Kids() {
  if (!GF.block || !GF.flat) return toast(g2t("needUnit"), "err");
  const { data } = await sb.rpc("gate_children", { p_unit: `${GF.block}-${GF.flat}` }); GF.kids = data || []; drawGate();
}
async function g2Child(id, name) {
  const { error } = await sb.rpc("gate_child_exit", { p_person: id, p_note: $("g2CN")?.value || null });
  if (error) return toast(gErr(error), "err"); toast(`🧒 ${name} · ${g2t("childSent")}`); GF = null; drawGate();
}
async function g2Gp(id, okk) {
  let note = null; if (!okk) { note = prompt(g2t("gpWhy")); if (!note || note.trim().length < 3) return; }
  const { error } = await sb.rpc("gate_gp_check", { p_id: id, p_ok: okk, p_note: note }); if (error) return toast(gErr(error), "err");
  toast(g2t("saved")); await refreshGate(); drawGate();
}
// ---------- SOS alarm (rings until a guard taps "I am going") ----------
function g2Beep() {
  try { g2Audio = g2Audio || new (window.AudioContext || window.webkitAudioContext)(); const o = g2Audio.createOscillator(), g = g2Audio.createGain(); o.type = "sawtooth"; o.frequency.value = 960; o.connect(g); g.connect(g2Audio.destination); g.gain.value = 0.3; o.start(); o.frequency.setValueAtTime(640, g2Audio.currentTime + 0.3); o.stop(g2Audio.currentTime + 0.6); } catch (_) {}
  navigator.vibrate?.([600, 200, 600]);
}
function g2Alarm(s) {
  if (!s || document.getElementById("g2Sos")) return;
  const el = document.createElement("div"); el.id = "g2Sos"; el.className = "gModal"; el.setAttribute("role", "alertdialog");
  el.innerHTML = `<div class="gBox" style="border:4px solid #dc2626"><h2 style="color:#dc2626;margin:0">🆘 ${g2t("sosT")}</h2><p style="font-size:24px;font-weight:900">${GT2.en.sosKinds[s.kind]} · ${esc(s.block)}-${esc(s.flat)}</p>
    <p>${esc(s.raised_by || "")}${s.place ? " · " + esc(s.place) : ""}${s.note ? "<br>" + esc(s.note) : ""}</p><button class="gAct ok big" id="g2SosAck">${g2t("sosAck")}</button></div>`;
  document.body.appendChild(el); g2Beep(); clearInterval(g2Ring); g2Ring = setInterval(g2Beep, 1500);
  el.querySelector("#g2SosAck").onclick = () => g2Sos(s.id, "ack");
}
async function g2Sos(id, action) {
  g2SosSeen.add(id); clearInterval(g2Ring); document.getElementById("g2Sos")?.remove();
  const { error } = await sb.rpc("gate_sos_act", { p_id: id, p_action: action, p_note: null }); if (error) toast(gErr(error), "err");
  if (typeof refreshGate === "function") { await refreshGate(); if ($("gate")?.style.display === "block") drawGate(); else renderHome?.(); }
}
async function g2SosClose(id) {
  const n = prompt(g2t("sosNote")); if (!n || n.trim().length < 3) return;
  const { error } = await sb.rpc("gate_sos_act", { p_id: id, p_action: "close", p_note: n.trim() }); if (error) return toast(gErr(error), "err");
  g2SosSeen.add(id); await refreshGate(); drawGate();
}
