// Serenity Space — Water plant round (borewell motors, pressure pumps, underground tank) — guard side
// Flow: 🔧 tile → choose round → scan QR at each place (photo with server time) → each machine:
//   big tiles (running / off / fault), borewell: switched on/off now?, pump: 10-sec sound level, tank: level → finish.

const PT = {
  en: {
    vidStep: "10-second video with sound (QR on the pump in view)", vidBtn: "Record {s}-sec video + sound", vidHint: "Point the camera at the QR on the pump, hold the phone close and keep still – sound volume is measured", photoStep: "Live photo of the panel (QR in view)", photoBtn: "Take panel photo", photoHint: "Point the camera at the QR on the panel – the photo is taken by itself", noQrShot: "QR not working – take photo", qrNotSeen: "QR not seen – committee will check", photoOk: "Photo taken", retake: "Take again", optional: "optional", needPhoto: "Take the panel photo first",
    title: "Water plant round", sub: "Borewell motors · pressure pumps · tank", start: "Start round", resume: "Continue round",
    extra: "Extra check (anytime)", rounds: "Today's rounds", s_done: "Done", s_open: "Started", s_due: "Do now", s_late: "Late – do now",
    s_upcoming: "Later", next: "Next round {t}", allDone: "All rounds done today", places: "Places", scanAt: "Scan QR: {p}",
    scanned: "QR scanned", machines: "machines", qrProblem: "QR not working", whyQr: "Why is the QR not working?", takePlacePhoto: "Take a photo of the place",
    st_RUNNING: "Running", st_OFF: "Off", st_OFF_pump: "Resting (off)", st_FAULT: "Fault / problem", st_FULL: "Full", st_OVERFLOW: "Overflowing (water on wall)",
    st_HALF: "Half", st_LOW: "Low", isIt: "What is the condition?", switched: "Did you switch it now?", a_none: "No change",
    a_TURNED_ON: "I turned it ON", a_TURNED_OFF: "I turned it OFF", recSound: "Record pump sound", recHint: "Hold the phone close to the pump (1 hand away) and keep still",
    recording: "Recording… {s}s", level: "Sound level", normalLvl: "Normal level", noBase: "Normal level not learnt yet", soundOk: "Sound normal",
    soundHigh: "LOUDER than normal by {d} dB – inform the committee", yourEar: "What do you hear?", n_NORMAL: "Normal sound", n_SOME: "A little more noise",
    n_LOUD: "Very loud / strange noise", reRec: "Record again", faultWhat: "What is the problem?", f_trip: "Tripped / stopped", f_smell: "Burning smell",
    f_leak: "Water leaking", f_nostart: "Not starting", f_vibr: "Shaking a lot", f_other: "Other", speak: "Speak", listening: "Listening…",
    save: "Save", nextMachine: "Next", back: "Back", finish: "Finish round", finishNote: "Anything else to tell? (optional)",
    doneTitle: "Round complete", flagsTitle: "Please inform the committee:", allGood: "Everything normal", micErr: "Microphone not allowed",
    needState: "Choose the condition", needSound: "Record the sound first", needFault: "Choose what the problem is", home: "Home",
    pumpsRunning: "{n} pumps running", pumpsUsual: "(usually {n})", code: "Code",
    fl_SOUND_HIGH: "Pump sound louder than normal", fl_NOISE_LOUD: "Very loud / strange pump noise", fl_NOISE_SOME: "Pump a little noisy",
    fl_FAULT: "Machine fault", fl_TANK_OVERFLOW: "Tank overflowing", fl_TANK_LOW: "Tank level low", fl_BOREWELL_OFF_DAY: "Borewell off in day time",
    fl_NO_QR: "QR not working", fl_NO_PHOTO: "Photo missing", fl_LATE: "Round done late", fl_PUMPS: "Pumps running: {n} (usually {e})",
  },
  hi: {
    vidStep: "आवाज़ के साथ 10 सेकंड वीडियो (पंप का QR दिखे)", vidBtn: "{s} सेकंड वीडियो + आवाज़ रिकॉर्ड करें", vidHint: "कैमरा पंप के QR पर रखें, फोन पास रखें और हिलाएँ नहीं – आवाज़ नापी जाएगी", photoStep: "पैनल की लाइव फोटो (QR दिखे)", photoBtn: "पैनल की फोटो लें", photoHint: "कैमरा पैनल के QR पर रखें – फोटो अपने आप हो जाएगी", noQrShot: "QR नहीं चल रहा – फोटो लें", qrNotSeen: "QR नहीं दिखा – कमेटी देखेगी", photoOk: "फोटो हो गई", retake: "फिर से लें", optional: "ज़रूरी नहीं", needPhoto: "पहले पैनल की फोटो लें",
    title: "पानी मोटर राउंड", sub: "बोरवेल मोटर · प्रेशर पंप · टंकी", start: "राउंड शुरू करें", resume: "राउंड जारी रखें",
    extra: "अतिरिक्त जाँच (कभी भी)", rounds: "आज के राउंड", s_done: "पूरा", s_open: "शुरू", s_due: "अभी करें", s_late: "देर – अभी करें",
    s_upcoming: "बाद में", next: "अगला राउंड {t}", allDone: "आज के सब राउंड पूरे", places: "जगहें", scanAt: "QR स्कैन करें: {p}",
    scanned: "QR हो गया", machines: "मशीनें", qrProblem: "QR नहीं चल रहा", whyQr: "QR क्यों नहीं चल रहा?", takePlacePhoto: "जगह की फोटो लें",
    st_RUNNING: "चालू", st_OFF: "बंद", st_OFF_pump: "आराम (बंद)", st_FAULT: "खराबी / समस्या", st_FULL: "भरी हुई", st_OVERFLOW: "ओवरफ्लो (दीवार पर पानी)",
    st_HALF: "आधी", st_LOW: "कम", isIt: "हालत क्या है?", switched: "क्या आपने अभी चालू/बंद किया?", a_none: "कोई बदलाव नहीं",
    a_TURNED_ON: "मैंने चालू किया", a_TURNED_OFF: "मैंने बंद किया", recSound: "पंप की आवाज़ रिकॉर्ड करें", recHint: "फोन पंप के पास (एक हाथ दूर) रखें और हिलाएँ नहीं",
    recording: "रिकॉर्ड हो रहा है… {s} सेकंड", level: "आवाज़ का स्तर", normalLvl: "सामान्य स्तर", noBase: "सामान्य स्तर अभी सीखा नहीं", soundOk: "आवाज़ सामान्य",
    soundHigh: "आवाज़ सामान्य से {d} dB ज़्यादा – कमेटी को बताएँ", yourEar: "आपको कैसी आवाज़ आ रही है?", n_NORMAL: "सामान्य आवाज़", n_SOME: "थोड़ी ज़्यादा आवाज़",
    n_LOUD: "बहुत ज़्यादा / अजीब आवाज़", reRec: "फिर से रिकॉर्ड करें", faultWhat: "क्या समस्या है?", f_trip: "ट्रिप / बंद हो गया", f_smell: "जलने की गंध",
    f_leak: "पानी टपक रहा", f_nostart: "चालू नहीं हो रहा", f_vibr: "बहुत हिल रहा", f_other: "कुछ और", speak: "बोलें", listening: "सुन रहा है…",
    save: "सेव करें", nextMachine: "आगे", back: "पीछे", finish: "राउंड पूरा करें", finishNote: "कुछ और बताना है? (ज़रूरी नहीं)",
    doneTitle: "राउंड पूरा", flagsTitle: "कमेटी को बताएँ:", allGood: "सब सामान्य", micErr: "माइक की अनुमति नहीं",
    needState: "हालत चुनें", needSound: "पहले आवाज़ रिकॉर्ड करें", needFault: "समस्या चुनें", home: "होम",
    pumpsRunning: "{n} पंप चालू", pumpsUsual: "(आमतौर पर {n})", code: "कोड",
    fl_SOUND_HIGH: "पंप की आवाज़ सामान्य से ज़्यादा", fl_NOISE_LOUD: "पंप की बहुत ज़्यादा / अजीब आवाज़", fl_NOISE_SOME: "पंप में थोड़ी आवाज़",
    fl_FAULT: "मशीन में खराबी", fl_TANK_OVERFLOW: "टंकी ओवरफ्लो", fl_TANK_LOW: "टंकी में पानी कम", fl_BOREWELL_OFF_DAY: "दिन में बोरवेल बंद",
    fl_NO_QR: "QR नहीं चला", fl_NO_PHOTO: "फोटो नहीं", fl_LATE: "राउंड देर से", fl_PUMPS: "चालू पंप: {n} (आमतौर पर {e})",
  },
  gu: {
    vidStep: "અવાજ સાથે 10 સેકન્ડ વીડિયો (પંપનો QR દેખાય)", vidBtn: "{s} સેકન્ડ વીડિયો + અવાજ રેકોર્ડ કરો", vidHint: "કેમેરા પંપના QR પર રાખો, ફોન નજીક રાખો અને હલાવશો નહીં – અવાજ મપાશે", photoStep: "પેનલનો લાઇવ ફોટો (QR દેખાય)", photoBtn: "પેનલનો ફોટો લો", photoHint: "કેમેરા પેનલના QR પર રાખો – ફોટો આપમેળે લેવાશે", noQrShot: "QR ચાલતો નથી – ફોટો લો", qrNotSeen: "QR દેખાયો નહીં – કમિટી તપાસશે", photoOk: "ફોટો થઈ ગયો", retake: "ફરી લો", optional: "જરૂરી નથી", needPhoto: "પહેલા પેનલનો ફોટો લો",
    title: "પાણી મોટર રાઉન્ડ", sub: "બોરવેલ મોટર · પ્રેશર પંપ · ટાંકી", start: "રાઉન્ડ શરૂ કરો", resume: "રાઉન્ડ ચાલુ રાખો",
    extra: "વધારાની તપાસ (ગમે ત્યારે)", rounds: "આજના રાઉન્ડ", s_done: "પૂર્ણ", s_open: "શરૂ", s_due: "હમણાં કરો", s_late: "મોડું – હમણાં કરો",
    s_upcoming: "પછી", next: "આગળનો રાઉન્ડ {t}", allDone: "આજના બધા રાઉન્ડ પૂર્ણ", places: "જગ્યાઓ", scanAt: "QR સ્કેન કરો: {p}",
    scanned: "QR થઈ ગયો", machines: "મશીનો", qrProblem: "QR ચાલતો નથી", whyQr: "QR કેમ ચાલતો નથી?", takePlacePhoto: "જગ્યાનો ફોટો લો",
    st_RUNNING: "ચાલુ", st_OFF: "બંધ", st_OFF_pump: "આરામ (બંધ)", st_FAULT: "ખરાબી / સમસ્યા", st_FULL: "ભરેલી", st_OVERFLOW: "ઓવરફ્લો (દીવાલ પર પાણી)",
    st_HALF: "અડધી", st_LOW: "ઓછી", isIt: "સ્થિતિ શું છે?", switched: "શું તમે હમણાં ચાલુ/બંધ કર્યું?", a_none: "કોઈ ફેરફાર નહીં",
    a_TURNED_ON: "મેં ચાલુ કર્યું", a_TURNED_OFF: "મેં બંધ કર્યું", recSound: "પંપનો અવાજ રેકોર્ડ કરો", recHint: "ફોન પંપની નજીક (એક હાથ દૂર) રાખો અને હલાવશો નહીં",
    recording: "રેકોર્ડ થઈ રહ્યું છે… {s} સેકન્ડ", level: "અવાજનું સ્તર", normalLvl: "સામાન્ય સ્તર", noBase: "સામાન્ય સ્તર હજી શીખ્યું નથી", soundOk: "અવાજ સામાન્ય",
    soundHigh: "અવાજ સામાન્ય કરતાં {d} dB વધારે – કમિટીને જણાવો", yourEar: "તમને કેવો અવાજ સંભળાય છે?", n_NORMAL: "સામાન્ય અવાજ", n_SOME: "થોડો વધારે અવાજ",
    n_LOUD: "ખૂબ વધારે / અજીબ અવાજ", reRec: "ફરી રેકોર્ડ કરો", faultWhat: "શું સમસ્યા છે?", f_trip: "ટ્રિપ / બંધ થઈ ગયું", f_smell: "બળવાની ગંધ",
    f_leak: "પાણી ટપકે છે", f_nostart: "ચાલુ થતું નથી", f_vibr: "ખૂબ ધ્રૂજે છે", f_other: "બીજું કંઈક", speak: "બોલો", listening: "સાંભળે છે…",
    save: "સેવ કરો", nextMachine: "આગળ", back: "પાછળ", finish: "રાઉન્ડ પૂર્ણ કરો", finishNote: "બીજું કંઈ કહેવું છે? (જરૂરી નથી)",
    doneTitle: "રાઉન્ડ પૂર્ણ", flagsTitle: "કમિટીને જણાવો:", allGood: "બધું સામાન્ય", micErr: "માઇકની પરવાનગી નથી",
    needState: "સ્થિતિ પસંદ કરો", needSound: "પહેલા અવાજ રેકોર્ડ કરો", needFault: "સમસ્યા પસંદ કરો", home: "હોમ",
    pumpsRunning: "{n} પંપ ચાલુ", pumpsUsual: "(સામાન્ય રીતે {n})", code: "કોડ",
    fl_SOUND_HIGH: "પંપનો અવાજ સામાન્ય કરતાં વધારે", fl_NOISE_LOUD: "પંપનો ખૂબ વધારે / અજીબ અવાજ", fl_NOISE_SOME: "પંપમાં થોડો અવાજ",
    fl_FAULT: "મશીનમાં ખરાબી", fl_TANK_OVERFLOW: "ટાંકી ઓવરફ્લો", fl_TANK_LOW: "ટાંકીમાં પાણી ઓછું", fl_BOREWELL_OFF_DAY: "દિવસે બોરવેલ બંધ",
    fl_NO_QR: "QR ચાલ્યો નહીં", fl_NO_PHOTO: "ફોટો નથી", fl_LATE: "રાઉન્ડ મોડો", fl_PUMPS: "ચાલુ પંપ: {n} (સામાન્ય રીતે {e})",
  },
};
const pt = (k, v) => { let s = (PT[lang] && PT[lang][k]) || PT.en[k] || k; if (v) for (const x in v) s = s.replace(`{${x}}`, v[x]); return s; };

Object.assign(SAY.en, {
  plStart: "Water plant round. First scan the QR at the place.", plScan: (p) => `Go to ${p} and scan the QR.`,
  plMachine: (m) => `${m}. What is the condition? Press a picture.`, plPhoto: "Point the camera at the QR on the panel.", plSound: "Point the camera at the QR on the pump and keep still for 10 seconds.",
  plLoud: "This pump is louder than normal. Please inform the committee.", plDone: "Round complete. Thank you.",
  plFlags: "Round complete. There is a problem, please inform the committee.",
});
Object.assign(SAY.hi, {
  plStart: "पानी मोटर राउंड। पहले जगह पर QR स्कैन करें।", plScan: (p) => `${p} पर जाइए और QR स्कैन कीजिए।`,
  plMachine: (m) => `${m}। हालत क्या है? तस्वीर दबाइए।`, plPhoto: "कैमरा पैनल के QR पर रखिए।", plSound: "कैमरा पंप के QR पर रखिए और दस सेकंड तक हिलाइए नहीं।",
  plLoud: "इस पंप की आवाज़ सामान्य से ज़्यादा है। कमेटी को बताइए।", plDone: "राउंड पूरा हो गया। धन्यवाद।",
  plFlags: "राउंड पूरा। कुछ समस्या है, कमेटी को बताइए।",
});
Object.assign(SAY.gu, {
  plStart: "પાણી મોટર રાઉન્ડ. પહેલા જગ્યા પર QR સ્કેન કરો.", plScan: (p) => `${p} પર જાઓ અને QR સ્કેન કરો.`,
  plMachine: (m) => `${m}. સ્થિતિ શું છે? ચિત્ર દબાવો.`, plPhoto: "કેમેરા પેનલના QR પર રાખો.", plSound: "કેમેરા પંપના QR પર રાખો અને દસ સેકન્ડ સુધી હલાવશો નહીં.",
  plLoud: "આ પંપનો અવાજ સામાન્ય કરતાં વધારે છે. કમિટીને જણાવો.", plDone: "રાઉન્ડ પૂર્ણ થયો. આભાર.",
  plFlags: "રાઉન્ડ પૂર્ણ. કંઈક સમસ્યા છે, કમિટીને જણાવો.",
});

const KIND_ICON = { borewell: "⛲", pressure_pump: "⚙️", tank: "🛢️", other: "🔧" };
const FAULTS = [["f_trip", "⚡"], ["f_smell", "🔥"], ["f_leak", "💧"], ["f_nostart", "⛔"], ["f_vibr", "📳"], ["f_other", "❓"]];
let PL = null;   // today's data from server
let PC = null;   // the round being done: { id, code, places:Set, items:{eqId:{...}}, cur:{...} }
const eqName = (e, l) => pickL(e, "name", l);
const plFlagText = (f) => { const m = /^PUMPS_RUNNING_(\d+)$/.exec(f); return m ? pt("fl_PUMPS", { n: m[1], e: PL?.pumps_running ?? 2 }) : pt("fl_" + f); };

// ---------- Home tile ----------
function plantTile() {
  if (!PL || !PL.equipment || !PL.equipment.length) return "";
  const slots = PL.slots || [];
  const todo = slots.find((s) => s.state === "open") || slots.find((s) => s.state === "due") || slots.find((s) => s.state === "late");
  const up = slots.find((s) => s.state === "upcoming");
  const dots = slots.map((s) => `<span class="sb ${s.state === "done" ? "ok" : s.state === "late" ? "bad" : s.state === "due" || s.state === "open" ? "cur" : ""}" title="${esc(s.label)}">${s.state === "done" ? "✓" : s.time.slice(0, 2)}</span>`).join("");
  if (PL.open_check || todo) {
    return `<div class="plantTile ${todo?.state === "late" ? "late" : ""}"><div class="lbl">🔧 ${pt("title")}</div><div class="sgrid">${dots}</div>
      <div class="cnt">${todo ? `${esc(LN(todo.label))} · ${todo.time} · ${pt("s_" + todo.state)}` : ""}</div>
      <button class="big plantBtn" onclick="openPlant()"><span class="i">🔧</span>${PL.open_check ? pt("resume") : pt("start")}</button></div>`;
  }
  return `<div class="solarNote ${slots.length && slots.every((s) => s.state === "done") ? "ok" : ""}" onclick="openPlant()" style="cursor:pointer">🔧 ${slots.length && slots.every((s) => s.state === "done") ? "✅ " + pt("allDone") : up ? pt("next", { t: up.time }) : pt("title")}
    <div class="sgrid" style="margin-top:8px">${dots}</div></div>`;
}
async function refreshPlant() {
  try { const { data, error } = await sb.rpc("plant_today"); if (!error && data) { PL = data; SSP.syncServer(data.server_now); } } catch (e) {}
}

// ---------- Panel ----------
function plantShow(html, keep) {
  hidePanels(); const p = $("plant"); const y = p.scrollTop; p.style.display = "block"; $("plantIn").innerHTML = html; p.scrollTop = keep ? y : 0;
}
function closePlant() { $("plant").style.display = "none"; PC = null; renderHome(); }
const plHead = (title, backFn) => `<div class="shead"><button data-nobusy class="mid" onclick="${backFn || "closePlant()"}">${backFn ? "⬅️ " + pt("back") : "🏠 " + pt("home")}</button>
  <div class="stitle">${title}${PC ? `<small>${pt("code")} ${PC.code}</small>` : ""}</div></div>`;

async function openPlant() {
  await refreshPlant();
  if (!PL) return;
  if (PL.open_check) return resumeCheck(PL.open_check);
  const slots = PL.slots || [];
  plantShow(`${plHead("🔧 " + pt("title"))}
    <p class="muted" style="text-align:center;margin-top:-6px">${pt("sub")}</p>
    <h2>${pt("rounds")}</h2>
    ${slots.map((s) => `<button class="slotRow ${s.state}" ${["due", "late", "open"].includes(s.state) ? `onclick="beginCheck('${s.schedule_id}')"` : "disabled"}>
        <span class="st">${s.time}</span><span class="sl">${esc(LN(s.label))}</span><span class="chip2 ${s.state === "done" ? "on" : ""}">${s.state === "done" ? "✓ " : ""}${pt("s_" + s.state)}</span></button>`).join("")}
    <button class="btn ghost" style="margin-top:16px" onclick="beginCheck(null)">➕ ${pt("extra")}</button>`);
}

async function beginCheck(scheduleId) {
  const { data, error } = await sb.rpc("plant_start_check", { p_schedule_id: scheduleId });
  if (error) { sayText(error.message); return toast(error.message, "err"); }
  SSP.syncServer(data.server_now);
  await refreshPlant();
  resumeCheck(PL.open_check || { id: data.id, code: data.code, places: [], items: {} });
  say("plStart");
}
function resumeCheck(oc) {
  PC = { id: oc.id, code: oc.code, places: new Set(oc.places || []), items: {} };
  for (const k in oc.items || {}) PC.items[k] = { ...oc.items[k], saved: true };
  roundScreen();
}

// ---------- Round overview: places and machines ----------
const placeList = () => {
  const places = (PL.places || []).map((p) => ({ ...p, eq: PL.equipment.filter((e) => e.checkpoint_id === p.checkpoint_id) }));
  const loose = PL.equipment.filter((e) => !e.checkpoint_id);
  if (loose.length) places.push({ checkpoint_id: null, name: "", eq: loose });
  return places;
};
const nextMachine = () => { for (const p of placeList()) for (const e of p.eq) if (!PC.items[e.id]?.saved) return e; return null; };

function roundScreen() {
  const places = placeList(), all = PL.equipment.length, done = PL.equipment.filter((e) => PC.items[e.id]?.saved).length;
  const nm = nextMachine();
  plantShow(`${plHead("🔧 " + pt("title"))}
    <div class="dots" style="margin:4px 0 12px">${PL.equipment.map((e) => `<span class="dot ${PC.items[e.id]?.saved ? "ok" : e === nm ? "cur" : ""}">${PC.items[e.id]?.saved ? "✓" : KIND_ICON[e.kind]}</span>`).join("")}</div>
    ${nm ? `<button class="big" onclick="machineScreen('${nm.id}')"><span class="i">${KIND_ICON[nm.kind]}</span>${esc(eqName(nm))}</button>` : ""}
    ${places.map((p) => {
      const pdone = p.eq.every((e) => PC.items[e.id]?.saved);
      return `<div class="placeCard ${pdone ? "ok" : ""}">
        <div class="ph"><span class="pi">${pdone ? "✅" : "📍"}</span><span>${esc(LN(p.name || pt("machines")))}${p.area ? `<small> · ${esc(LN(p.area))}</small>` : ""}</span></div>
        <div class="mlist">${p.eq.map((e) => {
          const it = PC.items[e.id];
          return `<button class="mrow ${it?.saved ? "ok" : ""}" onclick="machineScreen('${e.id}')">
            <span>${KIND_ICON[e.kind]} ${esc(eqName(e))}</span><span>${it?.saved ? `✓ ${pt(stKey(e, it.state))}${it.sound_db ? ` · ${it.sound_db} dB` : ""}` : "›"}</span></button>`;
        }).join("")}</div></div>`;
    }).join("")}
    ${done === all ? `<div class="stepT">📝 ${pt("finishNote")}</div><textarea id="plNote" rows="2" style="width:100%;font-size:18px;border-radius:12px;padding:10px"></textarea>
        <button class="big" onclick="finishPlant()"><span class="i">✅</span>${pt("finish")}</button>` : ""}`);
  if (nm) { const p = places.find((x) => x.eq.includes(nm)); say("plScan", (l) => `${LN(p?.name || "", l)} – ${eqName(nm, l)}`); }
}
const stKey = (e, s) => (s === "OFF" && e.kind === "pressure_pump" ? "st_OFF_pump" : "st_" + s);

const plDefaultCancel = () => { stopScan(); window.speechSynthesis?.cancel(); };

async function plUpload(blob, ext, type) {
  const { data: { user } } = await sb.auth.getUser();
  const path = `${user.id}/plant/${PC.id}_${Date.now()}.${ext}`;
  for (let i = 0; i < 3; i++) {
    const { error } = await sb.storage.from("patrol-media").upload(path, blob, { contentType: type, upsert: false });
    if (!error) return path;
    await new Promise((r) => setTimeout(r, 1500));
  }
  return null;
}

// ---------- Live camera at the machine: photo (QR in view) or 10-sec video with sound (pumps) ----------
// Only the live camera is used – there is no way to pick a photo from the gallery.
async function plantCamera(withSound) {
  const c = PC.cur, e = c.e, secs = Number(PL.sound_seconds) || 10;
  $("plant").style.display = "none";
  S = { mode: "plant", stopped: false, phase: "seek", opts: {}, label: `${e.code} · ${e.name}`.toUpperCase().slice(0, 40),
        ch: { code: PC.code, guard_code: home.guard.code, expires_at: new Date(Date.now() + 600000).toISOString() }, qr: null };
  scanEl.style.display = "block"; scanEl.className = "";
  $("hint").textContent = pt(withSound ? "vidHint" : "photoHint"); $("mode").textContent = withSound ? `🎥 ${secs}s + 🎤` : "📸";
  $("timer").textContent = ""; $("noqrBtn").style.display = "none";
  const back = () => { stopScan(); $("shutterBtn").style.display = "none"; $("cancelScan").onclick = plDefaultCancel; renderMachine(); };
  $("cancelScan").textContent = "✖ " + t("cancel"); $("cancelScan").onclick = back;
  try {
    S.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: withSound ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false } : false });
  } catch (err) { stopScan(); sayText(withSound ? pt("micErr") : t("camErr")); toast(withSound ? pt("micErr") : t("camErr"), "err"); return back(); }
  vid.srcObject = new MediaStream(S.stream.getVideoTracks()); vid.muted = true; await vid.play();
  cv.width = 720; cv.height = Math.round(720 * (vid.videoHeight || 1280) / (vid.videoWidth || 720));
  S.detector = ("BarcodeDetector" in window) ? new BarcodeDetector({ formats: ["qr_code"] }) : null;
  drawLoop();
  const st = S;
  const snap = () => new Promise((res) => cv.toBlob(res, "image/jpeg", 0.75));
  // watch for the QR the whole time; remember the first frame where it is seen as the panel photo
  const watchQr = async () => {
    while (!st.stopped && !st.qr) {
      const val = await readQr().catch(() => null);
      if (val && val.startsWith("SSP1:") && !st.stopped) { st.qr = val; navigator.vibrate?.(80); st.photo = await snap(); $("hint").textContent = "✅ QR"; }
      else if (val) $("hint").textContent = "⚠️ " + t("notOurs");
      await new Promise((r) => setTimeout(r, 200));
    }
  };

  if (!withSound) {
    say("plPhoto"); watchQr();
    // QR found → photo taken automatically. If the QR cannot be read, a shutter button appears after 8 s (flagged "QR not seen").
    const sh = $("shutterBtn"); sh.style.display = "none";
    const timer = setTimeout(() => { if (!st.stopped && !st.qr) { sh.style.display = "block"; sh.textContent = "📸 " + pt("noQrShot"); } }, 8000);
    sh.onclick = async () => { st.photo = await snap(); st.manual = true; };
    while (!st.stopped && !st.photo) await new Promise((r) => setTimeout(r, 150));
    clearTimeout(timer); sh.style.display = "none";
    if (st.stopped) return;
    stopScan(); $("cancelScan").onclick = plDefaultCancel;
    setMedia({ photo: st.photo, qr: st.qr || null });
    return renderMachine();
  }

  // pump: 10-second video with sound; level measured from the microphone while the QR is in view
  say("plSound");
  await new Promise((r) => setTimeout(r, 600));
  const mic = S.stream.getAudioTracks()[0];
  const AC = window.AudioContext || window.webkitAudioContext, ac = new AC();
  const an = ac.createAnalyser(); an.fftSize = 2048; ac.createMediaStreamSource(new MediaStream([mic])).connect(an);
  const buf = new Float32Array(an.fftSize);
  const mixed = new MediaStream([...cv.captureStream(15).getVideoTracks(), mic]);
  const types = ["video/webm;codecs=vp8,opus", "video/webm", "video/mp4;codecs=avc1,mp4a", "video/mp4"];
  const mime = types.find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || "";
  const rec = new MediaRecorder(mixed, mime ? { mimeType: mime, videoBitsPerSecond: 500000 } : {});
  const chunks = []; rec.ondataavailable = (ev) => ev.data.size && chunks.push(ev.data);
  st.phase = "rec"; st.recEnd = Date.now() + secs * 1000; scanEl.className = "rec"; rec.start(1000); watchQr();
  let sumSq = 0, n = 0, peak = 0;
  while (!st.stopped && Date.now() < st.recEnd) {
    an.getFloatTimeDomainData(buf);
    let sq = 0; for (let i = 0; i < buf.length; i++) sq += buf[i] * buf[i];
    const rms = Math.sqrt(sq / buf.length) || 1e-8, db = Math.max(0, 20 * Math.log10(rms) + 100);
    sumSq += rms * rms; n++; if (db > peak) peak = db;
    $("hint").textContent = `${st.qr ? "✅ QR · " : "🔎 QR… · "}🎤 ${Math.round(db)} dB`;
    await new Promise((r) => setTimeout(r, 100));
  }
  if (st.stopped) { try { rec.stop(); } catch (er) {} try { ac.close(); } catch (er) {} return; }
  const blob = await new Promise((res) => { rec.onstop = () => res(new Blob(chunks, { type: (rec.mimeType || mime || "video/webm").split(";")[0] })); rec.stop(); });
  if (!st.photo) st.photo = await snap();
  try { ac.close(); } catch (er) {}
  stopScan(); $("cancelScan").onclick = plDefaultCancel;
  navigator.vibrate?.(120);
  const avg = +Math.max(0, 20 * Math.log10(Math.sqrt(sumSq / Math.max(1, n)) || 1e-8) + 100).toFixed(1);
  setMedia({ photo: st.photo, qr: st.qr || null, video: blob, sound: { db: avg, peak: +peak.toFixed(1) } });
  c.noise = null;
  renderMachine();
  const base = e.baseline_db != null ? Number(e.baseline_db) : null;
  if (base != null && avg - base > Number(PL.alert_db)) say("plLoud");
}
function setMedia(m) {
  const c = PC.cur;
  if (c.photoUrl) URL.revokeObjectURL(c.photoUrl);
  c.photo = m.photo; c.photoUrl = m.photo ? URL.createObjectURL(m.photo) : null; c.qr = m.qr;
  if (m.video !== undefined) { c.video = m.video; c.sound = m.sound; }
}

// ---------- One machine ----------
function machineScreen(eqId) {
  const e = PL.equipment.find((x) => x.id === eqId);
  const prev = PC.items[eqId] || {};
  // media is always taken fresh for this round (never reused)
  PC.cur = { e, state: prev.state || null, action: prev.action || null, noise: null, sound: null, video: null, photo: null, photoUrl: null, qr: null,
             fault: null, note: "", fresh: true };
  renderMachine();
  say("plMachine", (l) => eqName(e, l));
}
function renderMachine(msg) {
  const c = PC.cur, e = c.e;
  const states = e.kind === "tank" ? [["FULL", "🟦"], ["OVERFLOW", "🌊"], ["HALF", "🌗"], ["LOW", "🔻"]]
    : [["RUNNING", "✅"], ["OFF", e.kind === "pressure_pump" ? "😴" : "⛔"], ["FAULT", "⚠️"]];
  const base = e.baseline_db != null ? Number(e.baseline_db) : null;
  const needSound = e.sound_check && c.state === "RUNNING";
  const diff = c.sound && base != null ? +(c.sound.db - base).toFixed(1) : null;
  const loud = diff != null && diff > Number(PL.alert_db);
  plantShow(`${plHead(KIND_ICON[e.kind] + " " + esc(eqName(e)), "roundScreen()")}
    ${e.last ? `<p class="muted" style="text-align:center;margin-top:-6px">${pt("st_" + (e.last.state || "OFF")).replace(/\s*\(.*\)/, "")} · ${fmtTime(e.last.at)}${e.last.sound_db ? ` · ${e.last.sound_db} dB` : ""}</p>` : ""}
    <div class="stepT">${pt("isIt")}</div>
    <div class="grid ${states.length === 4 ? "" : "g3"}">${states.map(([k, i]) => `<button data-nobusy class="choice ${c.state === k ? "sel" : ""} ${k === "FAULT" || k === "OVERFLOW" || k === "LOW" ? "warnc" : ""}"
        onclick="plSetState('${k}')"><span class="i">${i}</span>${pt(stKey(e, k))}</button>`).join("")}</div>
    ${e.kind === "borewell" && c.state && c.state !== "FAULT" ? `<div class="stepT">${pt("switched")}</div>
      <div class="chips">${[[null, "a_none", "➖"], ["TURNED_ON", "a_TURNED_ON", "🔛"], ["TURNED_OFF", "a_TURNED_OFF", "📴"]].map(([v, k, i]) =>
        `<button data-nobusy class="chip2 ${c.action === v ? "on" : ""}" onclick="PC.cur.action=${v ? `'${v}'` : "null"};renderMachine()">${i} ${pt(k)}</button>`).join("")}</div>` : ""}
    ${c.state === "FAULT" ? `<div class="stepT">${pt("faultWhat")}</div>
      <div class="chips">${FAULTS.map(([k, i]) => `<button data-nobusy class="chip2 ${c.fault === k ? "on" : ""}" onclick="PC.cur.fault='${k}';renderMachine()">${i} ${pt(k)}</button>`).join("")}</div>
      <div class="row2" style="margin-top:8px"><textarea id="plFault" rows="2" style="flex:1;font-size:18px;border-radius:12px;padding:8px" oninput="PC.cur.note=this.value">${esc(c.note)}</textarea>
      <button data-nobusy class="mid" id="plMic" onclick="plantMic()">🎤 ${pt("speak")}</button></div>` : ""}
    ${c.state ? (needSound ? `<div class="stepT">🎥 ${pt("vidStep", { s: PL.sound_seconds })}</div>
      ${c.sound ? `<div class="phrow"><img src="${c.photoUrl}" class="thumb"><div><div style="font-weight:800;color:${c.qr ? "var(--green)" : "#fbbf24"}">${c.qr ? "✓ QR" : "⚠️ " + pt("qrNotSeen")}</div></div></div>
          <div class="meterBox ${loud ? "bad" : "good"}"><div class="db">${c.sound.db}<small> dB</small></div>
          <div>${base != null ? `${pt("normalLvl")}: ${base} dB` : pt("noBase")}</div>
          <div style="font-weight:800;margin-top:4px">${diff == null ? "" : loud ? "⚠️ " + pt("soundHigh", { d: diff }) : "✅ " + pt("soundOk")}</div></div>
        <button class="btn ghost" onclick="plantCamera(true)">🔄 ${pt("reRec")}</button>
        <div class="stepT">${pt("yourEar")}</div>
        <div class="grid g3" id="noiseGrid">${[["NORMAL", "🙂"], ["SOME", "😐"], ["LOUD", "😣"]].map(([k, i]) => `<button data-nobusy class="choice ${c.noise === k ? "sel" : ""} ${k === "LOUD" ? "warnc" : ""}" onclick="PC.cur.noise='${k}';renderMachine()"><span class="i">${i}</span>${pt("n_" + k)}</button>`).join("")}</div>`
      : `<button class="big" style="background:var(--blue);color:#082f49;box-shadow:0 6px 0 #0369a1" onclick="plantCamera(true)"><span class="i">🎥</span>${pt("vidBtn", { s: PL.sound_seconds })}</button>
         <p class="muted" style="text-align:center">${pt("vidHint")}</p>`}`
    : `<div class="stepT">📷 ${pt("photoStep")}${e.photo_required ? "" : ` <small class="muted">(${pt("optional")})</small>`}</div>
      ${c.photo ? `<div class="phrow"><img src="${c.photoUrl}" class="thumb"><div><div style="font-weight:800;color:${c.qr ? "var(--green)" : "#fbbf24"}">${c.qr ? "✓ QR · " + pt("photoOk") : "⚠️ " + pt("qrNotSeen")}</div>
          <button class="btn ghost" style="margin-top:8px" onclick="plantCamera(false)">🔄 ${pt("retake")}</button></div></div>`
        : `<button class="big" style="background:var(--blue);color:#082f49;box-shadow:0 6px 0 #0369a1" onclick="plantCamera(false)"><span class="i">📷</span>${pt("photoBtn")}</button>
           <p class="muted" style="text-align:center">${pt("photoHint")}</p>`}`) : ""}
    <p id="plMsg" style="color:#fca5a5;font-weight:800;text-align:center;font-size:18px">${msg ? esc(msg) : ""}</p>
    <button class="big" onclick="saveMachine()"><span class="i">✅</span>${pt("save")}</button>`, !c.fresh);
  c.fresh = false;
  if (msg) $("plMsg").scrollIntoView({ block: "center" });
}

function plSetState(k) {
  const c = PC.cur, wasVideo = c.e.sound_check && c.state === "RUNNING", isVideo = c.e.sound_check && k === "RUNNING";
  c.state = k;
  if (wasVideo !== isVideo) { c.sound = null; c.video = null; c.noise = null; if (isVideo) { c.photo = null; c.photoUrl = null; c.qr = null; } }
  renderMachine();
}

// voice note for a fault
let plRecog = null;
function plantMic() {
  const R = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!R) return toast(pt("micErr"), "err");
  if (plRecog) { try { plRecog.stop(); } catch (e) {} plRecog = null; return; }
  window.speechSynthesis?.cancel();
  plRecog = new R(); plRecog.lang = VLANG[lang]; plRecog.interimResults = false;
  plRecog.onresult = (ev) => { const txt = ev.results[0][0].transcript; PC.cur.note = (PC.cur.note ? PC.cur.note + " " : "") + txt; const ta = $("plFault"); if (ta) ta.value = PC.cur.note; };
  plRecog.onend = () => { plRecog = null; const b = $("plMic"); if (b) b.innerHTML = `🎤 ${pt("speak")}`; };
  $("plMic").innerHTML = `🔴 ${pt("listening")}`;
  try { plRecog.start(); } catch (e) { plRecog = null; }
}

async function saveMachine() {
  const c = PC.cur, e = c.e;
  if (!c.state) { sayText(pt("needState")); return renderMachine(pt("needState")); }
  const needSound = e.sound_check && c.state === "RUNNING";
  if (needSound && !c.sound) { sayText(pt("needSound")); return renderMachine(pt("needSound")); }
  if (needSound && !c.noise) { sayText(pt("yourEar")); return renderMachine(pt("yourEar")); }
  if (!needSound && e.photo_required && !c.photo) { sayText(pt("needPhoto")); return renderMachine(pt("needPhoto")); }
  if (c.state === "FAULT" && !c.fault && !(c.note || "").trim()) { sayText(pt("needFault")); return renderMachine(pt("needFault")); }
  plantShow(`<div class="status wait" style="margin-top:40px"><div class="ico">⏳</div><h2>${t("up")}</h2></div>`);
  const photoPath = c.photo ? await plUpload(c.photo, "jpg", "image/jpeg") : null;
  let videoPath = null;
  if (needSound && c.video) { const ext = /mp4/.test(c.video.type) ? "mp4" : "webm"; videoPath = await plUpload(c.video, ext, c.video.type || "video/webm"); }
  const note = [c.fault ? PT.en[c.fault] : null, (c.note || "").trim() || null].filter(Boolean).join(": ") || null;
  const { data, error } = await sb.rpc("plant_save_item", {
    p_check_id: PC.id, p_equipment_id: e.id, p_state: c.state, p_action: e.kind === "borewell" && c.state !== "FAULT" ? c.action : null,
    p_noise: needSound ? c.noise : null, p_sound_db: needSound ? c.sound.db : null, p_sound_peak: needSound ? c.sound.peak : null,
    p_audio_path: videoPath, p_photo_path: photoPath, p_qr: c.qr || null, p_note: note });
  if (error) {
    const m = error.message.replace(/^OLD_QR:\s*/, "");
    if (/QR/.test(error.message)) { c.qr = null; c.photo = null; c.photoUrl = null; c.sound = null; c.video = null; }   // retake at the right panel
    sayText(m); return renderMachine(m);
  }
  navigator.vibrate?.(100);
  PC.items[e.id] = { state: c.state, action: c.action, noise: c.noise, sound_db: c.sound?.db, saved: true, flags: data.flags };
  const m = nextMachine();
  if (m) machineScreen(m.id); else roundScreen();
}

async function finishPlant() {
  const note = $("plNote")?.value || null;
  const { data, error } = await sb.rpc("plant_finish_check", { p_check_id: PC.id, p_note: note });
  if (error) { sayText(error.message); return toast(error.message, "err"); }
  const flags = (data.flags || []).filter((f) => !["LATE"].includes(f));
  const runN = data.running_pumps;
  plantShow(`<div class="status done" style="margin-top:16px"><div class="ico">${flags.length ? "⚠️" : "✅"}</div><h2>${pt("doneTitle")}</h2>
      <p>⚙️ ${pt("pumpsRunning", { n: runN })} ${runN !== PL.pumps_running ? pt("pumpsUsual", { n: PL.pumps_running }) : ""}</p></div>
    ${flags.length ? `<div class="warn"><b>${pt("flagsTitle")}</b><ul style="margin:8px 0 0 18px">${flags.map((f) => `<li>${esc(plFlagText(f))}</li>`).join("")}</ul></div>`
      : `<div class="okbar">✅ ${pt("allGood")}</div>`}
    <button class="big" onclick="closePlant()"><span class="i">🏠</span>${pt("home")}</button>`);
  say(flags.length ? "plFlags" : "plDone");
  PC = null;
  await refreshPlant();
}

// keep plant screens in the chosen language
const _rerenderPl = rerender;
rerender = function () {
  if ($("plant").style.display === "block" && PL) { if (PC?.cur && $("plMsg")) renderMachine(); else if (PC) roundScreen(); else openPlant(); return; }
  _rerenderPl();
};
