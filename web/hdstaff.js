// Serenity Space — Helpdesk (staff side, in the guard / housekeeping app)
// Complaints assigned to this login (housekeeping supervisor also sees those of the housekeeping workers).
// Start → (on hold with reason) → resolve with a BEFORE and an AFTER photo and a short note. Big buttons, three languages.
const HDT = {
  en: { title: "Complaints", tileNone: "No complaints", tileN: "{n} to do", start: "▶ Start work", hold: "⏸ On hold", resolve: "✅ Done", back: "Back", home: "Home",
        before: "📷 Photo BEFORE work", after: "📷 Photo AFTER work", photoOk: "Photo ✓ (tap to change)", note: "What did you do?", notePh: "e.g. Washer replaced", why: "Why on hold?", whyPh: "e.g. Waiting for spare part",
        save: "Save", saved: "Saved ✓", place: "Place", visit: "Best time", due: "Fix by {t}", late: "LATE", forW: "For {n}", none: "Nothing assigned to you. 👍", urgent: "URGENT",
        needBefore: "Take a photo before the work.", needAfter: "Take a photo after the work.", needNote: "Write what was done.", needWhy: "Write why (at least 5 letters).", photos: "Resident's photos", doneToday: "Done today: {n}" },
  gu: { title: "ફરિયાદો", tileNone: "કોઈ ફરિયાદ નથી", tileN: "{n} કરવાની", start: "▶ કામ શરૂ", hold: "⏸ રોકો", resolve: "✅ પૂરું", back: "પાછા", home: "હોમ",
        before: "📷 કામ પહેલાંનો ફોટો", after: "📷 કામ પછીનો ફોટો", photoOk: "ફોટો ✓ (બદલવા દબાવો)", note: "શું કર્યું?", notePh: "દા.ત. વોશર બદલ્યું", why: "કેમ રોક્યું?", whyPh: "દા.ત. સ્પેર પાર્ટની રાહ",
        save: "સાચવો", saved: "સાચવ્યું ✓", place: "જગ્યા", visit: "આવવાનો સમય", due: "{t} સુધીમાં", late: "મોડું", forW: "{n} માટે", none: "આપને કંઈ સોંપાયું નથી. 👍", urgent: "તાત્કાલિક",
        needBefore: "કામ પહેલાં ફોટો પાડો.", needAfter: "કામ પછી ફોટો પાડો.", needNote: "શું કર્યું તે લખો.", needWhy: "કારણ લખો.", photos: "રહેવાસીના ફોટા", doneToday: "આજે પૂરા: {n}" },
  hi: { title: "शिकायतें", tileNone: "कोई शिकायत नहीं", tileN: "{n} करनी हैं", start: "▶ काम शुरू", hold: "⏸ रोकें", resolve: "✅ पूरा", back: "वापस", home: "होम",
        before: "📷 काम से पहले फोटो", after: "📷 काम के बाद फोटो", photoOk: "फोटो ✓ (बदलने के लिए दबाएँ)", note: "क्या किया?", why: "क्यों रोका?", save: "सेव करें", late: "देर", urgent: "तुरंत", none: "आपको कुछ नहीं सौंपा गया। 👍" },
};
const htt = (k, v) => { let s = (HDT[lang] && HDT[lang][k]) || HDT.en[k] || k; if (v) for (const x in v) s = s.replace(`{${x}}`, v[x]); return s; };
let HDS = null, HDC = null, HDF = null;   // data, current ticket id, form {mode, before, after, err}
async function refreshHd() { try { const r = await sb.rpc("hd_staff_home"); HDS = r.error ? null : r.data; } catch (_) { HDS = null; } }
function hdTile() {
  if (!HDS?.on) return "";
  const n = HDS.tickets.length, late = HDS.tickets.some((x) => x.overdue), urg = HDS.tickets.some((x) => x.safety);
  return homeTile({ cls: n ? (late || urg ? "now late" : "now") : "ok", on: "openHd()", ic: "🛠️", lbl: htt("title"), st: n ? htt("tileN", { n }) : "✅ " + htt("tileNone"),
    extra: HDS.done_today ? `<span class="due">✓ ${HDS.done_today}</span>` : "" });
}
async function openHd(id) { hidePanels(); $("hd").style.display = "block"; await refreshHd(); HDC = id || null; HDF = null; drawHd(); }
function closeHd() { $("hd").style.display = "none"; HDC = null; if (ROLE === "hk_supervisor" && typeof hkHome === "function") return hkHome(); renderHome(); }
const hdT = (d) => (d ? new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }) : "");
function drawHd() {
  const el = $("hdIn"); if (!el) return;
  const x = HDC && HDS?.tickets.find((t) => t.id === HDC);
  const head = `<div class="shead"><button data-nobusy class="mid" onclick="${x ? "HDC=null;HDF=null;drawHd()" : "closeHd()"}">${x ? "⬅ " + htt("back") : "🏠 " + htt("home")}</button><div class="stitle">🛠️ ${htt("title")}</div></div>`;
  if (!x) {
    const list = HDS?.tickets || [];
    el.innerHTML = head + (list.length ? list.map((t) => `<button class="tile hdst ${t.overdue || t.safety ? "now late" : t.status === "in_progress" ? "now" : ""}" style="width:100%;margin-bottom:10px;text-align:left" onclick="HDC='${t.id}';HDF=null;drawHd()">
        <span class="lbl">${t.safety ? "🚨 " + htt("urgent") + " · " : ""}${esc(t.cat_name)} – ${esc(t.sub_name || "")}</span>
        <span class="st">📍 ${esc(t.kind === "common" ? (t.area || "") + (t.floor ? ", " + t.floor : "") : t.unit)}${t.for_worker ? " · " + htt("forW", { n: esc(t.for_worker) }) : ""}</span>
        <span class="due">${t.overdue ? "⏰ " + htt("late") : htt("due", { t: hdT(t.due_at) })} · ${esc(t.no)}</span></button>`).join("") : `<div class="card" style="text-align:center;font-size:20px;padding:30px">${htt("none")}</div>`)
      + (HDS?.done_today ? `<p style="text-align:center">${htt("doneToday", { n: HDS.done_today })}</p>` : "");
    return;
  }
  const f = HDF || {}, err = f.err || {};
  el.innerHTML = head + `<div class="card" style="font-size:17px">
      <div style="font-size:13px;color:#64748b">${esc(x.no)}${x.safety ? " · 🚨 " + htt("urgent") : ""}</div>
      <h2 style="margin:4px 0">${esc(x.cat_name)} – ${esc(x.sub_name || "")}</h2>
      <p style="white-space:pre-wrap">${esc(x.description)}</p>
      <p>📍 <b>${htt("place")}:</b> ${esc(x.kind === "common" ? (x.area || "") + (x.floor ? ", " + x.floor : "") + (x.area_block ? " · " + x.area_block : "") : x.unit)}</p>
      ${x.visit_pref ? `<p>🕑 <b>${htt("visit")}:</b> ${esc(x.visit_pref)}</p>` : ""}
      <p style="${x.overdue ? "color:#dc2626;font-weight:800" : ""}">⏰ ${x.overdue ? htt("late") : htt("due", { t: hdT(x.due_at) })}</p>
      ${x.media.length ? `<p><b>${htt("photos")}:</b> ${x.media.map((m, i) => `<button class="mid" onclick="hdOpenFile('${esc(m.path)}')">${m.type === "video" ? "🎬" : "🖼️"} ${i + 1}</button>`).join(" ")}</p>` : ""}
      ${x.hold_reason ? `<p>⏸ ${esc(x.hold_reason)}</p>` : ""}</div>
    ${!f.mode ? `<div class="gGrid" style="grid-template-columns:1fr">
        ${x.status !== "in_progress" ? `<button class="gBtn" id="hdStart" onclick="hdMode('start')"><span>▶</span>${htt("start")}</button>` : ""}
        <button class="gBtn" id="hdDone" onclick="hdMode('resolve')"><span>✅</span>${htt("resolve")}</button>
        <button class="gBtn" onclick="hdMode('hold')"><span>⏸</span>${htt("hold")}</button></div>` : ""}
    ${f.mode === "start" ? `<div class="card">${hdPhotoBtn("before", f, err)}<button class="big" style="width:100%;margin-top:12px" onclick="hdSave()">${htt("start")}</button></div>` : ""}
    ${f.mode === "hold" ? `<div class="card"><label for="hdWhy" style="font-size:17px;font-weight:700">${htt("why")} <span class="req">*</span></label><textarea id="hdWhy" rows="2" style="width:100%;font-size:17px" placeholder="${esc(htt("whyPh"))}">${esc(f.why || "")}</textarea>
        ${err.why ? `<div class="ferr">⚠ ${err.why}</div>` : ""}<button class="big" style="width:100%;margin-top:12px" onclick="hdSave()">${htt("save")}</button></div>` : ""}
    ${f.mode === "resolve" ? `<div class="card">${x.before_photo ? "" : hdPhotoBtn("before", f, err)}${hdPhotoBtn("after", f, err)}
        <label for="hdNote" style="font-size:17px;font-weight:700;margin-top:10px;display:block">${htt("note")} <span class="req">*</span></label><textarea id="hdNote" rows="2" style="width:100%;font-size:17px" placeholder="${esc(htt("notePh"))}">${esc(f.note || "")}</textarea>
        ${err.note ? `<div class="ferr">⚠ ${err.note}</div>` : ""}<button class="big" id="hdSaveBtn" style="width:100%;margin-top:12px" onclick="hdSave()">${htt("resolve")}</button></div>` : ""}`;
}
function hdPhotoBtn(k, f, err) {
  return `<label class="gBtn ${f[k] ? "ok" : ""}" style="display:flex;margin-top:10px;${err[k] ? "outline:3px solid #dc2626" : ""}"><span>📷</span>${f[k] ? htt("photoOk") : htt(k)} <span class="req">*</span>
    <input type="file" accept="image/*" capture="environment" style="display:none" onchange="hdPhoto('${k}', this)"></label>${err[k] ? `<div class="ferr">⚠ ${err[k]}</div>` : ""}`;
}
function hdKeep() { if (!HDF) return; const n = $("hdNote"), w = $("hdWhy"); if (n) HDF.note = n.value; if (w) HDF.why = w.value; }
function hdMode(m) { HDF = { mode: m, err: {} }; drawHd(); }
async function hdPhoto(k, inp) { hdKeep(); const f = inp.files[0]; if (!f) return; HDF[k] = f; delete HDF.err[k]; drawHd(); }
async function hdOpenFile(p) { const { data } = await sb.storage.from("helpdesk").createSignedUrl(p, 600); if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener"); }
async function hdUp(file) {
  const { data: { user } } = await sb.auth.getUser(), blob = (typeof UICam !== "undefined" && (await UICam.shrink(file, 1400))) || file;
  const path = `${user.id}/${HDC}/${Date.now()}.jpg`;
  const up = await sb.storage.from("helpdesk").upload(path, blob, { contentType: "image/jpeg", upsert: false });
  if (up.error) throw up.error; return path;
}
async function hdSave() {
  hdKeep(); const x = HDS.tickets.find((t) => t.id === HDC), f = HDF, err = (f.err = {});
  if (f.mode === "hold" && (f.why || "").trim().length < 5) err.why = htt("needWhy");
  if (f.mode === "resolve") { if (!x.before_photo && !f.before) err.before = htt("needBefore"); if (!f.after) err.after = htt("needAfter"); if ((f.note || "").trim().length < 3) err.note = htt("needNote"); }
  if (Object.keys(err).length) return drawHd();
  try {
    const p = { action: f.mode };
    if (f.before) p.before_photo = await hdUp(f.before);
    if (f.after) p.after_photo = await hdUp(f.after);
    if (f.mode === "hold") p.reason = f.why.trim();
    if (f.mode === "resolve") p.note = f.note.trim();
    const { error } = await sb.rpc("hd_work", { p_id: HDC, p });
    if (error) return toast(error.message, "err");
    toast(htt("saved"), "ok"); beep?.();
    if (f.mode === "resolve") HDC = null;
    HDF = null; await refreshHd(); drawHd();
  } catch (e) { toast(e.message || String(e), "err"); }
}
