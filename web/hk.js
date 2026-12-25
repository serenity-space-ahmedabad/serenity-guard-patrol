// Serenity Space — Housekeeping (agency supervisor): daily attendance with a live group photo, and cleaning tasks by frequency.
// Built for staff who read little: big picture tiles, one choice per screen, voice in Gujarati / Hindi / English.

const HT = {
  en: {
    title: "Housekeeping", att: "Today's attendance", attBy: "Photo before {t}", attDone: "Attendance done", present: "Present", of: "of",
    edit: "Change", tapNames: "Tap each worker who came", tapHelp: "1 tap = present ✅ · 2 taps = half day 🌓 · 3 taps = remove",
    guest: "Guest worker", guestName: "Guest worker's name", add: "Add", groupPhoto: "Group photo of everyone", takePhoto: "Take photo",
    retake: "Take again", photoOk: "Photo taken", save: "Save", saving: "Saving…", needPhoto: "Take the group photo first", needOne: "Tick at least one worker",
    today: "Today's work", week: "This week", month: "This month", later: "Other (3 / 6 / 12 months)", pending: "pending", allDone: "All done",
    daysLeft: "{n} days left", lastDay: "Last day today", doneOk: "Done", f_daily: "Daily", f_weekly: "Weekly", f_biweekly: "Every 2 weeks",
    f_monthly: "Monthly", f_quarterly: "Every 3 months", f_halfyearly: "Every 6 months", f_yearly: "Yearly", block: "Block", chooseBlock: "Choose the block",
    step1: "Photo of the cleaned place", step2: "Is the work done?", s_DONE: "Done", s_PARTIAL: "Partly done", s_NOT_DONE: "Not done",
    why: "Why?", r_water: "No water", r_staff: "Short of staff", r_material: "No material", r_rain: "Rain", r_locked: "Locked / no access",
    r_other: "Other", speak: "Speak", listening: "Listening…", needStatus: "Choose done / partly / not done", needReason: "Choose the reason",
    taskPhoto: "Take the photo of the work", committee: "Checked by committee", m_MET: "OK", m_PARTLY_MET: "Partly OK", m_NOT_MET: "Not OK",
    back: "Back", home: "Home", short: "Less than required ({r})", late: "Photo after {t} – marked late", same: "This photo looks like an old photo – committee will check",
    next: "Next", saved: "Saved", lateTask: "Due today – do it now",
  },
  hi: {
    title: "हाउसकीपिंग", att: "आज की हाज़िरी", attBy: "{t} से पहले फोटो", attDone: "हाज़िरी हो गई", present: "हाज़िर", of: "में से",
    edit: "बदलें", tapNames: "जो आए हैं उन पर दबाएँ", tapHelp: "1 बार = हाज़िर ✅ · 2 बार = आधा दिन 🌓 · 3 बार = हटाएँ",
    guest: "मेहमान कामदार", guestName: "मेहमान कामदार का नाम", add: "जोड़ें", groupPhoto: "सबकी एक साथ फोटो", takePhoto: "फोटो लें",
    retake: "फिर से लें", photoOk: "फोटो हो गई", save: "सेव करें", saving: "सेव हो रहा है…", needPhoto: "पहले सबकी फोटो लें", needOne: "कम से कम एक नाम चुनें",
    today: "आज का काम", week: "इस हफ्ते", month: "इस महीने", later: "बाकी (3 / 6 / 12 महीने)", pending: "बाकी", allDone: "सब पूरा",
    daysLeft: "{n} दिन बाकी", lastDay: "आज आखिरी दिन", doneOk: "पूरा", f_daily: "रोज़", f_weekly: "हफ्ते में", f_biweekly: "15 दिन में",
    f_monthly: "महीने में", f_quarterly: "3 महीने में", f_halfyearly: "6 महीने में", f_yearly: "साल में", block: "ब्लॉक", chooseBlock: "ब्लॉक चुनें",
    step1: "साफ की गई जगह की फोटो", step2: "काम हुआ?", s_DONE: "हो गया", s_PARTIAL: "आधा हुआ", s_NOT_DONE: "नहीं हुआ",
    why: "क्यों?", r_water: "पानी नहीं", r_staff: "आदमी कम", r_material: "सामान नहीं", r_rain: "बारिश", r_locked: "ताला / रास्ता बंद",
    r_other: "कुछ और", speak: "बोलें", listening: "सुन रहा है…", needStatus: "हुआ / आधा / नहीं चुनें", needReason: "कारण चुनें",
    taskPhoto: "काम की फोटो लें", committee: "कमेटी ने देखा", m_MET: "ठीक", m_PARTLY_MET: "आधा ठीक", m_NOT_MET: "ठीक नहीं",
    back: "पीछे", home: "होम", short: "ज़रूरत से कम ({r})", late: "{t} के बाद फोटो – देर", same: "यह फोटो पुरानी फोटो जैसी है – कमेटी देखेगी",
    next: "आगे", saved: "सेव हो गया", lateTask: "आज आखिरी दिन – अभी करें",
  },
  gu: {
    title: "હાઉસકીપિંગ", att: "આજની હાજરી", attBy: "{t} પહેલાં ફોટો", attDone: "હાજરી થઈ ગઈ", present: "હાજર", of: "માંથી",
    edit: "બદલો", tapNames: "જે આવ્યા છે તેના પર દબાવો", tapHelp: "1 વાર = હાજર ✅ · 2 વાર = અડધો દિવસ 🌓 · 3 વાર = કાઢો",
    guest: "મહેમાન કામદાર", guestName: "મહેમાન કામદારનું નામ", add: "ઉમેરો", groupPhoto: "બધાનો સાથે ફોટો", takePhoto: "ફોટો લો",
    retake: "ફરી લો", photoOk: "ફોટો થઈ ગયો", save: "સેવ કરો", saving: "સેવ થઈ રહ્યું છે…", needPhoto: "પહેલા બધાનો ફોટો લો", needOne: "ઓછામાં ઓછું એક નામ પસંદ કરો",
    today: "આજનું કામ", week: "આ અઠવાડિયું", month: "આ મહિનો", later: "બાકી (3 / 6 / 12 મહિના)", pending: "બાકી", allDone: "બધું પૂરું",
    daysLeft: "{n} દિવસ બાકી", lastDay: "આજે છેલ્લો દિવસ", doneOk: "પૂરું", f_daily: "રોજ", f_weekly: "અઠવાડિયે", f_biweekly: "15 દિવસે",
    f_monthly: "મહિને", f_quarterly: "3 મહિને", f_halfyearly: "6 મહિને", f_yearly: "વર્ષે", block: "બ્લોક", chooseBlock: "બ્લોક પસંદ કરો",
    step1: "સાફ કરેલી જગ્યાનો ફોટો", step2: "કામ થયું?", s_DONE: "થઈ ગયું", s_PARTIAL: "અધૂરું", s_NOT_DONE: "નથી થયું",
    why: "કેમ?", r_water: "પાણી નથી", r_staff: "માણસ ઓછા", r_material: "સામાન નથી", r_rain: "વરસાદ", r_locked: "તાળું / રસ્તો બંધ",
    r_other: "બીજું", speak: "બોલો", listening: "સાંભળે છે…", needStatus: "થયું / અધૂરું / નથી થયું પસંદ કરો", needReason: "કારણ પસંદ કરો",
    taskPhoto: "કામનો ફોટો લો", committee: "કમિટીએ જોયું", m_MET: "બરાબર", m_PARTLY_MET: "અડધું બરાબર", m_NOT_MET: "બરાબર નથી",
    back: "પાછળ", home: "હોમ", short: "જરૂર કરતાં ઓછા ({r})", late: "{t} પછી ફોટો – મોડું", same: "આ ફોટો જૂના ફોટા જેવો લાગે છે – કમિટી તપાસશે",
    next: "આગળ", saved: "સેવ થયું", lateTask: "આજે છેલ્લો દિવસ – હમણાં કરો",
  },
};
const ht = (k, v) => { let s = (HT[lang] && HT[lang][k]) || HT.en[k] || k; if (v) for (const x in v) s = s.replace(`{${x}}`, v[x]); return s; };

Object.assign(SAY.en, { hkAtt: "Tap the name of every worker who came today, then take a group photo.", hkPhoto: "Hold the phone steady and press the photo button.",
  hkTask: (n) => `${n}. First take a photo, then say if the work is done.`, hkSaved: "Saved.", hkAllDone: "All work in this list is done. Thank you.",
  hkAttDone: "Attendance saved. Thank you.", hkLate: "Attendance photo is late. Please take it now." });
Object.assign(SAY.hi, { hkAtt: "आज जो कामदार आए हैं उनके नाम पर दबाइए, फिर सबकी फोटो लीजिए।", hkPhoto: "फोन स्थिर रखिए और फोटो का बटन दबाइए।",
  hkTask: (n) => `${n}। पहले फोटो लीजिए, फिर बताइए काम हुआ या नहीं।`, hkSaved: "सेव हो गया।", hkAllDone: "इस सूची का सारा काम पूरा हो गया। धन्यवाद।",
  hkAttDone: "हाज़िरी सेव हो गई। धन्यवाद।", hkLate: "हाज़िरी की फोटो में देर हो गई है। अभी लीजिए।" });
Object.assign(SAY.gu, { hkAtt: "આજે જે કામદાર આવ્યા છે તેમના નામ પર દબાવો, પછી બધાનો ફોટો લો.", hkPhoto: "ફોન સ્થિર રાખો અને ફોટાનું બટન દબાવો.",
  hkTask: (n) => `${n}. પહેલા ફોટો લો, પછી કહો કામ થયું કે નહીં.`, hkSaved: "સેવ થયું.", hkAllDone: "આ યાદીનું બધું કામ પૂરું થયું. આભાર.",
  hkAttDone: "હાજરી સેવ થઈ. આભાર.", hkLate: "હાજરીના ફોટામાં મોડું થયું છે. હમણાં લો." });

const HK_GROUPS = [["today", ["daily"], "🧹"], ["week", ["weekly", "biweekly"], "📅"], ["month", ["monthly"], "🗓️"], ["later", ["quarterly", "halfyearly", "yearly"], "🏗️"]];
const HK_REASONS = [["r_water", "🚱"], ["r_staff", "👥"], ["r_material", "🧴"], ["r_rain", "🌧️"], ["r_locked", "🔒"], ["r_other", "❓"]];
let HK = null, HA = null, HC = null;   // server data · attendance being marked · task being done
const hkName = (o, l) => pickL(o, "name", l);
const itemPending = (tk) => tk.items.filter((i) => i.status !== "DONE").length;
const grpTasks = (g) => (HK?.tasks || []).filter((tk) => HK_GROUPS.find((x) => x[0] === g)[1].includes(tk.frequency));
const grpPending = (g) => grpTasks(g).reduce((a, tk) => a + itemPending(tk), 0);
const grpTotal = (g) => grpTasks(g).reduce((a, tk) => a + tk.items.length, 0);

async function refreshHk() {
  try { const { data, error } = await sb.rpc("hk_today"); if (!error && data) { HK = data; SSP.syncServer(data.server_now); } } catch (e) {}
}
function hkShow(html, keep) {
  hidePanels(); const p = $("hk"); const y = p.scrollTop; p.style.display = "block"; $("hkIn").innerHTML = html; p.scrollTop = keep ? y : 0;
}
function hkClose() { $("hk").style.display = "none"; HA = null; HC = null; renderHome(); }
const hkHead = (title, backFn) => `<div class="shead"><button data-nobusy class="mid" onclick="${backFn || "hkClose()"}">${backFn ? "⬅️ " + ht("back") : "🏠 " + ht("home")}</button>
  <div class="stitle">${title}</div></div>`;

// ---------- Home tiles ----------
function hkTiles() {
  if (!HK) return "";
  const a = HK.attendance, done = a && a.taken_at;
  const attTile = `<div class="hkAtt ${done ? "ok" : HK.late ? "late" : ""}" onclick="hkAttendance()">
      <div class="ic">${done ? "✅" : "📸"}</div><div><div class="lbl">${ht("att")}</div>
      <div class="sub">${done ? `${ht("present")}: <b>${Number(a.present)}</b> ${ht("of")} ${HK.required}` : `⏰ ${ht("attBy", { t: HK.deadline })}`}</div></div>
      <div class="go">${done ? "✏️" : "›"}</div></div>`;
  const grp = HK_GROUPS.filter(([g]) => grpTotal(g) > 0).map(([g, , ic]) => {
    const p = grpPending(g), tot = grpTotal(g);
    const urgent = grpTasks(g).some((tk) => tk.days_left === 0 && itemPending(tk) > 0 && tk.frequency !== "daily");
    return `<button class="hkGrp ${p ? (urgent ? "late" : "") : "ok"}" onclick="hkList('${g}')"><span class="ic">${ic}</span>
      <span class="lbl">${ht(g)}</span><span class="cnt">${p ? `${p} ${ht("pending")}` : "✅ " + ht("allDone")}</span>
      <span class="bar"><i style="width:${Math.round(((tot - p) / tot) * 100)}%"></i></span></button>`;
  }).join("");
  return `${attTile}<div class="hkGrid">${grp}</div>`;
}
function hkHome() {
  const now = SSP.serverNow();
  app.innerHTML = `<header><div class="brand">🧹 ${esc(LN(home.guard.name))}<small>${esc(home.guard.code)} · ${ht("title")}</small></div>
      <button class="logoutBtn" onclick="logout()">⏻ ${t("logout")}</button></header>
    <div class="toolrow">${tools()}</div>
    <div class="clock"><div class="t" id="clk">${fmtTime(now, true)}</div><div class="d">${t("server")}<br>${fmtDate(now)}</div></div>
    ${typeof alertsTile === "function" ? alertsTile() : ""}
    ${(() => { const t = [typeof hdTile === "function" ? hdTile() : "", ...(typeof opsTiles === "function" ? opsTiles() : [])].filter(Boolean); return t.length ? `<div class="tiles">${t.join("")}</div>` : ""; })()}${hkTiles()}`;
  const a = HK?.attendance;
  const key = `hk:${a?.taken_at ? 1 : 0}:${HK?.late}:${lang}`;
  if (lastSpoken !== key) { lastSpoken = key; if (!a?.taken_at) say(HK?.late ? "hkLate" : "hkAtt"); }
}

// ---------- Attendance ----------
function hkAttendance() {
  const marks = { ...(HK.attendance?.marks || {}) };
  HA = { marks, guests: [], photo: null, photoUrl: null, hash: null, had: !!HK.attendance?.taken_at };
  hkRenderAtt(); say("hkAtt");
}
function hkCount() {
  let n = 0; for (const k in HA.marks) n += HA.marks[k] === "P" ? 1 : HA.marks[k] === "H" ? 0.5 : 0;
  HA.guests.forEach((g) => (n += g.status === "H" ? 0.5 : 1));
  return n;
}
function hkRenderAtt(msg) {
  const n = hkCount(), req = HK.required;
  hkShow(`${hkHead("📸 " + ht("att"))}
    <div class="hkCount ${n >= req ? "ok" : ""}">${ht("present")}: <b>${n}</b> / ${req}</div>
    <div class="stepT">1️⃣ ${ht("tapNames")}</div><p class="muted" style="margin:-4px 0 8px">${ht("tapHelp")}</p>
    <div class="wGrid">${HK.workers.map((w) => { const s = HA.marks[w.id];
      return `<button data-nobusy class="wTile ${s === "P" ? "p" : s === "H" ? "h" : ""}" onclick="hkTap('${w.id}')">
        <span class="av">${s === "P" ? "✅" : s === "H" ? "🌓" : esc(hkName(w).trim().charAt(0))}</span><span class="nm">${esc(hkName(w))}</span>
        ${w.kind === "guest" ? `<span class="gs">${ht("guest")}</span>` : ""}</button>`; }).join("")}
      ${HA.guests.map((g, i) => `<button data-nobusy class="wTile ${g.status === "H" ? "h" : "p"}" onclick="hkTapGuest(${i})"><span class="av">${g.status === "H" ? "🌓" : "✅"}</span>
        <span class="nm">${esc(g.name)}</span><span class="gs">${ht("guest")}</span></button>`).join("")}
      <button data-nobusy class="wTile add" onclick="hkAddGuest()"><span class="av">➕</span><span class="nm">${ht("guest")}</span></button></div>
    <div class="stepT">2️⃣ ${ht("groupPhoto")}</div>
    ${HA.photoUrl ? `<div class="phrow"><img src="${HA.photoUrl}" class="thumb"><div><div style="color:var(--green);font-weight:800">✓ ${ht("photoOk")}</div>
        <button class="btn ghost" style="margin-top:8px" onclick="hkAttPhoto()">🔄 ${ht("retake")}</button></div></div>`
      : `<button class="big" style="background:var(--blue);color:#082f49;box-shadow:0 6px 0 #0369a1" onclick="hkAttPhoto()"><span class="i">📷</span>${ht("takePhoto")}</button>
         ${HA.had ? `<p class="muted" style="text-align:center">✓ ${ht("attDone")} – ${ht("retake")}?</p>` : ""}`}
    <p id="hkMsg" class="hkErr">${msg ? esc(msg) : ""}</p>
    <button class="big" onclick="hkSaveAtt()"><span class="i">✅</span>${ht("save")}</button>`, true);
  if (msg) $("hkMsg").scrollIntoView({ block: "center" });
}
function hkTap(id) { const s = HA.marks[id]; HA.marks[id] = !s ? "P" : s === "P" ? "H" : undefined; if (!HA.marks[id]) delete HA.marks[id]; navigator.vibrate?.(15); hkRenderAtt(); }
function hkTapGuest(i) { const g = HA.guests[i]; if (g.status !== "H") g.status = "H"; else HA.guests.splice(i, 1); hkRenderAtt(); }
function hkAddGuest() {
  hkShow(`${hkHead("➕ " + ht("guest"), "hkRenderAtt()")}
    <div class="stepT">${ht("guestName")}</div>
    <div class="row2"><input id="hkGuest" style="flex:1;font-size:22px;padding:12px;border-radius:12px" autocomplete="off">
      <button data-nobusy class="mid" id="hkMic" onclick="hkMic('hkGuest')">🎤 ${ht("speak")}</button></div>
    <button class="big" style="margin-top:16px" onclick="hkGuestOk()"><span class="i">➕</span>${ht("add")}</button>`);
  setTimeout(() => $("hkGuest")?.focus(), 200);
}
function hkGuestOk() { const v = ($("hkGuest").value || "").trim(); if (v) HA.guests.push({ name: v, status: "P" }); hkRenderAtt(); }
async function hkAttPhoto() {
  const r = await hkCamera("ATTENDANCE", ht("groupPhoto"));
  if (r) { if (HA.photoUrl) URL.revokeObjectURL(HA.photoUrl); HA.photo = r.blob; HA.hash = r.hash; HA.photoUrl = URL.createObjectURL(r.blob); }
  hkRenderAtt();
}
async function hkSaveAtt() {
  if (!HA.had && !HA.photo) { sayText(ht("needPhoto")); return hkRenderAtt(ht("needPhoto")); }
  if (hkCount() === 0) { sayText(ht("needOne")); return hkRenderAtt(ht("needOne")); }
  hkShow(`<div class="status wait" style="margin-top:40px"><div class="ico">⏳</div><h2>${ht("saving")}</h2></div>`);
  const path = HA.photo ? await hkUpload(HA.photo, "att") : null;
  const { data, error } = await sb.rpc("hk_save_attendance", { p_photo_path: path, p_photo_hash: HA.photo ? HA.hash : null, p_marks: HA.marks, p_guests: HA.guests });
  if (error) { sayText(error.message); return hkRenderAtt(error.message); }
  navigator.vibrate?.(150);
  await refreshHk();
  const fl = data.flags || [];
  hkShow(`<div class="status done" style="margin-top:20px"><div class="ico">✅</div><h2>${ht("attDone")}</h2>
      <p style="font-size:22px">${ht("present")}: <b>${Number(data.present)}</b> / ${data.required}</p></div>
    ${fl.includes("SHORT_STAFF") ? `<div class="warn">⚠️ ${ht("short", { r: data.required })}</div>` : ""}
    ${fl.includes("LATE") ? `<div class="warn">⏰ ${ht("late", { t: HK.deadline })}</div>` : ""}
    ${fl.includes("SAME_PHOTO") ? `<div class="warn">📷 ${ht("same")}</div>` : ""}
    <button class="big" onclick="hkClose()"><span class="i">🏠</span>${ht("home")}</button>`);
  say("hkAttDone"); HA = null;
}

// ---------- Task lists ----------
function hkList(g) {
  const list = grpTasks(g).slice().sort((a, b) => (itemPending(b) > 0) - (itemPending(a) > 0) || a.days_left - b.days_left);
  hkShow(`${hkHead(HK_GROUPS.find((x) => x[0] === g)[2] + " " + ht(g))}
    ${list.map((tk) => { const p = itemPending(tk);
      return `<button class="tRow ${p ? (tk.days_left === 0 && tk.frequency !== "daily" ? "late" : "") : "ok"}" onclick="hkOpenTask('${tk.id}','${g}')">
        <span class="ic">${tk.icon}</span><span class="tx"><b>${esc(hkName(tk))}</b>
          <small>${ht("f_" + tk.frequency)}${tk.frequency !== "daily" && p ? ` · ${tk.days_left === 0 ? ht("lastDay") : ht("daysLeft", { n: tk.days_left })}` : ""}</small>
          ${tk.per_block ? `<span class="bd">${tk.items.map((i) => `<i class="${i.status === "DONE" ? "ok" : i.status ? "pt" : ""}">${i.block}</i>`).join("")}</span>` : ""}</span>
        <span class="st">${p ? (tk.per_block ? `${tk.items.length - p}/${tk.items.length}` : statusIcon(tk.items[0].status)) : "✅"}</span></button>`; }).join("")}`);
}
const statusIcon = (s) => (s === "DONE" ? "✅" : s === "PARTIAL" ? "🌗" : s === "NOT_DONE" ? "❌" : "›");
function hkOpenTask(id, g) {
  const tk = HK.tasks.find((x) => x.id === id);
  if (tk.per_block) return hkBlocks(tk, g);
  hkTask(tk, "", g);
}
function hkBlocks(tk, g) {
  hkShow(`${hkHead(tk.icon + " " + esc(hkName(tk)), `hkList('${g}')`)}
    <div class="stepT">${ht("chooseBlock")}</div>
    <div class="bgrid">${tk.items.map((i) => `<button class="btile ${i.status === "DONE" ? "ok" : i.status ? "nr" : ""}" onclick="hkTask(HK.tasks.find(x=>x.id==='${tk.id}'),'${i.block}','${g}')">
      <span class="bl">${i.block}</span><span class="bs">${i.status ? statusIcon(i.status) + " " + ht("s_" + i.status) : ""}</span></button>`).join("")}</div>`);
}
function hkTask(tk, block, g) {
  const it = tk.items.find((i) => i.block === block) || {};
  HC = { tk, block, g, status: null, reason: null, note: "", photo: null, photoUrl: null, hash: null, prev: it };
  hkRenderTask();
  say("hkTask", (l) => hkName(tk, l) + (block ? ` ${l === "en" ? "block" : l === "hi" ? "ब्लॉक" : "બ્લોક"} ${block}` : ""));
}
function hkRenderTask(msg) {
  const c = HC, tk = c.tk, locked = !!c.prev.review;
  hkShow(`${hkHead(tk.icon + " " + esc(hkName(tk)), c.tk.per_block ? `hkBlocks(HK.tasks.find(x=>x.id==='${tk.id}'),'${c.g}')` : `hkList('${c.g}')`)}
    ${c.block ? `<div class="bhead"><div class="bigL">${c.block}</div><div class="bname">${ht("block")} ${c.block}</div></div>` : ""}
    <p class="muted" style="text-align:center">${ht("f_" + tk.frequency)}${tk.frequency !== "daily" ? ` · ${tk.days_left === 0 ? ht("lastDay") : ht("daysLeft", { n: tk.days_left })}` : ""}</p>
    ${c.prev.status ? `<div class="okbar">${statusIcon(c.prev.status)} ${ht("s_" + c.prev.status)} · ${fmtTime(c.prev.at)}${locked ? ` · ${ht("committee")}: ${ht("m_" + c.prev.review)}` : ""}</div>` : ""}
    ${locked ? "" : `
    <div class="stepT">1️⃣ ${ht("step1")}${tk.photo_required ? "" : " (✓)"}</div>
    ${c.photoUrl ? `<div class="phrow"><img src="${c.photoUrl}" class="thumb"><div><div style="color:var(--green);font-weight:800">✓ ${ht("photoOk")}</div>
        <button class="btn ghost" style="margin-top:8px" onclick="hkTaskPhoto()">🔄 ${ht("retake")}</button></div></div>`
      : `<button class="big" style="background:var(--blue);color:#082f49;box-shadow:0 6px 0 #0369a1" onclick="hkTaskPhoto()"><span class="i">📷</span>${ht("taskPhoto")}</button>`}
    <div class="stepT">2️⃣ ${ht("step2")}</div>
    <div class="grid g3">${[["DONE", "✅"], ["PARTIAL", "🌗"], ["NOT_DONE", "❌"]].map(([k, i]) => `<button data-nobusy class="choice ${c.status === k ? "sel" : ""} ${k !== "DONE" ? "warnc" : ""}"
      onclick="HC.status='${k}';hkRenderTask()"><span class="i">${i}</span>${ht("s_" + k)}</button>`).join("")}</div>
    ${c.status && c.status !== "DONE" ? `<div class="stepT">${ht("why")}</div>
      <div class="chips">${HK_REASONS.map(([k, i]) => `<button data-nobusy class="chip2 ${c.reason === k ? "on" : ""}" onclick="HC.reason='${k}';hkRenderTask()">${i} ${ht(k)}</button>`).join("")}</div>
      <div class="row2" style="margin-top:8px"><input id="hkNote" style="flex:1;font-size:18px;padding:10px;border-radius:12px" value="${esc(c.note)}" oninput="HC.note=this.value">
        <button data-nobusy class="mid" id="hkMic" onclick="hkMic('hkNote')">🎤 ${ht("speak")}</button></div>` : ""}
    <p id="hkMsg" class="hkErr">${msg ? esc(msg) : ""}</p>
    <button class="big" onclick="hkSaveTask()"><span class="i">✅</span>${ht("save")}</button>`}`, !!msg || c.keep);
  c.keep = true;
  if (msg) $("hkMsg").scrollIntoView({ block: "center" });
}
async function hkTaskPhoto() {
  const r = await hkCamera(`${HC.tk.code}${HC.block ? " · " + HC.block : ""}`, ht("taskPhoto"));
  if (r) { if (HC.photoUrl) URL.revokeObjectURL(HC.photoUrl); HC.photo = r.blob; HC.hash = r.hash; HC.photoUrl = URL.createObjectURL(r.blob); }
  hkRenderTask();
}
async function hkSaveTask() {
  const c = HC;
  if (!c.status) { sayText(ht("needStatus")); return hkRenderTask(ht("needStatus")); }
  if (c.status !== "NOT_DONE" && c.tk.photo_required && !c.photo) { sayText(ht("taskPhoto")); return hkRenderTask(ht("taskPhoto")); }
  if (c.status !== "DONE" && !c.reason && !(c.note || "").trim()) { sayText(ht("needReason")); return hkRenderTask(ht("needReason")); }
  hkShow(`<div class="status wait" style="margin-top:40px"><div class="ico">⏳</div><h2>${ht("saving")}</h2></div>`);
  const path = c.photo ? await hkUpload(c.photo, c.tk.code) : null;
  const reason = c.status === "DONE" ? null : [c.reason ? HT.en[c.reason] : null, (c.note || "").trim() || null].filter(Boolean).join(": ");
  const { data, error } = await sb.rpc("hk_log_task", { p_task_id: c.tk.id, p_block: c.block || null, p_status: c.status, p_reason: reason,
    p_photo_path: path, p_photo_hash: c.photo ? c.hash : null });
  if (error) { sayText(error.message); c.keep = false; return hkRenderTask(error.message); }
  navigator.vibrate?.(120);
  await refreshHk();
  if ((data.flags || []).includes("SAME_PHOTO")) toast("📷 " + ht("same"), "err");
  else toast("✅ " + ht("saved"));
  // next: the next pending block of this task, then the next pending task of the list
  const tk = HK.tasks.find((x) => x.id === c.tk.id);
  const nb = tk.per_block ? tk.items.find((i) => i.status !== "DONE" && i.block > c.block) || tk.items.find((i) => i.status !== "DONE") : null;
  if (nb) return hkTask(tk, nb.block, c.g);
  const nt = grpTasks(c.g).find((x) => itemPending(x) > 0);
  if (nt) return hkList(c.g);
  say("hkAllDone"); hkShow(`<div class="status done" style="margin-top:30px"><div class="ico">🎉</div><h2>${ht("allDone")}</h2></div>
    <button class="big" onclick="hkClose()"><span class="i">🏠</span>${ht("home")}</button>`);
}

// ---------- Live camera (no gallery) + picture fingerprint ----------
function hkHashOf(src, w, h) {
  // 9x8 grey thumbnail → 64-bit "difference hash" (looks the same → few bits differ)
  const c = document.createElement("canvas"); c.width = 9; c.height = 8;
  const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(src, 0, 0, w, h, 0, 0, 9, 8);
  const d = x.getImageData(0, 0, 9, 8).data; let bits = "";
  for (let r = 0; r < 8; r++) for (let col = 0; col < 8; col++) {
    const i = (r * 9 + col) * 4, j = i + 4;
    bits += (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) > (d[j] * 0.3 + d[j + 1] * 0.59 + d[j + 2] * 0.11) ? "1" : "0";
  }
  let hex = ""; for (let k = 0; k < 64; k += 4) hex += parseInt(bits.slice(k, k + 4), 2).toString(16);
  return hex;
}
function hkCamera(label, hint) {
  return new Promise(async (resolve) => {
    $("hk").style.display = "none";
    S = { mode: "hk", stopped: false, phase: "photo", opts: {}, label: String(label).toUpperCase().slice(0, 40),
          ch: { code: HK_CODE, guard_code: home.guard.code, expires_at: new Date(Date.now() + 600000).toISOString() } };
    scanEl.style.display = "block"; scanEl.className = "manual";
    $("hint").textContent = hint; $("mode").textContent = "📸"; $("timer").textContent = ""; $("noqrBtn").style.display = "none";
    const sh = $("shutterBtn");
    const done = (r) => { stopScan(); sh.style.display = "none"; $("cancelScan").onclick = () => { stopScan(); window.speechSynthesis?.cancel(); }; $("hk").style.display = "block"; resolve(r); };
    $("cancelScan").textContent = "✖ " + t("cancel"); $("cancelScan").onclick = () => done(null);
    try { S.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } } }); }
    catch (e) { toast(t("camErr"), "err"); sayText(t("camErr")); return done(null); }
    vid.srcObject = S.stream; await vid.play();
    cv.width = 720; cv.height = Math.round(720 * (vid.videoHeight || 1280) / (vid.videoWidth || 720));
    drawLoop(); say("hkPhoto");
    sh.style.display = "block"; sh.textContent = "📸 " + ht("takePhoto");
    sh.onclick = () => {
      navigator.vibrate?.(80);
      const hash = hkHashOf(vid, vid.videoWidth || 720, vid.videoHeight || 1280);   // fingerprint of the scene itself, not the time stamp
      cv.toBlob((b) => done({ blob: b, hash }), "image/jpeg", 0.75);
    };
  });
}
const HK_CODE = String(Math.floor(1000 + Math.random() * 9000));
async function hkUpload(blob, tag) {
  const { data: { user } } = await sb.auth.getUser();
  const path = `${user.id}/hk/${HK.date}_${tag}_${Date.now()}.jpg`;
  for (let i = 0; i < 3; i++) {
    const { error } = await sb.storage.from("patrol-media").upload(path, blob, { contentType: "image/jpeg", upsert: false });
    if (!error) return path;
    await new Promise((r) => setTimeout(r, 1500));
  }
  return null;
}
let hkRec = null;
function hkMic(inputId) {
  const R = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!R) return toast("🎤 ✖", "err");
  if (hkRec) { try { hkRec.stop(); } catch (e) {} hkRec = null; return; }
  window.speechSynthesis?.cancel();
  hkRec = new R(); hkRec.lang = VLANG[lang]; hkRec.interimResults = false;
  hkRec.onresult = (ev) => { const el = $(inputId); if (el) { el.value = (el.value ? el.value + " " : "") + ev.results[0][0].transcript; el.dispatchEvent(new Event("input")); } };
  hkRec.onend = () => { hkRec = null; const b = $("hkMic"); if (b) b.innerHTML = `🎤 ${ht("speak")}`; };
  $("hkMic").innerHTML = `🔴 ${ht("listening")}`;
  try { hkRec.start(); } catch (e) { hkRec = null; }
}

// keep housekeeping screens in the chosen language
const _rerenderHk = rerender;
rerender = function () {
  if ($("hk").style.display === "block" && HK) { if (HC) hkRenderTask(); else if (HA) hkRenderAtt(); else hkClose(); return; }
  _rerenderHk();
};
