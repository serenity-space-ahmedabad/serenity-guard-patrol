// Serenity Space — Phase 9, guard phone: 🚗 Vehicles – look up a number (flat, slot, sticker, pets; call the flat with hidden numbers)
// and the vehicle round (replaces the 19:50 / 07:50 list): type each number, the app says registered / no sticker / wrong place / unknown.
const PKT = {
  en: { title: "Vehicles", tile: "Check a number", round: "Round at {t}", roundOpen: "Round on: {n} checked", look: "Type the number (or a flat like E903)", find: "🔍 Find", none: "Not registered in the society.",
        flat: "Flat", slot: "Car slot", sticker: "Sticker", noSticker: "No sticker", zone: "Two-wheeler zone", call: "📞 Call the flat", pets: "Pets", seen: "Seen before", start: "▶ Start vehicle round", finish: "🏁 Finish round",
        num: "Vehicle number", place: "Where (optional)", any: "– anywhere –", photo: "📷 Plate photo (optional)", photoOk: "Photo ✓", add: "✅ Add", res: { ok: "✅ Registered", no_sticker: "🏷️ No sticker", wrong_place: "⚠️ Wrong place", unknown: "⛔ Unknown vehicle" },
        times: "Seen {n} times as unknown in 30 days", done: "Round finished ✓ The committee gets the list.", needNum: "Type the full number, e.g. GJ01AB1234.", home: "🏠 Home", list: "This round", friendly: "friendly", careful: "be careful" },
  gu: { title: "વાહન", tile: "નંબર તપાસો", round: "{t} એ રાઉન્ડ", roundOpen: "રાઉન્ડ ચાલુ: {n} તપાસ્યા", look: "નંબર લખો (અથવા ફ્લેટ જેમ કે E903)", find: "🔍 શોધો", none: "સોસાયટીમાં નોંધાયેલ નથી.",
        flat: "ફ્લેટ", slot: "કાર જગ્યા", sticker: "સ્ટીકર", noSticker: "સ્ટીકર નથી", zone: "ટુ-વ્હીલર જગ્યા", call: "📞 ફ્લેટને ફોન", pets: "પાળતુ પ્રાણી", seen: "પહેલાં જોયેલ", start: "▶ વાહન રાઉન્ડ શરૂ", finish: "🏁 રાઉન્ડ પૂરો",
        num: "વાહન નંબર", place: "ક્યાં (મરજિયાત)", any: "– ગમે ત્યાં –", photo: "📷 પ્લેટનો ફોટો (મરજિયાત)", photoOk: "ફોટો ✓", add: "✅ ઉમેરો", res: { ok: "✅ નોંધાયેલ", no_sticker: "🏷️ સ્ટીકર નથી", wrong_place: "⚠️ ખોટી જગ્યા", unknown: "⛔ અજાણ્યું વાહન" },
        times: "30 દિવસમાં {n} વાર અજાણ્યું", done: "રાઉન્ડ પૂરો ✓ કમિટીને યાદી મળશે.", needNum: "પૂરો નંબર લખો.", home: "🏠 હોમ", list: "આ રાઉન્ડ", friendly: "મિલનસાર", careful: "સાવધાન" },
  hi: { title: "वाहन", tile: "नंबर जाँचें", round: "{t} पर राउंड", look: "नंबर लिखें (या फ्लैट जैसे E903)", find: "🔍 खोजें", none: "सोसाइटी में दर्ज नहीं।", call: "📞 फ्लैट को फोन", start: "▶ वाहन राउंड शुरू", finish: "🏁 राउंड पूरा",
        num: "वाहन नंबर", add: "✅ जोड़ें", res: { ok: "✅ दर्ज", no_sticker: "🏷️ स्टिकर नहीं", wrong_place: "⚠️ गलत जगह", unknown: "⛔ अनजान वाहन" }, done: "राउंड पूरा ✓", needNum: "पूरा नंबर लिखें।", home: "🏠 होम" },
};
const pkt = (k, v) => { let s = (PKT[lang] && PKT[lang][k]) || PKT.en[k] || k; if (v && typeof s === "string") for (const x in v) s = s.replace(`{${x}}`, v[x]); return s; };
let PKG = null, PKL = null, PKR = [], PKF = {};
async function refreshPk() { try { const r = await sb.rpc("pk_guard_home"); PKG = r.error ? null : r.data; } catch (_) { PKG = null; } }
function pkTile() {
  if (!PKG?.on) return "";
  const nowHM = new Date(SSP.serverNow()).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" });
  const due = (PKG.times || []).find((x) => { const [h, m] = x.split(":").map(Number), [nh, nm] = nowHM.split(":").map(Number); const d = nh * 60 + nm - (h * 60 + m); return d >= 0 && d < 60; });
  return homeTile({ cls: PKG.open ? "now" : due ? "now late" : "", on: "openPk()", ic: "🚗", lbl: pkt("title"), st: PKG.open ? pkt("roundOpen", { n: PKR.length }) : due ? pkt("round", { t: due }) : pkt("tile") });
}
async function openPk() { hidePanels(); $("pk").style.display = "block"; await refreshPk(); PKL = null; PKF = {}; drawPk(); }
function closePk() { $("pk").style.display = "none"; renderHome(); }
function drawPk() {
  const el = $("pkIn"); if (!el) return;
  const r = PKG?.open, zones = PKG?.zones || [];
  const vcard = (x) => `<div class="card" style="font-size:17px"><b style="font-size:22px" class="mono">${esc(x.number)}</b> · ${esc(x.type)}<div>🏠 ${pkt("flat")}: <b>${esc(x.unit)}</b>${x.owner ? " (" + esc(x.owner) + ")" : ""}</div>
      <div>🏷️ ${x.sticker ? `${pkt("sticker")}: ${esc(x.sticker)}` : `<b style="color:#dc2626">${pkt("noSticker")}</b>`}</div>${x.car_slots?.length ? `<div>🅿️ ${pkt("slot")}: ${x.car_slots.map(esc).join(", ")}</div>` : ""}${x.zone ? `<div>🛵 ${pkt("zone")}: ${esc(x.zone)}</div>` : ""}
      ${typeof gCall === "function" ? `<button class="big" style="width:100%;margin-top:8px" onclick="gCall('${esc(x.block)}','${esc(x.flat)}')">${pkt("call")}</button>` : ""}</div>`;
  el.innerHTML = `<div class="shead"><button data-nobusy class="mid" onclick="closePk()">${pkt("home")}</button><div class="stitle">🚗 ${pkt("title")}</div></div>
    <div class="card"><label for="pkQ" style="font-weight:700">${pkt("look")}</label><input id="pkQ" autocapitalize="characters" style="width:100%;font-size:24px;text-transform:uppercase" value="${esc(PKF.q || "")}" onkeydown="if(event.key==='Enter')pkFind()">
      ${PKF.qerr ? `<div class="ferr">⚠ ${esc(PKF.qerr)}</div>` : ""}<button class="big" style="width:100%;margin-top:8px" onclick="pkFind()">${pkt("find")}</button></div>
    ${PKL ? (PKL.flat ? `<div class="card"><h3>🏠 ${esc(PKL.flat.unit)}</h3>${typeof gCall === "function" ? `<button class="big" style="width:100%" onclick="gCall('${esc(PKL.flat.block)}','${esc(PKL.flat.flat)}')">${pkt("call")}</button>` : ""}
        ${(PKL.flat.pets || []).length ? `<p>🐾 ${pkt("pets")}: ${PKL.flat.pets.map((p) => `${esc(p.name)} (${esc(p.species)}${p.breed ? ", " + esc(p.breed) : ""}${p.friendly === false ? ", ⚠ " + pkt("careful") : p.friendly ? ", " + pkt("friendly") : ""})`).join(" · ")}</p>` : ""}</div>${PKL.flat.vehicles.map(vcard).join("")}` : "")
        + (PKL.vehicles.length ? PKL.vehicles.map(vcard).join("") : !PKL.flat ? `<div class="card" style="font-size:20px;text-align:center;color:#dc2626">⛔ ${pkt("none")}</div>` : "")
        + (PKL.seen?.length ? `<div class="card"><b>${pkt("seen")}:</b> ${PKL.seen.map((s) => `${new Date(s.at).toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "Asia/Kolkata" })} ${pkt("res")[s.result]}`).join(" · ")}</div>` : "") : ""}
    ${!r ? `<button class="big" style="width:100%;margin-top:6px" onclick="pkStart()">${pkt("start")}</button>` : `<div class="card" style="border:3px solid #0ea5e9"><h3 style="margin-top:0">🚗 ${pkt("roundOpen", { n: PKR.length })}</h3>
      <label for="pkN" style="font-weight:700">${pkt("num")} <span class="req">*</span></label><input id="pkN" autocapitalize="characters" style="width:100%;font-size:24px;text-transform:uppercase" value="${esc(PKF.n || "")}" onkeydown="if(event.key==='Enter')pkSeen()">
      ${PKF.nerr ? `<div class="ferr">⚠ ${esc(PKF.nerr)}</div>` : ""}
      <label for="pkZ" style="font-weight:700;display:block;margin-top:8px">${pkt("place")}</label><select id="pkZ" style="width:100%;font-size:18px"><option value="">${pkt("any")}</option>${zones.map((z) => `<option value="${z.id}" ${PKF.z === z.id ? "selected" : ""}>${esc(z.code)}${z.zone ? " · " + esc(z.zone) : ""}</option>`).join("")}</select>
      <label class="gBtn ${PKF.photo ? "ok" : ""}" style="display:flex;margin-top:8px"><span>📷</span>${PKF.photo ? pkt("photoOk") : pkt("photo")}<input type="file" accept="image/*" capture="environment" style="display:none" onchange="pkPhoto(this)"></label>
      <button class="big" id="pkAdd" style="width:100%;margin-top:10px" onclick="pkSeen()">${pkt("add")}</button>
      ${PKR.length ? `<h4>${pkt("list")}</h4>${PKR.map((x) => `<div style="font-size:17px;padding:4px 0"><b class="mono">${esc(x.number)}</b> ${pkt("res")[x.result]}${x.unit ? " · " + esc(x.unit) : ""}${x.times_unknown > 1 ? ` · <b style="color:#dc2626">${pkt("times", { n: x.times_unknown })}</b>` : ""}</div>`).join("")}` : ""}
      <button class="big" style="width:100%;margin-top:12px;background:#16a34a" onclick="pkFinish()">${pkt("finish")}</button></div>`}`;
}
async function pkFind() {
  PKF.q = $("pkQ").value; PKF.qerr = null;
  if (PKF.q.replace(/\W/g, "").length < 3) { PKF.qerr = pkt("needNum"); return drawPk(); }
  const { data, error } = await sb.rpc("pk_lookup", { p_q: PKF.q }); if (error) { PKF.qerr = error.message; return drawPk(); } PKL = data; drawPk();
}
async function pkStart() { const { data, error } = await sb.rpc("pk_round_act", { p: { action: "start" } }); if (error) return toast(error.message, "err"); PKR = []; await refreshPk(); drawPk(); }
function pkPhoto(inp) { PKF.n = $("pkN").value; PKF.z = $("pkZ").value; PKF.photo = inp.files[0] || null; drawPk(); }
async function pkSeen() {
  PKF.n = $("pkN").value; PKF.z = $("pkZ").value; PKF.nerr = null;
  if (PKF.n.replace(/\W/g, "").length < 4) { PKF.nerr = pkt("needNum"); return drawPk(); }
  let path = null;
  if (PKF.photo) { try { const { data: { user } } = await sb.auth.getUser(); const blob = (typeof UICam !== "undefined" && (await UICam.shrink(PKF.photo, 1200))) || PKF.photo;
    path = `${user.id}/pk/${Date.now()}.jpg`; const up = await sb.storage.from("patrol-media").upload(path, blob, { contentType: "image/jpeg" }); if (up.error) path = null; } catch (_) { path = null; } }
  const b = $("pkAdd"); if (b) b.disabled = true;
  const { data, error } = await sb.rpc("pk_round_act", { p: { action: "seen", round_id: PKG.open.id, number: PKF.n, slot_id: PKF.z || null, photo_path: path } });
  if (error) { PKF.nerr = error.details ? (JSON.parse(error.details)[0] || {}).m : error.message; return drawPk(); }
  PKR.unshift(data); navigator.vibrate?.(data.result === "ok" ? 60 : [120, 60, 120]); if (typeof sayText === "function") sayText(pkt("res")[data.result].replace(/^\S+\s/, ""));
  PKF = { z: PKF.z }; drawPk(); $("pkN")?.focus();
}
async function pkFinish() {
  const { error } = await sb.rpc("pk_round_act", { p: { action: "finish", round_id: PKG.open.id } }); if (error) return toast(error.message, "err");
  toast(pkt("done"), "ok"); if (typeof beep === "function") beep(); PKR = []; await refreshPk(); drawPk();
}
const _rerenderPk = rerender;
rerender = function () { if ($("pk")?.style.display === "block" && PKG) return drawPk(); _rerenderPk(); };
