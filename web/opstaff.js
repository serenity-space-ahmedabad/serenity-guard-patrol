// Serenity Space — Phase 8, staff app (guard phone): selfie attendance for guards and society staff, store issue for the housekeeping supervisor.
// Live front camera only (no gallery), the phone's location, a picture fingerprint for the same-photo check. Big buttons, three languages.
const OPT = {
  en: { att: "Attendance", store: "Store", in: "✅ Check in", out: "🏁 Check out", me: "My duty", others: "Staff without a login", tapName: "Tap your name, then take a selfie", shift: "Shift", off: "Off today",
        inAt: "In {t}", outAt: "Out {t}", notIn: "Not checked in", late: "Late {n} min", selfie: "Look at the camera and tap 📸", take: "📸 Take selfie", cancel: "✖ Cancel", camErr: "Camera not available. Allow the camera and try again.",
        wait: "Saving…", done: "Saved ✓", flagged: "Saved – the committee will check: {f}", SAME_PHOTO: "same photo as before", FAR: "away from the society", NO_GPS: "no location", OFF_DAY: "duty on an off day",
        back: "⬅ Back", home: "🏠 Home", tileIn: "Check in now", tileOut: "On duty since {t}", tileDone: "Duty done", tileKiosk: "{n} staff", give: "➖ Give from store", item: "Item", qty: "How much", to: "Given to", forW: "For (place / work)",
        save: "Save", needItem: "Choose an item.", needQty: "Enter how much.", needTo: "Choose who got it.", inStock: "{n} {u} left", low: "LOW", today: "Given today", none: "Nothing given today.", other: "Other…", otherName: "Name" },
  gu: { att: "હાજરી", store: "સ્ટોર", in: "✅ હાજરી પૂરો", out: "🏁 રજા લો", me: "મારી ડ્યુટી", others: "લોગિન વગરનો સ્ટાફ", tapName: "તમારું નામ દબાવો, પછી સેલ્ફી લો", shift: "શિફ્ટ", off: "આજે રજા",
        inAt: "આવ્યા {t}", outAt: "ગયા {t}", notIn: "હાજરી બાકી", late: "{n} મિનિટ મોડું", selfie: "કેમેરા સામે જુઓ અને 📸 દબાવો", take: "📸 સેલ્ફી લો", cancel: "✖ રદ", camErr: "કેમેરા ચાલુ નથી. કેમેરાની પરવાનગી આપો.",
        wait: "સાચવે છે…", done: "સાચવ્યું ✓", flagged: "સાચવ્યું – કમિટી તપાસશે: {f}", SAME_PHOTO: "પહેલાંનો જ ફોટો", FAR: "સોસાયટીથી દૂર", NO_GPS: "લોકેશન નથી", OFF_DAY: "રજાના દિવસે ડ્યુટી",
        back: "⬅ પાછા", home: "🏠 હોમ", tileIn: "હાજરી પૂરો", tileOut: "{t} થી ડ્યુટી પર", tileDone: "ડ્યુટી પૂરી", tileKiosk: "{n} સ્ટાફ", give: "➖ સ્ટોરમાંથી આપો", item: "વસ્તુ", qty: "કેટલું", to: "કોને આપ્યું", forW: "શેના માટે (જગ્યા / કામ)",
        save: "સાચવો", needItem: "વસ્તુ પસંદ કરો.", needQty: "કેટલું તે લખો.", needTo: "કોને આપ્યું તે પસંદ કરો.", inStock: "{n} {u} બાકી", low: "ઓછું", today: "આજે આપેલું", none: "આજે કંઈ આપ્યું નથી.", other: "બીજું…", otherName: "નામ" },
  hi: { att: "हाजिरी", store: "स्टोर", in: "✅ हाजिरी लगाएँ", out: "🏁 छुट्टी लें", me: "मेरी ड्यूटी", others: "बिना लॉगिन वाला स्टाफ", tapName: "अपना नाम दबाएँ, फिर सेल्फी लें", shift: "शिफ्ट", off: "आज छुट्टी",
        inAt: "आए {t}", outAt: "गए {t}", notIn: "हाजिरी बाकी", late: "{n} मिनट देर", selfie: "कैमरे की ओर देखें और 📸 दबाएँ", take: "📸 सेल्फी लें", cancel: "✖ रद्द", camErr: "कैमरा चालू नहीं। कैमरे की अनुमति दें।",
        wait: "सेव हो रहा है…", done: "सेव हो गया ✓", flagged: "सेव हुआ – कमेटी जाँचेगी: {f}", SAME_PHOTO: "पहले वाली ही फोटो", FAR: "सोसाइटी से दूर", NO_GPS: "लोकेशन नहीं", OFF_DAY: "छुट्टी के दिन ड्यूटी",
        back: "⬅ वापस", home: "🏠 होम", tileIn: "हाजिरी लगाएँ", tileOut: "{t} से ड्यूटी पर", tileDone: "ड्यूटी पूरी", tileKiosk: "{n} स्टाफ", give: "➖ स्टोर से दें", item: "सामान", qty: "कितना", to: "किसको दिया", forW: "किसके लिए",
        save: "सेव करें", needItem: "सामान चुनें।", needQty: "कितना लिखें।", needTo: "किसको दिया चुनें।", inStock: "{n} {u} बचा", low: "कम", today: "आज दिया", none: "आज कुछ नहीं दिया।", other: "दूसरा…", otherName: "नाम" },
};
const opt = (k, v) => { let s = (OPT[lang] && OPT[lang][k]) || OPT.en[k] || k; if (v) for (const x in v) s = s.replace(`{${x}}`, v[x]); return s; };
let OPS = null, OPV = null, OPF = null;   // data, view ("att" | "store"), store form
const opsT = (iso) => (iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }) : "");
const opsName = (p) => (lang !== "en" && p.name_gu ? p.name_gu : p.name);
async function refreshOps() { try { const r = await sb.rpc("op_staff_home"); OPS = r.error ? null : r.data; } catch (_) { OPS = null; } }
function opsTiles() {
  if (!OPS?.on) return [];
  const out = [], me = OPS.me, a = me?.att;
  if (me || OPS.kiosk?.length) {
    const st = me ? (a?.out_at ? "✅ " + opt("tileDone") : a?.in_at ? opt("tileOut", { t: opsT(a.in_at) }) : me.shift ? opt("tileIn") : opt("off")) : opt("tileKiosk", { n: OPS.kiosk.length });
    out.push(homeTile({ cls: me && me.shift && !a?.in_at ? "now" : a?.out_at ? "ok" : "", on: "openOps('att')", ic: "🕘", lbl: opt("att"), st }));
  }
  if (OPS.store) { const low = OPS.store.items.some((i) => i.low); out.push(homeTile({ cls: low ? "now" : "", on: "openOps('store')", ic: "🧴", lbl: opt("store"), st: OPS.store.today.length ? `✓ ${OPS.store.today.length}` : opt("give") })); }
  return out;
}
async function openOps(v) { hidePanels(); $("ops").style.display = "block"; OPV = v; OPF = null; if (typeof startGps === "function") startGps(); await refreshOps(); drawOps(); }
function closeOps() { $("ops").style.display = "none"; OPV = null; if (ROLE === "hk_supervisor" && typeof hkHome === "function") return hkHome(); renderHome(); }
function drawOps() {
  const el = $("opsIn"); if (!el || !OPS) return;
  const head = `<div class="shead"><button data-nobusy class="mid" onclick="closeOps()">${opt("home")}</button><div class="stitle">${OPV === "store" ? "🧴 " + opt("store") : "🕘 " + opt("att")}</div></div>`;
  if (OPV === "store") return (el.innerHTML = head + opsStore());
  const card = (p, mine) => { const a = p.att;
    return `<div class="card" style="font-size:17px"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><div><b style="font-size:20px">${esc(opsName(p))}</b>
        <div style="color:#64748b">${p.shift ? `${opt("shift")}: ${esc(p.shift.name)} ${p.shift.starts}–${p.shift.ends}` : opt("off")}</div>
        <div>${a?.in_at ? opt("inAt", { t: opsT(a.in_at) }) : opt("notIn")}${a?.out_at ? " · " + opt("outAt", { t: opsT(a.out_at) }) : ""}${a?.late_min ? ` · <b style="color:#dc2626">${opt("late", { n: a.late_min })}</b>` : ""}</div></div></div>
      ${a?.out_at ? "" : `<button class="big" id="opsGo_${p.id}" style="width:100%;margin-top:12px" onclick="opsMark('${p.id}','${a?.in_at ? "out" : "in"}')">${a?.in_at ? opt("out") : opt("in")}</button>`}</div>`; };
  el.innerHTML = head + (OPS.me ? `<h3>${opt("me")}</h3>${card(OPS.me, true)}` : "")
    + (OPS.kiosk?.length ? `<h3>${opt("others")}</h3><p style="color:#64748b">${opt("tapName")}</p>${OPS.kiosk.map((p) => card(p)).join("")}` : "");
}
function opsHash(src, w, h) {
  if (typeof hkHashOf === "function") return hkHashOf(src, w, h);
  const c = document.createElement("canvas"); c.width = 9; c.height = 8; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(src, 0, 0, w, h, 0, 0, 9, 8);
  const d = x.getImageData(0, 0, 9, 8).data; let bits = "";
  for (let r = 0; r < 8; r++) for (let col = 0; col < 8; col++) { const i = (r * 9 + col) * 4, j = i + 4; bits += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11 > d[j] * 0.3 + d[j + 1] * 0.59 + d[j + 2] * 0.11 ? "1" : "0"; }
  let hex = ""; for (let k = 0; k < 64; k += 4) hex += parseInt(bits.slice(k, k + 4), 2).toString(16); return hex;
}
// full-screen live front camera; resolves {blob, hash} or null
function opsSelfie(name) {
  return new Promise(async (resolve) => {
    const ov = document.createElement("div"); ov.id = "opsCam";
    ov.style.cssText = "position:fixed;inset:0;z-index:9000;background:#000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;color:#fff;font:600 18px system-ui";
    ov.innerHTML = `<div>${esc(name)}</div><video playsinline muted style="width:92vw;max-width:520px;border-radius:16px;transform:scaleX(-1)"></video><div>${opt("selfie")}</div>
      <button class="big" id="opsShut" style="width:80vw;max-width:420px">${opt("take")}</button><button class="mid" id="opsCan" style="width:60vw;max-width:300px">${opt("cancel")}</button>`;
    document.body.appendChild(ov);
    const v = ov.querySelector("video"); let stream = null;
    const done = (r) => { try { stream?.getTracks().forEach((t) => t.stop()); } catch (_) {} ov.remove(); resolve(r); };
    ov.querySelector("#opsCan").onclick = () => done(null);
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "user", width: { ideal: 960 }, height: { ideal: 1280 } } }); }
    catch (e) { toast(opt("camErr"), "err"); return done(null); }
    v.srcObject = stream; await v.play().catch(() => {});
    if (typeof sayText === "function") sayText(opt("selfie"));
    ov.querySelector("#opsShut").onclick = () => {
      navigator.vibrate?.(80);
      const w = v.videoWidth || 720, h = v.videoHeight || 960, c = document.createElement("canvas"); c.width = 720; c.height = Math.round((720 * h) / w);
      const x = c.getContext("2d"); x.drawImage(v, 0, 0, c.width, c.height);
      x.fillStyle = "rgba(0,0,0,.55)"; x.fillRect(0, c.height - 46, c.width, 46); x.fillStyle = "#fff"; x.font = "bold 22px system-ui";
      x.fillText(`${name} · ${new Date(SSP.serverNow()).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}`, 12, c.height - 16);
      const hash = opsHash(v, w, h);
      c.toBlob((b) => done({ blob: b, hash }), "image/jpeg", 0.72);
    };
  });
}
const opsGps = () => new Promise((res) => { const f = typeof freshGps === "function" ? freshGps() : null; if (f) return res(f);
  if (!navigator.geolocation) return res(null);
  navigator.geolocation.getCurrentPosition((p) => res({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }), () => res(null), { enableHighAccuracy: true, timeout: 6000, maximumAge: 30000 }); });
async function opsMark(id, dir) {
  const p = OPS.me?.id === id ? OPS.me : OPS.kiosk.find((x) => x.id === id); if (!p) return;
  const [shot, g] = await Promise.all([opsSelfie(opsName(p)), opsGps()]);
  if (!shot) return;
  const btn = $("opsGo_" + id); if (btn) { btn.disabled = true; btn.textContent = opt("wait"); }
  try {
    const { data: { user } } = await sb.auth.getUser();
    const path = `${user.id}/att/${new Date().toISOString().slice(0, 10)}_${dir}_${Date.now()}.jpg`;
    let up = null; for (let i = 0; i < 3; i++) { up = await sb.storage.from("patrol-media").upload(path, shot.blob, { contentType: "image/jpeg", upsert: false }); if (!up.error) break; await new Promise((r) => setTimeout(r, 1500)); }
    if (up.error) throw up.error;
    const { data, error } = await sb.rpc("op_checkin", { p: { staff_id: id, dir, photo_path: path, hash: shot.hash, lat: g?.lat ?? null, lng: g?.lng ?? null, acc: g?.acc ? Math.round(g.acc) : null } });
    if (error) throw error;
    const fl = (data.flags || []).filter((f) => f !== "OFF_DAY");
    toast(fl.length ? opt("flagged", { f: fl.map((f) => opt(f)).join(", ") }) : opt("done"), fl.length ? "err" : "ok"); if (typeof beep === "function") beep();
    if (typeof sayText === "function") sayText(fl.length ? opt("flagged", { f: fl.map((f) => opt(f)).join(", ") }) : opt("done"));
  } catch (e) { toast(e.message || String(e), "err"); }
  await refreshOps(); drawOps();
}
// ---------- store (housekeeping supervisor) ----------
function opsStore() {
  const s = OPS.store, f = OPF || (OPF = { err: {} }), err = f.err || {};
  const items = s.items.map((i) => `<button class="tile ${f.item === i.id ? "now" : i.low ? "late" : ""}" style="width:100%;margin-bottom:8px;text-align:left;aspect-ratio:auto;min-height:64px;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;padding:10px 16px" onclick="opsPick('item','${i.id}')">
      <span class="lbl">${esc(opsName(i))}</span><span class="st">${opt("inStock", { n: Number(i.stock), u: esc(i.unit) })}${i.low ? ` · ⚠ ${opt("low")}` : ""}</span></button>`).join("");
  const who = [...s.workers, opt("other")];
  return `<div class="card"><h3 style="margin-top:0">${opt("give")}</h3>
      <div style="font-weight:700">${opt("item")} <span class="req">*</span></div>${items}${err.item ? `<div class="ferr">⚠ ${err.item}</div>` : ""}
      <label for="opsQty" style="font-weight:700;display:block;margin-top:8px">${opt("qty")} <span class="req">*</span></label>
      <input id="opsQty" type="number" inputmode="decimal" min="0" step="0.5" value="${esc(f.qty || "")}" style="width:100%;font-size:22px" ${err.qty ? 'class="inv"' : ""}>${err.qty ? `<div class="ferr">⚠ ${err.qty}</div>` : ""}
      <div style="font-weight:700;margin-top:10px">${opt("to")} <span class="req">*</span></div>
      <div style="display:flex;flex-wrap:wrap;gap:6px">${who.map((w) => `<button class="mid ${f.to === w ? "on" : ""}" style="${f.to === w ? "outline:3px solid #0ea5e9" : ""}" onclick="opsPick('to', ${JSON.stringify(w).replace(/"/g, "&quot;")})">${esc(w)}</button>`).join("")}</div>
      ${f.to === opt("other") ? `<input id="opsOther" placeholder="${opt("otherName")}" value="${esc(f.other || "")}" style="width:100%;font-size:18px;margin-top:6px">` : ""}${err.to ? `<div class="ferr">⚠ ${err.to}</div>` : ""}
      <label for="opsFor" style="font-weight:700;display:block;margin-top:10px">${opt("forW")}</label><input id="opsFor" value="${esc(f.purpose || "")}" style="width:100%;font-size:18px">
      <button class="big" id="opsSave" style="width:100%;margin-top:14px" onclick="opsGive()">${opt("save")}</button></div>
    <div class="card"><h3 style="margin-top:0">${opt("today")}</h3>${s.today.length ? s.today.map((x) => `<div style="font-size:16px;padding:4px 0">✓ ${esc(x.item)} – ${Number(x.qty)} ${esc(x.unit)} → ${esc(x.to || "")} <span style="color:#64748b">${opsT(x.at)}</span></div>`).join("") : `<p>${opt("none")}</p>`}</div>`;
}
function opsKeep() { if (!OPF) return; const q = $("opsQty"), o = $("opsOther"), p = $("opsFor"); if (q) OPF.qty = q.value; if (o) OPF.other = o.value; if (p) OPF.purpose = p.value; }
function opsPick(k, v) { opsKeep(); OPF[k] = v; delete OPF.err[k]; drawOps(); }
async function opsGive() {
  opsKeep(); const f = OPF, err = (f.err = {});
  const to = f.to === opt("other") ? (f.other || "").trim() : f.to;
  if (!f.item) err.item = opt("needItem");
  if (!(Number(f.qty) > 0)) err.qty = opt("needQty");
  if (!to || to.length < 2) err.to = opt("needTo");
  if (Object.keys(err).length) return drawOps();
  const b = $("opsSave"); if (b) { b.disabled = true; b.textContent = opt("wait"); }
  const { error } = await sb.rpc("op_move", { p: { kind: "out", item_id: f.item, qty: f.qty, issued_to: to, purpose: f.purpose || null } });
  if (error) { const fe = (() => { try { return JSON.parse(error.details || "[]"); } catch (_) { return []; } })(); if (fe.length) { fe.forEach((x) => (err[x.f === "item_id" ? "item" : x.f === "issued_to" ? "to" : x.f] = x.m)); return drawOps(); } toast(error.message, "err"); return drawOps(); }
  toast(opt("done"), "ok"); if (typeof beep === "function") beep();
  OPF = null; await refreshOps(); drawOps();
}
// keep these screens in the chosen language
const _rerenderOps = rerender;
rerender = function () { if ($("ops")?.style.display === "block" && OPS) return drawOps(); _rerenderOps(); };
