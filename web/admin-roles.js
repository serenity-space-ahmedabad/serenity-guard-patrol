// Serenity Society Management — Settings → 👥 Roles & access (super admin only).
// Who has which role (with term dates and block), built-in and custom roles (modules × view / change / approve / export),
// the history of every grant, change and removal, and the log of phone numbers shown.
const ACL = { d: null, sub: "people", q: "", st: "now" };
const ACL_ACT = [["view", "View", "See screens and reports"], ["edit", "Change", "Add and change records (includes View)"], ["approve", "Approve", "Approve or reject requests, e.g. member requests and moves"], ["export", "Export", "Download Excel / PDF"]];
const ACL_ST = { active: ["Active", "ok"], ending: ["Ends soon", "pend"], future: ["Starts later", "info"], ended: ["Ended", "off"], removed: ["Removed", "off"] };
const rlFd = (d) => (d ? new Date(String(d).length === 10 ? d + "T00:00:00" : d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "");
const rlSt = (k) => `<span class="st ${(ACL_ST[k] || [])[1] || "off"}">${(ACL_ST[k] || [k])[0]}</span>`;
async function rlLoad() { ACL.d = await q(sb.rpc("acl_admin_home")); return ACL.d; }
function rlHint(e, map, top) { const id = map[e?.hint]; if (id && document.getElementById(id)) { rsErr(id, e.message); rsTop(top, [id]); return true; } return false; }

VIEWS.admins = async (m) => {
  const d = await rlLoad();
  const subs = [["people", `👤 People with access`], ["roles", `🧩 Roles (${d.roles.length})`], ["log", "🕘 History"], ["reveals", `👁 Phone numbers shown (${d.reveals.length})`]];
  m.innerHTML = `<div class="card"><h3>👥 Roles & access ${rsI("Give committee members a role for their term. Access starts and stops on the dates you set; you are reminded 15 days before a term ends. Every change is recorded in History.")}</h3>
      <div class="chipsrow" role="tablist">${subs.map(([k, l]) => `<button role="tab" aria-selected="${ACL.sub === k}" class="chipbtn ${ACL.sub === k ? "on" : ""}" onclick="ACL.sub='${k}';go('admins')">${l}</button>`).join("")}</div></div>
    <div id="rlBody"></div>`;
  ({ people: rlPeople, roles: rlRoles, log: rlLog, reveals: rlReveals })[ACL.sub](document.getElementById("rlBody"));
};

// ---------- people with access ----------
function rlPeople(el) {
  const t = ACL.q.trim().toLowerCase(), all = ACL.d.assign;
  const fit = (a) => (ACL.st === "now" ? ["active", "ending", "future"].includes(a.state) : ACL.st === "past" ? ["ended", "removed"].includes(a.state) : true);
  const rows = all.filter((a) => fit(a) && (!t || `${a.name} ${a.email || ""} ${a.unit || ""} ${a.role}`.toLowerCase().includes(t)));
  el.innerHTML = `<div class="card"><div class="row" style="gap:8px;flex-wrap:wrap"><input placeholder="Search name, flat, email or role" value="${esc(ACL.q)}" oninput="ACL.q=this.value;clearTimeout(ACL.t);ACL.t=setTimeout(()=>rlPeople(document.getElementById('rlBody')),250)" style="flex:1;min-width:200px">
      <button class="btn" onclick="rlGive()">➕ Give a role</button>
      <button class="btn s" data-ro="ok" onclick="csv('roles-access.csv',[['Name','Email','Flat','Role','Block','From','To','Status','Given by','Note','Removed because'],...ACL.rows.map(a=>[a.name,a.email||'',a.unit||'',a.role,a.block||'',a.start_on,a.end_on||'',ACL_ST[a.state][0],a.granted_by_name||'',a.note||'',a.revoke_reason||''])])">📊 Excel</button></div>
    <div class="chipsrow">${[["now", "Current"], ["past", "Ended / removed"], ["all", "All"]].map(([k, l]) => `<button class="chipbtn ${ACL.st === k ? "on" : ""}" onclick="ACL.st='${k}';rlPeople(document.getElementById('rlBody'))">${l} (${all.filter((a) => k === "all" || (k === "now" ? ["active", "ending", "future"].includes(a.state) : ["ended", "removed"].includes(a.state))).length})</button>`).join("")}</div>
    <p class="muted" style="margin:6px 0 0">${rows.length} shown</p></div>
    <div class="card">${rows.length ? `<table class="btable"><thead><tr><th>Person</th><th>Role</th><th>Term</th><th>Status</th><th></th></tr></thead><tbody>
      ${rows.map((a) => `<tr><td><b>${esc(a.name)}</b><div class="muted" style="font-size:12px">${esc(a.unit || "")}${a.unit && a.email ? " · " : ""}${esc(a.email || "")}</div></td>
        <td>${esc(a.role)}${a.block ? ` <span class="st info">Block ${esc(a.block)}</span>` : ""}${a.note ? `<div class="muted" style="font-size:12px">${esc(a.note)}</div>` : ""}</td>
        <td>${rlFd(a.start_on)} → ${a.end_on ? rlFd(a.end_on) : "no end date"}</td>
        <td>${rlSt(a.state)}${a.revoke_reason ? `<div class="muted" style="font-size:12px">“${esc(a.revoke_reason)}” – ${esc(a.revoked_by_name || "")}</div>` : ""}</td>
        <td class="row" style="gap:4px">${["active", "ending", "future"].includes(a.state) ? `<button class="btn s xs" onclick="rlGive('${a.id}')">✏️ Change / extend</button><button class="btn s xs" onclick="rlEnd('${a.id}')">Remove</button>` : ""}</td></tr>`).join("")}</tbody></table>`
      : '<div class="empty">Nobody here. Use “Give a role” to add a committee member.</div>'}</div>`;
  ACL.rows = rows; tidy(el);
}
function rlGive(id) {
  const a = id ? ACL.d.assign.find((x) => x.id === id) : null; ACL.pick = a ? { user_id: a.user_id, name: a.name, unit: a.unit, email: a.email } : null;
  const el = modal(`<h3>${a ? "✏️ Change or extend – " + esc(a.name) : "➕ Give a role"}</h3><div id="agTop"></div>
    ${a ? "" : `<div data-f><label for="agQ">Person ${rsR} ${rsI("Search anyone who has logged in to the app – by name, flat (E-903), mobile or email. Someone without a login: create one below.")}</label>
      <input id="agQ" placeholder="Type at least 2 letters" oninput="clearTimeout(ACL.ft);ACL.ft=setTimeout(rlFind,300)" autocomplete="off"><div id="agRes"></div></div>
      <details style="margin-top:6px"><summary>No login yet? Create one</summary><div class="row" style="gap:6px;margin-top:6px"><div data-f><label for="agNn">Name ${rsR}</label><input id="agNn"></div>
        <div data-f><label for="agNe">Email ${rsR}</label><input id="agNe" type="email"></div><div data-f><label for="agNp">Password (8+) ${rsR}</label><input id="agNp" type="text"></div></div>
        <button class="btn s xs" style="margin-top:6px" onclick="rlCreate()">Create login</button></details>`}
    <div id="agPicked" style="margin-top:8px">${ACL.pick ? `✅ <b>${esc(ACL.pick.name)}</b> ${esc(ACL.pick.unit || ACL.pick.email || "")}` : ""}</div>
    <div data-f style="margin-top:10px"><label for="agR">Role ${rsR}</label><select id="agR" onchange="document.getElementById('agBw').style.display=ACL.d.roles.find(r=>r.id===this.value)?.block_scoped?'':'none'"><option value="">–</option>
      ${ACL.d.roles.map((r) => `<option value="${r.id}" ${a?.role_id === r.id ? "selected" : ""}>${esc(r.name)}${r.builtin ? "" : " (custom)"}</option>`).join("")}</select></div>
    <div data-f id="agBw" style="margin-top:10px;${a?.block_scoped ? "" : "display:none"}"><label for="agB">Block ${rsR} ${rsI("A block representative changes and approves things only in this block, and can view all blocks.")}</label>
      <select id="agB"><option value="">–</option>${ACL.d.blocks.map((b) => `<option ${a?.block === b ? "selected" : ""}>${b}</option>`).join("")}</select></div>
    <div class="g2" style="margin-top:10px"><div data-f><label for="agS">From ${rsR}</label><input id="agS" type="date" value="${esc(a?.start_on || ACL.d.today)}"></div>
      <div data-f><label for="agE">To ${rsI("The last day of the term. Leave empty for no end date. Access stops after this day; you are reminded 15 days before.")}</label><input id="agE" type="date" min="${ACL.d.today}" value="${esc(a?.end_on || "")}"></div></div>
    <div data-f style="margin-top:10px"><label for="agN">Note</label><input id="agN" maxlength="300" placeholder="e.g. Elected at AGM 2026, term 2026-28" value="${esc(a?.note || "")}"></div>
    <div class="row" style="gap:8px;margin-top:12px"><button class="btn" id="agGo">${a ? "Save" : "Give role"}</button><button class="btn s" onclick="this.closest('.modal').remove()">Cancel</button></div>`);
  el.querySelector("#agGo").onclick = async () => {
    const v = (x) => el.querySelector("#" + x)?.value || "", bad = [], r = ACL.d.roles.find((x) => x.id === v("agR"));
    ["agQ", "agR", "agB", "agS", "agE"].forEach((x) => document.getElementById(x) && rsErr(x, ""));
    if (!ACL.pick) { if (document.getElementById("agQ")) { rsErr("agQ", "Please search and choose the person."); bad.push("agQ"); } }
    if (!r) { rsErr("agR", "Please choose a role."); bad.push("agR"); }
    if (r?.block_scoped && !v("agB")) { rsErr("agB", "Please choose the block this person represents."); bad.push("agB"); }
    if (!v("agS")) { rsErr("agS", "Please choose the start date."); bad.push("agS"); }
    if (v("agE") && v("agE") < v("agS")) { rsErr("agE", "The end date must be on or after the start date."); bad.push("agE"); }
    if (!rsTop("agTop", bad)) return;
    try { await q(sb.rpc("acl_assign_save", { p: { id: a?.id || null, user_id: ACL.pick.user_id, role_id: r.id, block: v("agB"), start_on: v("agS"), end_on: v("agE"), note: v("agN").trim() } })); }
    catch (e) { rlHint(e, { acUser: "agQ", acRole: "agR", acBlock: "agB", acStart: "agS", acEnd: "agE", acDup: "agR", acSelf: "agE", acLastSuper: "agR", acNote: "agN" }, "agTop"); return; }
    el.remove(); toast(a ? "Saved ✓" : `Role given to ${ACL.pick.name} ✓`); go("admins");
  };
}
async function rlFind() {
  const qv = document.getElementById("agQ")?.value || "", box = document.getElementById("agRes"); if (!box) return;
  if (qv.trim().length < 2) return (box.innerHTML = "");
  const r = await q(sb.rpc("acl_find_user", { p_q: qv }));
  box.innerHTML = r.length ? r.map((u) => `<button type="button" class="btn s xs" style="display:block;width:100%;text-align:left;margin-top:4px" onclick='rlPick(${JSON.stringify(u).replace(/'/g, "&#39;")})'>
      <b>${esc(u.name)}</b> · ${esc(u.unit || "")} ${esc(u.mobile || "")} ${esc(u.email || "")}${u.has_role ? ' <span class="st info">has a role</span>' : ""}</button>`).join("") : '<div class="muted">Nobody found. Check the spelling, or create a login below.</div>';
}
function rlPick(u) { ACL.pick = u; document.getElementById("agPicked").innerHTML = `✅ <b>${esc(u.name)}</b> ${esc(u.unit || u.email || "")}`; document.getElementById("agRes").innerHTML = ""; rsErr("agQ", ""); }
async function rlCreate() {
  const n = document.getElementById("agNn").value.trim(), em = document.getElementById("agNe").value.trim(), pw = document.getElementById("agNp").value, bad = [];
  ["agNn", "agNe", "agNp"].forEach((x) => rsErr(x, ""));
  if (n.length < 2) { rsErr("agNn", "Please enter the name."); bad.push("agNn"); }
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(em)) { rsErr("agNe", "Please check the email, e.g. name@gmail.com."); bad.push("agNe"); }
  if (pw.length < 8) { rsErr("agNp", "Use at least 8 characters."); bad.push("agNp"); }
  if (!rsTop("agTop", bad)) return;
  try { await fn({ action: "create_admin", name: n, email: em, password: pw, modules: [] }); } catch (e) { rsErr("agNe", String(e?.message || e || "Could not create the login.")); return rsTop("agTop", ["agNe"]); }
  const r = await q(sb.rpc("acl_find_user", { p_q: em })); if (r[0]) rlPick(r[0]); toast("Login created ✓ – now choose the role");
}
function rlEnd(id) {
  const a = ACL.d.assign.find((x) => x.id === id);
  const el = modal(`<h3>Remove ${esc(a.role)} – ${esc(a.name)}</h3><p>${esc(a.name)} loses this access at once. The record stays in History. To end on a later date, use “Change / extend” and set the end date instead.</p>
    <div data-f><label for="aeR">Reason ${rsR}</label><input id="aeR" maxlength="200" placeholder="e.g. Term ended, resigned"></div><div id="aeTop"></div>
    <div class="row" style="gap:8px;margin-top:12px"><button class="btn d" id="aeGo">Remove access</button><button class="btn s" onclick="this.closest('.modal').remove()">Cancel</button></div>`);
  el.querySelector("#aeGo").onclick = async () => {
    const r = el.querySelector("#aeR").value.trim(); rsErr("aeR", "");
    if (r.length < 5) { rsErr("aeR", "Please write the reason (at least 5 letters)."); return rsTop("aeTop", ["aeR"]); }
    try { await q(sb.rpc("acl_assign_end", { p_id: id, p_reason: r })); } catch (e) { rlHint(e, { acReason: "aeR", acSelf: "aeR", acLastSuper: "aeR" }, "aeTop"); return; }
    el.remove(); toast("Access removed ✓"); go("admins");
  };
}

// ---------- roles ----------
function rlRoles(el) {
  const mods = ACL.d.modules, tick = (r, m, k) => (r.is_super || r.perms?.[m]?.[k] ? "✓" : "");
  el.innerHTML = `<div class="card"><div class="row" style="gap:8px;justify-content:space-between;flex-wrap:wrap"><p class="muted" style="margin:0">V = view · C = change · A = approve · X = export. ${rsI("Accounts, Gate and EV screens stay with the super admin only and are not given through roles.")}</p>
      <button class="btn" onclick="rlRoleForm('')">➕ New custom role</button></div></div>
    <div class="card" style="overflow-x:auto"><table class="btable"><thead><tr><th>Role</th><th>People</th>${mods.map((m) => `<th style="text-align:center;font-size:12px">${esc(MOD_LABEL[m] || m)}</th>`).join("")}<th></th></tr></thead><tbody>
      ${ACL.d.roles.map((r) => `<tr><td><b>${esc(r.name)}</b>${r.builtin ? ' <span class="st off">built-in</span>' : ' <span class="st info">custom</span>'}${r.block_scoped ? ' <span class="st pend">own block</span>' : ""}<div class="muted" style="font-size:12px">${esc(r.description || "")}</div></td>
        <td style="text-align:center">${r.people}</td>
        ${mods.map((m) => `<td style="text-align:center;font-size:12px" class="mono">${r.is_super ? "all" : ["view", "edit", "approve", "export"].map((k, i) => (r.perms?.[m]?.[k] ? "VCAX"[i] : "")).join("") || "–"}</td>`).join("")}
        <td class="row" style="gap:4px">${r.is_super ? "" : `<button class="btn s xs" onclick="rlRoleForm('${r.id}')">✏️ Edit</button>`}${!r.builtin && !r.people ? `<button class="btn s xs" onclick="rlRoleDel('${r.id}')">Delete</button>` : ""}</td></tr>`).join("")}</tbody></table></div>`;
  tidy(el);
}
function rlRoleForm(id) {
  const r = id ? ACL.d.roles.find((x) => x.id === id) : { name: "", description: "", perms: {}, block_scoped: false, builtin: false }, mods = ACL.d.modules;
  const el = modal(`<h3>${id ? "✏️ " + esc(r.name) : "➕ New custom role"}</h3><div id="arTop"></div>
    <div data-f><label for="arN">Name ${rsR}</label><input id="arN" maxlength="40" value="${esc(r.name)}" ${r.builtin ? "disabled" : ""} placeholder="e.g. Events desk"></div>
    <div data-f style="margin-top:8px"><label for="arD">What it is for</label><input id="arD" maxlength="200" value="${esc(r.description || "")}"></div>
    <label style="display:flex;gap:8px;align-items:center;margin-top:8px;min-height:44px"><input id="arB" type="checkbox" ${r.block_scoped ? "checked" : ""} style="width:22px;height:22px"> Own block only ${rsI("People with this role change and approve things only in the block chosen when the role is given; they can view all blocks.")}</label>
    <div data-f id="arP" style="margin-top:8px;overflow-x:auto"><label>Modules ${rsR} ${rsI(ACL_ACT.map(([, l, t]) => `${l}: ${t}`).join(". ") + ".")}</label>
      <table class="btable"><thead><tr><th>Module</th>${ACL_ACT.map(([, l]) => `<th style="text-align:center">${l}</th>`).join("")}</tr></thead><tbody>
      ${mods.map((m) => `<tr><td>${esc(MOD_LABEL[m] || m)}</td>${ACL_ACT.map(([k, l]) => `<td style="text-align:center"><input type="checkbox" aria-label="${esc((MOD_LABEL[m] || m) + " – " + l)}" data-m="${m}" data-k="${k}" ${r.perms?.[m]?.[k] ? "checked" : ""} style="width:22px;height:22px"
          onchange="if(this.checked&&this.dataset.k!=='view'){this.closest('tr').querySelector('[data-k=view]').checked=true}if(this.checked&&this.dataset.k==='approve'){this.closest('tr').querySelector('[data-k=edit]').checked=true}"></td>`).join("")}</tr>`).join("")}</tbody></table></div>
    <div class="row" style="gap:8px;margin-top:12px"><button class="btn" id="arGo">Save role</button><button class="btn s" onclick="this.closest('.modal').remove()">Cancel</button></div>`);
  el.querySelector("#arGo").onclick = async () => {
    const perms = {}; el.querySelectorAll("[data-m]").forEach((c) => { if (c.checked) (perms[c.dataset.m] ||= {})[c.dataset.k] = true; });
    const nm = el.querySelector("#arN").value.trim(), bad = []; rsErr("arN", ""); rsErr("arP", "");
    if (nm.length < 2) { rsErr("arN", "Please give the role a name (2 to 40 letters)."); bad.push("arN"); }
    if (!Object.keys(perms).length) { rsErr("arP", "Please tick at least one module (View, Change, Approve or Export)."); bad.push("arP"); }
    if (!rsTop("arTop", bad)) return;
    try { await q(sb.rpc("acl_role_save", { p: { id: id || null, name: nm, description: el.querySelector("#arD").value, block_scoped: el.querySelector("#arB").checked, perms } })); }
    catch (e) { rlHint(e, { acName: "arN", acPerms: "arP" }, "arTop"); return; }
    el.remove(); toast("Role saved ✓"); ACL.sub = "roles"; go("admins");
  };
}
async function rlRoleDel(id) { if (!confirm("Delete this custom role? It is not given to anyone.")) return; await q(sb.rpc("acl_role_delete", { p_id: id })); toast("Role deleted"); go("admins"); }

// ---------- history and phone reveals ----------
function rlLog(el) {
  el.innerHTML = `<div class="card"><button class="btn s" data-ro="ok" onclick="csv('roles-history.csv',[['When','By','What','Person','Role','Details'],...ACL.d.log.map(l=>[l.at,l.by_name||'',l.action,l.user_name||'',l.role_id||'',l.note||''])])">📊 Excel</button>
    ${ACL.d.log.length ? `<table class="btable" style="margin-top:8px"><thead><tr><th>When</th><th>By</th><th>What</th><th>Person</th><th>Details</th></tr></thead><tbody>${ACL.d.log.map((l) => `<tr><td>${rlFd(l.at)} ${new Date(l.at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" })}</td><td>${esc(l.by_name || "")}</td><td>${esc(l.action)}</td><td>${esc(l.user_name || "")}</td><td>${esc(l.note || "")}</td></tr>`).join("")}</tbody></table>` : '<div class="empty">No changes yet.</div>'}</div>`;
  tidy(el);
}
function rlReveals(el) {
  el.innerHTML = `<div class="card"><p class="muted">Phone numbers are hidden everywhere. When an admin shows one, it is recorded here with the reason.</p>
    ${ACL.d.reveals.length ? `<table class="btable"><thead><tr><th>When</th><th>Who</th><th>Whose number</th><th>Why</th></tr></thead><tbody>${ACL.d.reveals.map((v) => `<tr><td>${rlFd(v.at)} ${new Date(v.at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" })}</td><td>${esc(v.by_name || "")}</td><td>${esc(v.name || "")} · ${esc(v.unit || "")} · ••${esc(v.last4 || "")}</td><td>${esc(v.reason)}</td></tr>`).join("")}</tbody></table>` : '<div class="empty">No number has been shown yet.</div>'}</div>`;
  tidy(el);
}

// ---------- shared: show a hidden number with a reason ----------
function rlReveal(kind, id, label) {
  const el = modal(`<h3>👁 Show number – ${esc(label || "")}</h3><p class="muted">Numbers are hidden for privacy. Showing one is recorded with your name and reason, and the super admin can see it.</p>
    <div data-f><label for="rvR">Why do you need it? ${rsR}</label><input id="rvR" maxlength="200" placeholder="e.g. Move-in coordination with the guard"></div><div id="rvTop"></div><div id="rvOut"></div>
    <div class="row" style="gap:8px;margin-top:12px"><button class="btn" id="rvGo">Show number</button><button class="btn s" onclick="this.closest('.modal').remove()">Close</button></div>`);
  el.querySelector("#rvGo").onclick = async () => {
    const r = el.querySelector("#rvR").value.trim(); rsErr("rvR", "");
    if (r.length < 5) { rsErr("rvR", "Please write why you need the number (at least 5 letters)."); return rsTop("rvTop", ["rvR"]); }
    try { const d = await q(sb.rpc("acl_reveal_phone", { p_kind: kind, p_id: id, p_reason: r }));
      el.querySelector("#rvOut").innerHTML = `<div class="vbav" style="margin-top:10px;font-size:20px"><b class="mono">${esc(d.mobile)}</b> <a class="btn s xs" href="tel:${esc(d.mobile)}">📞 Call</a></div>`; el.querySelector("#rvGo").remove();
    } catch (e) { rlHint(e, { acReason: "rvR", denied: "rvR" }, "rvTop"); }
  };
}

// ---------- hidden phone numbers in the other modules (Gate, Daily help, NOC, Hall, EV, Events, Meal Pass) ----------
// The server sends xxxxxx1234 (column mobile_m); the full number only through 👁 Show with a reason, logged.
const PH_COLS = {
  gate_visits: "id,kind,name,mobile_m,company,vehicle,purpose,photo_path,block,flat,status,via,decided_by,decided_name,decided_at,pass_id,staff_id,guard_id,private,in_at,out_at,note,created_at",
  gate_staff: "id,name,kind,photo_path,code,active,added_by,added_by_guard,created_at,trades,status,decided_by_name,decided_at,decision_note,blacklisted,bl_reason,bl_at,bl_by_name,note,added_by_name,address,id_type,id_last4,id_doc_path,photo_at,mobile_m",
  gate_members: "user_id,block,flat,name,mobile_m,role,status,decided_by,decided_at,created_at",
  ev_profiles: "user_id,name,mobile_m,block,flat,updated_at",
  ev_people: "id,reg_id,name,mobile_m,age,gender,block,flat,parent_mobile_m,captain_wish,sort",
  mp_bookings: "id,event_id,user_id,pass_no,token,block,flat,name,adults,children,amount,late_fee,is_package,status,pay_mode,pay_ref,paid_at,paid_by,by_committee,created_by,created_at,cancelled_at,cancel_note,pay_note,collected_name,paid_by_name,cancelled_by,refund_status,refund_note,refund_by_name,refund_at,mobile_m",
};
// rows read straight from a table: put the masked copy where the screens expect the number
function phMask(rows) {
  const fix = (r) => { if (!r || typeof r !== "object") return; if ("mobile_m" in r) r.mobile = r.mobile_m; if ("parent_mobile_m" in r) r.parent_mobile = r.parent_mobile_m;
    for (const v of Object.values(r)) if (Array.isArray(v)) v.forEach(fix); };
  (Array.isArray(rows) ? rows : [rows]).forEach(fix); return rows;
}
// 👁 Show button (super admin, or edit access to the module; "super" = super admin only)
const phShow = (kind, id, label, mod) => (id && canEditMod(mod) && typeof rlReveal === "function"
  ? ` <button class="btn s xs" data-ro="ok" aria-label="Show number of ${esc(label || "")}" onclick="event.stopPropagation();rlReveal('${esc(kind)}','${esc(id)}','${esc(String(label || "").replace(/'/g, ""))}')">👁 Show</button>` : "");
// printed NOC / Hall / EV forms keep the full number (each print is logged); without the right the form prints masked
async function phPrint(kind, r) {
  try { const { data, error } = await sb.rpc("acl_print_contacts", { p_kind: kind, p_id: r.id }); if (!error && data) return { ...r, ...data }; } catch (_) {}
  toast("The form prints with hidden phone numbers – only admins who can change or export this module print full numbers.", "info"); return r;
}
