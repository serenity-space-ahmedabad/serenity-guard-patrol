// Serenity Space — Water plant (borewell motors, pressure pumps, tank) for the committee
const PL_KIND = { borewell: "⛲ Borewell motor", pressure_pump: "⚙️ Pressure pump", tank: "🛢️ Tank", other: "🔧 Other" };
const PL_STATE = { RUNNING: "✅ Running", OFF: "⛔ Off", FAULT: "⚠️ Fault", FULL: "🟦 Full", OVERFLOW: "🌊 Overflow", HALF: "🌗 Half", LOW: "🔻 Low" };
const PL_FLAG = { SOUND_HIGH: "Pump louder than normal", NOISE_LOUD: "Guard: very loud / strange noise", NOISE_SOME: "Guard: a little noisy",
  FAULT: "Machine fault", TANK_OVERFLOW: "Tank overflowing", TANK_LOW: "Tank level low", BOREWELL_OFF_DAY: "Borewell OFF in day hours",
  NO_QR: "QR not working (photo + reason)", NO_SOUND: "Pump room sound not recorded", WRONG_QR: "Photo shows the QR of another place", NO_PHOTO: "Photo missing", LATE: "Round done late",
  AMP_HIGH: "Ampere higher than normal", AMP_LOW: "Ampere lower than normal", NO_AMPS: "Ampere reading missing", NO_AMP_PHOTO: "Ampere meter photo missing", TURNED_ON: "Switched ON", TURNED_OFF: "Switched OFF" };
const PL_BAD = ["SOUND_HIGH", "NOISE_LOUD", "FAULT", "TANK_OVERFLOW", "TANK_LOW", "BOREWELL_OFF_DAY", "NO_PHOTO", "AMP_HIGH", "AMP_LOW", "NO_AMPS", "NO_AMP_PHOTO"];
const plFlag = (f) => { const m = /^PUMPS_RUNNING_(\d+)$/.exec(f); return m ? `${m[1]} pumps running (usual ${PLA.settings?.plant_pumps_running || 2})` : PL_FLAG[f] || f; };
const plFlagHtml = (fl) => (fl || []).filter((f) => !["TURNED_ON", "TURNED_OFF"].includes(f)).map((f) =>
  `<span class="flag ${PL_BAD.includes(f) || f.startsWith("PUMPS_RUNNING") ? "f" : ""}">${esc(plFlag(f))}</span>`).join("") || "";
let PLA = { days: 30 };

async function plantLoad(force) {
  if (!force && PLA.at && Date.now() - PLA.at < 45000 && PLA.loadedDays === PLA.days) return PLA;
  const from = addDays(todayISO(), -PLA.days);
  const [eq, sched, checks, cps, sets] = await Promise.all([
    q(sb.from("plant_equipment").select("*").order("sort")),
    q(sb.from("plant_schedule").select("*").order("start_time")),
    q(sb.from("plant_checks").select("*, guards(name,code), plant_check_items(*), plant_check_places(*)").gte("check_date", from)
      .order("check_date", { ascending: false }).order("started_at", { ascending: false })),
    q(sb.from("checkpoints").select("id,name,area,active").order("name")),
    q(sb.from("app_settings").select("key,value").like("key", "plant_%")),
  ]);
  Object.assign(PLA, { eq, sched, checks, cps, settings: Object.fromEntries(sets.map((s) => [s.key, s.value])), at: Date.now(), loadedDays: PLA.days });
  return PLA;
}
const plRefresh = () => { PLA.at = 0; go(tab); };
const eqById = (id) => PLA.eq.find((e) => e.id === id) || {};
const cpName = (id) => PLA.cps.find((c) => c.id === id)?.name || "";
const nowIST = () => { const d = SSP.serverNow(); return new Date(d.getTime() + 5.5 * 3600e3).toISOString().slice(11, 16); };

// ---------- Today ----------
VIEWS.plant = async (m) => {
  const L = await plantLoad(), today = todayISO(), now = nowIST(), win = Number(L.settings.plant_window_minutes || 60);
  const addMin = (t, n) => { const [h, mi] = t.split(":").map(Number); const x = h * 60 + mi + n; return `${String(Math.floor(x / 60) % 24).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`; };
  const todays = L.checks.filter((c) => c.check_date === today);
  const slots = L.sched.filter((s) => s.active).map((s) => {
    const t = s.start_time.slice(0, 5), c = todays.find((x) => x.schedule_id === s.id);
    const st = c ? (c.status === "done" ? "done" : "open") : now < t ? "upcoming" : now <= addMin(t, win) ? "due" : "missed";
    return { s, t, c, st };
  });
  const lastDone = L.checks.find((c) => c.status === "done");
  const items = lastDone ? lastDone.plant_check_items : [];
  const running = items.filter((i) => eqById(i.equipment_id).kind === "pressure_pump" && i.state === "RUNNING").length;
  const week = L.checks.filter((c) => c.check_date >= addDays(today, -7) && (c.flags || []).some((f) => PL_BAD.includes(f) || f.startsWith("PUMPS_RUNNING")));
  const doneN = slots.filter((x) => x.st === "done").length, missed = slots.filter((x) => x.st === "missed").length;
  m.innerHTML = `
    <div class="kpis">
      <div class="kpi ${doneN === slots.length ? "kg" : missed ? "kr" : "ka"}"><div class="v">${doneN}/${slots.length}</div><div class="l">Rounds done today</div></div>
      <div class="kpi ${missed ? "kr" : ""}"><div class="v">${missed}</div><div class="l">Rounds missed today</div></div>
      <div class="kpi ${lastDone && running !== Number(L.settings.plant_pumps_running || 2) ? "ka" : ""}"><div class="v">${lastDone ? running : "–"}</div><div class="l">Pressure pumps running (last round)</div></div>
      <div class="kpi ${week.length ? "kr" : "kg"}" style="cursor:pointer" onclick="document.getElementById('plAlerts').scrollIntoView()"><div class="v">${week.length}</div><div class="l">Rounds with problems (7 days)</div></div>
    </div>
    <div class="card"><h3>Today's rounds · ${fmtDate(today + "T12:00:00+05:30")}</h3>
      <table><thead><tr><th>Time</th><th>Round</th><th>Status</th><th>Guard</th><th>Finished</th><th>Problems</th><th></th></tr></thead><tbody>
      ${slots.map((x) => `<tr><td><b>${x.t}</b></td><td>${esc(x.s.label)}</td>
        <td><span class="chip ${x.st === "done" ? "ok" : x.st === "missed" ? "missed" : x.st === "due" || x.st === "open" ? "review" : ""}">${{ done: "Done", open: "In progress", due: "Due now", missed: "Missed", upcoming: "Later" }[x.st]}</span>${(x.c?.flags || []).includes("LATE") ? ' <span class="flag">Late</span>' : ""}</td>
        <td>${esc(x.c?.guards?.name || "")}</td><td>${x.c?.finished_at ? fmtTime(x.c.finished_at) : ""}</td><td>${plFlagHtml((x.c?.flags || []).filter((f) => f !== "LATE"))}</td>
        <td>${x.c ? `<button class="btn s xs" onclick="plantCheckModal('${x.c.id}')">Open</button>` : ""}</td></tr>`).join("")}
      ${todays.filter((c) => !c.schedule_id).map((c) => `<tr><td>${fmtTime(c.started_at)}</td><td><i>Extra check</i></td><td><span class="chip ${c.status === "done" ? "ok" : "review"}">${c.status === "done" ? "Done" : "In progress"}</span></td>
        <td>${esc(c.guards?.name || "")}</td><td>${c.finished_at ? fmtTime(c.finished_at) : ""}</td><td>${plFlagHtml(c.flags)}</td><td><button class="btn s xs" onclick="plantCheckModal('${c.id}')">Open</button></td></tr>`).join("")}
      </tbody></table></div>
    <div class="card"><h3>Machines – latest condition</h3>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px">${L.eq.filter((e) => e.active).map((e) => {
        const last = L.checks.flatMap((c) => c.plant_check_items.filter((i) => i.equipment_id === e.id).map((i) => ({ ...i, c }))).sort((a, b) => (a.saved_at < b.saved_at ? 1 : -1))[0];
        const bad = last && (last.flags || []).some((f) => PL_BAD.includes(f));
        return `<div class="kpi" style="${bad ? "border-color:#dc2626" : ""}"><div style="font-weight:700">${PL_KIND[e.kind].split(" ")[0]} ${esc(e.name)}</div>
          <div style="font-size:18px;font-weight:700;margin-top:4px">${last ? PL_STATE[last.state] : "–"}</div>
          <div class="muted">${last ? fmtDateTime(last.saved_at) : "no check yet"}</div>
          ${last?.sound_db != null ? `<div>🎤 ${last.sound_db} dB <span class="muted">(normal ${last.baseline_db ?? "learning"})</span></div>` : ""}
          <div>${plFlagHtml(last?.flags)}</div></div>`;
      }).join("")}</div></div>
    <div class="card" id="plAlerts"><h3>Problems – last 7 days</h3>
      ${week.length ? `<table><thead><tr><th>Date</th><th>Round</th><th>Guard</th><th>Problems</th><th>Reviewed</th><th></th></tr></thead><tbody>
        ${week.map((c) => `<tr><td>${fmtDate(c.check_date + "T12:00:00+05:30")} ${fmtTime(c.started_at)}</td><td>${esc(L.sched.find((s) => s.id === c.schedule_id)?.label || "Extra check")}</td>
          <td>${esc(c.guards?.name || "")}</td><td>${plFlagHtml(c.flags)}</td><td>${c.reviewed_at ? `✅ ${esc(c.review_note || "")}` : '<span class="chip review">Not yet</span>'}</td>
          <td><button class="btn s xs" onclick="plantCheckModal('${c.id}')">Open</button></td></tr>`).join("")}</tbody></table>` : `<div class="empty">No problems reported 👍</div>`}</div>`;
};

// ---------- One round (photos, sounds, answers) ----------
async function plantCheckModal(id) {
  const c = PLA.checks.find((x) => x.id === id);
  const sign = async (p) => { if (!p) return null; const { data } = await sb.storage.from("patrol-media").createSignedUrl(p, 900); return data?.signedUrl || null; };
  const places = await Promise.all(c.plant_check_places.map(async (p) => ({ ...p, url: await sign(p.photo_path) })));
  const items = await Promise.all([...c.plant_check_items].sort((a, b) => (eqById(a.equipment_id).sort || 0) - (eqById(b.equipment_id).sort || 0))
    .map(async (i) => ({ ...i, url: await sign(i.audio_path), purl: await sign(i.photo_path), aurl: await sign(i.amp_photo_path) })));
  const shownVid = new Set();
  modal(`<h2>${esc(PLA.sched.find((s) => s.id === c.schedule_id)?.label || "Extra check")} · ${fmtDate(c.check_date + "T12:00:00+05:30")}</h2>
    <p class="muted">Guard: <b>${esc(c.guards?.name || "–")}</b> (${esc(c.guards?.code || "")}) · started ${fmtTime(c.started_at)} · ${c.finished_at ? `finished ${fmtTime(c.finished_at)}` : "<b>not finished</b>"} · code ${esc(c.code)}${c.synced_at && c.finished_at && new Date(c.synced_at) - new Date(c.finished_at) > 5 * 60000 ? ` · <span class="chip">📶 done without network, uploaded ${fmtTime(c.synced_at)}</span>` : ""}</p>
    <div>${plFlagHtml(c.flags)}</div>
    <h3 style="margin:14px 0 6px;font-size:15px">Places (first QR read)</h3>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px">${places.map((p) => `<div class="kpi">
      ${p.url ? `<img class="media" src="${p.url}" style="max-height:200px;object-fit:cover">` : '<div class="empty">No photo</div>'}
      <div style="margin-top:6px"><b>${esc(cpName(p.checkpoint_id))}</b> · ${fmtTime(p.scanned_at)}</div>
      ${p.no_qr_reason ? `<div class="muted">QR not working: ${esc(p.no_qr_reason)}</div>` : ""}${plFlagHtml(p.flags)}</div>`).join("") || '<div class="empty">None</div>'}</div>
    <h3 style="margin:14px 0 6px;font-size:15px">Machines</h3>
    <table><thead><tr><th>Machine</th><th>Panel photo</th><th>Condition</th><th>Switched</th><th>Ampere</th><th>Sound (video)</th><th>Guard heard</th><th>Note / problems</th></tr></thead><tbody>
    ${items.map((i) => { const e = eqById(i.equipment_id); return `<tr><td>${PL_KIND[e.kind]?.split(" ")[0] || ""} ${esc(e.name || "")}</td>
      <td>${i.purl ? `<a href="${i.purl}" target="_blank"><img src="${i.purl}" style="width:120px;height:80px;object-fit:cover;border-radius:6px"></a>` : '<span class="muted">–</span>'}
        ${i.qr_ok ? '<br><span class="chip ok">QR ✓</span>' : ""}</td><td>${PL_STATE[i.state]}</td>
      <td>${i.action === "TURNED_ON" ? "🔛 ON" : i.action === "TURNED_OFF" ? "📴 OFF" : ""}</td>
      <td style="white-space:nowrap">${i.amps != null ? `<b style="font-size:16px">${Number(i.amps)} A</b>${e.amp_expected != null ? ` <span class="muted">normal ~${Number(e.amp_expected)}</span>` : ""}` : ""}${i.aurl ? `<br><a href="${i.aurl}" target="_blank"><img src="${i.aurl}" style="width:110px;height:74px;object-fit:cover;border-radius:6px;margin-top:4px"></a>` : ""}</td>
      <td>${i.sound_db != null ? `<b>${i.sound_db} dB</b> <span class="muted">normal ${i.baseline_db ?? "–"}</span>${i.url && !shownVid.has(i.audio_path) && shownVid.add(i.audio_path) ? `<br><video controls src="${i.url}" style="width:220px;border-radius:6px;margin-top:4px"></video>` : i.url ? '<br><span class="muted">same pump-room recording</span>' : ""}` : ""}</td>
      <td>${i.noise ? { NORMAL: "🙂 Normal", SOME: "😐 A little more", LOUD: "😣 Very loud" }[i.noise] : ""}</td>
      <td>${esc(i.note || "")} ${plFlagHtml(i.flags)}</td></tr>`; }).join("")}</tbody></table>
    ${c.note ? `<p><b>Guard's note:</b> ${esc(c.note)}</p>` : ""}
    <div class="card" style="margin-top:14px;background:#f8fafc"><h3>Committee review</h3>
      ${c.reviewed_at ? `<p>✅ Reviewed ${fmtDateTime(c.reviewed_at)} – ${esc(c.review_note || "")}</p>` : ""}
      <div class="row"><input id="plRv" style="width:380px" placeholder="e.g. electrician called for pump 3" value="${esc(c.review_note || "")}">
      <button class="btn" onclick="plantReview('${c.id}')">Mark reviewed</button><button class="btn s" onclick="closeModal()">Close</button></div></div>`);
}
async function plantReview(id) {
  await q(sb.from("plant_checks").update({ reviewed_at: new Date().toISOString(), review_note: document.getElementById("plRv").value || "Seen" }).eq("id", id));
  closeModal(); toast("Saved"); plRefresh();
}

// ---------- Register (all rounds, one row each) ----------
const plDaysBar = (extra = "") => `<div class="row" style="margin-bottom:14px"><div><label>Show last</label>
  <select onchange="PLA.days=Number(this.value);PLA.at=0;go(tab)">${[7, 30, 90, 365].map((d) => `<option value="${d}" ${PLA.days === d ? "selected" : ""}>${d} days</option>`).join("")}</select></div>${extra}</div>`;
VIEWS.plantLog = async (m) => {
  const L = await plantLoad(), eqs = L.eq.filter((e) => e.active);
  const cell = (c, e) => { const i = c.plant_check_items.find((x) => x.equipment_id === e.id); if (!i) return `<td class="muted">–</td>`;
    const bad = (i.flags || []).some((f) => PL_BAD.includes(f));
    return `<td style="${bad ? "background:#fee2e2" : ""};white-space:nowrap" title="${i.qr_ok ? "QR ✓" : ""}">${PL_STATE[i.state].split(" ")[0]}${i.photo_path ? "📷" : ""}${i.action ? (i.action === "TURNED_ON" ? "🔛" : "📴") : ""}${i.sound_db != null ? ` <small>${i.sound_db}</small>` : ""}${i.amps != null ? ` <small>⚡${Number(i.amps)}A</small>` : ""}</td>`; };
  m.innerHTML = `${plDaysBar(`<button class="btn g" onclick="plantExport()">⬇️ Download Excel</button>`)}
    <div class="card"><h3>Round register</h3><p class="help">✅ running · ⛔ off · ⚠️ fault · 🔛/📴 switched by guard · small number = pump sound (dB) · ⚡ = ampere reading. 📷 live panel photo. Red = check this (problem or QR not seen). Click a row to see the photos and play the pump videos with sound.</p>
    <table style="min-width:1000px"><thead><tr><th>Date</th><th>Round</th><th>Guard</th><th>Time</th>${eqs.map((e) => `<th>${esc(e.code)}</th>`).join("")}<th>Problems</th><th>Reviewed</th></tr></thead><tbody>
    ${L.checks.map((c) => `<tr style="cursor:pointer" onclick="plantCheckModal('${c.id}')"><td style="white-space:nowrap">${fmtDate(c.check_date + "T12:00:00+05:30")}</td>
      <td>${esc(L.sched.find((s) => s.id === c.schedule_id)?.label || "Extra")}</td><td>${esc(c.guards?.name || "")}</td>
      <td style="white-space:nowrap">${fmtTime(c.started_at)}${c.finished_at ? "–" + fmtTime(c.finished_at) : " (open)"}</td>
      ${eqs.map((e) => cell(c, e)).join("")}<td>${plFlagHtml(c.flags)}</td><td>${c.reviewed_at ? "✅" : ""}</td></tr>`).join("") || `<tr><td colspan="20" class="empty">No rounds yet</td></tr>`}
    </tbody></table></div>`;
};

// ---------- Sound trend + pump alternation ----------
VIEWS.plantSound = async (m) => {
  const L = await plantLoad();
  const pumps = L.eq.filter((e) => e.active && e.sound_check);
  const all = L.checks.filter((c) => c.status === "done").slice().reverse();
  const xl = all.map((c) => `${c.check_date.slice(8)}/${c.check_date.slice(5, 7)}`);
  const series = pumps.map((e, i) => ({ name: e.name, color: BCOL[i % BCOL.length], r: 3,
    pts: all.map((c, x) => { const it = c.plant_check_items.find((z) => z.equipment_id === e.id && z.sound_db != null); return { x, y: it ? Number(it.sound_db) : null, label: `${fmtDate(c.check_date + "T12:00:00+05:30")} ${fmtTime(c.started_at)}` }; }) }));
  const alert = Number(L.settings.plant_sound_alert_db || 6);
  const runShare = pumps.map((e, i) => { const its = all.flatMap((c) => c.plant_check_items.filter((z) => z.equipment_id === e.id));
    const run = its.filter((z) => z.state === "RUNNING").length; return { label: e.code, v: its.length ? (run / its.length) * 100 : null, color: BCOL[i % BCOL.length] }; });
  const avgShare = runShare.filter((x) => x.v != null).reduce((a, x, _, arr) => a + x.v / arr.length, 0);
  const lastBase = (e) => { const it = all.slice().reverse().flatMap((c) => c.plant_check_items).find((z) => z.equipment_id === e.id && z.baseline_db != null); return e.baseline_db ?? it?.baseline_db ?? null; };
  m.innerHTML = `${plDaysBar()}
    <div class="card" id="plS"><h3>🎤 Pump sound level at each round (dB)</h3>
      <p class="help">The guard records ${L.settings.plant_sound_seconds || 10} seconds near each running pump with the same phone. A pump whose line rises more than <b>${alert} dB</b> above its normal level is flagged – check bearings, mounting and the motor before it fails.</p>
      ${all.length && series.some((s) => s.pts.some((p) => p.y != null)) ? lineSvg({ series, xLabels: xl, yTitle: "dB", fmt: (v) => v.toFixed(0), yMax: Math.max(...series.flatMap((s) => s.pts.map((p) => p.y || 0))) + 5,
          yMin: Math.max(0, Math.floor(Math.min(...series.flatMap((s) => s.pts.filter((p) => p.y != null).map((p) => p.y))) - 5)) }) + legendHtml(series, "plS") : `<div class="empty">No sound recordings yet</div>`}
      <table style="margin-top:10px"><thead><tr><th>Pump</th><th>Normal level</th><th>Alert above</th><th>Last reading</th></tr></thead><tbody>
      ${pumps.map((e) => { const last = all.slice().reverse().flatMap((c) => c.plant_check_items).find((z) => z.equipment_id === e.id && z.sound_db != null); const b = lastBase(e);
        return `<tr><td>${esc(e.name)}</td><td>${b != null ? b + " dB" : "learning (needs 3 normal recordings)"} ${e.baseline_db != null ? '<span class="chip">fixed by committee</span>' : ""}</td>
          <td>${b != null ? (Number(b) + alert).toFixed(1) + " dB" : ""}</td><td>${last ? `${last.sound_db} dB · ${fmtDateTime(last.saved_at)}` : "–"}</td></tr>`; }).join("")}</tbody></table></div>
    <div class="card"><h3>🔁 Are the pumps taking turns? (share of rounds found running)</h3>
      <p class="help">The automatic panel should rotate the pumps, so each should run about the same share of time. A pump that is almost always running (or never) means the rotation is stuck.</p>
      ${hbarSvg(runShare, { avg: avgShare || null, unit: "%", maxV: 100 })}</div>`;
};

// ---------- Borewell motors: ON/OFF log ----------
VIEWS.plantMotor = async (m) => {
  const L = await plantLoad();
  const bws = L.eq.filter((e) => e.kind === "borewell");
  const acts = L.checks.flatMap((c) => c.plant_check_items.filter((i) => i.action || (bws.some((b) => b.id === i.equipment_id) && (i.flags || []).includes("BOREWELL_OFF_DAY"))).map((i) => ({ ...i, c })))
    .sort((a, b) => (a.saved_at < b.saved_at ? 1 : -1));
  const days = [...new Set(L.checks.map((c) => c.check_date))];
  const slotsOrder = L.sched.filter((s) => s.active);
  m.innerHTML = `${plDaysBar()}
    <div class="card"><h3>⛲ Borewell motors switched ON / OFF by guards</h3>
      <table><thead><tr><th>Date & time</th><th>Motor</th><th>What happened</th><th>Guard</th><th>Note</th></tr></thead><tbody>
      ${acts.map((i) => `<tr><td>${fmtDateTime(i.saved_at)}</td><td>${esc(eqById(i.equipment_id).name)}</td>
        <td>${i.action === "TURNED_ON" ? "🔛 Switched ON" : i.action === "TURNED_OFF" ? "📴 Switched OFF" : '<span class="flag f">Found OFF in day hours</span>'}</td>
        <td>${esc(i.c.guards?.name || "")}</td><td>${esc(i.note || "")}</td></tr>`).join("") || `<tr><td colspan="5" class="empty">No switching recorded</td></tr>`}</tbody></table></div>
    <div class="card"><h3>Borewell status at each round</h3>
      <table><thead><tr><th>Date</th>${slotsOrder.map((s) => `<th>${s.start_time.slice(0, 5)}<br><small>${esc(s.label)}</small></th>`).join("")}</tr></thead><tbody>
      ${days.map((d) => `<tr><td>${fmtDate(d + "T12:00:00+05:30")}</td>${slotsOrder.map((s) => { const c = L.checks.find((x) => x.check_date === d && x.schedule_id === s.id);
        if (!c) return `<td class="muted">missed</td>`;
        return `<td>${bws.map((b) => { const i = c.plant_check_items.find((z) => z.equipment_id === b.id); return `${esc(b.code)} ${i ? PL_STATE[i.state].split(" ")[0] + (i.action === "TURNED_OFF" ? "📴" : i.action === "TURNED_ON" ? "🔛" : "") : "–"}`; }).join("<br>")}</td>`; }).join("")}</tr>`).join("")}
      </tbody></table></div>`;
};

// ---------- Setup: machines and round times ----------
VIEWS.plantSetup = async (m) => {
  const L = await plantLoad(true);
  const cpOpts = (sel) => `<option value="">– none –</option>` + L.cps.filter((c) => c.active).map((c) => `<option value="${c.id}" ${c.id === sel ? "selected" : ""}>${esc(c.name)}</option>`).join("");
  m.innerHTML = `<div class="card"><h3>Machines</h3>
      <p class="help">Link each machine to the <b>place (QR)</b> where it stands and stick that QR <b>on the machine's panel</b>: the guard's live photo is taken only when the camera reads it (no gallery photos). <b>Panel photo</b> = photo needed at every round. <b>Ampere reading</b> = when running, the guard types the ampere meter reading and photographs the meter; outside <b>Normal A ± %</b> it is flagged. <b>Sound video</b> = when running, a 10-second video with sound is recorded and its volume measured (pressure pumps). Create the place and print its QR in 🛡️ Guard Patrol → Checkpoints & QR (e.g. “Borewell room”, “Pump room”). Leave <b>Normal dB</b> empty to let the app learn it from the first 3 normal recordings.</p>
      <table style="min-width:1000px"><thead><tr><th>Code</th><th>Name</th><th>Hindi</th><th>Gujarati</th><th>Type</th><th>Place (QR)</th><th>Panel photo</th><th>Sound video</th><th>Ampere reading</th><th>Normal A</th><th>± %</th><th>Normal dB</th><th>Order</th><th>In use</th><th></th></tr></thead><tbody>
      ${L.eq.map((e) => `<tr data-id="${e.id}"><td><input value="${esc(e.code)}" data-k="code" style="width:60px"></td><td><input value="${esc(e.name)}" data-k="name" style="width:150px"></td>
        <td><input value="${esc(e.name_hi || "")}" data-k="name_hi" style="width:120px"></td><td><input value="${esc(e.name_gu || "")}" data-k="name_gu" style="width:120px"></td>
        <td><select data-k="kind">${Object.keys(PL_KIND).map((k) => `<option value="${k}" ${e.kind === k ? "selected" : ""}>${PL_KIND[k]}</option>`).join("")}</select></td>
        <td><select data-k="checkpoint_id">${cpOpts(e.checkpoint_id)}</select></td>
        <td><input type="checkbox" data-k="photo_required" ${e.photo_required ? "checked" : ""}></td>
        <td><input type="checkbox" data-k="sound_check" ${e.sound_check ? "checked" : ""}></td>
        <td><input type="checkbox" data-k="amp_check" ${e.amp_check ? "checked" : ""}></td>
        <td><input type="number" step="0.1" value="${e.amp_expected ?? ""}" data-k="amp_expected" style="width:60px"></td>
        <td><input type="number" step="1" value="${e.amp_tol_pct ?? 25}" data-k="amp_tol_pct" style="width:50px"></td>
        <td><input type="number" step="0.1" value="${e.baseline_db ?? ""}" data-k="baseline_db" style="width:70px"></td>
        <td><input type="number" value="${e.sort}" data-k="sort" style="width:50px"></td>
        <td><input type="checkbox" data-k="active" ${e.active ? "checked" : ""}></td>
        <td><button class="btn s xs" onclick="plantSaveEq(this)">Save</button></td></tr>`).join("")}
      </tbody></table><button class="btn s" style="margin-top:10px" onclick="plantAddEq()">+ Add machine</button></div>
    <div class="card"><h3>Round times</h3>
      <p class="help">Each round can be done from its time until ${L.settings.plant_window_minutes || 60} minutes later (after that it is marked late; window is in ⚙️ Settings → Water plant rules). Night rounds after midnight (e.g. 01:00) count on that calendar date.</p>
      <table><thead><tr><th>Name</th><th>Time</th><th>In use</th><th></th></tr></thead><tbody>
      ${L.sched.map((s) => `<tr data-id="${s.id}"><td><input value="${esc(s.label)}" data-k="label" style="width:200px"></td><td><input type="time" value="${s.start_time.slice(0, 5)}" data-k="start_time"></td>
        <td><input type="checkbox" data-k="active" ${s.active ? "checked" : ""}></td>
        <td><button class="btn s xs" onclick="plantSaveSlot(this)">Save</button> <button class="btn d xs" onclick="plantDelSlot('${s.id}')">Delete</button></td></tr>`).join("")}
      </tbody></table><button class="btn s" style="margin-top:10px" onclick="plantAddSlot()">+ Add round time</button></div>`;
};
const rowVals = (btn) => { const tr = btn.closest("tr"), o = {}; tr.querySelectorAll("[data-k]").forEach((el) => { o[el.dataset.k] = el.type === "checkbox" ? el.checked : el.value; }); return [tr.dataset.id, o]; };
async function plantSaveEq(btn) {
  const [id, o] = rowVals(btn);
  if (!o.code.trim() || !o.name.trim()) return toast("Please enter the code and the name to continue.", "err");
  const row = { code: o.code.trim().toUpperCase(), name: o.name.trim(), name_hi: o.name_hi.trim() || null, name_gu: o.name_gu.trim() || null, kind: o.kind,
    checkpoint_id: o.checkpoint_id || null, photo_required: o.photo_required, sound_check: o.sound_check, amp_check: o.amp_check, amp_expected: o.amp_expected === "" ? null : Number(o.amp_expected), amp_tol_pct: o.amp_tol_pct === "" ? 25 : Number(o.amp_tol_pct), baseline_db: o.baseline_db === "" ? null : Number(o.baseline_db), sort: Number(o.sort) || 0, active: o.active };
  await q(sb.from("plant_equipment").update(row).eq("id", id)); toast("Saved"); plRefresh();
}
async function plantAddEq() {
  const n = PLA.eq.length + 1;
  await q(sb.from("plant_equipment").insert({ code: `M${n}`, name: `New machine ${n}`, kind: "other", sort: n * 10 })); toast("Added – fill the details and Save"); plRefresh();
}
async function plantSaveSlot(btn) {
  const [id, o] = rowVals(btn);
  if (!o.label.trim() || !o.start_time) return toast("Please enter the name and the time to continue.", "err");
  await q(sb.from("plant_schedule").update({ label: o.label.trim(), start_time: o.start_time, active: o.active }).eq("id", id)); toast("Saved"); plRefresh();
}
async function plantAddSlot() { await q(sb.from("plant_schedule").insert({ label: "New round", start_time: "12:00" })); toast("Added – set the time and Save"); plRefresh(); }
async function plantDelSlot(id) {
  if (!confirm("Delete this round time? Past rounds stay in the register.")) return;
  await q(sb.from("plant_schedule").delete().eq("id", id)); toast("Deleted"); plRefresh();
}

VIEWS.plantSettings = async (m) => {
  const rows = (await q(sb.from("app_settings").select("*").order("key"))).filter((r) => r.key.startsWith("plant_"));
  m.innerHTML = settingsTable(rows, "Water plant rules", "Times are 24-hour (05:00). Type <b>on</b>/<b>off</b> exactly. Machines and round times are in 🔧 Water Plant → Machines & round times.");
};

// ---------- Excel ----------
async function plantExport() {
  await loadXlsx();
  const L = PLA, eqs = L.eq.filter((e) => e.active), wb = XLSX.utils.book_new();
  const reg = [["Date", "Round", "Guard", "Started", "Finished", ...eqs.map((e) => e.name), "Problems", "Reviewed", "Review note"]];
  L.checks.forEach((c) => reg.push([c.check_date, L.sched.find((s) => s.id === c.schedule_id)?.label || "Extra", c.guards?.name || "", fmtTime(c.started_at), c.finished_at ? fmtTime(c.finished_at) : "",
    ...eqs.map((e) => { const i = c.plant_check_items.find((x) => x.equipment_id === e.id); return i ? `${i.state}${i.action ? " (" + i.action + ")" : ""}${i.amps != null ? " " + Number(i.amps) + " A" : ""}${i.sound_db != null ? " " + i.sound_db + " dB" : ""}` : ""; }),
    (c.flags || []).map(plFlag).join("; "), c.reviewed_at ? "Yes" : "", c.review_note || ""]));
  const ws1 = XLSX.utils.aoa_to_sheet(reg); ws1["!cols"] = reg[0].map((h, i) => ({ wch: i < 5 ? 14 : i < 5 + eqs.length ? 18 : 40 }));
  XLSX.utils.book_append_sheet(wb, ws1, "Round register");
  const snd = [["Date", "Time", "Pump", "Sound dB", "Peak dB", "Normal dB", "Guard heard", "Problems"]];
  L.checks.forEach((c) => c.plant_check_items.filter((i) => i.sound_db != null).forEach((i) => snd.push([c.check_date, fmtTime(i.saved_at), eqById(i.equipment_id).name, Number(i.sound_db),
    i.sound_peak != null ? Number(i.sound_peak) : "", i.baseline_db != null ? Number(i.baseline_db) : "", i.noise || "", (i.flags || []).map(plFlag).join("; ")])));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(snd), "Pump sound");
  const amp = [["Date", "Time", "Machine", "Ampere (A)", "Normal (A)", "Problems"]];
  L.checks.forEach((c) => c.plant_check_items.filter((i) => i.amps != null).forEach((i) => amp.push([c.check_date, fmtTime(i.saved_at), eqById(i.equipment_id).name, Number(i.amps),
    eqById(i.equipment_id).amp_expected != null ? Number(eqById(i.equipment_id).amp_expected) : "", (i.flags || []).map(plFlag).join("; ")])));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(amp), "Borewell ampere");
  const mot = [["Date & time", "Motor", "Action", "Guard", "Note"]];
  L.checks.forEach((c) => c.plant_check_items.filter((i) => i.action).forEach((i) => mot.push([fmtDateTime(i.saved_at), eqById(i.equipment_id).name, i.action === "TURNED_ON" ? "Switched ON" : "Switched OFF", c.guards?.name || "", i.note || ""])));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(mot), "Borewell ON-OFF");
  XLSX.writeFile(wb, `Water_Plant_Rounds_${todayISO()}.xlsx`);
}
