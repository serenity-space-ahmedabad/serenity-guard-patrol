// Serenity Society Management — Daily help & services (admin): directory and rate cards, approvals, flats & amounts,
// attendance, ratings, blacklist; plus the module on/off switches (super admin).
const STA = { data: null, at: 0, q: "", tr: "", st: "", fl: "", tab: null };
async function staLoad(force) { if (force || !STA.data || Date.now() - STA.at > 15000) { STA.data = await q(sb.rpc("staff_admin_home")); STA.at = Date.now(); } return STA.data; }
const STA_UNIT = { month: "/ month", visit: "/ visit", job: "/ job", hour: "/ hour", day: "/ day" };
const staTr = (k) => (STA.data?.cfg?.trades || []).find((x) => x.k === k)?.name || k;
const staRs = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;
const staMon = (m) => new Date(m + "T00:00:00Z").toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
const staChip = (s) => `${s.status === "pending" ? '<span class="chip pending">Waiting approval</span>' : s.status === "rejected" ? '<span class="chip rejected">Rejected</span>' : '<span class="chip approved">Approved</span>'}${s.blacklisted ? ' <span class="chip rejected">⛔ Blacklisted</span>' : ""}${s.active ? "" : ' <span class="chip">Inactive</span>'}${(s.kyc_missing || []).length ? ` <span class="chip pending" title="Needed before approval">⚠ Missing: ${esc(s.kyc_missing.join(", "))}</span>` : ""}`;
const staInfo = (txt) => (typeof UIInfo !== "undefined" ? UIInfo.i(txt) : "");

VIEWS.stfDir = async (m) => {
  const d = await staLoad(), all = d.staff;
  const rows = all.filter((s) => (!STA.tr || (s.trades || []).includes(STA.tr)) && (!STA.st || (STA.st === "black" ? s.blacklisted : s.status === STA.st))
    && (!STA.q || `${s.name} ${s.mobile || ""} ${s.code}`.toLowerCase().includes(STA.q.toLowerCase())));
  const n = (f) => all.filter(f).length;
  m.innerHTML = `${d.module_on ? "" : '<div class="card" style="border:2px solid #f59e0b"><b>⚠ This module is switched off for residents.</b> Turn it on in ⚙️ Settings → 🔌 Modules on / off.</div>'}
    <div class="kpis"><div class="kpi"><div class="v">${n((s) => s.status === "approved" && !s.blacklisted)}</div><div class="l">Approved</div></div><div class="kpi"><div class="v">${n((s) => s.status === "pending")}</div><div class="l">Waiting approval</div></div>
      <div class="kpi"><div class="v">${n((s) => s.blacklisted)}</div><div class="l">Blacklisted</div></div><div class="kpi"><div class="v">${n((s) => s.inside)}</div><div class="l">Inside now</div></div></div>
    <div class="card"><div class="row"><div style="flex:1;min-width:180px"><label>Search</label><input id="staQ" value="${esc(STA.q)}" placeholder="Name, last 4 digits of mobile or gate code" onchange="STA.q=this.value;go('stfDir')"></div>
      <div><label>Work</label><select onchange="STA.tr=this.value;go('stfDir')"><option value="">All</option>${(d.cfg.trades || []).map((x) => `<option value="${x.k}" ${STA.tr === x.k ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></div>
      <div><label>Status</label><select onchange="STA.st=this.value;go('stfDir')">${[["", "All"], ["pending", "Waiting approval"], ["approved", "Approved"], ["rejected", "Rejected"], ["black", "Blacklisted"]].map(([v, l]) => `<option value="${v}" ${STA.st === v ? "selected" : ""}>${l}</option>`).join("")}</select></div>
      <button class="btn" onclick="staEdit()">➕ Register a person</button><button class="btn s" data-ro="ok" onclick="staCsv()">⬇ CSV</button></div></div>
    <div class="card"><h3>🧹 Daily help & services (${rows.length})</h3>${rows.length ? `<table class="btable"><thead><tr><th>Name</th><th>Work</th><th>Rates</th><th>Flats</th><th>Rating</th><th>Attendance</th><th>Status</th><th></th></tr></thead><tbody>
      ${rows.map((s) => `<tr><td><b>${esc(s.name)}</b><div class="muted">${esc(s.mobile || "–")}${s.mobile ? phShow("staff", s.id, s.name, "staff") : ""} · code <span class="mono">${esc(s.code)}</span></div><div class="muted">Added by ${esc(s.added_by_name || (s.added_by_guard ? "guard" : "–"))}</div></td>
        <td>${(s.trades || []).map((k) => esc(staTr(k))).join(", ")}</td><td>${(s.rates || []).length ? s.rates.map((r) => `${esc(r.label)} ${staRs(r.rate)}`).join("<br>") : '<span class="chip pending">No rates</span>'}</td>
        <td>${(s.flats || []).length}${(s.flats || []).some((f) => f.above) ? ` <span class="chip pending">⬆ ${(s.flats || []).filter((f) => f.above).length} higher</span>` : ""}</td>
        <td>${s.avg_rating != null ? `★ ${s.avg_rating} (${s.ratings.length})` : "–"}</td><td>${s.att?.avg != null ? `${s.att.avg} d/mo` : "–"}${s.inside ? ' <span class="chip approved">Inside</span>' : ""}</td>
        <td>${staChip(s)}</td><td><button class="btn s xs" data-ro="ok" onclick="staOpen('${s.id}')">Open</button></td></tr>`).join("")}</tbody></table>` : '<div class="empty">Nobody here.</div>'}</div>`;
};
function staCsv() {
  csv(`daily-help-${new Date().toISOString().slice(0, 10)}.csv`, [["Name", "Mobile", "Gate code", "Work", "Status", "Blacklisted", "Blacklist reason", "Rates", "Flats", "Flats at higher rate", "Average rating", "Ratings", "Avg days / month", "Added by"],
    ...STA.data.staff.map((s) => [s.name, s.mobile || "", s.code, (s.trades || []).map(staTr).join("; "), s.status, s.blacklisted ? "Yes" : "", s.bl_reason || "", (s.rates || []).map((r) => `${r.label} ${r.rate}${STA_UNIT[r.unit]}`).join("; "),
      (s.flats || []).map((f) => f.unit).join("; "), (s.flats || []).filter((f) => f.above).map((f) => f.unit).join("; "), s.avg_rating ?? "", (s.ratings || []).length, s.att?.avg ?? "", s.added_by_name || ""])]);
}
function staOpen(id) {
  const s = STA.data.staff.find((x) => x.id === id); if (!s) return;
  const ed = canEditMod("staff"), a = s.att || {}, row = (l, v) => `<tr><td class="muted" style="width:34%">${l}</td><td>${v || "–"}</td></tr>`;
  modal(`<h3 style="margin-top:0">🧹 ${esc(s.name)} ${staChip(s)}</h3>
    <table>${row("Mobile / gate code", `${esc(s.mobile || "–")}${s.mobile ? phShow("staff", s.id, s.name, "staff") : ""} · <span class="mono">${esc(s.code)}</span>`)}${row("Work", (s.trades || []).map((k) => esc(staTr(k))).join(", "))}
      ${row("Added by", `${esc(s.added_by_name || "–")} · ${fmtDateTime(s.created_at)}`)}${s.decided_by_name ? row(s.status === "rejected" ? "Rejected by" : "Approved by", `${esc(s.decided_by_name)} · ${fmtDateTime(s.decided_at)}${s.decision_note ? ` – ${esc(s.decision_note)}` : ""}`) : ""}
      ${s.blacklisted ? row("⛔ Blacklisted", `<b>${esc(s.bl_reason || "")}</b><div class="muted">${esc(s.bl_by_name || "")} · ${fmtDateTime(s.bl_at)}</div>`) : ""}${s.note ? row("Note", esc(s.note)) : ""}
      ${row("Identity", `${s.id_type ? `${esc(STA_ID[s.id_type] || s.id_type)} ending <b class="mono">${esc(s.id_last4 || "")}</b>` : '<span class="chip pending">No government ID</span>'}
        ${s.id_doc_path ? ` <button class="btn s xs" data-ro="ok" onclick="staDoc('${esc(s.id_doc_path)}')">🪪 View ID</button>` : ""}${s.photo_path ? ` <button class="btn s xs" data-ro="ok" onclick="staDoc('${esc(s.photo_path)}')">🖼️ Photo</button>` : ' <span class="chip pending">No live photo</span>'}
        ${s.photo_at ? `<div class="muted">Photo taken ${fmtDateTime(s.photo_at)}</div>` : ""}`)}
      ${row("Current address", s.address ? esc(s.address) : '<span class="chip pending">Not given</span>')}
      ${row("Rate card", (s.rates || []).map((r) => `${esc(r.label)}: <b>${staRs(r.rate)}</b> ${STA_UNIT[r.unit]}`).join("<br>"))}
      ${row("Attendance", a.months?.length ? `This month ${a.this_month ?? 0} days · average ${a.avg ?? "–"} · best ${a.best ? `${a.best.days} (${staMon(a.best.m)})` : "–"} · weakest ${a.weak ? `${a.weak.days} (${staMon(a.weak.m)})` : "–"}` : "No gate entries")}</table>
    <h4 style="margin:12px 0 6px">🏠 Flats (${(s.flats || []).length}) – committee view ${staInfo("Residents see only the flat numbers and whether each pays the fixed rate or more. Services, amounts and reasons are shown only here.")}</h4>
    ${(s.flats || []).length ? `<table class="btable"><thead><tr><th>Flat</th><th>Services</th><th>Society rate</th><th>Paid</th><th>Reason</th><th></th></tr></thead><tbody>${s.flats.map((f) => `<tr><td><b>${esc(f.unit)}</b></td>
      <td>${(f.services || []).map((k) => esc((s.rates.find((r) => r.key === k) || {}).label || k)).join(", ") || "–"}</td><td>${f.rate_total ? staRs(f.rate_total) : "–"}</td>
      <td>${f.paid != null ? `${staRs(f.paid)}${f.above ? ' <span class="chip pending">⬆ higher</span>' : ""}` : "–"}</td><td>${esc(f.reason || "")}</td>
      <td>${ed ? `<button class="btn s xs" onclick="staFlat('${s.id}','${esc(f.unit)}',false)">Remove</button>` : ""}</td></tr>`).join("")}</tbody></table>` : '<p class="muted">Not linked to any flat.</p>'}
    ${ed ? `<div class="row" style="margin-top:6px"><input id="staAddF" placeholder="Flat e.g. E-903" style="width:140px"><button class="btn s" onclick="staFlat('${s.id}',document.getElementById('staAddF').value,true)">➕ Add flat</button></div>` : ""}
    <h4 style="margin:12px 0 6px">⭐ Ratings (${(s.ratings || []).length})${s.avg_rating != null ? ` · average ${s.avg_rating}` : ""}</h4>${(s.ratings || []).map((r) => `<div class="muted" style="font-size:13px">${"★".repeat(r.stars)}${"☆".repeat(5 - r.stars)} · ${esc(r.unit)} · ${fmtDate(r.at)}${r.comment ? ` – ${esc(r.comment)}` : ""}</div>`).join("") || '<p class="muted">No ratings yet.</p>'}
    <details style="margin-top:8px"><summary class="muted">History</summary>${(s.log || []).map((l) => `<div class="muted" style="font-size:13px">${fmtDateTime(l.at)} · ${esc(l.action)} · ${esc(l.by_name || "")}${l.note ? ` – ${esc(l.note)}` : ""}</div>`).join("")}</details>
    ${ed ? `<h4 style="margin:14px 0 6px">Committee actions</h4><label>Reason / note (needed to reject, blacklist or remove from the blacklist) <span class="req">*</span></label><textarea id="staNote" rows="2" style="width:100%"></textarea>
      ${s.status !== "approved" && (s.kyc_missing || []).length ? `<div class="ferr" role="alert" style="margin-top:6px">⚠ Before approving, add the missing: ${esc(s.kyc_missing.join(", "))} – use ✏️ Edit details.</div>` : ""}
      <div class="row" style="margin-top:8px">${s.status !== "approved" ? `<button class="btn g" onclick="staDecide('${s.id}','approved',this)">✅ Approve</button>` : ""}${s.status !== "rejected" ? `<button class="btn s" onclick="staDecide('${s.id}','rejected',this)">✖ Reject</button>` : ""}
        <button class="btn s" onclick="staEdit('${s.id}')">✏️ Edit details & rates</button>
        ${s.blacklisted ? `<button class="btn s" onclick="staBlack('${s.id}',false,this)">Remove from blacklist</button>` : `<button class="btn d" onclick="staBlack('${s.id}',true,this)">⛔ Blacklist</button>`}</div>` : ""}
    <div class="row" style="margin-top:12px"><button class="btn s" data-ro="ok" onclick="this.closest('.modal').remove()">Close</button></div>`);
}
const STA_ID = Object.fromEntries(UICam.ID_TYPES.map((x) => [x[0], x[1]]));
async function staDoc(p) {
  const u = p.startsWith("staff:") ? await UICam.sign(p, 300) : (await sb.storage.from("staff").createSignedUrl(p, 300)).data?.signedUrl;
  if (!u) return toast("Could not open the file – please try again.", "err"); window.open(u, "_blank", "noopener");
}
const staNote = () => document.getElementById("staNote")?.value.trim() || "";
function staNeed(min) { const el = document.getElementById("staNote"); if (staNote().length >= min) return true; el?.classList.add("inv"); el?.focus(); toast(`Please write the reason (at least ${min} letters) – it is kept in the history.`, "err"); return false; }
async function staDecide(id, d, b) {
  if (d === "rejected" && !staNeed(5)) return;
  b.disabled = true; try { await q(sb.rpc("staff_admin_decide", { p_id: id, p_decision: d, p_note: staNote() })); } finally { b.disabled = false; }
  document.querySelector(".modal")?.remove(); toast(d === "approved" ? "Approved ✓" : "Rejected"); await staLoad(true); go(tab);
}
async function staBlack(id, on, b) {
  if (!staNeed(5)) return;
  if (on && !confirm("Blacklist this person? Guards get a warning at the gate and residents see “Not allowed by the committee”.")) return;
  b.disabled = true; try { await q(sb.rpc("staff_admin_blacklist", { p_id: id, p_on: on, p_reason: staNote() })); } finally { b.disabled = false; }
  document.querySelector(".modal")?.remove(); toast(on ? "Blacklisted" : "Removed from the blacklist"); await staLoad(true); go(tab);
}
async function staFlat(id, unit, add) {
  unit = String(unit || "").trim().toUpperCase().replace(/\s+/g, "").replace(/^([A-I])(\d)/, "$1-$2");
  if (!/^[A-Z]+-\d+$/.test(unit)) return toast("Please type the flat as block-number, e.g. E-903.", "err");
  if (!add && !confirm(`Remove ${unit}? That flat stops getting gate alerts for this person.`)) return;
  await q(sb.rpc("staff_set_flat", { p_staff: id, p_unit: unit, p_add: add }));
  document.querySelector(".modal")?.remove(); await staLoad(true); staOpen(id); go(tab);
}
// register / edit: details and the rate card (with inline errors on each field)
function staEdit(id) {
  const s = id ? STA.data.staff.find((x) => x.id === id) : null, cfg = STA.data.cfg;
  document.querySelector(".modal")?.remove();
  const rates = s ? s.rates.map((r) => ({ ...r })) : [];
  STA.f = { id: s?.id || null, rates, photo: null, iddoc: null, isNew: !s, hadAddr: s?.address || "" };
  const el = modal(`<h3 style="margin-top:0">${s ? "✏️ Edit " + esc(s.name) : "➕ Register a person"}</h3><p class="muted" style="margin:0 0 8px"><span class="req">*</span> = required. People registered by the committee are approved at once.</p>
    <div id="staErrTop"></div>
    <div class="row"><div style="flex:1;min-width:200px" id="sf_name"><label>Full name <span class="req">*</span></label><input id="sfN" value="${esc(s?.name || "")}" maxlength="80"></div>
      <div id="sf_mobile"><label>Mobile <span class="req">*</span> ${staInfo(s ? "The number is hidden for privacy. Leave it empty to keep the saved number, or type a new 10-digit number to change it." : "10-digit number starting with 6, 7, 8 or 9. One person per mobile number – it is how the gate finds them.")}</label><input id="sfM" inputmode="tel" maxlength="16" value="" placeholder="${s?.mobile ? "Unchanged (" + esc(s.mobile) + ")" : "98250 12345"}"></div></div>
    <div id="sf_trades" style="margin-top:8px"><label>Work <span class="req">*</span></label><div class="row" style="gap:10px">${(cfg.trades || []).map((x) => `<label style="display:flex;gap:6px;align-items:center;font-weight:500"><input type="checkbox" class="sfT" value="${x.k}" ${(s?.trades || []).includes(x.k) ? "checked" : ""}> ${esc(x.name)}</label>`).join("")}</div></div>
    <div style="margin-top:10px"><label>Rate card ${staInfo("The society's fixed rate for each service. Members compare what they pay with these; only monthly services are added up for the 'higher rate' check. Use 'Add suggested' to start from the usual services for the chosen work.")}</label>
      <div id="sfRates"></div><div class="row" style="margin-top:6px"><button class="btn s" type="button" onclick="staRateAdd()">➕ Add service</button><button class="btn s" type="button" onclick="staRateSuggest()">✨ Add suggested</button></div></div>
    <h4 style="margin:14px 0 4px">🪪 Identity ${s ? '<span class="muted" style="font-weight:400">(fill only to add or replace)</span>' : '<span class="req">*</span>'} ${staInfo("Needed before approval: any one government ID with a photo of it, a live photo taken with the camera, and the current address. Only the ID type and the last 4 characters of the number are saved.")}</h4>
    ${s && (s.kyc_missing || []).length ? `<div class="ferr">⚠ Missing: ${esc(s.kyc_missing.join(", "))}</div>` : ""}
    <div id="sf_photo"><label>Live photo ${s ? "" : '<span class="req">*</span>'}</label><div class="stshot" id="sfPh">${s?.photo_path ? '<span class="muted">Photo on file ✓</span>' : ""}<button class="btn s" type="button" onclick="staShoot()">📷 Take live photo</button></div></div>
    <div class="row" style="margin-top:8px"><div id="sf_idtype"><label>ID type ${s ? "" : '<span class="req">*</span>'}</label><select id="sfIT"><option value="">${s?.id_type ? "Keep " + esc(STA_ID[s.id_type] || s.id_type) + " ••" + esc(s.id_last4 || "") : "Choose…"}</option>${UICam.ID_TYPES.map((x) => `<option value="${x[0]}">${x[1]}</option>`).join("")}</select></div>
      <div id="sf_idno" style="flex:1;min-width:180px"><label>ID number ${s ? "" : '<span class="req">*</span>'}</label><input id="sfIN" autocomplete="off" style="text-transform:uppercase" placeholder="e.g. 2345 6789 0123"></div>
      <div id="sf_iddoc"><label>Photo / PDF of the ID ${s ? "" : '<span class="req">*</span>'}</label><div class="stshot" id="sfIdBox"><button class="btn s" type="button" onclick="staShootId()">📷 Photograph</button><label class="btn s" style="margin:0">📎 File<input type="file" accept="image/*,application/pdf" style="display:none" onchange="staIdFile(this)"></label></div></div></div>
    <div id="sf_addr" style="margin-top:8px"><label>Current residential address ${s ? "" : '<span class="req">*</span>'}</label><textarea id="sfAd" rows="2" maxlength="300" style="width:100%" placeholder="House no., society / chawl, area, city">${esc(s?.address || "")}</textarea></div>
    <label style="margin-top:8px">Note (committee only)</label><textarea id="sfNote" rows="2" style="width:100%">${esc(s?.note || "")}</textarea>
    <div class="row" style="margin-top:12px"><button class="btn" onclick="staSave(this)">Save</button><button class="btn s" onclick="this.closest('.modal').remove()">Cancel</button></div>`);
  staRatesDraw(); return el;
}
async function staShoot() { const b = await UICam.live({ facing: "environment", title: "Live photo of the person" }); if (!b) return; STA.f.photo = b; document.getElementById("sfPh").innerHTML = `<img src="${URL.createObjectURL(b)}" alt=""><button class="btn s" type="button" onclick="staShoot()">Retake</button>`; }
async function staShootId() { const b = await UICam.live({ facing: "environment", title: "Photo of the ID card" }); if (b) staIdSet(b, "ID.jpg"); }
async function staIdFile(i) { const f = i.files?.[0]; if (!f) return; staIdSet(f.type === "application/pdf" ? f : (await UICam.shrink(f, 1600, 0.8)) || f, f.name); }
function staIdSet(b, name) { STA.f.iddoc = b; const box = document.getElementById("sfIdBox"); box.querySelector(".ok")?.remove(); box.insertAdjacentHTML("afterbegin", `<span class="vbav ok">📄 ${esc(name)} ✓</span>`); }
function staRatesGrab() { document.querySelectorAll("#sfRates .sfr").forEach((r, i) => { const R = STA.f.rates[i]; R.label = r.querySelector(".l").value; R.rate = r.querySelector(".v").value; R.unit = r.querySelector(".u").value; }); }
function staRatesDraw(errs = {}) {
  document.getElementById("sfRates").innerHTML = STA.f.rates.map((r, i) => `<div class="sfr row" style="gap:6px;margin-top:6px;align-items:center"><input class="l ${errs[i]?.l ? "inv" : ""}" placeholder="Service, e.g. Utensils" value="${esc(r.label || "")}" style="flex:1;min-width:150px">
    <input class="v ${errs[i]?.v ? "inv" : ""}" inputmode="decimal" placeholder="₹" value="${esc(r.rate ?? "")}" style="width:90px"><select class="u">${Object.keys(STA_UNIT).map((u) => `<option value="${u}" ${r.unit === u ? "selected" : ""}>${STA_UNIT[u]}</option>`).join("")}</select>
    <button class="btn s xs" type="button" onclick="staRatesGrab();STA.f.rates.splice(${i},1);staRatesDraw()" aria-label="Remove">✕</button>${errs[i]?.m ? `<div class="ferr" style="width:100%">⚠ ${errs[i].m}</div>` : ""}</div>`).join("") || '<p class="muted">No services yet.</p>';
}
function staRateAdd() { staRatesGrab(); STA.f.rates.push({ key: "", label: "", rate: "", unit: "month" }); staRatesDraw(); }
function staRateSuggest() {
  staRatesGrab(); const tr = [...document.querySelectorAll(".sfT:checked")].map((x) => x.value);
  if (!tr.length) return toast("Tick the work first, then add the suggested services.", "err");
  for (const k of tr) for (const [key, label, unit] of (STA.data.cfg.trades.find((x) => x.k === k)?.services || [])) if (!STA.f.rates.some((r) => r.key === key || r.label === label)) STA.f.rates.push({ key, label, rate: "", unit });
  staRatesDraw();
}
async function staSave(b) {
  staRatesGrab();
  const v = (id) => document.getElementById(id).value.trim(), errs = {}, rerr = {}, mob = v("sfM").replace(/^(\+?91)|[^0-9]/g, "");
  const tr = [...document.querySelectorAll(".sfT:checked")].map((x) => x.value);
  if (v("sfN").length < 2) errs.name = "Please enter the full name (at least 2 letters).";
  const keepMob = !!STA.f.id && !mob;   // editing: empty keeps the saved (hidden) number
  if (!keepMob && !/^[6-9][0-9]{9}$/.test(mob)) errs.mobile = STA.f.id ? "Leave empty to keep the saved number, or enter a new 10-digit mobile number starting with 6, 7, 8 or 9." : "Please enter a 10-digit mobile number starting with 6, 7, 8 or 9.";
  if (!tr.length) errs.trades = "Please tick at least one type of work.";
  const it = UICam.ID_TYPES.find((x) => x[0] === v("sfIT")), idn = UICam.idNorm(v("sfIN")), ad = v("sfAd").replace(/\s+/g, " "), F = STA.f;
  const idTouched = !!(it || idn || F.iddoc);
  if (F.isNew && !F.photo) errs.photo = "Please take a live photo of the person with the camera.";
  if (F.isNew || idTouched) {
    if (!it) errs.idtype = "Please choose the type of government ID.";
    else if (!it[3].test(idn)) errs.idno = `${it[1]} number should be ${it[4]}.`;
    if (!F.iddoc) errs.iddoc = "Please add a photo or PDF of the ID card.";
  }
  if ((F.isNew || ad !== F.hadAddr) && ad.length < 15) errs.addr = "Please write the full current address – house / society, area and city (at least 15 letters).";
  const seen = new Set();
  STA.f.rates.forEach((r, i) => {
    r.key = r.key || String(r.label || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 24) || `s${i + 1}`;
    if (String(r.label || "").trim().length < 2) rerr[i] = { l: 1, m: `Line ${i + 1}: please give the service a name.` };
    else if (!/^\d+(\.\d{1,2})?$/.test(String(r.rate).trim())) rerr[i] = { v: 1, m: `Line ${i + 1} (${esc(r.label)}): please enter the rate in rupees, numbers only.` };
    else if (seen.has(r.key)) rerr[i] = { l: 1, m: `Line ${i + 1}: this service is listed twice.` };
    seen.add(r.key);
  });
  for (const k of ["name", "mobile", "trades", "photo", "idtype", "idno", "iddoc", "addr"]) { const box = document.getElementById("sf_" + k); box.querySelector(".ferr")?.remove(); box.querySelectorAll("input,select,textarea,.stshot").forEach((x) => x.classList.toggle("inv", !!errs[k])); if (errs[k]) box.insertAdjacentHTML("beforeend", `<div class="ferr" role="alert">⚠ ${errs[k]}</div>`); }
  staRatesDraw(rerr);
  const n = Object.keys(errs).length + Object.keys(rerr).length;
  document.getElementById("staErrTop").innerHTML = n ? `<div class="ferr" role="alert" style="font-weight:700">⚠ Please correct the ${n} field(s) marked in red.</div>` : "";
  if (n) return document.querySelector(".modal .ferr")?.scrollIntoView({ block: "center" });
  b.disabled = true;
  const kyc = {};
  try {
    if (F.photo) kyc.photo_path = "staff:" + await UICam.upload("photo", F.photo);
    if (idTouched) Object.assign(kyc, { id_type: it[0], id_number: idn, id_doc_path: await UICam.upload("id", F.iddoc, F.iddoc.type === "application/pdf" ? "pdf" : "jpg") });
    if (F.isNew || ad !== F.hadAddr) kyc.address = ad;
  } catch (e) { b.disabled = false; return toast(e.message, "err"); }
  try { await q(sb.rpc("staff_admin_save", { p: { ...kyc, id: STA.f.id, name: v("sfN"), mobile: mob, trades: tr, note: v("sfNote"), rates: STA.f.rates.map((r) => ({ key: r.key, label: r.label.trim(), rate: String(r.rate).trim(), unit: r.unit })) } })); }
  finally { b.disabled = false; }
  document.querySelector(".modal")?.remove(); toast("Saved ✓"); await staLoad(true); go(tab);
}

// every flat link with services, amount and reason (committee only)
VIEWS.stfFlats = async (m) => {
  const d = await staLoad(), rows = d.staff.flatMap((s) => (s.flats || []).map((f) => ({ s, f }))).filter(({ s, f }) => (!STA.fl || f.unit.startsWith(STA.fl)) && (STA.st !== "above" || f.above));
  rows.sort((a, b) => a.f.unit.localeCompare(b.f.unit, "en", { numeric: true }));
  m.innerHTML = `<div class="card"><div class="row"><div><label>Block</label><select onchange="STA.fl=this.value;go('stfFlats')"><option value="">All</option>${"ABCDEFGHI".split("").map((b) => `<option ${STA.fl === b ? "selected" : ""}>${b}</option>`).join("")}</select></div>
    <div><label>Show</label><select onchange="STA.st=this.value;go('stfFlats')"><option value="">All links</option><option value="above" ${STA.st === "above" ? "selected" : ""}>Only paid above the rate</option></select></div></div>
    <p class="help">Only the committee sees services, amounts and reasons. Residents see the flat numbers and “fixed / higher rate”.</p></div>
    <div class="card"><h3>🏠 Flats and their daily help (${rows.length})</h3>${rows.length ? `<table class="btable"><thead><tr><th>Flat</th><th>Person</th><th>Services</th><th>Society rate</th><th>Paid</th><th>Reason</th></tr></thead><tbody>
      ${rows.map(({ s, f }) => `<tr><td><b>${esc(f.unit)}</b></td><td><a href="#" onclick="staOpen('${s.id}');return false">${esc(s.name)}</a><div class="muted">${(s.trades || []).map(staTr).join(", ")}</div></td>
        <td>${(f.services || []).map((k) => esc((s.rates.find((r) => r.key === k) || {}).label || k)).join(", ") || "–"}</td><td>${f.rate_total ? staRs(f.rate_total) : "–"}</td>
        <td>${f.paid != null ? staRs(f.paid) : "–"}${f.above ? ' <span class="chip pending">⬆ higher</span>' : ""}</td><td>${esc(f.reason || "")}</td></tr>`).join("")}</tbody></table>` : '<div class="empty">No links.</div>'}</div>`;
};
VIEWS.stfAtt = async (m) => {
  const d = await staLoad(), rows = d.staff.filter((s) => s.att?.months?.length);
  const months = [...new Set(rows.flatMap((s) => s.att.months.map((x) => x.m)))].sort().slice(-6);
  m.innerHTML = `<div class="card"><h3>📅 Attendance – days present per month (from gate entries) ${staInfo("A day counts once even if the person goes to several flats. The current month is not used for the average, best or weakest month.")}</h3>
    ${rows.length ? `<table class="btable"><thead><tr><th>Name</th>${months.map((x) => `<th class="r">${staMon(x)}</th>`).join("")}<th class="r">Average</th><th>Best</th><th>Weakest</th></tr></thead><tbody>
    ${rows.map((s) => `<tr><td><a href="#" onclick="staOpen('${s.id}');return false">${esc(s.name)}</a></td>${months.map((x) => `<td class="r">${s.att.months.find((y) => y.m === x)?.days ?? "–"}</td>`).join("")}
      <td class="r"><b>${s.att.avg ?? "–"}</b></td><td>${s.att.best ? `${s.att.best.days} · ${staMon(s.att.best.m)}` : "–"}</td><td>${s.att.weak ? `${s.att.weak.days} · ${staMon(s.att.weak.m)}` : "–"}</td></tr>`).join("")}</tbody></table>` : '<div class="empty">No gate entries yet.</div>'}</div>`;
};
VIEWS.stfRev = async (m) => {
  const d = await staLoad(), rows = d.staff.flatMap((s) => (s.ratings || []).map((r) => ({ s, r }))).sort((a, b) => (a.r.at < b.r.at ? 1 : -1));
  m.innerHTML = `<div class="card"><h3>⭐ Ratings and reviews (${rows.length})</h3><p class="help">Residents see the average only after ${d.cfg.min_ratings} ratings. The committee sees all ratings with the flat.</p>
    ${rows.length ? `<table class="btable"><thead><tr><th>Date</th><th>Person</th><th>Flat</th><th>Stars</th><th>Review</th></tr></thead><tbody>${rows.map(({ s, r }) => `<tr><td>${fmtDate(r.at)}</td><td>${esc(s.name)}</td><td>${esc(r.unit)}</td><td>${"★".repeat(r.stars)}${"☆".repeat(5 - r.stars)}</td><td>${esc(r.comment || "")}</td></tr>`).join("")}</tbody></table>` : '<div class="empty">No ratings yet.</div>'}</div>`;
};
VIEWS.stfSet = async (m) => {
  const d = await staLoad(true), c = d.cfg;
  m.innerHTML = `<div class="card"><h3>⚙️ Daily help settings</h3>
    <label>Ratings needed before the average is shown ${staInfo("Residents see a person's average rating only after this many members have rated. Until then they see 'Rating shown after N ratings'.")}</label><input id="stfMin" type="number" min="1" max="50" value="${c.min_ratings}" style="width:100px">
    <p class="muted">Pilot: visible to flats ${esc((c.pilot_flats || []).join(", "))}. Module ${d.module_on ? "on" : "<b>off</b>"} for residents (⚙️ Settings → 🔌 Modules on / off).</p>
    <h4>Types of work and suggested services</h4><table class="btable"><thead><tr><th>Work</th><th>Gujarati</th><th>Suggested services</th></tr></thead><tbody>${(c.trades || []).map((t) => `<tr><td>${esc(t.name)}</td><td>${esc(t.gu || "")}</td><td>${(t.services || []).map((x) => `${esc(x[1])} ${STA_UNIT[x[2]]}`).join(", ")}</td></tr>`).join("")}</tbody></table>
    <button class="btn" style="margin-top:10px" onclick="staSet(this)">Save</button></div>`;
};
async function staSet(b) {
  const n = +document.getElementById("stfMin").value; if (!(n >= 1 && n <= 50)) { document.getElementById("stfMin").classList.add("inv"); return toast("Ratings needed must be 1 to 50.", "err"); }
  b.disabled = true; try { await q(sb.rpc("staff_settings", { p: { min_ratings: n } })); toast("Saved ✓"); } finally { b.disabled = false; }
}

// ---------- module switches (super admin) ----------
const MODS_INFO = { gate: ["🚪 Gate", "Visitors, passes, daily help alerts in the residents' app. The guard app keeps working."], accounts: ["📊 Society budget", "Budget and the member's own dues in the residents' app."],
  evc: ["🔌 EV charging", "EV charger registration in Applications."], venue: ["🎉 Function booking", "Function booking of common areas (and the club house hall) in Applications."], noc: ["📄 NOC", "NOC for sale / rent in Applications."],
  residents: ["🏠 Residents core", "My flat: joining a flat, approving family / tenants, move-in / move-out (pilot flats)."],
  gov: ["🗳️ Polls & meetings", "Residents vote in polls and secret-ballot elections, see meeting notices (RSVP) and published minutes. Committee tasks and committee polls work in the admin app even when this is off. Pilot flats in Committee & polls → Settings."],
  ops: ["🏗️ Staff, vendors & assets", "Guard-phone tiles: selfie attendance for guards and society staff, and the store for the housekeeping supervisor. Vendors, purchases, assets and the store work in the admin app even when this is off."],
  parking: ["🅿️ Parking", "Residents see their vehicles, car slot and zone and ask for stickers; the guard phone gets vehicle lookup and the vehicle round. Switch off the 19:50 / 07:50 vehicle list in Daily duties when this is on."],
  groups: ["👥 Groups", "Interest groups with join / leave and group messages. Residents can suggest groups; the committee approves them."],
  classifieds: ["🛍️ Buy & sell", "Residents post things to sell, buy, give away or rent – only residents see them; posts end after 30 days; the committee removes reported posts."],
  pets: ["🐾 Pets", "Pets register with vaccinations and reminders; the guard sees a flat's pets in the vehicle / flat lookup."],
  svc: ["🧑‍🔧 Local services", "On-call electricians, plumbers, carpenters… from the Daily help directory, with residents' ratings."],
  amen: ["🏸 Amenities", "Gym, table tennis, courts and other bookable places, each with its own rules; passes charged to the maintenance account; dues over 90 days pause amenities. Pilot flats in Amenities → Settings; committee members always see it."],
  mpay: ["💳 Maintenance payments", "Bills from the app, UPI / UTR payments, receipts, late fees and the daily summary voucher in the books. Pilot flats in Maintenance → Settings; committee members always see it."],
  helpdesk: ["🛠️ Helpdesk", "Complaints and service requests: residents raise them, staff and vendors fix them with before/after photos, escalation when the time to fix passes. Pilot flats in Helpdesk → Helpdesk settings; committee members always see it."],
  board: ["📌 Notice board", "Circulars for residents of pilot flats: pinned and latest notices by category, attachments, read receipts; emergency notices ring. Pilot flats in Notices → Email & board settings."],
  docs: ["📁 Documents", "Society, block, flat-wise and personal documents for residents of pilot flats, with versions and a download log."],
  cshell: ["🧭 Committee home", "Committee side only: Home page with a to-do list, Ctrl K search and the flat profile, for the logins ticked below. Residents see no change."],
  shell: ["📱 App layout", "New home for pilot flats: bottom bar (Home · Gate · Pay · Bookings · More), Needs-you card, notification inbox, profile. Other residents keep today's home."],
  notices: ["📨 Notices", "Notices from the committee in the app, replies, and facilities on hold (function booking, EV, meal pass, gym)."],
  staff: ["🧹 Daily help & services", "Directory, rates, ratings and attendance of maids, cooks, electricians, plumbers…"] };
VIEWS.modules = async (m) => {
  const list = await q(sb.rpc("app_modules_list"));
  m.innerHTML = `<div class="card"><h3>🔌 Modules on / off for residents ${staInfo("Off: residents do not see the tile or the screens. The committee keeps its admin screens and data; the guard app is not affected. Pilot flats still apply when a module is on.")}</h3>
    <table class="btable"><thead><tr><th>Module</th><th>What residents get</th><th>Status</th><th>Last changed</th><th></th></tr></thead><tbody>
    ${list.map((x) => `<tr><td><b>${MODS_INFO[x.key]?.[0] || esc(x.key)}</b></td><td class="muted">${MODS_INFO[x.key]?.[1] || ""}</td><td>${x.enabled ? '<span class="chip approved">On</span>' : '<span class="chip rejected">Off</span>'}</td>
      <td class="muted">${x.updated_by_name ? `${esc(x.updated_by_name)} · ${fmtDateTime(x.updated_at)}` : "–"}</td>
      <td><button class="btn ${x.enabled ? "s" : "g"} xs" onclick="modSet('${x.key}',${!x.enabled},this)">${x.enabled ? "Turn off" : "Turn on"}</button></td></tr>`).join("")}</tbody></table></div>
    <div class="card" id="shCfg"></div><div class="card" id="csCfg"></div>`;
  shCfgDraw(); if (typeof csCfgDraw === "function") csCfgDraw();
};
// 📱 App layout: which flats get it, and how long the notification inbox keeps messages
async function shCfgDraw() {
  const el = document.getElementById("shCfg"); if (!el) return;
  let c; try { c = await q(sb.rpc("shell_admin_cfg")); } catch (_) { el.remove(); return; }
  el.innerHTML = `<h3>📱 App layout – pilot and inbox ${staInfo("Only these flats get the new layout when the App layout switch is on. Everyone else keeps today's home screen.")}</h3><div id="shTop"></div>
    <div class="row" style="gap:10px;flex-wrap:wrap"><div data-f style="flex:1;min-width:220px"><label for="shPi">Pilot flats <span class="req">*</span></label><input id="shPi" value="${esc((c.pilot_flats || []).join(", "))}" placeholder="E-903, A-101"></div>
      <div data-f><label for="shDy">Keep notifications (days) <span class="req">*</span> ${staInfo("Messages older than this are deleted from residents' inboxes every night.")}</label><input id="shDy" type="number" min="7" max="730" value="${c.retention_days}" style="max-width:120px"></div></div>
    <button class="btn" style="margin-top:10px" onclick="shCfgSave()">Save</button>`;
}
async function shCfgSave() {
  const pi = document.getElementById("shPi").value.split(/[,\s]+/).map((x) => x.trim().toUpperCase()).filter(Boolean), dy = Number(document.getElementById("shDy").value), bad = [];
  ["shPi", "shDy"].forEach((x) => rsErr(x, ""));
  if (!pi.length || pi.some((x) => !/^[A-Z]+-\d+$/.test(x))) { rsErr("shPi", "Write flats like E-903, A-101 or SHOP-5, separated by commas."); bad.push("shPi"); }
  if (!Number.isInteger(dy) || dy < 7 || dy > 730) { rsErr("shDy", "Enter a number of days from 7 to 730."); bad.push("shDy"); }
  if (!rsTop("shTop", bad)) return;
  try { await q(sb.rpc("shell_settings", { p: { pilot_flats: pi, retention_days: dy } })); } catch (e) { const f = { shPilot: "shPi", shDays: "shDy" }[e?.hint]; if (f) { rsErr(f, e.message); rsTop("shTop", [f]); } return; }
  toast("Saved ✓"); shCfgDraw();
}
async function modSet(k, on, b) {
  if (!on && !confirm(k === "cshell" ? "Turn off Committee home? Ticked logins go back to today's admin screen. Nothing is deleted." : `Turn off ${MODS_INFO[k]?.[0] || k} for residents? Their tile and screens disappear until you turn it on again. Data is kept.`)) return;
  b.disabled = true; try { await q(sb.rpc("app_module_set", { p_key: k, p_on: on })); toast(on ? "Turned on ✓" : "Turned off"); } finally { b.disabled = false; }
  go("modules");
}
