// Serenity Society Management — Flats & residents (committee). One record per unit: people, tenancy, vehicles,
// emergency contacts, linked modules and history. Merge report of the records brought in from every module.
const RS = { d: null, at: 0, q: "", bl: "", ty: "", st: "", jn: "", sort: "unit", dir: 1, page: 0, cur: null, tabp: "people", ten: null, veh: null, vq: "" };
const RS_ST = { owner: ["Owner-occupied", "approved"], rented: ["Rented", "info"], vacant: ["Vacant", ""], renovation: ["Under renovation", "pending"] };
const RS_VT = { car: "🚗 Car", bike: "🏍️ Bike", scooter: "🛵 Scooter", cycle: "🚲 Cycle", ev_car: "🔌 EV car", ev_bike: "🔌 EV two-wheeler", other: "Other" };
const RS_REL = ["Self", "Spouse", "Son", "Daughter", "Father", "Mother", "Brother", "Sister", "Co-owner", "Tenant", "Other"];
const RS_LINK = { login: "📱 App login", dues: "📊 Dues", gate: "🚪 Gate", hall: "🎉 Functions", ev: "🔌 EV", noc: "📄 NOC", meal: "🍽️ Meal Pass", events: "🏆 Events", notices: "📨 Notices" };
const rsI = (t) => (typeof UIInfo !== "undefined" ? UIInfo.i(t) : "");
const rsR = '<span class="req" title="Required">*</span>';
const rsChip = (txt, k) => `<span class="chip ${k || ""}">${txt}</span>`;
// numbers arrive hidden (xxxxxx1234); admins who can change Flats & residents may show one with a reason (logged)
const rsMask = (m) => (m ? esc(/^x/.test(String(m)) ? m : "xxxxxx" + String(m).slice(-4)) : "–");
// a block representative changes things only in their own block (views all)
const rsInBlock = (b) => !MYROLE?.block || MYROLE?.is_super || String(b || "").toUpperCase() === MYROLE.block;
const rsShow = (kind, id, label, blk) => (canEditMod("residents") && rsInBlock(blk ?? RS.cur?.block) && typeof rlReveal === "function" ? ` <button class="btn s xs" data-ro="ok" aria-label="Show number of ${esc(label)}" onclick="rlReveal('${kind}','${esc(id)}','${esc(String(label).replace(/'/g, ""))}')">👁 Show</button>` : "");
async function rsLoad(force) { if (force || !RS.d || Date.now() - RS.at > 20000) { RS.d = await q(sb.rpc("res_admin_flats")); RS.at = Date.now(); } return RS.d; }
function rsErr(id, msg) { const el = document.getElementById(id), box = el?.closest("[data-f]") || el?.parentElement; if (!box) return; box.querySelector(".ferr")?.remove(); el.classList.toggle("inv", !!msg); if (msg) box.insertAdjacentHTML("beforeend", `<div class="ferr" role="alert">⚠ ${msg}</div>`); }
function rsTop(id, bad) { const t = document.getElementById(id); if (t) t.innerHTML = bad.length ? `<div class="ferr" role="alert" style="font-weight:700">⚠ Please correct the ${bad.length} field(s) marked in red.</div>` : ""; if (bad.length) document.getElementById(bad[0])?.focus(); return !bad.length; }
// server errors land on the matching field when the hint names one
const RS_HINT = { rsName: "rpN", rsRole: "rpRo", rsRelation: "rpRe", rsMobile: "rpM", rsEmail: "rpE", rsDob: "rpD", rsMoveIn: "rpMi", rsPrimary: "rpRo", rsStart: "rtS", rsEnd: "rtE", rsTenants: "rtT", rsOverlap: "rtS", rsFile: "rtA", rsVType: "rvT", rsVNo: "rvN", rsVDup: "rvN", rsEmerg: "reN1", rsReason: "rlR", rsMoveOut: "rlD" };
async function rsCall(name, args, topId) {
  try { return await q(sb.rpc(name, args)); }
  catch (e) { const id = RS_HINT[e?.hint]; if (id && document.getElementById(id)) { rsErr(id, e.message); rsTop(topId, [id]); } throw e; }
}
async function rsUpload(input) {
  const f = input?.files?.[0]; if (!f) return null;
  if (f.size > 5242880) throw new Error(`${f.name} is larger than 5 MB – please attach a smaller file.`);
  if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(f.type)) throw new Error(`${f.name}: only photos (JPG, PNG) or PDF can be attached.`);
  const { data: { user } } = await sb.auth.getUser(), path = `${user.id}/${crypto.randomUUID()}-${f.name.replace(/[^\w.\-]+/g, "_").slice(-50)}`;
  const { error } = await sb.storage.from("residents").upload(path, f, { contentType: f.type });
  if (error) throw new Error(`${f.name} did not upload – please check the internet and try again.`);
  return path;
}
async function rsOpenFile(p) { const { data } = await sb.storage.from("residents").createSignedUrl(p, 300); if (!data?.signedUrl) return toast("Could not open the file – please try again.", "err"); window.open(data.signedUrl, "_blank", "noopener"); }

// ---------- flats list (search, filter chips, count, sortable columns, paging, export) ----------
VIEWS.rsFlats = async (m) => {
  const d = await rsLoad(), t = RS.q.trim().toLowerCase();
  let rows = d.units.filter((u) => (!RS.bl || u.block === RS.bl) && (!RS.ty || u.type === RS.ty) && (!RS.st || u.status === RS.st)
    && (!RS.jn || (RS.jn === "none" ? !u.owners && !u.tenants && !u.family : RS.jn === "joined" ? u.joined > 0 : RS.jn === "notjoined" ? (u.owners + u.tenants + u.family) > 0 && !u.joined : RS.jn === "confirm" ? u.to_confirm > 0 : RS.jn === "ending" ? u.tenancy_end && u.tenancy_end <= new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10) : true))
    && (!t || `${u.unit} ${u.owner || ""}`.toLowerCase().includes(t)));
  const key = { unit: (u) => (u.block === "SHOP" ? "ZZ" : u.block) + String(u.flat).padStart(5, "0"), owner: (u) => (u.owner || "~").toLowerCase(), people: (u) => u.owners + u.tenants + u.family, joined: (u) => u.joined, status: (u) => u.status }[RS.sort];
  rows.sort((a, b) => (key(a) < key(b) ? -RS.dir : key(a) > key(b) ? RS.dir : 0));
  RS.rows = rows; const per = 50, pages = Math.max(1, Math.ceil(rows.length / per)); RS.page = Math.min(RS.page, pages - 1);
  const all = d.units, withP = all.filter((u) => u.owners + u.tenants + u.family > 0), joined = all.filter((u) => u.joined > 0);
  const chip = (k, v, l) => `<button class="chipbtn ${RS[k] === v ? "on" : ""}" aria-pressed="${RS[k] === v}" onclick="RS.${k}=RS.${k}==='${v}'?'':'${v}';RS.page=0;go('rsFlats')">${l}</button>`;
  const th = (k, l) => `<th><button class="thsort" onclick="RS.dir=RS.sort==='${k}'?-RS.dir:1;RS.sort='${k}';go('rsFlats')" aria-label="Sort by ${l}">${l}${RS.sort === k ? (RS.dir > 0 ? " ▲" : " ▼") : ""}</button></th>`;
  m.innerHTML = `${d.module_on ? "" : '<div class="card" style="border:2px solid #f59e0b"><b>⚠ Residents core is switched off for residents.</b> Committee screens still work.</div>'}
    <div class="kpis"><div class="kpi"><div class="v">${all.length}</div><div class="l">Units (${all.filter((u) => u.type === "Shop").length} shops)</div></div>
      <div class="kpi"><div class="v">${withP.length}</div><div class="l">Units with people</div></div><div class="kpi"><div class="v">${Math.round((joined.length / all.length) * 100)}%</div><div class="l">Units joined the app (${joined.length})</div></div>
      <div class="kpi" style="cursor:pointer" onclick="go('rsMerge')"><div class="v">${d.issues}</div><div class="l">Merge items to check</div></div></div>
    <div class="card"><div class="row" style="align-items:flex-end;flex-wrap:wrap">
      <div style="flex:1;min-width:200px"><label>Search</label><input value="${esc(RS.q)}" placeholder="Flat (E-903) or name" oninput="clearTimeout(RS.qt);RS.qt=setTimeout(()=>{RS.q=this.value;RS.page=0;go('rsFlats')},300)" aria-label="Search flats"></div>
      <div><label>Block</label><select onchange="RS.bl=this.value;RS.page=0;go('rsFlats')"><option value="">All</option>${[..."ABCDEFGHI", "SHOP"].map((b) => `<option value="${b}" ${RS.bl === b ? "selected" : ""}>${b === "SHOP" ? "Shops" : b}</option>`).join("")}</select></div>
      <button class="btn s" data-ro="ok" onclick="rsXl()">📊 Excel</button><button class="btn s" data-ro="ok" onclick="rsPdf()">🖨️ PDF</button></div>
      <div class="chipsrow" role="group" aria-label="Filters">${chip("ty", "2 BHK", "2 BHK")}${chip("ty", "3 BHK", "3 BHK")}${chip("ty", "Shop", "Shops")}<span class="sep"></span>
        ${Object.entries(RS_ST).map(([k, [l]]) => chip("st", k, l)).join("")}<span class="sep"></span>${chip("jn", "joined", "Joined the app")}${chip("jn", "notjoined", "Not yet joined")}${chip("jn", "none", "No one recorded")}${chip("jn", "confirm", "Role to confirm")}${chip("jn", "ending", "Agreement ends ≤ 30 days")}</div>
      <p class="muted" style="margin:6px 0 0">${rows.length} of ${all.length} units</p></div>
    <div class="card">${rows.length ? `<table class="btable"><thead><tr>${th("unit", "Unit")}<th>Type</th>${th("status", "Status")}${th("owner", "Primary owner")}${th("people", "People")}${th("joined", "Joined")}<th>Tenancy ends</th><th>Vehicles</th><th></th></tr></thead><tbody>
      ${rows.slice(RS.page * per, RS.page * per + per).map((u) => `<tr><td><b>${esc(u.unit)}</b></td><td>${esc(u.type)}</td><td>${rsChip(RS_ST[u.status]?.[0] || u.status, RS_ST[u.status]?.[1])}</td>
        <td>${u.owner ? esc(u.owner) : '<span class="muted">–</span>'}</td><td>${u.owners ? `${u.owners} owner` : ""}${u.tenants ? ` · ${u.tenants} tenant` : ""}${u.family ? ` · ${u.family} family` : ""}${!u.owners && !u.tenants && !u.family ? '<span class="muted">none</span>' : ""}${u.to_confirm ? ` ${rsChip("⚠ " + u.to_confirm + " to confirm", "pending")}` : ""}</td>
        <td>${u.joined ? rsChip("📱 " + u.joined, "approved") : rsChip("not yet", "")}</td><td>${u.tenancy_end ? fmtDate(u.tenancy_end) : "–"}</td><td>${u.vehicles || "–"}</td>
        <td><button class="btn s xs" data-ro="ok" onclick="rsOpen('${esc(u.unit)}')">Open</button></td></tr>`).join("")}</tbody></table>
      ${pages > 1 ? `<div class="row" style="justify-content:center;margin-top:8px"><button class="btn s xs" ${RS.page ? "" : "disabled"} onclick="RS.page--;go('rsFlats')">‹ Previous</button><span class="muted" style="align-self:center">Page ${RS.page + 1} of ${pages}</span><button class="btn s xs" ${RS.page < pages - 1 ? "" : "disabled"} onclick="RS.page++;go('rsFlats')">Next ›</button></div>` : ""}`
      : '<div class="empty">No unit matches. Clear a filter or change the search.</div>'}</div>`;
};
function rsXl() { csv(`flats-residents-${new Date().toISOString().slice(0, 10)}.csv`, [["Unit", "Type", "Status", "Primary owner", "Owners", "Tenants", "Family", "Joined the app", "Role to confirm", "Tenancy ends", "Vehicles"], ...RS.rows.map((u) => [u.unit, u.type, RS_ST[u.status]?.[0] || u.status, u.owner || "", u.owners, u.tenants, u.family, u.joined, u.to_confirm, u.tenancy_end || "", u.vehicles])]); }
function rsPdf() {
  const w = window.open("", "_blank"); if (!w) return toast("Please allow pop-ups to print.", "err");
  w.document.write(`<!doctype html><title>Flats & residents</title><style>body{font:11px system-ui,sans-serif;margin:12mm}h1{font-size:15px;color:#1f3864}table{width:100%;border-collapse:collapse}th,td{border:1px solid #999;padding:3px 6px;text-align:left}th{background:#eef2f7}@page{size:A4;margin:10mm}</style>
    <h1>Serenity Space · Flats & residents</h1><p>Printed ${fmtDateTime(new Date().toISOString())} · ${RS.rows.length} units</p><table><thead><tr><th>Unit</th><th>Type</th><th>Status</th><th>Primary owner</th><th>People</th><th>Joined</th></tr></thead><tbody>
    ${RS.rows.map((u) => `<tr><td>${esc(u.unit)}</td><td>${esc(u.type)}</td><td>${esc(RS_ST[u.status]?.[0] || u.status)}</td><td>${esc(u.owner || "")}</td><td>${u.owners + u.tenants + u.family}</td><td>${u.joined}</td></tr>`).join("")}</tbody></table><script>print()<\/script>`);
  w.document.close();
}

// ---------- flat profile (detail drawer) ----------
async function rsOpen(unit, tabName) {
  RS.cur = await q(sb.rpc("res_admin_flat", { p_unit: unit })); if (tabName) RS.tabp = tabName;
  document.querySelector(".modal.rsd")?.remove(); const el = modal(`<div id="rsDraw"></div>`); el.classList.add("rsd"); rsDraw();
}
function rsDraw() {
  const f = RS.cur, ed = canEditMod("residents") && rsInBlock(f.block), P = f.people.filter((p) => p.status !== "left"), left = f.people.filter((p) => p.status === "left");
  const tabs = [["people", `👥 People (${P.length})`], ["tenancy", `📄 Tenancy (${f.tenancies.filter((t) => t.status === "active").length})`], ["vehicles", `🚗 Vehicles (${f.vehicles.filter((v) => v.active).length})`], ["emergency", `🆘 Emergency (${f.emergency.length})`], ["history", "🕘 History"]];
  const person = (p) => `<div class="rsp ${p.status === "left" ? "left" : ""}"><div class="rspa">${p.photo_path ? "🖼️" : p.role === "tenant" ? "🔑" : p.role === "family" ? "👪" : p.role === "owner" ? "🏠" : "❔"}</div>
    <div style="flex:1;min-width:0"><b>${esc(p.name)}</b> ${p.is_primary ? rsChip("★ Primary", "approved") : ""} ${p.role ? rsChip(rsRoleTxt(p), p.role === "tenant" ? "info" : "") : rsChip("⚠ Role to confirm", "pending")}
      ${p.status === "not_joined" ? rsChip("Not yet joined", "") : p.status === "left" ? rsChip("Left " + fmtDate(p.move_out), "") : rsChip("📱 Joined", "approved")}
      <div class="muted">${esc(p.relation || "–")} · ${rsMask(p.mobile)}${p.has_mobile ? rsShow("person", p.id, p.name) : ""}${p.email ? " · " + esc(p.email) : ""}${p.move_in ? " · moved in " + fmtDate(p.move_in) : ""}${p.dob ? " · born " + fmtDate(p.dob) : ""}</div>
      ${Object.keys(p.links || {}).length ? `<div class="rslinks" aria-label="Linked modules">${Object.entries(p.links).map(([k, v]) => `<span class="chip info">${RS_LINK[k] || k}${v === true ? "" : ` ${esc(v)}`}</span>`).join("")}</div>` : ""}
      <div class="muted" style="font-size:12px">From: ${esc(String(p.source).replace(/\+/g, " + "))}</div></div>
    ${ed && p.status !== "left" ? `<div class="row" style="flex-direction:column;gap:4px"><button class="btn s xs" onclick="rsPersonForm('${p.id}')">✏️ Edit</button><button class="btn s xs" onclick="rsLeaveForm('${p.id}')">Moved out</button></div>` : ""}</div>`;
  const body = {
    people: `${f.issues.length ? `<div class="card" style="border:1.5px solid #f59e0b">${f.issues.map((i) => `<div>⚠ ${esc(i.name || "")}: ${esc(i.issue)}</div>`).join("")}</div>` : ""}
      ${P.map(person).join("") || '<div class="empty">No one recorded yet. Add the owner below.</div>'}
      ${ed ? `<button class="btn" onclick="rsPersonForm('')">➕ Add person</button>` : ""}
      ${left.length ? `<details style="margin-top:10px"><summary>Earlier residents (${left.length})</summary>${left.map(person).join("")}</details>` : ""}
      ${f.daily_help.length ? `<p class="muted" style="margin-top:10px">🧹 Daily help: ${f.daily_help.map((h) => esc(h.name + " (" + h.kind + ")")).join(", ")}</p>` : ""}`,
    tenancy: `${f.tenancies.map((t) => `<div class="rsp"><div class="rspa">📄</div><div style="flex:1"><b>${fmtDate(t.start_on)} → ${fmtDate(t.end_on)}</b> ${t.status === "active" ? rsChip(t.end_on <= new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10) ? "Ends soon" : "Active", t.end_on <= new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10) ? "rejected" : "approved") : rsChip("Ended " + fmtDate(t.ended_on), "")}
        <div class="muted">Tenants: ${esc(t.tenant_names || "–")}${t.rent ? ` · rent ₹${Number(t.rent).toLocaleString("en-IN")}` : ""}${t.reminded_at ? " · reminder sent " + fmtDate(t.reminded_at) : ""}${t.end_note ? " · " + esc(t.end_note) : ""}</div>
        <div class="row" style="margin-top:4px">${t.agreement_path ? `<button class="btn s xs" data-ro="ok" onclick="rsOpenFile('${esc(t.agreement_path)}')">📎 Agreement</button>` : rsChip("No agreement uploaded", "pending")} ${t.police_path ? `<button class="btn s xs" data-ro="ok" onclick="rsOpenFile('${esc(t.police_path)}')">📎 Police verification</button>` : rsChip("No police verification", "pending")}</div></div>
        ${ed && t.status === "active" ? `<div class="row" style="flex-direction:column;gap:4px"><button class="btn s xs" onclick="rsTenForm('${t.id}')">✏️ Edit</button><button class="btn s xs" onclick="rsTenEndForm('${t.id}')">End</button></div>` : ""}</div>`).join("") || '<div class="empty">No rent agreement recorded.</div>'}
      ${ed ? `<button class="btn" onclick="rsTenForm('')">➕ Add rent agreement</button>` : ""}`,
    vehicles: `${f.vehicles.filter((v) => v.active).map((v) => `<div class="rsp"><div class="rspa">${(RS_VT[v.type] || "🚗").split(" ")[0]}</div><div style="flex:1"><b class="mono">${esc(v.number)}</b> · ${RS_VT[v.type] || v.type}<div class="muted">${v.person ? esc(v.person) + " · " : ""}${v.sticker ? "sticker " + esc(v.sticker) + " · " : ""}${v.rfid ? "RFID " + esc(v.rfid) + " · " : ""}${v.slot ? "slot " + esc(v.slot) : ""}</div></div>
        ${ed ? `<div class="row" style="flex-direction:column;gap:4px"><button class="btn s xs" onclick="rsVehForm('${v.id}')">✏️ Edit</button><button class="btn s xs" onclick="rsVehDel('${v.id}','${esc(v.number)}')">Remove</button></div>` : ""}</div>`).join("") || '<div class="empty">No vehicle recorded.</div>'}
      ${ed ? `<button class="btn" onclick="rsVehForm('')">➕ Add vehicle</button>` : ""}`,
    emergency: `<div id="reTop"></div>${[1, 2, 3].map((i) => { const e = f.emergency.find((x) => x.ord === i) || {}; return `<div class="row" data-f><input id="reN${i}" placeholder="Name" value="${esc(e.name || "")}" ${ed ? "" : "disabled"}><input id="reR${i}" placeholder="Relation" value="${esc(e.relation || "")}" ${ed ? "" : "disabled"}><input id="reM${i}" inputmode="tel" placeholder="Mobile" aria-label="Mobile of contact ${i}" value="${esc(e.mobile || "")}" ${ed ? "" : "disabled"}>${e.ref ? rsShow("emergency", e.ref, e.name) : ""}</div>`; }).join("")}
      ${f.emergency.length ? `<p class="muted" style="font-size:12.5px">Numbers are hidden. Leave a hidden number as it is to keep it; type a new one to change it.</p>` : ""}
      ${ed ? `<button class="btn" onclick="rsEmSave(this)">Save emergency contacts</button>` : ""}`,
    history: `${f.dues ? `<p class="muted">📊 Dues from the latest statement: ${f.dues.out != null ? "₹" + Number(f.dues.out).toLocaleString("en-IN") : "–"}${f.dues.days ? ` · ${f.dues.days} days overdue` : ""}</p>` : ""}
      ${f.log.map((l) => `<div class="muted" style="font-size:13px;border-top:1px solid var(--line,#e7e5e4);padding:4px 0">${fmtDateTime(l.at)} · ${esc(l.by_name || "")} · <b>${esc(l.action)}</b>${l.note ? " – " + esc(l.note) : ""}</div>`).join("") || '<p class="muted">No history yet.</p>'}`,
  }[RS.tabp];
  document.getElementById("rsDraw").innerHTML = `<div class="crumb">🏠 Flats & residents › <b>${esc(f.unit)}</b></div>
    <div class="row" style="align-items:center"><h3 style="margin:0;flex:1">${esc(f.unit)} · ${esc(f.type)} ${rsChip(RS_ST[f.status]?.[0] || f.status, RS_ST[f.status]?.[1])}</h3>
      ${ed ? `<select aria-label="Flat status" onchange="rsStatus(this.value)">${Object.entries(RS_ST).map(([k, [l]]) => `<option value="${k}" ${f.status === k ? "selected" : ""}>${l}</option>`).join("")}</select>` : ""}<button class="btn s xs" data-ro="ok" onclick="this.closest('.modal').remove()" aria-label="Close">✕</button></div>
    <div class="rstabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" aria-selected="${RS.tabp === k}" class="${RS.tabp === k ? "on" : ""}" onclick="RS.tabp='${k}';rsDraw()">${l}</button>`).join("")}</div>
    <div id="rsBody">${body}</div><div id="rsForm"></div>`;
}
const rsRefresh = async (t) => { RS.cur = await q(sb.rpc("res_admin_flat", { p_unit: RS.cur.unit })); if (t) RS.tabp = t; rsDraw(); RS.at = 0; };
async function rsStatus(v) {
  const prev = RS.cur.status; await q(sb.rpc("res_admin_unit_save", { p: { unit: RS.cur.unit, status: v, note: RS.cur.note } }));
  rsRefresh(); rsUndo(`Status set to ${RS_ST[v][0]}`, async () => { await q(sb.rpc("res_admin_unit_save", { p: { unit: RS.cur.unit, status: prev, note: RS.cur.note } })); rsRefresh(); });
}
// undo toast for reversible actions
function rsUndo(msg, fn) {
  document.querySelector(".undotoast")?.remove();
  const t = document.createElement("div"); t.className = "undotoast"; t.setAttribute("role", "status"); t.innerHTML = `${esc(msg)} <button class="btn s xs">Undo</button>`;
  t.querySelector("button").onclick = async () => { t.remove(); await fn(); toast("Undone"); };
  document.body.appendChild(t); setTimeout(() => t.remove(), 7000);
}
function rsPersonForm(id) {
  const p = RS.cur.people.find((x) => x.id === id) || { role: "", relation: "", is_primary: false };
  document.getElementById("rsForm").innerHTML = `<div class="card" style="margin-top:10px"><h4 style="margin-top:0">${id ? "✏️ Edit " + esc(p.name) : "➕ Add person to " + esc(RS.cur.unit)}</h4><p class="muted" style="margin:0 0 6px">${rsR} = required</p><div id="rpTop"></div>
    <div class="row"><div data-f style="flex:1;min-width:180px"><label>Full name ${rsR}</label><input id="rpN" value="${esc(p.name || "")}" maxlength="80"></div>
      <div data-f><label>Role ${rsR} ${rsI("Owner: owns the flat (one owner is the primary contact). Tenant: lives on rent – add the agreement in Tenancy. Family: lives with the owner or tenant.")}</label><select id="rpRo"><option value="">Choose…</option>${["owner", "tenant", "family"].map((r) => `<option value="${r}" ${p.role === r ? "selected" : ""}>${r[0].toUpperCase() + r.slice(1)}</option>`).join("")}</select></div>
      <div data-f><label>Relation ${rsR}</label><input id="rpRe" list="rpRel" value="${esc(p.relation || "")}"><datalist id="rpRel">${RS_REL.map((r) => `<option>${r}</option>`).join("")}</datalist></div></div>
    <div class="row"><div data-f><label>Mobile ${p.status === "not_joined" && !p.mobile || p.has_mobile ? "" : rsR} ${p.has_mobile ? rsI("The number is hidden for privacy. Leave this box empty to keep it, or type a new 10-digit number to change it.") : ""}</label><input id="rpM" inputmode="tel" maxlength="16" value="" placeholder="${p.has_mobile ? "Unchanged (" + esc(p.mobile) + ")" : "10-digit mobile"}"></div><div data-f><label>Email</label><input id="rpE" type="email" value="${esc(p.email || "")}"></div>
      <div data-f><label>Date of birth</label><input id="rpD" type="date" value="${esc(p.dob || "")}"></div><div data-f><label>Move-in date</label><input id="rpMi" type="date" value="${esc(p.move_in || "")}"></div></div>
    <div class="row"><div data-f><label>Photo</label><input id="rpP" type="file" accept="image/jpeg,image/png,image/webp"></div>
      <label style="display:flex;gap:6px;align-items:center;font-weight:500"><input type="checkbox" id="rpPr" ${p.is_primary ? "checked" : ""}> Primary contact (owner only) ${rsI("The primary owner gets notices and approves tenant / family sign-ups. Only one per flat.")}</label></div>
    <div class="row" style="margin-top:8px"><button class="btn" onclick="rsPersonSave('${id}',this)">Save</button><button class="btn s" onclick="document.getElementById('rsForm').innerHTML=''">Cancel</button></div></div>`;
  document.getElementById("rpN").focus();
}
async function rsPersonSave(id, b) {
  const v = (x) => document.getElementById(x).value.trim(), p = RS.cur.people.find((x) => x.id === id) || {}, bad = [], mob = v("rpM").replace(/^(\+?91)|[^0-9]/g, "");
  ["rpN", "rpRo", "rpRe", "rpM", "rpE", "rpD", "rpMi", "rpP"].forEach((x) => rsErr(x, ""));
  if (v("rpN").length < 2) { rsErr("rpN", "Please enter the full name (at least 2 letters)."); bad.push("rpN"); }
  if (!v("rpRo")) { rsErr("rpRo", "Please choose owner, tenant or family member."); bad.push("rpRo"); }
  if (v("rpRe").length < 2) { rsErr("rpRe", "Please choose the relation (e.g. Self, Spouse, Son, Co-owner)."); bad.push("rpRe"); }
  if (!((p.status === "not_joined" || p.has_mobile) && !mob) && !/^[6-9]\d{9}$/.test(mob)) { rsErr("rpM", "Please enter a 10-digit mobile number starting with 6, 7, 8 or 9."); bad.push("rpM"); }
  if (v("rpE") && !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(v("rpE"))) { rsErr("rpE", "Please check the email address (e.g. name@gmail.com)."); bad.push("rpE"); }
  if (v("rpD") && v("rpD") > new Date().toISOString().slice(0, 10)) { rsErr("rpD", "Date of birth cannot be in the future."); bad.push("rpD"); }
  if (document.getElementById("rpPr").checked && v("rpRo") !== "owner") { rsErr("rpRo", "Only an owner can be the primary contact."); bad.push("rpRo"); }
  if (!rsTop("rpTop", bad)) return;
  b.disabled = true;
  try {
    let photo = null; try { photo = await rsUpload(document.getElementById("rpP")); } catch (e) { rsErr("rpP", e.message); return rsTop("rpTop", ["rpP"]); }
    await rsCall("res_admin_person_save", { p: { id: id || null, unit: RS.cur.unit, name: v("rpN"), role: v("rpRo"), relation: v("rpRe"), mobile: mob, email: v("rpE"), dob: v("rpD"), move_in: v("rpMi"), photo_path: photo, is_primary: document.getElementById("rpPr").checked, status: p.status } }, "rpTop");
    toast("Saved ✓"); rsRefresh("people");
  } catch (_) { /* shown on the field */ } finally { b.disabled = false; }
}
function rsLeaveForm(id) {
  const p = RS.cur.people.find((x) => x.id === id);
  document.getElementById("rsForm").innerHTML = `<div class="card" style="margin-top:10px"><h4 style="margin-top:0">🚪 ${esc(p.name)} moved out ${rsI("The person stays in the flat's history (tenant history is kept). Their app access to this flat ends.")}</h4><div id="rlTop"></div>
    <div class="row"><div data-f><label>Move-out date ${rsR}</label><input id="rlD" type="date" value="${new Date().toISOString().slice(0, 10)}"></div><div data-f style="flex:1"><label>Reason ${rsR}</label><input id="rlR" style="width:100%" placeholder="e.g. tenant moved out, keys returned"></div></div>
    <button class="btn d" style="margin-top:8px" onclick="rsLeave('${id}',this)">Confirm move-out</button></div>`;
}
async function rsLeave(id, b) {
  const d = document.getElementById("rlD").value, r = document.getElementById("rlR").value.trim(), bad = []; rsErr("rlD", ""); rsErr("rlR", "");
  if (!d) { rsErr("rlD", "Please choose the move-out date."); bad.push("rlD"); }
  if (r.length < 5) { rsErr("rlR", "Please write the reason (at least 5 letters)."); bad.push("rlR"); }
  if (!rsTop("rlTop", bad)) return;
  if (!confirm("Record this move-out? The person's access to this flat ends.")) return;
  b.disabled = true; try { await rsCall("res_admin_person_leave", { p_id: id, p_on: d, p_reason: r }, "rlTop"); toast("Move-out recorded"); rsRefresh("people"); } catch (_) { /* shown on the field */ } finally { b.disabled = false; }
}
function rsTenForm(id) {
  const t = RS.cur.tenancies.find((x) => x.id === id) || { tenants: [] }, tens = RS.cur.people.filter((p) => p.role === "tenant" && p.status !== "left");
  document.getElementById("rsForm").innerHTML = `<div class="card" style="margin-top:10px"><h4 style="margin-top:0">📄 ${id ? "Edit" : "Add"} rent agreement ${rsI("The owner and the committee get a reminder 30 days before the end date. Add each tenant as a person (role Tenant) first.")}</h4><div id="rtTop"></div>
    <div data-f><label>Tenants ${rsR}</label><div id="rtT" class="row" style="gap:12px">${tens.map((p) => `<label style="display:flex;gap:6px;align-items:center;font-weight:500"><input type="checkbox" class="rtT" value="${p.id}" ${t.tenants.includes(p.id) || !id ? "checked" : ""}> ${esc(p.name)}</label>`).join("") || '<span class="muted">No tenant on this flat yet – add the tenant in People first.</span>'}</div></div>
    <div class="row"><div data-f><label>Agreement start ${rsR}</label><input id="rtS" type="date" value="${esc(t.start_on || "")}"></div><div data-f><label>Agreement end ${rsR}</label><input id="rtE" type="date" value="${esc(t.end_on || "")}"></div>
      <div data-f><label>Monthly rent (₹, optional)</label><input id="rtR" inputmode="decimal" value="${esc(t.rent ?? "")}"></div></div>
    <div class="row"><div data-f><label>Agreement (PDF / photo)</label><input id="rtA" type="file" accept="image/jpeg,image/png,image/webp,application/pdf"></div><div data-f><label>Police verification (PDF / photo)</label><input id="rtP" type="file" accept="image/jpeg,image/png,image/webp,application/pdf"></div></div>
    <div class="row" style="margin-top:8px"><button class="btn" onclick="rsTenSave('${id}',this)">Save agreement</button><button class="btn s" onclick="document.getElementById('rsForm').innerHTML=''">Cancel</button></div></div>`;
}
async function rsTenSave(id, b) {
  const v = (x) => document.getElementById(x).value.trim(), ten = [...document.querySelectorAll(".rtT:checked")].map((x) => x.value), bad = [];
  ["rtT", "rtS", "rtE", "rtR", "rtA", "rtP"].forEach((x) => rsErr(x, ""));
  if (!ten.length) { rsErr("rtT", "Please choose at least one tenant (add the tenant as a person first)."); bad.push("rtT"); }
  if (!v("rtS")) { rsErr("rtS", "Please choose the start date."); bad.push("rtS"); }
  if (!v("rtE")) { rsErr("rtE", "Please choose the end date."); bad.push("rtE"); }
  else if (v("rtS") && v("rtE") <= v("rtS")) { rsErr("rtE", "The end date must be after the start date."); bad.push("rtE"); }
  if (v("rtR") && !/^\d+(\.\d{1,2})?$/.test(v("rtR"))) { rsErr("rtR", "Rent in rupees, numbers only."); bad.push("rtR"); }
  if (!rsTop("rtTop", bad)) return;
  b.disabled = true;
  try {
    let a = null, pv = null;
    try { a = await rsUpload(document.getElementById("rtA")); } catch (e) { rsErr("rtA", e.message); return rsTop("rtTop", ["rtA"]); }
    try { pv = await rsUpload(document.getElementById("rtP")); } catch (e) { rsErr("rtP", e.message); return rsTop("rtTop", ["rtP"]); }
    await rsCall("res_admin_tenancy_save", { p: { id: id || null, unit: RS.cur.unit, tenants: ten, start_on: v("rtS"), end_on: v("rtE"), rent: v("rtR"), agreement_path: a, police_path: pv } }, "rtTop");
    toast("Agreement saved ✓"); rsRefresh("tenancy");
  } catch (_) { /* shown on the field */ } finally { b.disabled = false; }
}
function rsTenEndForm(id) {
  document.getElementById("rsForm").innerHTML = `<div class="card" style="margin-top:10px"><h4 style="margin-top:0">End rent agreement</h4><div id="rlTop"></div>
    <div class="row"><div data-f><label>Ended on ${rsR}</label><input id="rlD" type="date" value="${new Date().toISOString().slice(0, 10)}"></div><div data-f style="flex:1"><label>Reason ${rsR}</label><input id="rlR" style="width:100%" placeholder="e.g. tenant moved out, deposit returned"></div></div>
    <label style="display:flex;gap:6px;align-items:center;font-weight:500;margin-top:6px"><input type="checkbox" id="rlL" checked> The tenants have moved out (kept in history)</label>
    <button class="btn d" style="margin-top:8px" onclick="rsTenEnd('${id}',this)">End agreement</button></div>`;
}
async function rsTenEnd(id, b) {
  const d = document.getElementById("rlD").value, r = document.getElementById("rlR").value.trim(), bad = []; rsErr("rlD", ""); rsErr("rlR", "");
  if (!d) { rsErr("rlD", "Please choose the date."); bad.push("rlD"); }
  if (r.length < 5) { rsErr("rlR", "Please write the reason (at least 5 letters)."); bad.push("rlR"); }
  if (!rsTop("rlTop", bad)) return;
  if (!confirm("End this agreement?")) return;
  b.disabled = true; try { await rsCall("res_admin_tenancy_end", { p_id: id, p_on: d, p_note: r, p_tenants_left: document.getElementById("rlL").checked }, "rlTop"); toast("Agreement ended"); rsRefresh("tenancy"); } catch (_) { /* shown on the field */ } finally { b.disabled = false; }
}
function rsVehForm(id) {
  const v = RS.cur.vehicles.find((x) => x.id === id) || {}, P = RS.cur.people.filter((p) => p.status !== "left");
  document.getElementById("rsForm").innerHTML = `<div class="card" style="margin-top:10px"><h4 style="margin-top:0">🚗 ${id ? "Edit" : "Add"} vehicle</h4><div id="rvTop"></div>
    <div class="row"><div data-f><label>Type ${rsR}</label><select id="rvT"><option value="">Choose…</option>${Object.entries(RS_VT).map(([k, l]) => `<option value="${k}" ${v.type === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
      <div data-f><label>Number ${rsR} ${rsI("As on the number plate, e.g. GJ01AB1234 or a BH number like 22BH1234AB. Spaces are removed. Not needed for a cycle.")}</label><input id="rvN" class="mono" style="text-transform:uppercase" value="${esc(v.number || "")}"></div>
      <div data-f><label>Belongs to</label><select id="rvP"><option value="">–</option>${P.map((p) => `<option value="${p.id}" ${v.person_id === p.id ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select></div></div>
    <div class="row"><div data-f><label>Sticker no.</label><input id="rvS" value="${esc(v.sticker || "")}"></div><div data-f><label>RFID no.</label><input id="rvR" value="${esc(v.rfid || "")}"></div><div data-f><label>Parking slot</label><input id="rvL" value="${esc(v.slot || "")}"></div></div>
    <div class="row" style="margin-top:8px"><button class="btn" onclick="rsVehSave('${id}',this)">Save vehicle</button><button class="btn s" onclick="document.getElementById('rsForm').innerHTML=''">Cancel</button></div></div>`;
}
async function rsVehSave(id, b) {
  const v = (x) => document.getElementById(x).value.trim(), n = v("rvN").toUpperCase().replace(/[^A-Z0-9]/g, ""), bad = []; ["rvT", "rvN"].forEach((x) => rsErr(x, ""));
  if (!v("rvT")) { rsErr("rvT", "Please choose the vehicle type."); bad.push("rvT"); }
  if (v("rvT") !== "cycle" && !/^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}$/.test(n) && !/^\d{2}BH\d{4}[A-Z]{1,2}$/.test(n)) { rsErr("rvN", "Please enter the number like GJ01AB1234 (or 22BH1234AB for a BH number)."); bad.push("rvN"); }
  if (!rsTop("rvTop", bad)) return;
  b.disabled = true; try { await rsCall("res_admin_vehicle_save", { p: { id: id || null, unit: RS.cur.unit, type: v("rvT"), number: n, person_id: v("rvP"), sticker: v("rvS"), rfid: v("rvR"), slot: v("rvL") } }, "rvTop"); toast("Vehicle saved ✓"); rsRefresh("vehicles"); } catch (_) { /* shown on the field */ } finally { b.disabled = false; }
}
async function rsVehDel(id, no) {
  const r = prompt(`Why is ${no} removed? (e.g. sold)`); if (r === null) return;
  if (r.trim().length < 3) return toast("Please write why the vehicle is removed (e.g. sold).", "err");
  await q(sb.rpc("res_admin_vehicle_remove", { p_id: id, p_reason: r.trim() })); toast("Vehicle removed"); rsRefresh("vehicles");
}
async function rsEmSave(b) {
  const list = [], bad = [];
  for (const i of [1, 2, 3]) {
    const n = document.getElementById("reN" + i).value.trim(), r = document.getElementById("reR" + i).value.trim(), raw = document.getElementById("reM" + i).value.trim();
    const hid = /^x+\d{4}$/i.test(raw), mo = hid ? raw.toLowerCase() : raw.replace(/^(\+?91)|[^0-9]/g, "");   // a hidden number left as it is keeps the stored one
    rsErr("reN" + i, ""); if (!n && !r && !raw) continue;
    if (n.length < 2 || r.length < 2 || !(hid || /^[6-9]\d{9}$/.test(mo))) { rsErr("reN" + i, `Contact ${i}: please give the name, the relation and a 10-digit mobile.`); bad.push("reN" + i); continue; }
    list.push({ name: n, relation: r, mobile: mo });
  }
  if (!rsTop("reTop", bad)) return;
  b.disabled = true; try { await rsCall("res_admin_emergency_save", { p_unit: RS.cur.unit, p_list: list }, "reTop"); toast("Emergency contacts saved ✓"); rsRefresh("emergency"); } catch (_) { /* shown on the field */ } finally { b.disabled = false; }
}

// ---------- tenancies, vehicles, merge report ----------
VIEWS.rsTen = async (m) => {
  const rows = (RS.ten = await q(sb.rpc("res_admin_tenancies"))), act = rows.filter((t) => t.status === "active");
  m.innerHTML = `<div class="kpis"><div class="kpi"><div class="v">${act.length}</div><div class="l">Active agreements</div></div><div class="kpi"><div class="v">${act.filter((t) => t.days_left <= 30).length}</div><div class="l">Ending in 30 days</div></div>
      <div class="kpi"><div class="v">${act.filter((t) => !t.police_path).length}</div><div class="l">Without police verification</div></div></div>
    <div class="card"><h3>📄 Rent agreements ${rsI("A reminder goes to the owner and the committee 30 days before the end date. Ended agreements stay as tenant history.")}</h3>${rows.length ? `<table class="btable"><thead><tr><th>Flat</th><th>Owner</th><th>Tenants</th><th>From</th><th>To</th><th>Status</th><th>Documents</th><th></th></tr></thead><tbody>
      ${rows.map((t) => `<tr><td><b>${esc(t.unit)}</b></td><td>${esc(t.owner || "–")}</td><td>${esc(t.tenant_names || "")}</td><td>${fmtDate(t.start_on)}</td><td>${fmtDate(t.end_on)}</td>
        <td>${t.status === "ended" ? rsChip("Ended", "") : t.days_left < 0 ? rsChip("Expired " + -t.days_left + " d ago", "rejected") : t.days_left <= 30 ? rsChip(t.days_left + " days left", "rejected") : rsChip("Active", "approved")}</td>
        <td>${t.agreement_path ? "📎" : rsChip("no agreement", "pending")} ${t.police_path ? "👮" : rsChip("no police", "pending")}</td><td><button class="btn s xs" data-ro="ok" onclick="rsOpen('${esc(t.unit)}','tenancy')">Open</button></td></tr>`).join("")}</tbody></table>` : '<div class="empty">No rent agreement recorded yet. Open a rented flat and add its agreement.</div>'}</div>`;
};
VIEWS.rsVeh = async (m) => {
  const all = (RS.veh = await q(sb.rpc("res_admin_vehicles"))), t = RS.vq.toUpperCase().replace(/[^A-Z0-9-]/g, "");
  const rows = all.filter((v) => !t || v.number.includes(t.replace(/-/g, "")) || v.unit.includes(t) || (v.sticker || "").toUpperCase().includes(t));
  m.innerHTML = `<div class="card"><div class="row" style="align-items:flex-end"><div style="flex:1"><label>Search</label><input value="${esc(RS.vq)}" placeholder="Vehicle number, flat or sticker" onchange="RS.vq=this.value;go('rsVeh')"></div>
      <button class="btn s" data-ro="ok" onclick="csv('vehicles.csv',[['Number','Type','Flat','Belongs to','Sticker','RFID','Slot'],...RS.veh.map(v=>[v.number,v.type,v.unit,v.person||'',v.sticker||'',v.rfid||'',v.slot||''])])">📊 Excel</button></div><p class="muted" style="margin:6px 0 0">${rows.length} of ${all.length} vehicles</p></div>
    <div class="card">${rows.length ? `<table class="btable"><thead><tr><th>Number</th><th>Type</th><th>Flat</th><th>Belongs to</th><th>Sticker</th><th>RFID</th><th>Slot</th></tr></thead><tbody>
      ${rows.map((v) => `<tr><td class="mono"><a href="#" onclick="rsOpen('${esc(v.unit)}','vehicles');return false">${esc(v.number)}</a></td><td>${RS_VT[v.type] || v.type}</td><td>${esc(v.unit)}</td><td>${esc(v.person || "–")}</td><td>${esc(v.sticker || "")}</td><td>${esc(v.rfid || "")}</td><td>${esc(v.slot || "")}</td></tr>`).join("")}</tbody></table>` : '<div class="empty">No vehicle recorded. Open a flat and add its vehicles.</div>'}</div>`;
};
VIEWS.rsMerge = async (m) => {
  const r = await q(sb.rpc("res_merge_report")), s = r.summary;
  m.innerHTML = `<div class="card"><h3>🔗 Merge report ${rsI("Everyone already in the app (logins, dues links, gate members, hall / EV / NOC / Meal Pass applicants) is now one person on their flat. Owners named in the maintenance statement are added as “not yet joined” and are linked when they sign up with that flat. Nothing was deleted.")}</h3>
      <div class="kpis"><div class="kpi"><div class="v">${s.people}</div><div class="l">People recorded</div></div><div class="kpi"><div class="v">${s.joined}</div><div class="l">Joined the app</div></div><div class="kpi"><div class="v">${s.not_joined}</div><div class="l">Not yet joined (from statement)</div></div>
        <div class="kpi"><div class="v">${s.units_with_people} / ${s.units_total}</div><div class="l">Units with people</div></div></div>
      <p class="muted">Came from: ${Object.entries(r.by_source || {}).map(([k, v]) => `${esc(k)} ${v}`).join(" · ")}</p></div>
    <div class="card"><h3>To check (${r.issues.length})</h3>${r.issues.length ? `<table class="btable"><thead><tr><th>Flat</th><th>Name</th><th>From</th><th>What to do</th><th></th></tr></thead><tbody>
      ${r.issues.map((i) => `<tr><td><b>${esc(i.unit)}</b></td><td>${esc(i.name || "")}</td><td>${esc(i.source)}</td><td>${esc(i.issue)}</td><td class="row" style="gap:4px">${/not in the society/.test(i.issue) ? "" : `<button class="btn s xs" data-ro="ok" onclick="rsOpen('${esc(i.unit)}','people')">Open flat</button>`}
        ${canEditMod("residents") ? `<button class="btn s xs" onclick="rsIssueDone(${i.id})">Mark checked</button>` : ""}</td></tr>`).join("")}</tbody></table>` : '<div class="empty">Nothing to check. 🎉</div>'}</div>`;
};
async function rsIssueDone(id) { await q(sb.rpc("res_admin_issue_done", { p_id: id })); toast("Marked as checked"); go("rsMerge"); }

// ---------- ❔ Roles to confirm: the committee sets the role of current logins itself ----------
const RL2 = { d: null, bl: "", q: "", pick: {}, errs: {} };
const RL2_CH = [["owner", "Owner"], ["owner_family", "Owner's family"], ["tenant", "Tenant"], ["tenant_family", "Tenant's family"]];
const RL2_FAM = ["Spouse", "Son", "Daughter", "Father", "Mother", "Brother", "Sister", "Daughter-in-law", "Son-in-law", "Grandchild", "Other"];
const rsRoleTxt = (p) => (p.role === "family" ? (p.family_of === "tenant" ? "Tenant's family" : p.family_of === "owner" ? "Owner's family" : "Family") : p.role ? p.role[0].toUpperCase() + p.role.slice(1) : "To confirm");
VIEWS.rsRoles = async (m) => {
  RL2.d = await q(sb.rpc("res_admin_role_list")); RL2.errs = {};
  const ed = canEditMod("residents"), blocks = [...new Set(RL2.d.map((x) => x.block))].sort();
  m.innerHTML = `<div class="card"><h3 style="margin-top:0">❔ Roles to confirm ${rsI("These logins came in from older modules without a role. Choose the role for each person and tick it, then save. The person's own question in the app disappears once a role is set. Block representatives can save only for their own block.")}</h3>
      <p class="muted" style="margin:0 0 8px">${RL2.d.length} people · ${rsR} role is required; relation is required for family members.</p>
      <div class="row" style="gap:10px;flex-wrap:wrap"><div><label for="rl2Bl">Block</label><select id="rl2Bl" onchange="RL2.bl=this.value;rl2Draw()"><option value="">All blocks</option>${blocks.map((b) => `<option ${RL2.bl === b ? "selected" : ""}>${esc(b)}</option>`).join("")}</select></div>
        <div style="flex:1;min-width:200px"><label for="rl2Q">Search</label><input id="rl2Q" value="${esc(RL2.q)}" placeholder="Flat or name" oninput="RL2.q=this.value;rl2Draw()"></div>
        ${ed ? `<div><label>Quick fill ${rsI("Sets the choice on every ticked row that has no choice yet. You can still change single rows before saving.")}</label><div class="row" style="gap:6px">${RL2_CH.map(([k, l]) => `<button class="btn s xs" onclick="rl2Fill('${k}')">${l}</button>`).join("")}</div></div>` : ""}</div></div>
    <div id="rl2Top"></div><div class="card" id="rl2Tbl"></div>
    ${ed ? `<div class="row" style="position:sticky;bottom:8px;gap:8px"><button class="btn" id="rl2Save" onclick="rl2Save(this)">💾 Save ticked</button><span class="muted" id="rl2N"></span></div>` : ""}`;
  rl2Draw();
};
function rl2Rows() { const s = RL2.q.trim().toLowerCase(); return RL2.d.filter((x) => (!RL2.bl || x.block === RL2.bl) && (!s || `${x.unit} ${x.name}`.toLowerCase().includes(s))); }
function rl2Draw() {
  const el = document.getElementById("rl2Tbl"); if (!el) return;
  const rows = rl2Rows(), ed = canEditMod("residents");
  el.innerHTML = rows.length ? `<table class="btable"><thead><tr>${ed ? `<th><input type="checkbox" aria-label="Tick all shown" onchange="rl2All(this.checked)"></th>` : ""}<th>Flat</th><th>Name</th><th>Already in the flat</th><th>Asked in the app</th><th>Role ${rsR}</th><th>Relation</th></tr></thead><tbody>
    ${rows.map((x) => { const pk = RL2.pick[x.id] || {}, er = RL2.errs[x.id] || {}, own = rsInBlock(x.block) && ed, fam = /family$/.test(pk.choice || "");
      return `<tr data-id="${x.id}">${ed ? `<td><input type="checkbox" aria-label="Tick ${esc(x.name)}" ${pk.on ? "checked" : ""} ${own ? "" : "disabled title='Not your block'"} onchange="rl2Set('${x.id}','on',this.checked)"></td>` : ""}
        <td><b>${esc(x.unit)}</b><div class="muted" style="font-size:12px">${esc(x.type || "")}${x.flat_status && RS_ST[x.flat_status] ? " · " + RS_ST[x.flat_status][0] : ""}</div></td>
        <td>${esc(x.name)}<div class="muted" style="font-size:12px">${x.joined ? "📱 On the app" : "Not yet joined"}${x.mobile ? " · " + esc(x.mobile) : ""}</div></td>
        <td style="font-size:13px">${x.others.length ? x.others.map((o) => `${esc(o.name)} <span class="muted">(${rsRoleTxt(o)})</span>`).join("<br>") : '<span class="muted">Nobody yet</span>'}</td>
        <td style="font-size:13px">${x.asked ? `${esc(rsRoleTxt({ role: x.asked.role }))}${x.asked.relation ? ` · ${esc(x.asked.relation)}` : ""}<div class="muted">waiting with ${x.asked.stage === "owner" ? "the owner" : "the committee"}</div>` : '<span class="muted">–</span>'}</td>
        <td data-f><select id="rl2c_${x.id}" class="${er.choice ? "inv" : ""}" ${own ? "" : "disabled"} onchange="rl2Set('${x.id}','choice',this.value)" aria-label="Role of ${esc(x.name)}"><option value="">Choose…</option>${RL2_CH.map(([k, l]) => `<option value="${k}" ${pk.choice === k ? "selected" : ""}>${l}</option>`).join("")}</select>${er.choice ? `<div class="ferr" role="alert">⚠ ${esc(er.choice)}</div>` : ""}</td>
        <td data-f>${fam ? `<select id="rl2r_${x.id}" class="${er.relation ? "inv" : ""}" onchange="rl2Set('${x.id}','relation',this.value)" aria-label="Relation of ${esc(x.name)}"><option value="">Choose… *</option>${RL2_FAM.map((r) => `<option ${pk.relation === r ? "selected" : ""}>${r}</option>`).join("")}</select>` : `<span class="muted">${pk.choice === "owner" ? "Self" : pk.choice === "tenant" ? "Tenant" : "–"}</span>`}${er.relation ? `<div class="ferr" role="alert">⚠ ${esc(er.relation)}</div>` : ""}</td></tr>`; }).join("")}</tbody></table>`
    : `<div class="empty">${RL2.d.length ? "Nobody matches the filter." : "🎉 Every login has a role."}</div>`;
  const n = Object.values(RL2.pick).filter((p) => p.on).length, c = document.getElementById("rl2N"); if (c) c.textContent = n ? `${n} ticked` : "Tick the people to save";
  tidy(el);
}
function rl2Set(id, k, v) {
  const p = (RL2.pick[id] ||= {}); p[k] = v; if (k === "choice" && v) p.on = true; if (k === "choice" && !/family$/.test(v)) delete p.relation;
  if (RL2.errs[id]) delete RL2.errs[id][k === "on" ? "x" : k];
  if (k !== "on" || (k === "on" && !v)) rl2Draw(); else { const c = document.getElementById("rl2N"); if (c) c.textContent = `${Object.values(RL2.pick).filter((p) => p.on).length} ticked`; }
}
function rl2All(on) { rl2Rows().filter((x) => rsInBlock(x.block)).forEach((x) => { (RL2.pick[x.id] ||= {}).on = on; }); rl2Draw(); }
function rl2Fill(ch) {
  const ticked = rl2Rows().filter((x) => RL2.pick[x.id]?.on);
  if (!ticked.length) return toast("Tick the people first, then choose the quick fill.", "err");
  ticked.forEach((x) => { const p = RL2.pick[x.id]; if (!p.choice) p.choice = ch; }); rl2Draw();
}
async function rl2Save(b) {
  const list = Object.entries(RL2.pick).filter(([, p]) => p.on).map(([id, p]) => ({ id, choice: p.choice || "", relation: p.relation || "" }));
  RL2.errs = {};
  if (!list.length) { document.getElementById("rl2Top").innerHTML = `<div class="ferr" role="alert" style="font-weight:700">⚠ Tick at least one person and choose a role.</div>`; return; }
  list.forEach((x) => { if (!x.choice) (RL2.errs[x.id] ||= {}).choice = "Choose the role."; else if (/family$/.test(x.choice) && !x.relation) (RL2.errs[x.id] ||= {}).relation = "Choose the relation."; });
  const bad = Object.keys(RL2.errs).length;
  if (bad) { rl2Draw(); document.getElementById("rl2Top").innerHTML = `<div class="ferr" role="alert" style="font-weight:700">⚠ Please correct the ${bad} row(s) marked in red.</div>`; document.querySelector("#rl2Tbl .inv")?.focus(); return; }
  b.disabled = true;
  const { data, error } = await sb.rpc("res_admin_set_roles", { p: list }); b.disabled = false;
  if (error) {
    let rows = []; try { rows = JSON.parse(error.details || "[]"); } catch (_) {}
    rows.forEach((r) => { (RL2.errs[r.id] ||= {})[r.f] = r.msg; });
    rl2Draw(); document.getElementById("rl2Top").innerHTML = `<div class="ferr" role="alert" style="font-weight:700">⚠ ${esc(friendly(error))}</div>`; document.querySelector("#rl2Tbl .inv")?.focus(); return;
  }
  RL2.pick = {}; RS.at = 0; toast(`Saved ✓ – ${data.saved} role(s) set. They will no longer be asked in the app.`); go("rsRoles");
}
