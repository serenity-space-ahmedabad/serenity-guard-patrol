// Serenity Society Management — Joining & moves (committee). Member requests (owner → committee; tenant / family → owner,
// then committee), move-in / move-out approvals with the dues and NOC checks, and the settings (super admin).
const JN = { d: null, at: 0, f: "open", q: "", mf: "pending", mq: "" };
const JN_STAGE = { owner: ["Waiting for the owner", "pend"], committee: ["Waiting for the committee", "pend"], approved: ["Approved", "ok"], rejected: ["Not approved", "bad"], cancelled: ["Cancelled", "off"] };
const JN_MS = { pending: ["Waiting for approval", "pend"], approved: ["Approved", "ok"], done: ["Completed at the gate", "ok"], rejected: ["Not approved", "bad"], cancelled: ["Cancelled", "off"] };
const jnSt = (m, k) => `<span class="st ${(m[k] || [])[1] || "off"}">${(m[k] || [k])[0]}</span>`;
const jnR = { owner: "Owner", tenant: "Tenant", family: "Family" };
const jnFd = (d) => (d ? new Date(String(d).length === 10 ? d + "T00:00:00" : d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "");
const jnToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const jnRs = (n) => "₹" + Number(n || 0).toLocaleString("en-IN");
async function jnLoad(force) { if (force || !JN.d || Date.now() - JN.at > 15000) { JN.d = await q(sb.rpc("res_admin_requests")); JN.at = Date.now(); } return JN.d; }
const jnBlk = () => (MYROLE?.block && !MYROLE?.is_super ? `<div class="vbav" role="status">🏢 You represent block ${esc(MYROLE.block)}: you can approve and change things there, and view all blocks.</div>` : "");
const jnOff = (d) => jnBlk() + (d.module_on ? "" : `<div class="vbav bad" role="status">⏸ The Flats & residents module is switched off – residents do not see joining or moves yet. Super admin: Settings → Modules on / off.</div>`);

// ---------- member requests ----------
VIEWS.rsJoin = async (m) => {
  const d = await jnLoad(), t = JN.q.trim().toLowerCase(), all = d.requests || [];
  const cnt = (f) => all.filter((r) => f === "open" ? ["owner", "committee"].includes(r.stage) : f === "all" ? true : r.stage === f).length;
  const rows = all.filter((r) => (JN.f === "open" ? ["owner", "committee"].includes(r.stage) : JN.f === "all" || r.stage === JN.f) && (!t || `${r.unit} ${r.name} ${r.mobile || ""}`.toLowerCase().includes(t)));
  const can = canApprove("residents");
  m.innerHTML = `${jnOff(d)}<div class="card"><h3>👤 Member requests ${rsI("Owners are approved by the committee. Tenants and family are approved first by an owner of the flat in the app, then here (setting: owner + committee). Requests marked “role to confirm” come from people already using the app; they keep their access while you decide.")}</h3>
      <div class="row" style="gap:8px;flex-wrap:wrap"><input id="jnQ" placeholder="Search flat, name or mobile" value="${esc(JN.q)}" oninput="JN.q=this.value;clearTimeout(JN.t);JN.t=setTimeout(()=>go('rsJoin'),250)" style="flex:1;min-width:200px">
        <button class="btn s" data-ro="ok" onclick="csv('member-requests.csv',[['Flat','Name','Mobile','Role','Relation','Type','Stage','Owner approval','Decided by','Reason','Asked on'],...JN.rows.map(r=>[r.unit,r.name,r.mobile||'',r.role,r.relation,r.kind==='role'?'Role to confirm':'New member',JN_STAGE[r.stage][0],r.owner_by_name||'',r.decided_by_name||'',r.reason||'',r.created_at.slice(0,10)])])">📊 Excel</button></div>
      <div class="chipsrow">${[["open", "Open"], ["owner", "Waiting for owner"], ["committee", "Waiting for committee"], ["approved", "Approved"], ["rejected", "Not approved"], ["all", "All"]].map(([k, l]) => `<button class="chipbtn ${JN.f === k ? "on" : ""}" onclick="JN.f='${k}';go('rsJoin')">${l} (${cnt(k)})</button>`).join("")}</div>
      <p class="muted" style="margin:6px 0 0">${rows.length} request(s)</p></div>
    <div class="card">${rows.length ? `<table class="btable"><thead><tr><th>Flat</th><th>Person</th><th>Asks to be</th><th>Stage</th><th>Checks</th><th></th></tr></thead><tbody>
      ${rows.map((r) => `<tr><td><b>${esc(r.unit)}</b><div class="muted" style="font-size:12px">${jnFd(r.created_at)}</div></td>
        <td>${esc(r.name)}<div class="muted" style="font-size:12px">📱 ${rsMask(r.mobile)}${r.mobile ? rsShow("request", r.id, r.name, r.block) : ""}${r.kind === "role" ? ' · <span class="st info">already in the app</span>' : ""}</div>${r.note ? `<div class="muted" style="font-size:12px">“${esc(r.note)}”</div>` : ""}</td>
        <td>${jnR[r.role]} · ${esc(r.relation)}</td>
        <td>${jnSt(JN_STAGE, r.stage)}${r.owner_by_name ? `<div class="muted" style="font-size:12px">✓ owner ${esc(r.owner_by_name)}</div>` : ""}${r.decided_by_name && ["approved", "rejected", "cancelled"].includes(r.stage) ? `<div class="muted" style="font-size:12px">${esc(r.decided_by_name)} · ${jnFd(r.decided_at)}</div>` : ""}${r.reason ? `<div class="muted" style="font-size:12px">“${esc(r.reason)}”</div>` : ""}</td>
        <td style="font-size:13px">${r.role === "owner" ? (r.statement_owner ? `✅ Statement owner: ${esc(r.statement_owner)}` : `⚠ No owner of this name in the statement${r.owner_names ? ` (owner: ${esc(r.owner_names)})` : ""}`) : r.owner_names ? `Owner: ${esc(r.owner_names)}` : "No owner recorded"}
          ${Number(r.dues) > 0 ? `<div class="red">Dues ${jnRs(r.dues)}</div>` : ""}</td>
        <td class="row" style="gap:4px">${can && rsInBlock(r.block) && ["owner", "committee"].includes(r.stage) ? `<button class="btn xs" onclick="jnDecide('${r.id}',true)">✓ Approve</button><button class="btn s xs" onclick="jnDecide('${r.id}',false)">✗ Reject</button>` : ""}
          <button class="btn s xs" data-ro="ok" onclick="rsOpen('${esc(r.unit)}','people')">Open flat</button></td></tr>`).join("")}</tbody></table>`
      : `<div class="empty">${JN.f === "open" ? "No requests waiting. 🎉 New ones appear here and as a notification." : "Nothing here."}</div>`}</div>`;
  JN.rows = rows;
};
function jnDecide(id, yes) {
  const r = JN.d.requests.find((x) => x.id === id), early = r.stage === "owner" && r.role !== "family", need = !yes || early;
  const el = modal(`<h3>${yes ? "✓ Approve" : "✗ Not approve"} – ${esc(r.name)}, ${esc(r.unit)}</h3>
    <p>${esc(r.name)} asks to be <b>${jnR[r.role]}</b> (${esc(r.relation)}).${r.role === "owner" && r.statement_owner ? ` They will be linked to the statement owner <b>${esc(r.statement_owner)}</b>.` : ""}</p>
    ${early ? `<div class="vbav bad">The owner of the flat has not answered yet. You can decide without the owner – please write why.</div>` : ""}${r.stage === "owner" && r.role === "family" ? `<div class="vbav">Family member: your approval is enough – the owner does not need to approve as well.</div>` : ""}
    <div data-f><label for="jnWhy">${need ? "Reason " + rsR : "Note (optional)"} ${rsI("The person sees this reason in the app.")}</label><textarea id="jnWhy" rows="3" maxlength="300" placeholder="${yes ? "e.g. Owner confirmed by phone" : "e.g. Not known to the owner; please contact the office"}"></textarea></div>
    <div id="jnTop"></div><div class="row" style="gap:8px;margin-top:12px"><button class="btn" id="jnGo">${yes ? "Approve" : "Not approve"}</button><button class="btn s" onclick="this.closest('.modal').remove()">Cancel</button></div>`);
  el.querySelector("#jnGo").onclick = async () => {
    const why = el.querySelector("#jnWhy").value.trim();
    if (need && why.length < 5) { rsErr("jnWhy", "Please write the reason (at least 5 letters)."); return rsTop("jnTop", ["jnWhy"]); }
    try { await q(sb.rpc("res_req_admin_decide", { p_id: id, p_approve: yes, p_reason: why || null })); }
    catch (e) { if (e?.hint === "rjReason") { rsErr("jnWhy", e.message); rsTop("jnTop", ["jnWhy"]); } return; }
    el.remove(); toast(yes ? "Approved ✓ – the person is told in the app" : "Marked not approved – the person sees your reason"); await jnLoad(true); RS.d = null; go("rsJoin");
  };
}

// ---------- move-in / move-out ----------
VIEWS.rsMoves = async (m) => {
  const d = await jnLoad(), td = jnToday(), t = JN.mq.trim().toLowerCase(), all = d.moves || [];
  const fit = (x, f) => f === "pending" ? x.status === "pending" : f === "today" ? x.on_date === td && ["approved", "done"].includes(x.status) : f === "upcoming" ? x.on_date > td && x.status === "approved" : f === "past" ? x.on_date < td || ["rejected", "cancelled"].includes(x.status) : true;
  const rows = all.filter((x) => fit(x, JN.mf) && (!t || `${x.unit} ${x.names || ""} ${x.by_name || ""} ${x.vehicle || ""}`.toLowerCase().includes(t)));
  const can = canApprove("residents");
  m.innerHTML = `${jnOff(d)}<div class="card"><h3>🚚 Move-in / move-out ${rsI("Residents book a date and slot for shifting. Move-out needs dues cleared (you can approve anyway with a written reason). A tenant's move-in needs the owner's NOC for rent or a rent agreement in Flats & residents. The guard sees approved moves on the gate screen. On the move-out date, the tenants / family marked as leaving lose that flat's app access; their login stays.")}</h3>
      <div class="row" style="gap:8px;flex-wrap:wrap"><input placeholder="Search flat, name or vehicle" value="${esc(JN.mq)}" oninput="JN.mq=this.value;clearTimeout(JN.t);JN.t=setTimeout(()=>go('rsMoves'),250)" style="flex:1;min-width:200px">
        <button class="btn s" data-ro="ok" onclick="csv('moves.csv',[['Date','Slot','Flat','Type','Who','Labourers','Vehicle','Dues','NOC / agreement','Status','Decided by','Reason / override'],...JN.mrows.map(x=>[x.on_date,x.slot_txt||x.slot,x.unit,x.kind==='in'?'Move-in':'Move-out',x.kind==='in'?(x.names||''):(x.leaving||[]).map(p=>p.name).join(', '),x.labourers,x.vehicle||'',x.checks.dues,x.checks.noc===null?'':x.checks.noc?'yes':'no',JN_MS[x.status][0],x.decided_by_name||'',x.reason||x.override_reason||''])])">📊 Excel</button></div>
      <div class="chipsrow">${[["pending", "Waiting"], ["today", "Today"], ["upcoming", "Upcoming"], ["past", "Past"], ["all", "All"]].map(([k, l]) => `<button class="chipbtn ${JN.mf === k ? "on" : ""}" onclick="JN.mf='${k}';go('rsMoves')">${l} (${all.filter((x) => fit(x, k)).length})</button>`).join("")}</div>
      <p class="muted" style="margin:6px 0 0">${rows.length} move(s)</p></div>
    <div class="card">${rows.length ? `<table class="btable"><thead><tr><th>Date & slot</th><th>Flat</th><th>Type</th><th>Details</th><th>Checks</th><th>Status</th><th></th></tr></thead><tbody>
      ${rows.map((x) => `<tr><td><b>${jnFd(x.on_date)}</b><div class="muted" style="font-size:12px">⏰ ${esc(x.slot_txt || x.slot)}</div></td><td><b>${esc(x.unit)}</b><div class="muted" style="font-size:12px">by ${esc(x.by_name || "")}</div></td>
        <td>${x.kind === "in" ? "⬇️ Move-in" : "⬆️ Move-out"}${x.as_tenant ? ' <span class="st info">tenant</span>' : ""}</td>
        <td style="font-size:13px">${x.kind === "in" ? esc(x.names || "") : (x.leaving || []).length ? "Leaving: " + x.leaving.map((p) => esc(p.name) + (p.status === "left" ? " (left)" : "")).join(", ") : "Goods only – nobody leaves for good"}${x.labourers ? ` · 👷 ${x.labourers}` : ""}${x.vehicle ? ` · 🚚 ${esc(x.vehicle)}` : ""}${x.note ? `<div class="muted">“${esc(x.note)}”</div>` : ""}</td>
        <td style="font-size:13px">${x.kind === "out" ? (Number(x.checks.dues) > 0 ? `<span class="st bad">Dues ${jnRs(x.checks.dues)}</span>` : '<span class="st ok">No dues</span>') : ""}${x.kind === "in" && x.as_tenant ? (x.checks.noc ? '<span class="st ok">NOC / agreement ✓</span>' : '<span class="st bad">No NOC / agreement</span>') : ""}</td>
        <td>${jnSt(JN_MS, x.status)}${x.override_reason ? `<div class="muted" style="font-size:12px">Dues override: “${esc(x.override_reason)}”</div>` : ""}${x.reason ? `<div class="muted" style="font-size:12px">“${esc(x.reason)}”</div>` : ""}${x.done_by_name ? `<div class="muted" style="font-size:12px">✓ ${esc(x.done_by_name)}</div>` : ""}${x.access_ended_at ? '<div class="muted" style="font-size:12px">Access ended</div>' : ""}</td>
        <td class="row" style="gap:4px">${can && rsInBlock(x.block) && x.status === "pending" ? `<button class="btn xs" onclick="jnMove('${x.id}',true)">✓ Approve</button><button class="btn s xs" onclick="jnMove('${x.id}',false)">✗ Reject</button>` : ""}<button class="btn s xs" data-ro="ok" onclick="rsOpen('${esc(x.unit)}','people')">Open flat</button></td></tr>`).join("")}</tbody></table>`
      : `<div class="empty">${JN.mf === "pending" ? "No moves waiting for approval. 🎉" : "Nothing here."}</div>`}</div>`;
  JN.mrows = rows;
};
function jnMove(id, yes) {
  const x = JN.d.moves.find((y) => y.id === id), dues = x.kind === "out" && Number(x.checks.dues) > 0, nocBad = yes && x.kind === "in" && x.as_tenant && !x.checks.noc;
  const el = modal(`<h3>${yes ? "✓ Approve" : "✗ Not approve"} – ${x.kind === "in" ? "move-in" : "move-out"}, ${esc(x.unit)}, ${jnFd(x.on_date)}</h3>
    ${nocBad ? `<div class="vbav bad">A tenant's move-in needs the owner's NOC for rent (📝 Applications) or a rent agreement. <button class="btn s xs" onclick="this.closest('.modal').remove();rsOpen('${esc(x.unit)}','tenancy')">Add rent agreement</button></div>` : ""}
    ${yes && dues ? `<div class="vbav bad">Dues of ${jnRs(x.checks.dues)} are pending for ${esc(x.unit)}. Ask the flat to clear them first, or approve anyway with a reason.</div>
      <div data-f><label for="jnOv">Why approve with dues pending ${rsR} ${rsI("Recorded in the flat's history and shown on the move.")}</label><textarea id="jnOv" rows="3" maxlength="300" placeholder="e.g. Owner paid by cheque, clearing on Monday"></textarea></div>` : ""}
    ${!yes ? `<div data-f><label for="jnWhy">Reason ${rsR} ${rsI("The flat sees this reason in the app.")}</label><textarea id="jnWhy" rows="3" maxlength="300" placeholder="e.g. Lift maintenance that day – please choose another date"></textarea></div>` : ""}
    ${yes && x.kind === "out" && (x.leaving || []).length ? `<p class="muted">On ${jnFd(x.on_date)}, ${x.leaving.map((p) => esc(p.name)).join(", ")} lose this flat's app access (gate, notices, bookings). Their login stays.</p>` : ""}
    <div id="jnTop"></div><div class="row" style="gap:8px;margin-top:12px"><button class="btn" id="jnGo" ${nocBad ? "disabled" : ""}>${yes ? "Approve" : "Not approve"}</button><button class="btn s" onclick="this.closest('.modal').remove()">Cancel</button></div>`);
  el.querySelector("#jnGo").onclick = async () => {
    const ov = el.querySelector("#jnOv")?.value.trim() || "", why = el.querySelector("#jnWhy")?.value.trim() || "";
    if (yes && dues && ov.length < 10) { rsErr("jnOv", "Please write why you approve with dues pending (at least 10 letters)."); return rsTop("jnTop", ["jnOv"]); }
    if (!yes && why.length < 5) { rsErr("jnWhy", "Please write the reason (at least 5 letters)."); return rsTop("jnTop", ["jnWhy"]); }
    try { await q(sb.rpc("res_move_admin_decide", { p_id: id, p_approve: yes, p_reason: why || null, p_override: ov || null })); }
    catch (e) { const f = { rmDues: "jnOv", rmReason: "jnWhy" }[e?.hint]; if (f && el.querySelector("#" + f)) { rsErr(f, e.message); rsTop("jnTop", [f]); } return; }
    el.remove(); toast(yes ? "Approved ✓ – the flat is told and the guard sees it on the day" : "Marked not approved – the flat sees your reason"); await jnLoad(true); go("rsMoves");
  };
}

// ---------- settings ----------
VIEWS.rsJoinSet = async (m) => {
  const d = await jnLoad(true), c = d.cfg, ed = d.is_super; JN.slots = (c.slots || []).map((s) => ({ ...s })); JN.blocked = [...(c.blocked_dates || [])];
  m.innerHTML = `${jnOff(d)}<div class="card"><h3>⚙️ Joining & move settings ${rsI("Only the super admin can change these. Every change is recorded in the history.")}</h3>${ed ? "" : '<div class="vbav">View only – the super admin changes these settings.</div>'}
    <div id="jsTop"></div>
    <div data-f style="margin-top:10px"><label>Who approves tenants and family ${rsR} ${rsI("Owner + committee: an owner of the flat approves in the app, then the committee. Owner only: the owner's approval is final; the committee is not asked.")}</label>
      <div class="chipsrow" id="jsAp" role="radiogroup">${[["owner_committee", "Owner + committee"], ["owner_only", "Owner only"]].map(([k, l]) => `<button type="button" role="radio" aria-checked="${c.approval === k}" class="chipbtn ${c.approval === k ? "on" : ""}" ${ed ? `onclick="JN.ap='${k}';this.parentElement.querySelectorAll('.chipbtn').forEach(b=>b.classList.toggle('on',b===this))"` : "disabled"}>${l}</button>`).join("")}</div></div>
    <div data-f style="margin-top:12px"><label>Move time slots ${rsR} ${rsI("Residents pick one of these for a move-in or move-out. 1 to 6 slots; end after start.")}</label><div id="jsSlots"></div>${ed ? '<button class="btn s xs" style="margin-top:6px" onclick="jnSlotAdd()">➕ Add slot</button>' : ""}</div>
    <div data-f style="margin-top:12px"><label for="jsBd">Days with no moves ${rsI("e.g. festival days, lift maintenance. Residents cannot book these dates.")}</label><div id="jsBl" class="chipsrow"></div>
      ${ed ? `<div class="row" style="gap:6px;margin-top:6px"><input id="jsBd" type="date" min="${jnToday()}" style="max-width:200px"><button class="btn s xs" onclick="jnBlockAdd()">➕ Add date</button></div>` : ""}</div>
    <div class="g2" style="margin-top:12px"><div data-f><label for="jsLab">Maximum labourers per move ${rsR}</label><input id="jsLab" type="number" min="0" max="100" value="${c.max_labourers}" ${ed ? "" : "disabled"}></div>
      <div data-f><label for="jsAh">Book up to (days ahead) ${rsR}</label><input id="jsAh" type="number" min="1" max="365" value="${c.days_ahead}" ${ed ? "" : "disabled"}></div></div>
    <div data-f style="margin-top:12px"><label for="jsPi">Pilot flats ${rsR} ${rsI("Only these flats see My flat (joining, approvals, moves) while the module is being tested. Separate with commas, e.g. E-903, A-101, SHOP-5.")}</label><input id="jsPi" value="${esc((c.pilot_flats || []).join(", "))}" ${ed ? "" : "disabled"}></div>
    ${ed ? '<button class="btn" style="margin-top:14px" onclick="jnSetSave()">Save settings</button>' : ""}
    <p class="muted" style="font-size:12.5px;margin-top:8px">${c.updated_by_name ? `Last changed by ${esc(c.updated_by_name)} on ${jnFd(c.updated_at)}` : ""}</p></div>`;
  JN.ap = c.approval; JN.ed = ed; jnSlotsDraw(); jnBlDraw();
};
function jnSlotsDraw() { const el = document.getElementById("jsSlots"); if (!el) return; el.innerHTML = JN.slots.map((s, i) => `<div class="row" style="gap:6px;margin-top:6px;align-items:center"><input type="time" aria-label="Slot ${i + 1} start" value="${esc(s.from)}" onchange="JN.slots[${i}].from=this.value" ${JN.ed ? "" : "disabled"} style="max-width:140px"> to
    <input type="time" aria-label="Slot ${i + 1} end" value="${esc(s.to)}" onchange="JN.slots[${i}].to=this.value" ${JN.ed ? "" : "disabled"} style="max-width:140px">${JN.ed && JN.slots.length > 1 ? `<button class="btn s xs" aria-label="Remove slot ${i + 1}" onclick="JN.slots.splice(${i},1);jnSlotsDraw()">✕</button>` : ""}</div>`).join(""); }
function jnSlotAdd() { if (JN.slots.length >= 6) return toast("Up to 6 slots.", "err"); JN.slots.push({ k: "", from: "", to: "" }); jnSlotsDraw(); }
function jnBlDraw() { const el = document.getElementById("jsBl"); if (el) el.innerHTML = JN.blocked.length ? JN.blocked.map((d, i) => `<span class="st off">${jnFd(d)}${JN.ed ? ` <button class="btn s xs" aria-label="Remove ${d}" onclick="JN.blocked.splice(${i},1);jnBlDraw()">✕</button>` : ""}</span>`).join(" ") : '<span class="muted">None</span>'; }
function jnBlockAdd() { const v = document.getElementById("jsBd").value; if (!v) return rsErr("jsBd", "Please pick a date first."); rsErr("jsBd", ""); if (!JN.blocked.includes(v)) JN.blocked.push(v); JN.blocked.sort(); jnBlDraw(); }
async function jnSetSave() {
  const bad = [], lab = Number(document.getElementById("jsLab").value), ah = Number(document.getElementById("jsAh").value), pi = document.getElementById("jsPi").value.split(/[,\s]+/).map((x) => x.trim().toUpperCase()).filter(Boolean);
  ["jsSlots", "jsLab", "jsAh", "jsPi"].forEach((id) => rsErr(id, ""));
  if (!JN.slots.length || JN.slots.some((s) => !/^\d{2}:\d{2}$/.test(s.from || "") || !/^\d{2}:\d{2}$/.test(s.to || "") || s.to <= s.from)) { rsErr("jsSlots", "Each slot needs a start and an end time, like 09:00 to 13:00 (end after start)."); bad.push("jsSlots"); }
  if (!Number.isInteger(lab) || lab < 0 || lab > 100) { rsErr("jsLab", "Enter a number from 0 to 100."); bad.push("jsLab"); }
  if (!Number.isInteger(ah) || ah < 1 || ah > 365) { rsErr("jsAh", "Enter a number of days from 1 to 365."); bad.push("jsAh"); }
  if (!pi.length || pi.some((x) => !/^[A-Z]+-\d+$/.test(x))) { rsErr("jsPi", "Write flats like E-903, A-101 or SHOP-5, separated by commas."); bad.push("jsPi"); }
  if (!rsTop("jsTop", bad)) return;
  try { await q(sb.rpc("res_admin_settings", { p: { approval: JN.ap, slots: JN.slots, blocked_dates: JN.blocked, max_labourers: lab, days_ahead: ah, pilot_flats: pi } })); }
  catch (e) { const f = { rsSlots: "jsSlots", rsLab: "jsLab", rsAhead: "jsAh", rsPilot: "jsPi", rsBlocked: "jsBd" }[e?.hint]; if (f && document.getElementById(f)) { rsErr(f, e.message); rsTop("jsTop", [f]); } return; }
  toast("Settings saved ✓"); go("rsJoinSet");
}
