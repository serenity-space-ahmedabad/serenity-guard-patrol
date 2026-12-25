// Serenity Society Management — Gate (admin): live board, entry-exit register, daily help, flat members, settings
const GA = { from: "", to: "", kind: "", status: "", block: "", q: "", staffQ: "", memQ: "", memSt: "pending" };
const GA_KIND = { guest: "🧑 Guest", delivery: "🛵 Delivery", cab: "🚕 Cab", help: "🔧 Visiting help", staff: "🧹 Daily help", other: "🚶 Visitor" };
const GA_ST = { waiting: ["Waiting", "ka"], approved: ["Approved", "kg"], denied: ["Denied", "kr"], inside: ["Inside", "kg"], left: ["Left", ""], expired: ["No answer", ""], at_gate: ["Left at gate", "ka"] };
const GA_VIA = { app: "Resident (app)", call: "Phone call", pass: "Pre-approved pass", staff: "Daily help code", guard: "Guard" };
const gaDay = (d) => new Date(d).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const gaSince = (d) => { const m = Math.round((Date.now() - new Date(d)) / 60000); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
let GA_PH = {};
async function gaPhotos(root) {
  for (const el of root.querySelectorAll("[data-gph]")) {
    const p = el.dataset.gph; if (!GA_PH[p]) { GA_PH[p] = await UICam.sign(p); }
    if (GA_PH[p]) el.innerHTML = `<a href="${GA_PH[p]}" target="_blank" rel="noopener"><img src="${GA_PH[p]}" alt="" style="width:44px;height:44px;object-fit:cover;border-radius:8px"></a>`;
  }
}
const gaPh = (p) => (p ? `<span data-gph="${esc(p)}">📷</span>` : "");

// ---------- live board ----------
VIEWS.gateBoard = async (m) => {
  const b = await q(sb.rpc("gate_board"));
  const open = b.open, waiting = open.filter((v) => ["waiting", "approved", "denied", "at_gate"].includes(v.status)), inside = open.filter((v) => v.status === "inside");
  const over = inside.filter((v) => v.over), staffIn = new Set(inside.filter((v) => v.kind === "staff").map((v) => v.staff_id)).size;
  const { count: pendN } = await sb.from("gate_members").select("user_id", { count: "exact", head: true }).eq("status", "pending");
  m.innerHTML = `<div class="kpis"><div class="kpi"><div class="v">${b.counts.in_today}</div><div class="l">Entries today</div></div>
      <div class="kpi"><div class="v">${inside.filter((v) => v.kind !== "staff").length}</div><div class="l">Visitors inside now</div></div>
      <div class="kpi"><div class="v">${staffIn}</div><div class="l">Daily help inside</div></div>
      <div class="kpi ${over.length ? "kr" : ""}"><div class="v">${over.length}</div><div class="l">Over ${b.cfg.overstay_hours} h inside</div></div>
      <div class="kpi ${waiting.length ? "ka" : ""}"><div class="v">${waiting.length}</div><div class="l">Waiting at gate</div></div>
      <div class="kpi ${pendN ? "ka" : ""}" style="cursor:pointer" onclick="GA.memSt='pending';go('gateMembers')"><div class="v">${pendN || 0}</div><div class="l">New members to approve</div></div></div>
    <div class="card"><div class="ghead"><h3>🧪 Test as the guard</h3><span class="muted">Pilot flats: ${esc((b.cfg.pilot_flats || []).join(", ") || "all")} · Guards ${b.cfg.guards_enabled ? "can" : "cannot"} see the gate yet</span></div>
      <div class="row"><div><label>Type</label><select id="gtK">${Object.entries(GA_KIND).filter(([k]) => k !== "staff").map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select></div>
        <div><label>Flat</label><input id="gtF" value="${esc((b.cfg.pilot_flats || [])[0] || "")}" placeholder="E-903" style="width:90px"></div>
        <div><label>Name / company</label><input id="gtN" placeholder="Test visitor"></div>
        <button class="btn" onclick="gaTestVisit()">🔔 Ask the flat</button>
        <div><label>6-digit code</label><input id="gtC" inputmode="numeric" maxlength="6" style="width:110px"></div><button class="btn s" onclick="gaTestCode()">🔢 Use code</button></div></div>
    <div class="card"><div class="ghead"><h3>⏳ At the gate (${waiting.length})</h3><button class="btn s xs" onclick="go('gateBoard')">↻ Refresh</button></div>
      ${waiting.length ? `<table class="btable"><thead><tr><th>Visitor</th><th>Flat</th><th>Status</th><th>Since</th><th>On app</th></tr></thead><tbody>${waiting.map((v) => `<tr>
        <td>${gaPh(v.photo_path)} ${GA_KIND[v.kind]} <b>${esc(v.name || v.company || "")}</b>${v.company && v.name ? ` · ${esc(v.company)}` : ""}</td><td>${esc(v.block)}-${esc(v.flat)}</td>
        <td><span class="chip">${GA_ST[v.status][0]}</span>${v.decided_name ? ` by ${esc(v.decided_name)}` : ""}</td><td>${gaSince(v.created_at)}</td><td>${v.members || `<span style="color:var(--red)">0 – call</span>`}</td></tr>`).join("")}</tbody></table>`
        : `<p class="muted">Nobody waiting at the gate.</p>`}</div>
    <div class="card"><h3>🏠 Inside now (${inside.length})</h3>${inside.length ? `<table class="btable"><thead><tr><th>Who</th><th>Flat</th><th>In at</th><th>Inside for</th><th>Allowed by</th><th></th></tr></thead><tbody>
      ${inside.map((v) => `<tr style="${v.over ? "background:#fef2f2" : ""}"><td>${gaPh(v.photo_path)} ${GA_KIND[v.kind]} <b>${esc(v.name || v.company || "")}</b>${v.vehicle ? ` · 🚗 ${esc(v.vehicle)}` : ""}</td>
        <td>${esc(v.block)}-${esc(v.flat)}</td><td>${fmtTime(v.in_at)}</td><td>${v.over ? `<b style="color:var(--red)">${gaSince(v.in_at)}</b>` : gaSince(v.in_at)}</td>
        <td>${esc(v.decided_name || GA_VIA[v.via] || "")}</td><td><button class="btn s xs" onclick="gaOut('${v.id}')">Mark out</button></td></tr>`).join("")}</tbody></table>` : `<p class="muted">Nobody inside.</p>`}</div>`;
  gaPhotos(m);
};
async function gaTestVisit() {
  const k = document.getElementById("gtK").value, [bl, fl] = document.getElementById("gtF").value.trim().toUpperCase().split("-"), n = document.getElementById("gtN").value.trim() || "Test visitor";
  const co = ["delivery", "cab"].includes(k);
  await q(sb.rpc("gate_new_visit", { p_kind: k, p_name: co ? null : n, p_mobile: null, p_company: co ? n : null, p_vehicle: null, p_purpose: "Test", p_block: bl, p_flat: fl || "", p_photo: null }));
  toast("Request sent to the flat"); go("gateBoard");
}
async function gaTestCode() {
  const c = document.getElementById("gtC").value.trim();
  const info = await q(sb.rpc("gate_code", { p_code: c, p_use: false, p_name: null, p_vehicle: null, p_photo: null }));
  const who = info.type === "staff" ? `${info.name} (${info.kind}) – ${info.inside ? "mark OUT" : "mark IN"}` : `${info.kind} pass for ${info.block}-${info.flat}${info.name ? " – " + info.name : ""}`;
  if (!confirm(`Valid: ${who}. Use it now?`)) return;
  await q(sb.rpc("gate_code", { p_code: c, p_use: true, p_name: null, p_vehicle: null, p_photo: null })); toast("Done"); go("gateBoard");
}
async function gaOut(id) { await q(sb.rpc("gate_guard_set", { p_visit: id, p_status: "out", p_note: "Marked out by committee" })); toast("Marked out"); go("gateBoard"); }

// ---------- entry-exit register ----------
VIEWS.gateLog = async (m) => {
  if (!GA.from) { GA.to = gaDay(new Date()); GA.from = gaDay(Date.now() - 6 * 864e5); }
  let qq = sb.from("gate_visits").select(PH_COLS.gate_visits).gte("created_at", new Date(GA.from + "T00:00:00+05:30").toISOString()).lt("created_at", new Date(new Date(GA.to + "T00:00:00+05:30").getTime() + 864e5).toISOString())
    .order("created_at", { ascending: false }).limit(5000);
  if (GA.kind) qq = qq.eq("kind", GA.kind); if (GA.status) qq = qq.eq("status", GA.status); if (GA.block) qq = qq.eq("block", GA.block);
  const all = phMask(await q(qq)), s = GA.q.toLowerCase();
  const rows = all.filter((v) => !s || [v.name, v.mobile, v.company, v.vehicle, `${v.block}-${v.flat}`, v.decided_name].join(" ").toLowerCase().includes(s));
  window._gaRows = rows;
  const by = (k) => rows.filter((v) => v.kind === k).length;
  const empty = rows.filter((v) => v.kind !== "staff" && v.via !== "pass" && v.status === "expired").length;
  m.innerHTML = `<div class="card"><div class="row">
      <div><label>From</label><input type="date" value="${GA.from}" onchange="GA.from=this.value;go('gateLog')"></div><div><label>To</label><input type="date" value="${GA.to}" onchange="GA.to=this.value;go('gateLog')"></div>
      <div><label>Type</label><select onchange="GA.kind=this.value;go('gateLog')"><option value="">All</option>${Object.entries(GA_KIND).map(([k, l]) => `<option value="${k}" ${GA.kind === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
      <div><label>Status</label><select onchange="GA.status=this.value;go('gateLog')"><option value="">All</option>${Object.entries(GA_ST).map(([k, [l]]) => `<option value="${k}" ${GA.status === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
      <div><label>Block</label><select onchange="GA.block=this.value;go('gateLog')"><option value="">All</option>${"ABCDEFGHI".split("").map((b) => `<option ${GA.block === b ? "selected" : ""}>${b}</option>`).join("")}</select></div>
      <div><label>Search</label><input value="${esc(GA.q)}" placeholder="name / last 4 digits of mobile / flat / vehicle" onchange="GA.q=this.value;go('gateLog')"></div>
      <span style="flex:1"></span><button class="btn s" onclick="gaExport()">⬇️ Excel</button></div></div>
    <div class="kpis"><div class="kpi"><div class="v">${rows.length}</div><div class="l">Entries</div></div>${["guest", "delivery", "cab", "help", "staff"].map((k) => `<div class="kpi"><div class="v">${by(k)}</div><div class="l">${GA_KIND[k]}</div></div>`).join("")}
      <div class="kpi ${empty ? "ka" : ""}"><div class="v">${empty}</div><div class="l">Not answered</div></div></div>
    <div class="card">${rows.length ? `<table class="btable"><thead><tr><th>Date</th><th>Type</th><th>Visitor</th><th>Flat</th><th>Status</th><th>In</th><th>Out</th><th>Allowed by</th><th>Photo</th></tr></thead><tbody>
      ${rows.slice(0, 1000).map((v) => `<tr><td>${fmtDate(v.created_at)}</td><td>${GA_KIND[v.kind]}</td><td><b>${esc(v.name || "")}</b>${v.company ? ` ${esc(v.company)}` : ""}${v.mobile ? `<br><span class="muted">${esc(v.mobile)}</span>${phShow("visit", v.id, v.name || v.company, "super")}` : ""}${v.vehicle ? `<br>🚗 ${esc(v.vehicle)}` : ""}</td>
        <td>${esc(v.block)}-${esc(v.flat)}</td><td><span class="chip">${(GA_ST[v.status] || [v.status])[0]}</span>${v.private ? " 🤫" : ""}</td><td>${v.in_at ? fmtTime(v.in_at) : "–"}</td><td>${v.out_at ? fmtTime(v.out_at) : "–"}</td>
        <td>${esc(v.decided_name || GA_VIA[v.via] || "")}</td><td>${gaPh(v.photo_path)}</td></tr>`).join("")}</tbody></table>${rows.length > 1000 ? `<p class="muted">Showing 1,000 of ${rows.length}. Download Excel for all.</p>` : ""}`
      : `<p class="muted">No entries for these filters.</p>`}</div>`;
  gaPhotos(m);
};
async function gaExport() {
  await loadXlsx();
  const out = [["Date", "Type", "Name", "Mobile", "Company", "Vehicle", "Purpose", "Block", "Flat", "Status", "Allowed by", "How", "Requested at", "In at", "Out at", "Private", "Note"]];
  for (const v of window._gaRows || []) out.push([fmtDate(v.created_at), GA_KIND[v.kind].replace(/^\S+ /, ""), v.name || "", v.mobile || "", v.company || "", v.vehicle || "", v.purpose || "", v.block, v.flat,
    (GA_ST[v.status] || [v.status])[0], v.decided_name || "", GA_VIA[v.via] || "", fmtDateTime(v.created_at), v.in_at ? fmtDateTime(v.in_at) : "", v.out_at ? fmtDateTime(v.out_at) : "", v.private ? "Yes" : "", v.note || ""]);
  const wb = XLSX.utils.book_new(), ws = XLSX.utils.aoa_to_sheet(out); XLSX.utils.book_append_sheet(wb, ws, "Entry-exit");
  XLSX.writeFile(wb, `Gate_entry_exit_${GA.from}_to_${GA.to}.xlsx`);
}

// ---------- daily help register ----------
VIEWS.gateStaff = async (m) => {
  const monthStart = new Date(new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).slice(0, 8) + "01T00:00:00+05:30").toISOString();
  const [staff0, links, visits, dupIds] = await Promise.all([q(sb.from("gate_staff").select(PH_COLS.gate_staff).order("name")), q(sb.from("gate_staff_flats").select("*")),
    q(sb.from("gate_visits").select("staff_id, in_at, status").eq("kind", "staff").gte("created_at", monthStart).limit(20000)), q(sb.rpc("gate_staff_dups")).catch(() => [])]);
  const staff = phMask(staff0), s = GA.staffQ.toLowerCase(), dup = {};
  (dupIds || []).forEach((ids, i) => { dup["d" + i] = ids; });   // the server groups same numbers; the numbers themselves stay hidden
  const dupOf = (id) => Object.values(dup).find((a) => a.includes(id)) || [];
  const rows = staff.filter((x) => !s || [x.name, x.mobile, x.kind, x.code, links.filter((l) => l.staff_id === x.id).map((l) => `${l.block}-${l.flat}`).join(" ")].join(" ").toLowerCase().includes(s));
  window._gaStaff = { rows, links, visits };
  m.innerHTML = `<div class="card"><div class="row"><div><label>Search</label><input value="${esc(GA.staffQ)}" placeholder="name / last 4 digits of mobile / flat / code" onchange="GA.staffQ=this.value;go('gateStaff')"></div>
      <span style="flex:1"></span><button class="btn s" onclick="gaStaffExport()">⬇️ Excel (attendance this month)</button></div></div>
    <div class="kpis"><div class="kpi"><div class="v">${staff.filter((x) => x.active).length}</div><div class="l">Active daily help</div></div>
      <div class="kpi"><div class="v">${new Set(visits.filter((v) => v.status === "inside").map((v) => v.staff_id)).size}</div><div class="l">Inside now</div></div>
      <div class="kpi ${Object.values(dup).some((a) => a.length > 1) ? "ka" : ""}"><div class="v">${Object.values(dup).filter((a) => a.length > 1).length}</div><div class="l">Same mobile twice</div></div></div>
    <div class="card">${rows.length ? `<table class="btable"><thead><tr><th>Photo</th><th>Name</th><th>Work</th><th>Mobile</th><th>Code</th><th>Flats</th><th class="r">Days this month</th><th>Status</th><th></th></tr></thead><tbody>
      ${rows.map((x) => { const fl = links.filter((l) => l.staff_id === x.id), days = new Set(visits.filter((v) => v.staff_id === x.id && v.in_at).map((v) => gaDay(v.in_at))).size;
        const d2 = dupOf(x.id).length > 1;
        return `<tr><td>${gaPh(x.photo_path)}</td><td><b>${esc(x.name)}</b>${x.added_by_guard ? `<br><span class="muted">added at gate</span>` : ""}</td><td>${esc(x.kind)}</td><td>${esc(x.mobile || "")}${x.mobile ? phShow("staff", x.id, x.name, "super") : ""}${d2 ? ` <span class="chip" style="background:var(--abg)">duplicate</span>` : ""}</td>
          <td><b>${esc(x.code)}</b></td><td>${fl.map((l) => `${esc(l.block)}-${esc(l.flat)}`).join(", ") || "–"}</td><td class="r">${days}</td>
          <td>${x.active ? `<span class="chip">Active</span>` : `<span class="chip" style="background:var(--rbg)">Blocked</span>`}</td>
          <td><button class="btn s xs" onclick="gaStaffActive('${x.id}',${!x.active})">${x.active ? "Block entry" : "Allow again"}</button></td></tr>`; }).join("")}</tbody></table>` : `<p class="muted">No daily help registered yet. Guards add them at the gate, or residents add their own.</p>`}</div>`;
  gaPhotos(m);
};
async function gaStaffActive(id, on) { if (!on && !confirm("Block this person from entering? Guards will see the code as not valid.")) return; await q(sb.from("gate_staff").update({ active: on }).eq("id", id)); go("gateStaff"); }
async function gaStaffExport() {
  await loadXlsx(); const { rows, links, visits } = window._gaStaff;
  const out = [["Name", "Work", "Mobile", "Code", "Flats", "Days this month", "Dates"]];
  rows.forEach((x) => { const ds = [...new Set(visits.filter((v) => v.staff_id === x.id && v.in_at).map((v) => gaDay(v.in_at)))].sort();
    out.push([x.name, x.kind, x.mobile || "", x.code, links.filter((l) => l.staff_id === x.id).map((l) => `${l.block}-${l.flat}`).join(", "), ds.length, ds.join(", ")]); });
  const wb = XLSX.utils.book_new(), ws = XLSX.utils.aoa_to_sheet(out); XLSX.utils.book_append_sheet(wb, ws, "Daily help"); XLSX.writeFile(wb, "Gate_daily_help.xlsx");
}

// ---------- flat members (who can approve visitors) ----------
VIEWS.gateMembers = async (m) => {
  const all = phMask(await q(sb.from("gate_members").select(PH_COLS.gate_members).order("created_at", { ascending: false }))), s = GA.memQ.toLowerCase();
  const rows = all.filter((x) => (!GA.memSt || x.status === GA.memSt) && (!s || [x.name, x.mobile, `${x.block}-${x.flat}`].join(" ").toLowerCase().includes(s)));
  const flats = new Set(all.filter((x) => x.status === "approved").map((x) => `${x.block}-${x.flat}`)).size;
  m.innerHTML = `<div class="kpis"><div class="kpi ${all.some((x) => x.status === "pending") ? "ka" : ""}"><div class="v">${all.filter((x) => x.status === "pending").length}</div><div class="l">Waiting for approval</div></div>
      <div class="kpi"><div class="v">${all.filter((x) => x.status === "approved").length}</div><div class="l">Approved members</div></div><div class="kpi"><div class="v">${flats}</div><div class="l">Flats on the gate app</div></div></div>
    <div class="card"><p class="help">Residents ask to join their flat from the app. Approve the first member of each flat here; after that, family members of the same flat can approve each other. Check the name against the society register before approving.</p>
      <div class="row"><div><label>Show</label><select onchange="GA.memSt=this.value;go('gateMembers')">${[["pending", "Waiting for approval"], ["approved", "Approved"], ["rejected", "Rejected"], ["", "All"]].map(([k, l]) => `<option value="${k}" ${GA.memSt === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
      <div><label>Search</label><input value="${esc(GA.memQ)}" placeholder="name / last 4 digits of mobile / flat" onchange="GA.memQ=this.value;go('gateMembers')"></div></div></div>
    <div class="card">${rows.length ? `<table class="btable"><thead><tr><th>Flat</th><th>Name</th><th>Role</th><th>Mobile</th><th>Asked on</th><th>Status</th><th></th></tr></thead><tbody>
      ${rows.map((x) => `<tr><td><b>${esc(x.block)}-${esc(x.flat)}</b></td><td>${esc(x.name)}</td><td>${esc(x.role)}</td><td>${esc(x.mobile || "")}${x.mobile ? phShow("member", x.user_id, x.name, "super") : ""}</td><td>${fmtDate(x.created_at)}</td><td><span class="chip">${esc(x.status)}</span></td>
        <td class="gact">${x.status !== "approved" ? `<button class="btn xs" onclick="gaMember('${x.user_id}','approved')">✅ Approve</button>` : ""}${x.status === "pending" ? ` <button class="btn s xs" onclick="gaMember('${x.user_id}','rejected')">Reject</button>` : ""}
          ${x.status === "approved" ? `<button class="btn s xs" onclick="gaMember('${x.user_id}','removed')">Remove</button>` : ""}</td></tr>`).join("")}</tbody></table>` : `<p class="muted">No members here.</p>`}</div>`;
};
async function gaMember(u, st) { if (st === "removed" && !confirm("Remove this member from the flat? They will stop getting gate requests.")) return; await q(sb.rpc("gate_member_decide", { p_user: u, p_status: st })); toast("Saved"); go("gateMembers"); }

// ---------- settings ----------
VIEWS.gateSettings = async (m) => {
  const c = await q(sb.from("gate_config").select("*").eq("id", 1).single());
  const sel = (id, v, opts) => `<select id="${id}">${opts.map(([k, l]) => `<option value="${k}" ${String(v) === String(k) ? "selected" : ""}>${l}</option>`).join("")}</select>`;
  const ph = [["required", "Required"], ["optional", "Optional"], ["off", "Off"]], yn = [["true", "Yes"], ["false", "No"]];
  m.innerHTML = `<div class="card"><h3>🚪 Gate rules</h3><div class="fgrid">
      <div><label>Visitor photo (guest / service)</label>${sel("gcPG", c.photo_guest, ph)}</div><div><label>Delivery / cab photo</label>${sel("gcPD", c.photo_delivery, ph)}</div>
      <div><label>Daily help photo at entry</label>${sel("gcPS", c.photo_staff, ph)}</div><div><label>Overstay alert after (hours)</label><input id="gcO" type="number" min="0.5" max="48" step="0.5" value="${c.overstay_hours}"></div>
      <div><label>Show "Call the flat" after (seconds)</label><input id="gcC" type="number" min="10" max="600" value="${c.call_after_sec}"></div><div><label>Unanswered request closes after (minutes)</label><input id="gcW" type="number" min="5" max="240" value="${c.wait_expire_min}"></div>
      <div><label>"Leave at gate" for deliveries</label>${sel("gcL", c.allow_leave_at_gate, yn)}</div><div><label>Tell the flat when daily help comes in</label>${sel("gcN", c.notify_staff_entry, yn)}</div>
      <div><label>Residents can add their own daily help</label>${sel("gcR", c.resident_can_add_staff, yn)}</div><div><label>New members need approval</label>${sel("gcM", c.members_need_approval, yn)}</div></div>
    <div class="fgrid" style="margin-top:10px"><div><label>Test flats (empty = all flats)</label><input id="gcPF" style="width:100%" value="${esc((c.pilot_flats || []).join(", "))}" placeholder="E-903, A-101"></div>
      <div><label>Guards see the Gate screen</label>${sel("gcGE", c.guards_enabled, yn)}</div></div>
    <label>Delivery companies (comma separated)</label><input id="gcDC" style="width:100%" value="${esc((c.delivery_companies || []).join(", "))}">
    <label>Cab companies</label><input id="gcCC" style="width:100%" value="${esc((c.cab_companies || []).join(", "))}">
    <label>Visiting help types</label><input id="gcHC" style="width:100%" value="${esc((c.help_categories || []).join(", "))}">
    <label>Daily help work types</label><input id="gcSK" style="width:100%" value="${esc((c.staff_kinds || []).join(", "))}">
    <button class="btn" style="margin-top:14px" onclick="gaSaveCfg()">💾 Save gate rules</button></div>`;
};
async function gaSaveCfg() {
  const v = (id) => document.getElementById(id).value, list = (id) => v(id).split(",").map((x) => x.trim()).filter(Boolean);
  const cur = await q(sb.from("gate_config").select("photo_rules").eq("id", 1).single());   // keep the per-type rules (Entry rules tab) in step
  await q(sb.from("gate_config").update({ photo_rules: { ...(cur.photo_rules || {}), guest: v("gcPG"), help: v("gcPG"), delivery: v("gcPD"), cab: v("gcPD") }, photo_guest: v("gcPG"), photo_delivery: v("gcPD"), photo_staff: v("gcPS"), overstay_hours: Number(v("gcO")) || 3, call_after_sec: Number(v("gcC")) || 60,
    wait_expire_min: Number(v("gcW")) || 30, allow_leave_at_gate: v("gcL") === "true", notify_staff_entry: v("gcN") === "true", resident_can_add_staff: v("gcR") === "true",
    members_need_approval: v("gcM") === "true", pilot_flats: list("gcPF").map((x) => x.toUpperCase()), guards_enabled: v("gcGE") === "true", delivery_companies: list("gcDC"), cab_companies: list("gcCC"), help_categories: list("gcHC"), staff_kinds: list("gcSK"), updated_at: new Date().toISOString() }).eq("id", 1));
  toast("Gate rules saved"); go("gateSettings");
}
