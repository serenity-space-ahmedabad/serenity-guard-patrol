// Committee shell (Phase 1 part e): Home page, Ctrl K search, flat profile (360°)
// Only for the logins the super admin ticks (switch "cshell"); everyone else keeps today's admin screen.
const CSH = { on: false, home: null, at: 0, k: { q: "", res: null, sel: 0, t: 0, seq: 0 }, f: null, tab: "over" };
const csInfo = (t, l) => (typeof UIInfo !== "undefined" ? UIInfo.i(t, l) : "");
const csN = (n) => Number(n || 0).toLocaleString("en-IN");
const csRs = (n) => "₹" + Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 });
const csD = (d) => (d ? fmtDate(String(d).length <= 10 ? d + "T12:00:00+05:30" : d) : "–");
const csT = (d) => (d ? fmtDateTime(d) : "–");
const csSt = (s) => `<span class="chip ${({ approved: "approved", completed: "approved", done: "approved", active: "approved", sent: "pending", submitted: "pending", pending: "pending", committee: "pending", owner: "pending", changes: "pending", replied: "info", waiting: "pending", inside: "info", rejected: "rejected", withdrawn: "", cancelled: "", closed: "", left: "", ended: "", denied: "rejected", not_joined: "" })[s] ?? ""}">${esc(({ not_joined: "Not yet joined", committee: "With committee", owner: "With owner", changes: "Changes asked", submitted: "Submitted" })[s] || String(s || "–").replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()))}</span>`;
const UNIT_RE = /^(?:[A-I]-\d{3,4}|SHOP-\d{1,2})$/;

// ---------- recently opened flats (this browser only) ----------
const csRecent = { get() { try { return JSON.parse(localStorage.getItem("cs_recent") || "[]"); } catch (_) { return []; } },
  add(u) { try { localStorage.setItem("cs_recent", JSON.stringify([u, ...csRecent.get().filter((x) => x !== u)].slice(0, 6))); } catch (_) {} } };

// ---------- Home ----------
const CS_ITEM = {
  res_req: ["👤", "member request(s) waiting for the committee", "Tenants / family already approved by the flat owner, now waiting for the committee."],
  res_move: ["🚚", "move-in / move-out request(s) to approve", ""],
  res_move_today: ["📅", "approved move(s) today", "The guard sees these on the gate screen."],
  res_ten: ["📄", "rent agreement(s) ending in the next 30 days", "The owner is reminded automatically 30 days before the end date."],
  res_role: ["❔", "login(s) still to confirm their role in the flat", "Existing logins are asked once at their next sign-in."],
  ntc_over: ["⏰", "notice(s) with the reply date passed", "Sent notices with no reply and the 'reply by' date over."],
  ntc_rep: ["💬", "notice reply(ies) to read and close", ""],
  stf_new: ["🧹", "daily help to approve", "Added by residents or the guard; approve before they get a gate code."],
  noc_new: ["📄", "NOC application(s) to decide", ""],
  vb_new: ["🎉", "function booking(s) to decide", ""],
  vb_today: ["🎉", "function booking(s) today", ""],
  evc_new: ["🔌", "EV charger application(s) to decide", ""],
  pat_rev: ["🛡️", "patrol scan(s) to check", "Scans the system flagged in the last 14 days (old or unknown QR, photo to check)."],
  gate_wait: ["🚪", "visitor(s) waiting at the gate now", ""],
  mt_pending: ["💳", "maintenance payment(s) to confirm", "UPI / cheque / cash payments residents reported. Check the bank statement, then confirm or reject."],
  gv_mine: ["📋", "committee task(s) assigned to you", "Open tasks where you are the owner. Red when one is past its due date."],
  gv_approve: ["💰", "spending approval(s) waiting for you", "Tasks with spending above the limit need approval before work starts."],
  gv_noms: ["🗳️", "election nomination(s) to check", ""],
  am_pending: ["📅", "amenity booking(s) to approve", "Only for amenities set to need committee approval."],
  pk_req: ["📨", "parking request(s) from flats", "Stickers, slots and changes asked by residents."],
  cm_mod: ["🤝", "group(s) / post(s) to check", "Suggested groups waiting for approval and buy & sell posts reported by residents."],
  mis_ready: ["📈", "monthly MIS report ready", "Last month's one-page report for the Chairman, Secretary and Treasurer."],
  op_approve: ["🛒", "purchase(s) waiting for your approval", "Purchase requests in your approval slab (by amount). Nobody approves their own request."],
  op_stock: ["📦", "store item(s) below minimum", "Reorder through a purchase request."],
  op_due: ["🏷️", "AMC / licence ending within a week or ended", "Renew the AMC or licence and update the asset."],
  mt_occ: ["🔑", "owner / rented status change(s) to approve", "Rented flats pay the rented rate from the next bill."],
};
const CS_MODL = { residents: "Flats & residents", notices: "Notices", staff: "Daily help", noc: "NOC", venue: "Function booking", evc: "EV", patrol: "Guard Patrol", gate: "Gate" };
VIEWS.csHome = async (m) => {
  CSH.home = await q(sb.rpc("cshell_home")); CSH.at = Date.now(); const h = CSH.home;
  const hr = +new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(SSP.serverNow());
  const hi = hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening";
  h.items.forEach((x) => { if (x.key === "res_role") x.go = "rsRoles"; });
  const todo = h.items.filter((x) => x.n > 0).sort((a, b) => (b.urgent - a.urgent) || (b.n - a.n)), clear = h.items.filter((x) => !x.n);
  const nums = h.nums.map((x) => {
    const c = ({ units: ["🏢", "Units", csN(Number(x.n) + Number(x.n2 || 0)), `${csN(x.n)} flats · ${csN(x.n2)} shops`],
      joined: ["📱", "Residents on the app", `${csN(x.n)} joined`, `${csN(x.n2)} owners not yet joined`],
      rented: ["🔑", "Rented flats", csN(x.n), ""],
      vehicles: ["🚗", "Vehicles registered", csN(x.n), ""],
      dues: ["💰", "Maintenance outstanding", csRs(x.amt), `${csN(x.n)} units · statement of ${x.month ? csD(x.month).slice(3) : "–"}`],
      visitors: ["🚶", "Visitors today", csN(x.n), `${csN(x.n2)} inside now`],
      gov: ["📋", "Committee tasks open", csN(x.open), `${csN(x.overdue)} overdue · ${csN(x.mine)} yours · ${csN(x.polls)} poll(s) open`],
      parking: ["🅿️", "Vehicles registered", csN(x.vehicles), `${csN(x.no_sticker)} without sticker · ${csN(x.unknown)} unknown seen this week`],
      ops: ["🕘", "Staff on duty today", `${csN(x.present)} / ${csN(x.expected)}`, `${csN(x.low)} item(s) low in store · ${csN(x.due)} AMC / warranty / licence in 30 days`],
      amen: ["🏸", "Amenity bookings today", csN(x.today), `${csN(x.passes)} active pass(es) · ${csN(x.expiring)} ending this week`],
      mpay: ["💳", "Maintenance this month", `${csRs(x.collected)} collected`, `${csRs(x.billed)} billed · ${csN(x.pending)} payment(s) to confirm`],
      helpdesk: ["🛠️", "Open complaints", csN(x.open), `${csN(x.overdue)} overdue · ${csN(x.unassigned)} not assigned · ${x.sla_pct == null ? "–" : x.sla_pct + "%"} fixed in time`],
      comms: ["📨", "Notices this year", csN(x.sent), `${x.read_pct == null ? "–" : x.read_pct + "%"} read · ${csN(x.replies)} replies pending · ${csN(x.blocked)} flat(s) on hold`] })[x.key] || ["•", x.key, csN(x.n), ""];
    return `<div class="csnum ${x.go ? "tap" : ""}" ${x.go ? `role="link" tabindex="0" onclick="if(!event.target.closest('.uii,.uiib'))go('${x.go}')" onkeydown="if(event.key==='Enter')go('${x.go}')"` : ""}><span class="ic">${c[0]}</span><span class="l">${c[1]}${x.key === "dues" ? " " + csInfo("Total of the latest uploaded maintenance statement (Accounts → Member dues). It changes when a new statement is uploaded.", "About outstanding") : ""}</span><b>${c[2]}</b>${c[3] ? `<small>${c[3]}</small>` : ""}</div>`;
  }).join("");
  const rec = csRecent.get();
  m.innerHTML = `<div class="cshead"><div><h2 style="margin:0">${hi}, ${esc(String(h.name || "").split(" ")[0])}</h2><div class="muted">${fmtDate(SSP.serverNow())} · updated ${fmtDateTime(h.server_now).split(" ").slice(1).join(" ")}</div></div>
      <button class="cssearch" onclick="csK()" aria-label="Search flats, people, vehicles and pages"><span>🔍 Search flats, people, vehicles, pages…</span><kbd>Ctrl K</kbd></button>
      <button class="btn s xs" data-ro="ok" onclick="go('csHome')" aria-label="Refresh">↻ Refresh</button></div>
    <div class="card"><h3>✅ Needs your attention ${csInfo("Counts only what your role may see. Tap a row to open that page. Red rows need a decision.", "About this list")}</h3>
      ${todo.length ? `<div class="cslist">${todo.map((x) => `<button class="csrow ${x.urgent ? "urg" : ""}" onclick="go('${x.go}')"><span class="ic">${CS_ITEM[x.key]?.[0] || "•"}</span><b class="n">${csN(x.n)}</b><span class="t">${CS_ITEM[x.key]?.[1] || x.key}${CS_ITEM[x.key]?.[2] ? `<small>${CS_ITEM[x.key][2]}</small>` : ""}</span><span class="chip">${CS_MODL[x.mod] || x.mod}</span><span class="go">Open →</span></button>`).join("")}</div>`
        : `<div class="empty" style="padding:18px">🎉 Nothing waiting for you right now.</div>`}
      ${clear.length && todo.length ? `<div class="muted" style="margin-top:8px;font-size:13px">All clear: ${clear.map((x) => (CS_ITEM[x.key]?.[1] || x.key).replace(/\(s\)|\(ies\)/g, (s) => (s === "(ies)" ? "ies" : "s"))).join(" · ")}</div>` : ""}</div>
    <div class="card"><h3>📊 Society at a glance</h3><div class="csnums">${nums}</div></div>
    ${rec.length ? `<div class="card"><h3>🕘 Flats you opened recently</h3><div class="row" style="gap:8px;flex-wrap:wrap">${rec.map((u) => `<button class="btn s xs" data-ro="ok" onclick="csFlat('${esc(u)}')">🏠 ${esc(u)}</button>`).join("")}</div></div>` : ""}`;
};

// ---------- Ctrl K search ----------
function csPages(q) {
  const out = []; q = q.toLowerCase();
  for (const s of SECTIONS) for (const [k, l] of s.tabs) {
    const name = `${s.label.replace(/^\S+\s/, "")} › ${l.replace(/^\S+\s/, "")}`;
    if (name.toLowerCase().includes(q) || l.toLowerCase().includes(q)) out.push({ k, name, icon: l.match(/^\S+/)?.[0] || "📄" });
  }
  return out.slice(0, 6);
}
function csK() {
  if (!CSH.on) return;
  document.getElementById("csk")?.remove();
  const el = document.createElement("div"); el.id = "csk"; el.className = "csk"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Search");
  el.innerHTML = `<div class="box"><div data-f class="cskin"><label for="cskq" class="sr">Search</label>
      <input id="cskq" data-search="ctrlk" autocomplete="off" spellcheck="false" placeholder="Flat (E-903), name, last 4 digits of mobile, vehicle, or page…" aria-describedby="cskh">
      ${csInfo("Examples: E-903 or e903 for a flat · Shop 5 · a name like 'Kavya' · 2198 (last 4 digits of a mobile; numbers stay hidden) · GJ01 for a vehicle · 'NOC' or 'Moves' for a page. You only see what your role allows.", "How to search")}
      <kbd>Esc</kbd></div><div id="cskh" class="muted cskhint">↑ ↓ to move · Enter to open · Esc to close</div><div id="cskr" class="cskr" role="listbox"></div></div>`;
  el.onclick = (e) => { if (e.target === el) el.remove(); };
  document.body.appendChild(el);
  const inp = document.getElementById("cskq"); CSH.k = { q: "", res: null, sel: 0, t: 0, seq: 0 };
  inp.oninput = () => { clearTimeout(CSH.k.t); CSH.k.q = inp.value; CSH.k.sel = 0; csKDraw(); CSH.k.t = setTimeout(csKFetch, 220); };
  inp.onkeydown = (e) => {
    const items = [...document.querySelectorAll("#cskr .cski")];
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (!items.length) return; CSH.k.sel = (CSH.k.sel + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length; csKMark(); }
    else if (e.key === "Enter") { e.preventDefault(); items[CSH.k.sel]?.click(); }
    else if (e.key === "Escape") el.remove();
  };
  csKDraw(); inp.focus();
}
async function csKFetch() {
  const q0 = CSH.k.q.trim(), seq = ++CSH.k.seq;
  if (q0.length < 2) { CSH.k.res = null; CSH.k.err = ""; return csKDraw(); }
  try { const r = await sb.rpc("cshell_search", { p_q: q0 }); if (seq !== CSH.k.seq) return;
    if (r.error) { CSH.k.res = null; CSH.k.err = r.error.message; } else { CSH.k.res = r.data; CSH.k.err = ""; }
  } catch (e) { CSH.k.err = "Could not search – check the internet connection and try again."; }
  csKDraw();
}
function csKDraw() {
  const box = document.getElementById("cskr"); if (!box) return;
  const q0 = CSH.k.q.trim(), r = CSH.k.res, pages = q0 ? csPages(q0) : [];
  const inp = document.getElementById("cskq"); inp?.classList.toggle("inv", !!CSH.k.err); inp?.closest("[data-f]")?.parentElement.querySelector(".ferr")?.remove();
  const grp = (title, rows) => (rows.length ? `<div class="cskg">${title}</div>${rows.join("")}` : "");
  const it = (on, ico, main, sub) => `<button class="cski" role="option" onclick="${on}"><span class="ic">${ico}</span><span class="t">${main}${sub ? `<small>${sub}</small>` : ""}</span></button>`;
  let html = "";
  if (!q0) { const rec = csRecent.get();
    html = rec.length ? grp("Recent flats", rec.map((u) => it(`csKGo(()=>csFlat('${esc(u)}'))`, "🏠", esc(u), ""))) : `<div class="muted" style="padding:14px">Start typing – for example <b>E-903</b>, a name, or <b>NOC</b>.</div>`;
  } else {
    html += grp("Flats & shops", (r?.units || []).map((u) => it(`csKGo(()=>csFlat('${esc(u.unit)}'))`, u.unit.startsWith("SHOP") ? "🏪" : "🏠", `<b>${esc(u.unit)}</b> · ${esc(u.type)}`, [u.owner ? "Owner: " + esc(u.owner) : "", RS_ST?.[u.status]?.[0] || ""].filter(Boolean).join(" · "))));
    html += grp("People", (r?.people || []).map((p) => it(`csKGo(()=>csFlat('${esc(p.unit)}','people'))`, "👤", `${esc(p.name)} <span class="muted">· ${esc(p.unit)}</span>`, [p.role ? p.role.replace(/^./, (c) => c.toUpperCase()) : "Role to confirm", p.mobile ? esc(p.mobile) : "", p.status === "left" ? "Moved out" : p.joined ? "On the app" : p.status === "not_joined" ? "Not yet joined" : ""].filter(Boolean).join(" · "))));
    html += grp("Vehicles", (r?.vehicles || []).map((v) => it(`csKGo(()=>csFlat('${esc(v.unit)}','vehicles'))`, "🚗", `${esc(v.number)} <span class="muted">· ${esc(v.unit)}</span>`, [esc(v.type), v.person ? esc(v.person) : "", v.active ? "" : "Removed"].filter(Boolean).join(" · "))));
    html += grp("Pages", pages.map((p) => it(`csKGo(()=>go('${p.k}'))`, p.icon, esc(p.name), "")));
    if (q0.length < 2) html += `<div class="muted" style="padding:10px 14px">Type at least 2 letters or digits to search flats, people and vehicles.</div>`;
    else if (r && !html) html = `<div class="muted" style="padding:14px">Nothing found for “${esc(q0)}”. Check the spelling, or try the flat number (E-903) or the last 4 digits of the mobile.</div>`;
    else if (!r && !CSH.k.err) html += `<div class="muted" style="padding:10px 14px">Searching…</div>`;
  }
  if (CSH.k.err) html = `<div class="ferr" role="alert" style="margin:10px 14px">⚠ ${esc(CSH.k.err)}</div>` + html;
  box.innerHTML = html; csKMark();
}
function csKMark() { document.querySelectorAll("#cskr .cski").forEach((b, i) => { b.classList.toggle("on", i === CSH.k.sel); b.setAttribute("aria-selected", i === CSH.k.sel); if (i === CSH.k.sel) b.scrollIntoView({ block: "nearest" }); }); }
function csKGo(fn) { document.getElementById("csk")?.remove(); fn(); }
document.addEventListener("keydown", (e) => {
  if (!CSH.on) return;
  if ((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K")) { e.preventDefault(); document.getElementById("csk") ? document.getElementById("csk").remove() : csK(); }
  else if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "") && !document.activeElement?.isContentEditable) { e.preventDefault(); csK(); }
});

// ---------- flat numbers in tables open the flat profile ----------
function csLink(root) {
  if (!CSH.on || !root?.querySelectorAll) return;
  root.querySelectorAll("table td, table th[scope=row]").forEach((td) => {
    if (td.dataset.csl || td.querySelector("button, a, input, select") || td.closest("#csFlatBox")) return;
    const norm = (s) => (s || "").trim().toUpperCase().replace(/\s*[-/ ]\s*/, "-");
    const tx = norm(td.textContent);
    if (UNIT_RE.test(tx)) { td.dataset.csl = "1"; td.innerHTML = `<button class="cslink" data-ro="ok" onclick="event.stopPropagation();csFlat('${tx}')" title="Open flat profile">${td.innerHTML}</button>`; return; }
    // a bold flat number with a second line under it (e.g. "E-903 / by Biren")
    const b = td.querySelector(":scope > b, :scope > strong, :scope > .tdv > b, :scope > .tdv > strong"), bx = norm(b?.textContent);
    if (b && UNIT_RE.test(bx)) { td.dataset.csl = "1"; const btn = document.createElement("button"); btn.className = "cslink"; btn.dataset.ro = "ok"; btn.title = "Open flat profile"; btn.setAttribute("onclick", `event.stopPropagation();csFlat('${bx}')`); b.replaceWith(btn); btn.appendChild(b); }
  });
}

// ---------- Flat profile (360°) ----------
async function csFlat(unit, tab) {
  if (!CSH.on) return typeof rsOpen === "function" && canMod("residents") ? rsOpen(unit) : null;
  let f; try { f = await q(sb.rpc("cshell_flat", { p_unit: unit })); } catch (e) { return; }
  CSH.f = f; CSH.tab = tab || "over"; csRecent.add(f.unit);
  document.querySelector(".modal.csf")?.remove();
  const el = modal(`<div id="csFlatBox"></div>`); el.classList.add("csf", "rsd"); csFlatDraw();
}
function csTabs(f) {
  return [["over", "📋 Overview", true], ["people", `👥 People${f.res ? ` (${f.res.people.filter((p) => p.status !== "left").length})` : ""}`, !!f.res], ["vehicles", `🚗 Vehicles${f.res ? ` (${f.res.vehicles.filter((v) => v.active).length})` : ""}`, !!f.res],
    ["dues", "💰 Dues", !!f.dues_hist], ["notices", `📨 Notices${f.notices ? ` (${f.notices.length})` : ""}`, !!f.notices], ["moves", "🚚 Requests & moves", !!f.res],
    ["book", "🏛️ Bookings & NOC", !!(f.halls || f.nocs || f.evs)], ["help", `🧹 Daily help${f.help ? ` (${f.help.length})` : ""}`, !!f.help], ["gate", "🚪 Gate", !!f.gate], ["hist", "🕘 History", true]].filter((x) => x[2]);
}
const csTable = (heads, rows, empty) => (rows.length ? `<table class="btable"><thead><tr>${heads.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c ?? "–"}</td>`).join("")}</tr>`).join("")}</tbody></table>` : `<div class="empty">${empty}</div>`);
const csOpenBtn = (tab, label, mod) => (canMod(mod) ? `<button class="btn s xs" data-ro="ok" onclick="document.querySelector('.modal.csf')?.remove();go('${tab}')">${label} →</button>` : "");
function csFlatDraw() {
  const f = CSH.f, box = document.getElementById("csFlatBox"); if (!box) return;
  const tabs = csTabs(f); if (!tabs.some((t) => t[0] === CSH.tab)) CSH.tab = "over";
  const R = f.res || {}, act = (R.people || []).filter((p) => p.status !== "left"), show = (p) => (typeof rsShow === "function" && p.has_mobile ? rsShow("person", p.id, p.name, f.block) : "");
  const body = {
    over: () => `<div class="csnums">
        <div class="csnum"><span class="l">Owner (as per records)</span><b style="font-size:17px">${esc(f.owner || "–")}</b></div>
        ${f.res ? `<div class="csnum"><span class="l">People</span><b>${act.length}</b><small>${act.filter((p) => p.user_id).length} on the app · ${act.filter((p) => !p.role).length} role to confirm</small></div>
        <div class="csnum"><span class="l">Vehicles</span><b>${(R.vehicles || []).filter((v) => v.active).length}</b></div>` : ""}
        ${f.dues ? `<div class="csnum ${Number(f.dues.out) > 0 ? "warn" : ""}"><span class="l">Maintenance due ${csInfo("From the latest uploaded maintenance statement.", "About dues")}</span><b>${csRs(f.dues.out)}</b><small>${f.dues.days ? `${f.dues.days} days overdue` : "No overdue"}</small></div>` : ""}
        ${f.notices ? `<div class="csnum"><span class="l">Open notices</span><b>${f.notices.filter((n) => n.status !== "closed").length}</b></div>` : ""}
        ${f.help ? `<div class="csnum"><span class="l">Daily help</span><b>${f.help.length}</b></div>` : ""}</div>
      ${f.res && act.length ? `<h4>Living here</h4><div class="row" style="gap:6px;flex-wrap:wrap">${act.map((p) => `<span class="chip ${p.role === "owner" ? "approved" : p.role === "tenant" ? "info" : ""}">${esc(p.name)} · ${esc(p.role || "role to confirm")}</span>`).join("")}</div>` : ""}
      ${f.note ? `<p class="muted">📝 ${esc(f.note)}</p>` : ""}
      ${!f.res ? `<p class="muted">Your role does not include Flats &amp; residents, so people and vehicles are not shown.</p>` : ""}`,
    people: () => csTable(["Name", "Role", "Relation", "Mobile", "App", "Status"], (R.people || []).map((p) => [`<b>${esc(p.name)}</b>${p.is_primary ? ' <span class="chip approved">Primary</span>' : ""}`, esc(typeof rsRoleTxt === "function" ? rsRoleTxt(p) : p.role || "To confirm"), esc(p.relation || "–"), p.mobile ? `${esc(p.mobile)}${show(p)}` : "–", p.user_id ? "✅ Joined" : "–", csSt(p.status)]), "No people recorded for this flat.")
      + ((R.tenancies || []).length ? `<h4>📄 Rent agreements</h4>` + csTable(["Tenants", "From", "To", "Status"], R.tenancies.map((t) => [esc(t.tenant_names || "–"), csD(t.start_on), csD(t.end_on), csSt(t.status)]), "") : "")
      + ((R.emergency || []).length ? `<h4>🆘 Emergency contacts</h4>` + csTable(["Name", "Relation", "Mobile"], R.emergency.map((e) => [esc(e.name), esc(e.relation || "–"), esc(e.mobile || "–")]), "") : ""),
    vehicles: () => csTable(["Number", "Type", "Person", "Sticker", "Slot", "Status"], (R.vehicles || []).map((v) => [`<b>${esc(v.number)}</b>`, esc(v.type), esc(v.person || "–"), esc(v.sticker || "–"), esc(v.slot || "–"), v.active ? csSt("active") : csSt("removed")]), "No vehicles registered.") ,
    dues: () => `<p>${csInfo("Each row is one uploaded maintenance statement. Online payment comes with the Payments module.", "About dues history")} Latest: <b>${csRs(f.dues?.out)}</b>${f.dues?.days ? ` · ${f.dues.days} days overdue` : ""}</p>`
      + csTable(["Statement", "Billed", "Received", "Outstanding", "Days overdue"], (f.dues_hist || []).map((d) => [csD(d.month).slice(3), csRs(d.billed), csRs(d.received), `<b>${csRs(d.out)}</b>`, d.days ?? "–"]), "This flat is not in any uploaded statement yet.") + csOpenBtn("accMembers", "Member dues", "super"),
    notices: () => csTable(["Outward no.", "Subject", "Sent", "Reply by", "Read", "Status"], (f.notices || []).map((n) => [esc(n.out_no), esc(n.subject), csD(n.at), csD(n.reply_by), n.read ? "✅" : "–", csSt(n.status)]), "No notices sent to this flat.") + csOpenBtn("ntcFlat", "Flat history in Notices", "notices"),
    moves: () => `<h4>👤 Member requests</h4>` + csTable(["Name", "Role", "Asked on", "Stage", "Decided by"], (f.requests || []).map((r) => [esc(r.name), esc([r.role, r.relation].filter(Boolean).join(" · ")), csD(r.at), csSt(r.stage), esc(r.decided_by_name || "–")]), "No member requests.")
      + `<h4>🚚 Moves</h4>` + csTable(["Move", "Date", "Slot", "Status", "Names"], (f.moves || []).map((mv) => [mv.kind === "in" ? "Move-in" : "Move-out", csD(mv.on_date), esc(mv.slot), csSt(mv.status), esc(mv.names || "–")]), "No moves booked.") + csOpenBtn("rsJoin", "Member requests", "residents") + " " + csOpenBtn("rsMoves", "Moves", "residents"),
    book: () => (f.halls ? `<h4>🎉 Function bookings</h4>` + csTable(["App no.", "Place", "Date", "Slot", "Occasion", "Status"], f.halls.map((v) => [v.app_no, esc(v.venue), csD(v.on_date), esc(v.slot), esc(v.occasion), csSt(v.status)]), "No function bookings.") : "")
      + (f.nocs ? `<h4>📄 NOC</h4>` + csTable(["App no.", "For", "Incoming", "Applied", "Valid until", "Status"], f.nocs.map((x) => [x.app_no, esc(x.txn), esc(x.in_name || "–"), csD(x.at), csD(x.valid_until), csSt(x.status)]), "No NOC applications.") : "")
      + (f.evs ? `<h4>🔌 EV charger</h4>` + csTable(["App no.", "Vehicle", "Charger", "Applied", "Status"], f.evs.map((x) => [x.app_no, esc(x.vehicle), esc(String(x.charger || "").replace(/_/g, " ")), csD(x.at), csSt(x.status)]), "No EV applications.") : ""),
    help: () => csTable(["Name", "Work", "Mobile", "Rating", "Status"], (f.help || []).map((g) => [`<b>${esc(g.name)}</b>`, esc(g.kind || "–"), esc(g.mobile || "–"), g.ratings ? `⭐ ${g.stars} (${g.ratings})` : "–", g.active === false ? csSt("left") : csSt(g.status)]), "No daily help linked to this flat.") + csOpenBtn("stfDir", "Daily help directory", "staff"),
    gate: () => ((f.members || []).length ? `<h4>👨‍👩‍👧 Gate members</h4><div class="row" style="gap:6px;flex-wrap:wrap">${f.members.map((x) => `<span class="chip">${esc(x.name)} · ${esc(x.role)} · ${esc(x.status)}</span>`).join("")}</div>` : "")
      + `<h4>🚶 Last 25 visitors</h4>` + csTable(["When", "Visitor", "Type", "Mobile", "In", "Out", "Status"], (f.gate || []).map((v) => [csT(v.at), esc(v.name || "–"), esc(v.kind || "–"), esc(v.mobile || "–"), v.in_at ? fmtDateTime(v.in_at).split(" ").slice(1).join(" ") : "–", v.out_at ? fmtDateTime(v.out_at).split(" ").slice(1).join(" ") : "–", csSt(v.status)]), "No gate entries for this flat.") + csOpenBtn("gateLog", "Entry-exit register", "super"),
    hist: () => csTable(["When", "Module", "What happened", "By"], (f.history || []).map((h) => [csT(h.at), h.mod === "notices" ? "Notices" : "Residents", esc([h.action, h.note].filter(Boolean).join(" – ")), esc(h.by_name || "–")]), "No changes recorded yet."),
  }[CSH.tab];
  box.innerHTML = `<div class="row" style="align-items:flex-start;gap:10px"><div style="flex:1"><h2 style="margin:0">${f.unit.startsWith("SHOP") ? "🏪" : "🏠"} ${esc(f.unit)} <span class="muted" style="font-size:15px;font-weight:500">${esc(f.type)}</span></h2>
      <div style="margin-top:4px">${RS_ST?.[f.status] ? `<span class="chip ${RS_ST[f.status][1]}">${RS_ST[f.status][0]}</span>` : ""}</div></div>
      ${f.res && canMod("residents") && typeof rsOpen === "function" ? `<button class="btn s xs" data-ro="ok" onclick="document.querySelector('.modal.csf')?.remove();rsOpen('${esc(f.unit)}')">${f.can_edit_res ? "✏️ Edit people, tenancy, vehicles" : "👁 Open in Flats & residents"}</button>` : ""}
      <button class="btn s xs" data-ro="ok" onclick="this.closest('.modal').remove()" aria-label="Close">✕</button></div>
    <div class="rstabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" aria-selected="${CSH.tab === k}" class="${CSH.tab === k ? "on" : ""}" onclick="CSH.tab='${k}';csFlatDraw()">${l}</button>`).join("")}</div>
    <div>${body()}</div>`;
  tidy(box);
}

// ---------- super admin: who gets the new committee screen (Modules on / off) ----------
async function csCfgDraw() {
  const el = document.getElementById("csCfg"); if (!el) return;
  let c; try { c = await q(sb.rpc("cshell_admin_cfg")); } catch (_) { el.remove(); return; }
  el.innerHTML = `<h3>🧭 Committee home – who gets it ${csInfo("Ticked logins get the new Home page, Ctrl K search and the flat profile when the 'Committee home' switch is on. Everyone else keeps today's admin screen. Each person still sees only the modules of their role.", "About committee home")}</h3><div id="csTop"></div>
    <div data-f id="csUsersBox"><div class="row" style="gap:8px;flex-wrap:wrap" id="csUsers">${c.users.map((u) => `<label class="chk" style="min-height:44px"><input type="checkbox" value="${u.id}" ${u.on ? "checked" : ""}> <b>${esc(u.name || u.email)}</b> <span class="muted">${esc(u.role || "")}</span></label>`).join("")}</div></div>
    <div class="muted" style="font-size:12px;margin-top:6px">${c.updated_by_name ? `Last changed by ${esc(c.updated_by_name)} · ${fmtDateTime(c.updated_at)}` : ""}</div>
    <button class="btn" style="margin-top:10px" onclick="csCfgSave(this)">Save</button>`;
}
async function csCfgSave(b) {
  const ids = [...document.querySelectorAll("#csUsers input:checked")].map((x) => x.value);
  rsErr("csUsers", "");
  if (ids.length && !ids.every((x) => /^[0-9a-f-]{36}$/i.test(x))) { rsErr("csUsers", "Refresh the page and tick the logins again."); return rsTop("csTop", ["csUsers"]); }
  b.disabled = true;
  try { await q(sb.rpc("cshell_settings", { p_users: ids })); } catch (e) { if (e?.hint === "csUser") { rsErr("csUsers", e.message); rsTop("csTop", ["csUsers"]); } return; } finally { b.disabled = false; }
  toast("Saved ✓ – ticked logins see it after they reload the page."); csCfgDraw();
}
