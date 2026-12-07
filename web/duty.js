// Serenity Space — Daily duties (guard side)
// Home tile: duties that are due now / late, each with one big "✓ Done" button.
// Panel: the whole shift timetable (duties + water plant rounds + solar reading).
// When a duty becomes due while the app is open: ring, banner and voice.

const DT = {
  en: { title: "Today's duties", shift: "This shift", now: "Do now", late: "LATE – do now", done: "Done", tick: "Done", later: "Later",
        all: "All duties of this shift", allDone: "All duties done for now", next: "Next duty {t}", by: "by", lateTick: "Done late",
        plantRound: "Water plant round (in app)", solarRead: "Solar meter reading (in app)", inApp: "in app", home: "Home", saved: "Saved ✓",
        dutyNow: "Duty time" },
  hi: { title: "आज की ड्यूटी", shift: "इस शिफ्ट में", now: "अभी करें", late: "देर – अभी करें", done: "हो गया", tick: "हो गया", later: "बाद में",
        all: "इस शिफ्ट की सारी ड्यूटी", allDone: "अभी की सारी ड्यूटी पूरी", next: "अगली ड्यूटी {t}", by: "", lateTick: "देर से हुआ",
        plantRound: "पानी मोटर राउंड (ऐप में)", solarRead: "सोलर मीटर रीडिंग (ऐप में)", inApp: "ऐप में", home: "होम", saved: "सेव हो गया ✓",
        dutyNow: "ड्यूटी का समय" },
  gu: { title: "આજની ફરજો", shift: "આ શિફ્ટમાં", now: "હમણાં કરો", late: "મોડું – હમણાં કરો", done: "થઈ ગયું", tick: "થઈ ગયું", later: "પછી",
        all: "આ શિફ્ટની બધી ફરજો", allDone: "હમણાંની બધી ફરજો પૂરી", next: "આગળની ફરજ {t}", by: "", lateTick: "મોડું થયું",
        plantRound: "પાણી મોટર રાઉન્ડ (એપમાં)", solarRead: "સોલર મીટર રીડિંગ (એપમાં)", inApp: "એપમાં", home: "હોમ", saved: "સેવ થઈ ગયું ✓",
        dutyNow: "ફરજનો સમય" },
};
const dt = (k, v) => { let s = (DT[lang] && DT[lang][k]) || DT.en[k] || k; if (v) for (const x in v) s = s.replace(`{${x}}`, v[x]); return s; };
Object.assign(SAY.en, { duty: (x) => `Duty time. ${x}. Then press Done.` });
Object.assign(SAY.hi, { duty: (x) => `ड्यूटी का समय। ${x}। फिर हो गया दबाइए।` });
Object.assign(SAY.gu, { duty: (x) => `ફરજનો સમય. ${x}. પછી થઈ ગયું દબાવો.` });

let DU = null, dutySeen = null;
const dTitle = (x, l) => { l = l || lang; return (l !== "en" && x["title_" + l]) || x.title; };
const to12 = (hm) => { const [h, m] = hm.split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };

async function refreshDuty() {
  try {
    const { data, error } = await sb.rpc("duty_today");
    if (!error && data) { DU = data; SSP.syncServer(data.server_now); detectDueDuty(); }
  } catch (e) {}
}

// a duty that just became "do now" → ring + banner + voice (once per duty)
function detectDueDuty() {
  const due = (DU?.tasks || []).filter((x) => x.state === "due" && new Date(x.due_at) <= SSP.serverNow());
  const keys = new Set(due.map((x) => x.id + x.due_at));
  if (dutySeen) {
    const fresh = due.find((x) => !dutySeen.has(x.id + x.due_at));
    if (fresh) {
      beep(); navigator.vibrate?.([400, 200, 400]);
      const b = $("banner"); b.textContent = `${fresh.icon} ${dTitle(fresh)}`; b.style.display = "block";
      setTimeout(() => (b.style.display = "none"), 8000);
      lastSpoken = ""; setTimeout(() => say("duty", (l) => dTitle(fresh, l)), 1200);
    }
  }
  dutySeen = keys;
}

const dutyRow = (x, big) => {
  const st = x.state, cls = st === "done" ? "ok" : st === "late" ? "late" : st === "due" ? "due" : "";
  const status = st === "done" ? `✅ ${x.late ? dt("lateTick") : dt("done")} ${fmtTime(x.done_at)}` : st === "late" ? `⏰ ${dt("late")}` : st === "due" ? dt("now") : dt("later");
  const can = st === "due" || st === "late";
  return `<div class="dRow ${cls}">
      <div class="dTime">${to12(x.time)}</div>
      <div class="dIc">${x.icon}</div>
      <div class="dTx">${esc(dTitle(x))}<small>${status}</small></div>
      ${can ? `<button class="dBtn" onclick="dutyDone('${x.id}','${x.due_at}')">✓ ${dt("tick")}</button>` : ""}
    </div>`;
};

function dutyTile() {
  if (!DU || !(DU.tasks || []).length) return "";
  const list = DU.tasks;
  const now = list.filter((x) => x.state === "due" || x.state === "late");
  const up = list.find((x) => x.state === "upcoming");
  const done = list.filter((x) => x.state === "done").length;
  const dots = list.map((x) => `<span class="sb ${x.state === "done" ? "ok" : x.state === "late" ? "bad" : x.state === "due" ? "cur" : ""}">${x.state === "done" ? "✓" : x.time.slice(0, 2)}</span>`).join("");
  return `<div class="dutyTile ${now.some((x) => x.state === "late") ? "late" : ""}">
      <div class="lbl">📋 ${dt("title")} <span class="cnt">${done}/${list.length}</span></div>
      <div class="sgrid">${dots}</div>
      ${now.length ? now.map((x) => dutyRow(x)).join("") : `<div class="cnt" style="margin-top:8px">✅ ${dt("allDone")}${up ? ` · ⏰ ${dt("next", { t: to12(up.time) })}` : ""}</div>`}
      <button class="btn ghost" style="margin-top:10px" onclick="openDuty()">📋 ${dt("all")}</button>
    </div>`;
}

async function dutyDone(id, dueAt) {
  const { data, error } = await sb.rpc("duty_done", { p_task_id: id, p_due_at: dueAt });
  if (error) return toast(error.message, "err");
  beep(); toast(dt("saved"));
  await refreshDuty();
  if ($("duty").style.display === "block") openDuty(); else renderHome();
}

// whole shift timetable, with water plant rounds and solar reading shown for reference
function openDuty() {
  hidePanels();
  const rows = (DU?.tasks || []).map((x) => ({ at: new Date(x.due_at), html: dutyRow(x) }));
  const s = DU ? new Date(DU.shift_start) : null, e = DU ? new Date(DU.shift_end) : null;
  const inShift = (hm) => {   // first time hm (IST) inside this shift
    if (!s) return null;
    const base = new Date(s.getTime() + 5.5 * 3600e3).toISOString().slice(0, 10);
    for (const d of [0, 1]) {
      const x = new Date(`${base}T${hm}:00+05:30`); x.setDate(x.getDate() + d);
      if (x >= s && x < e) return x;
    }
    return null;
  };
  for (const sl of (typeof PL !== "undefined" && PL?.slots) || []) {
    const at = inShift(sl.time); if (!at) continue;
    rows.push({ at, html: `<div class="dRow info ${sl.state === "done" ? "ok" : ""}" onclick="openPlant()"><div class="dTime">${to12(sl.time)}</div><div class="dIc">🔧</div>
      <div class="dTx">${dt("plantRound")}<small>${sl.state === "done" ? "✅ " + dt("done") : dt("inApp")}</small></div></div>` });
  }
  const sw = home?.solar?.window_start || "18:30";
  const sat = inShift(String(sw).slice(0, 5));
  if (sat && home?.solar) rows.push({ at: sat, html: `<div class="dRow info" onclick="openSolar()"><div class="dTime">${to12(String(sw).slice(0, 5))}</div><div class="dIc">☀️</div>
      <div class="dTx">${dt("solarRead")}<small>${dt("inApp")}</small></div></div>` });
  rows.sort((a, b) => a.at - b.at);
  const p = $("duty"); p.style.display = "block";
  $("dutyIn").innerHTML = `<div class="shead"><button data-nobusy class="mid" onclick="closeDuty()">🏠 ${dt("home")}</button>
      <div class="stitle">📋 ${dt("title")}<small>${dt("shift")}: ${s ? fmtTime(s) : ""} – ${e ? fmtTime(e) : ""}</small></div></div>
    ${rows.map((r) => r.html).join("")}`;
  p.scrollTop = 0;
}
function closeDuty() { $("duty").style.display = "none"; renderHome(); }
