// Serenity Society Management — Notices & Correspondence (committee)
// Send notices to flats (templates or own text, auto-filled), outward / inward numbers, delivery and read tracking,
// replies and letters received, one thread per notice, flat history, facilities on hold, registers and exports.
const NTC = { d: null, at: 0, fy: "", q: "", st: "", bl: "", from: "", to: "", fac: "", f: null, hist: "" };
const NTC_FAC = { hall: "🏛️ Hall / common-area booking", evc: "🔌 EV charger registration", meal: "🍽️ Event meal passes", gym: "🏋️ Gym access" };
const NTC_KIND = { reply: "Reply", objection: "Objection", payment_proof: "Payment proof", letter: "Letter", other: "Other" };
const NTC_MODE = { app: "📱 App", hand: "✋ Hand delivery", post: "📮 Registered post", email: "✉️ Email", other: "Other" };
const ntInfo = (t) => (typeof UIInfo !== "undefined" ? UIInfo.i(t) : "");
const ntReq = '<span class="req" title="Required">*</span>';
const ntRs = (n) => (n == null || n === "" ? "–" : `₹${Number(n).toLocaleString("en-IN")}`);
async function ntLoad(force) { if (force || !NTC.d || Date.now() - NTC.at > 15000 || (NTC.fy && NTC.d.fy !== NTC.fy)) { NTC.d = await q(sb.rpc("notice_admin_home", { p_fy: NTC.fy || null })); NTC.at = Date.now(); NTC.fy = NTC.d.fy; } return NTC.d; }
const ntStatus = (n) => n.status === "closed" ? '<span class="chip">Closed</span>' : n.status === "replied" ? '<span class="chip approved">Reply received</span>'
  : n.reply_by && n.reply_by < new Date().toISOString().slice(0, 10) ? '<span class="chip rejected">Reply overdue</span>' : '<span class="chip pending">Awaiting reply</span>';
const ntRead = (n) => n.read ? `<span class="chip approved" title="${esc((n.recipients || []).filter((r) => r.read_at).map((r) => `${r.role}: ${fmtDateTime(r.read_at)}`).join("; "))}">👁 Read</span>`
  : n.delivered ? '<span class="chip">✓ Delivered</span>' : '<span class="chip pending">Not delivered</span>';
const ntFy = (d) => `<select onchange="NTC.fy=this.value;go(tab)" aria-label="Financial year">${[...new Set([d.fy, ...(d.fys || [])])].sort().reverse().map((y) => `<option ${y === d.fy ? "selected" : ""}>${y}</option>`).join("")}</select>`;
async function ntSign(path) { const { data } = await sb.storage.from("notices").createSignedUrl(path, 300); if (!data?.signedUrl) return toast("Could not open the file – please try again.", "err"); window.open(data.signedUrl, "_blank", "noopener"); }
const ntFiles = (fs) => (fs || []).map((f) => `<button class="btn s xs" data-ro="ok" onclick="ntSign('${esc(f.path)}')">📎 ${esc(f.name || "file")}</button>`).join(" ");
async function ntUpload(input) {
  const { data: { user } } = await sb.auth.getUser(), out = [];
  for (const f of [...(input?.files || [])].slice(0, 5)) {
    if (f.size > 5242880) throw new Error(`${f.name} is larger than 5 MB – please attach a smaller file.`);
    if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(f.type)) throw new Error(`${f.name}: only photos (JPG, PNG) or PDF can be attached.`);
    const path = `${user.id}/${crypto.randomUUID()}-${f.name.replace(/[^\w.\-]+/g, "_").slice(-60)}`;
    const { error } = await sb.storage.from("notices").upload(path, f, { contentType: f.type });
    if (error) throw new Error(`${f.name} did not upload – please check the internet and try again.`);
    out.push({ path, name: f.name });
  }
  return out;
}
// show / clear an error under one field of a form
function ntErr(id, msg) { const el = document.getElementById(id), box = el?.closest("[data-f]") || el?.parentElement; if (!box) return; box.querySelector(".ferr")?.remove(); el.classList.toggle("inv", !!msg); if (msg) box.insertAdjacentHTML("beforeend", `<div class="ferr" role="alert">⚠ ${msg}</div>`); }
function ntErrs(list, topId) {
  const top = document.getElementById(topId); if (top) top.innerHTML = list.length ? `<div class="ferr" role="alert" style="font-weight:700">⚠ Please correct the ${list.length} field(s) marked in red.</div>` : "";
  if (list.length) { document.getElementById(list[0])?.scrollIntoView({ block: "center" }); document.getElementById(list[0])?.focus?.(); }
}

// ---------- dashboard ----------
VIEWS.ntcDash = async (m) => {
  const d = await ntLoad(true), N = d.notices, today = new Date().toISOString().slice(0, 10);
  const pend = N.filter((n) => n.status === "sent" && n.reply_by), over = pend.filter((n) => n.reply_by < today);
  m.innerHTML = `${d.module_on ? "" : '<div class="card" style="border:2px solid #f59e0b"><b>⚠ Notices are switched off for residents</b> – holds are not enforced. Turn on in ⚙️ Settings → 🔌 Modules on / off.</div>'}
    <div class="card"><div class="row" style="align-items:center"><h3 style="flex:1;margin:0">📨 Notices & correspondence · FY ${ntFy(d)}</h3>${canEditMod("notices") ? '<button class="btn" onclick="go(\'ntcNew\')">➕ New notice</button>' : ""}</div>
      <p class="help">In the app for pilot flats (${esc((d.cfg.pilot_flats || []).join(", "))}). Every flat can be sent a printed notice. Numbers: SS/NOTICE/OUT/… and SS/NOTICE/IN/….</p></div>
    <div class="kpis"><div class="kpi"><div class="v">${N.length}</div><div class="l">Notices sent</div></div><div class="kpi"><div class="v">${N.filter((n) => n.read).length}</div><div class="l">Read in the app</div></div>
      <div class="kpi"><div class="v">${pend.length}</div><div class="l">Pending reply${over.length ? ` · <b style="color:#dc2626">${over.length} overdue</b>` : ""}</div></div>
      <div class="kpi"><div class="v">${d.inward.length}</div><div class="l">Replies & letters received</div></div>
      <div class="kpi"><div class="v">${new Set(d.blocks.map((b) => b.unit)).size}</div><div class="l">Flats with facilities on hold</div></div></div>
    <div class="card"><h3>Latest notices</h3>${ntTable(N.slice(0, 15))}</div>`;
};
function ntTable(rows) {
  return rows.length ? `<table class="btable"><thead><tr><th>Outward no.</th><th>Date</th><th>Flat</th><th>Subject</th><th>Delivery</th><th>Reply by</th><th>Status</th><th></th></tr></thead><tbody>
    ${rows.map((n) => `<tr><td class="mono">${esc(n.out_no)}</td><td>${fmtDate(n.created_at)}</td><td><b>${esc(n.unit)}</b><div class="muted">${esc(n.owner_name || "")}</div></td><td>${esc(n.subject)}${(n.blocks || []).some((b) => b.active) ? ' <span class="chip rejected">⛔ on hold</span>' : ""}</td>
      <td>${ntRead(n)}${(n.deliveries || []).filter((x) => x.mode !== "app").map((x) => `<div class="muted">${NTC_MODE[x.mode]} ${fmtDate(x.on_date)}</div>`).join("")}</td><td>${n.reply_by ? fmtDate(n.reply_by) : "–"}</td><td>${ntStatus(n)}${n.replies ? `<div class="muted">${n.replies} inward</div>` : ""}</td>
      <td><button class="btn s xs" data-ro="ok" onclick="ntOpen('${n.id}')">Open</button></td></tr>`).join("")}</tbody></table>` : '<div class="empty">No notices yet.</div>';
}

// ---------- new notice ----------
VIEWS.ntcNew = async (m) => {
  const d = await ntLoad();
  if (!canEditMod("notices")) return (m.innerHTML = '<div class="card">Only committee members with the Notices module can send notices.</div>');
  const F = (NTC.f ||= { units: [], template: "dues", lang: "en", subject: "", body: "", reply_by: "", facilities: [], to_tenant: true, block_now: false, block_since: "", info: {} });
  const T = d.cfg.templates || [];
  if (!F.subject && !F.body) ntTpl(F.template, true);
  const unitChips = F.units.map((u) => { const i = F.info[u] || {}; return `<span class="chip" style="display:inline-flex;gap:6px;align-items:center;margin:2px">${esc(u)}${i.owner ? ` · ${esc(i.owner)}` : ""}${i.dues?.out != null ? ` · ${ntRs(i.dues.out)}` : ""}${i.in_app ? " · 📱" : " · 🖨️"}${(i.blocks || []).length ? " · ⛔" : ""}
    <a href="#" aria-label="Remove ${esc(u)}" onclick="NTC.f.units=NTC.f.units.filter(x=>x!=='${esc(u)}');go('ntcNew');return false">✖</a></span>`; }).join("");
  m.innerHTML = `<div class="card"><h3 style="margin-top:0">➕ New notice</h3><p class="muted" style="margin:0 0 8px">${ntReq} = required. One notice with its own outward number is made for each flat.</p><div id="ntTop"></div>
    <div data-f><label>Flats ${ntReq} ${ntInfo("Type a flat like E-903 and press Add, or add every flat with dues above an amount. 📱 = gets it in the app (pilot flats); 🖨️ = print and deliver by hand or post.")}</label>
      <div class="row"><input id="ntU" placeholder="e.g. E-903" style="width:140px" onkeydown="if(event.key==='Enter')ntAddUnit()"><button class="btn s" type="button" onclick="ntAddUnit()">Add</button>
        <span class="muted" style="align-self:center">or flats with dues of at least</span><input id="ntDueMin" inputmode="numeric" placeholder="₹ 5000" style="width:110px"><input id="ntDueDays" inputmode="numeric" placeholder="days 90" style="width:100px"><button class="btn s" type="button" onclick="ntAddDefaulters()">Add defaulters</button></div>
      <div id="ntUnits" style="margin-top:6px">${unitChips || '<span class="muted">No flat chosen yet.</span>'}</div></div>
    <div class="row" style="margin-top:10px"><div data-f><label>Template ${ntInfo("Choosing a template fills the subject and text. Words in braces are filled for each flat: {owner}, {flat}, {amount}, {days}, {reply_by}, {date}, {facilities}, {out_no}.")}</label>
        <select id="ntT" onchange="ntTpl(this.value)">${T.map((t) => `<option value="${t.k}" ${F.template === t.k ? "selected" : ""}>${esc(t.name)}</option>`).join("")}<option value="" ${!F.template ? "selected" : ""}>Own text (no template)</option></select></div>
      <div data-f><label>Language ${ntReq}</label><select id="ntL" onchange="NTC.f.lang=this.value;ntTpl(NTC.f.template)"><option value="en" ${F.lang === "en" ? "selected" : ""}>English</option><option value="gu" ${F.lang === "gu" ? "selected" : ""}>ગુજરાતી</option></select></div>
      <div data-f><label>Reply / pay by ${ntInfo("The date shown in the notice. A notice with a date and no reply is shown as overdue after this date.")}</label><input id="ntR" type="date" value="${esc(F.reply_by)}" min="${new Date().toISOString().slice(0, 10)}"></div></div>
    <div data-f style="margin-top:8px"><label>Subject ${ntReq}</label><input id="ntS" maxlength="200" value="${esc(F.subject)}" style="width:100%"></div>
    <div data-f style="margin-top:8px"><label>Notice text ${ntReq}</label><textarea id="ntB" rows="12" style="width:100%">${esc(F.body)}</textarea></div>
    <div data-f style="margin-top:8px"><label>Facilities that may be restricted ${ntInfo("Listed in the notice. Water, electricity, lift, security and garbage collection can never be stopped, so they are not in this list.")}</label>
      <div class="row" style="gap:14px">${Object.entries(NTC_FAC).map(([k, l]) => `<label style="display:flex;gap:6px;align-items:center;font-weight:500"><input type="checkbox" class="ntFac" value="${k}" ${F.facilities.includes(k) ? "checked" : ""}> ${l}</label>`).join("")}</div>
      <label style="display:flex;gap:6px;align-items:center;font-weight:500;margin-top:6px"><input type="checkbox" id="ntHold" ${F.block_now ? "checked" : ""} onchange="document.getElementById('ntHoldBox').style.display=this.checked?'':'none'"> Put the ticked facilities on hold now (for a final notice)</label>
      <div id="ntHoldBox" data-f style="${F.block_now ? "" : "display:none"}"><label>Hold from ${ntReq}</label><input id="ntHS" type="date" value="${esc(F.block_since || new Date().toISOString().slice(0, 10))}"></div></div>
    <label style="display:flex;gap:6px;align-items:center;font-weight:500;margin-top:8px"><input type="checkbox" id="ntTen" ${F.to_tenant ? "checked" : ""}> Also send to the tenant in the app (if the flat has one)</label>
    <div data-f style="margin-top:8px"><label>Attachments (photo or PDF, up to 5, 5 MB each)</label><input id="ntF" type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf"></div>
    <div class="row" style="margin-top:14px"><button class="btn" id="ntGo" onclick="ntSend(this)">📨 Send ${F.units.length > 1 ? F.units.length + " notices" : "notice"}</button><button class="btn s" onclick="ntPreview()">👁 Preview first notice</button><button class="btn s" onclick="NTC.f=null;go('ntcDash')">Cancel</button></div></div>`;
};
function ntGrab() {
  const F = NTC.f, v = (id) => document.getElementById(id)?.value ?? "";
  Object.assign(F, { template: v("ntT"), lang: v("ntL") || "en", subject: v("ntS"), body: v("ntB"), reply_by: v("ntR"), facilities: [...document.querySelectorAll(".ntFac:checked")].map((x) => x.value),
    block_now: !!document.getElementById("ntHold")?.checked, block_since: v("ntHS"), to_tenant: !!document.getElementById("ntTen")?.checked });
}
function ntTpl(k, quiet) {
  const F = NTC.f; if (!quiet) ntGrab(); F.template = k;
  const t = (NTC.d.cfg.templates || []).find((x) => x.k === k);
  if (t) { F.subject = F.lang === "gu" ? t.subject_gu || t.subject : t.subject; F.body = F.lang === "gu" ? t.body_gu || t.body : t.body; F.facilities = [...(t.facilities || [])]; }
  if (!quiet) go("ntcNew");
}
async function ntInfoFor(units) {
  const need = units.filter((u) => !NTC.f.info[u]); if (!need.length) return;
  for (const x of await q(sb.rpc("notice_flat_info", { p_units: need }))) NTC.f.info[x.unit] = x;
}
const ntNorm = (u) => String(u || "").trim().toUpperCase().replace(/\s+/g, "").replace(/^([A-I])(\d)/, "$1-$2");
async function ntAddUnit() {
  ntGrab(); const u = ntNorm(document.getElementById("ntU").value);
  if (!/^[A-I]-\d{1,4}$/.test(u)) return ntErr("ntU", "Type the flat as block-number, e.g. E-903 (blocks A to I).");
  if (!NTC.f.units.includes(u)) NTC.f.units.push(u);
  await ntInfoFor([u]); go("ntcNew");
}
async function ntAddDefaulters() {
  ntGrab(); const min = document.getElementById("ntDueMin").value.replace(/[^\d.]/g, ""), days = document.getElementById("ntDueDays").value.replace(/\D/g, "");
  if (!min && !days) return ntErr("ntDueMin", "Enter a minimum amount, a number of overdue days, or both.");
  if (!canMod("accounts")) return toast("Adding defaulters needs view access to Accounts. Add flats one by one instead.", "err");
  const all = await q(sb.rpc("acc_members")), add = all.filter((f) => Number(f.out) > 0 && (!min || Number(f.out) >= +min) && (!days || (f.days || 0) >= +days)).map((f) => `${f.block}-${f.flat}`);
  if (!add.length) return toast("No flat matches those dues.", "err");
  if (add.length > 100) return toast(`${add.length} flats match – please narrow it to 100 or fewer (raise the amount or days).`, "err");
  NTC.f.units = [...new Set([...NTC.f.units, ...add])]; await ntInfoFor(NTC.f.units); toast(`${add.length} flat(s) added`); go("ntcNew");
}
function ntValidate() {
  const F = NTC.f, bad = [], today = new Date().toISOString().slice(0, 10);
  ["ntU", "ntS", "ntB", "ntR", "ntHS"].forEach((id) => ntErr(id, ""));
  if (!F.units.length) { ntErr("ntU", "Please add at least one flat."); bad.push("ntU"); }
  if (F.subject.trim().length < 5) { ntErr("ntS", "Please write a subject (at least 5 letters)."); bad.push("ntS"); }
  if (F.body.trim().length < 20) { ntErr("ntB", "Please write the notice text (at least 20 letters)."); bad.push("ntB"); }
  if (F.reply_by && F.reply_by < today) { ntErr("ntR", "The reply / pay-by date cannot be in the past."); bad.push("ntR"); }
  if (/\{reply_by\}/.test(F.body) && !F.reply_by) { ntErr("ntR", "The text uses {reply_by} – please choose the date."); bad.push("ntR"); }
  if (/\{facilities\}/.test(F.body) && !F.facilities.length) { ntErr("ntB", "The text uses {facilities} – tick at least one facility below, or remove it from the text."); bad.push("ntB"); }
  if (F.block_now && !F.facilities.length) { ntErr("ntHS", "Tick the facilities to put on hold, or untick “Put on hold now”."); bad.push("ntHS"); }
  if (F.block_now && !F.block_since) { ntErr("ntHS", "Please choose the date the hold starts."); bad.push("ntHS"); }
  const left = (F.subject + F.body).match(/\{(?!owner|flat|amount|days|reply_by|date|facilities|out_no)[^}]*\}/);
  if (left) { ntErr("ntB", `“${left[0]}” is not a known blank. Use {owner}, {flat}, {amount}, {days}, {reply_by}, {date}, {facilities} or {out_no}.`); bad.push("ntB"); }
  ntErrs(bad, "ntTop"); return !bad.length;
}
function ntFill(text, u) {
  const F = NTC.f, i = F.info[u] || {}, gu = F.lang === "gu", fd = (x) => (x ? fmtDate(x) : "–");
  const fac = F.facilities.map((k) => ({ hall: ["Hall / common-area booking", "હૉલ / કોમન એરિયા બુકિંગ"], evc: ["EV charger registration", "EV ચાર્જર નોંધણી"], meal: ["Event meal passes", "કાર્યક્રમના મીલ પાસ"], gym: ["Gym access", "જિમ"] }[k][gu ? 1 : 0])).join(", ") || "–";
  if (i.dues?.days == null) text = text.replace(/\s*\(\{days\}[^)]*\)/g, "");
  return text.replaceAll("{owner}", i.owner || "Member").replaceAll("{flat}", u).replaceAll("{amount}", i.dues?.out != null ? Number(i.dues.out).toLocaleString("en-IN") : "–").replaceAll("{days}", i.dues?.days ?? "–")
    .replaceAll("{reply_by}", fd(F.reply_by)).replaceAll("{date}", fd(new Date().toISOString())).replaceAll("{facilities}", fac).replaceAll("{out_no}", "SS/NOTICE/OUT/… (given on sending)");
}
async function ntPreview() {
  ntGrab(); if (!NTC.f.units.length) { ntErr("ntU", "Please add at least one flat."); return ntErrs(["ntU"], "ntTop"); }
  const u = NTC.f.units[0]; await ntInfoFor([u]); const [b, f] = u.split("-");
  AppPrint.notice({ out_no: "(number on sending)", created_at: new Date().toISOString(), block: b, flat: f, owner_name: NTC.f.info[u]?.owner || "Member", to_tenant: NTC.f.to_tenant, lang: NTC.f.lang,
    subject: ntFill(NTC.f.subject, u), body: ntFill(NTC.f.body, u), reply_by: NTC.f.reply_by, facilities: NTC.f.facilities, signatories: NTC.d.cfg.signatories });
}
async function ntSend(b) {
  ntGrab(); if (!ntValidate()) return;
  const F = NTC.f, offApp = F.units.filter((u) => !(F.info[u] || {}).in_app);
  if (!confirm(`Send ${F.units.length} notice(s)? Each gets an outward number that cannot be changed or reused.${offApp.length ? `\n\n${offApp.length} flat(s) are not in the app pilot – print and deliver those by hand or post.` : ""}${F.block_now ? "\n\nThe ticked facilities go on hold from " + F.block_since + "." : ""}`)) return;
  b.disabled = true; let files = [];
  try { files = await ntUpload(document.getElementById("ntF")); } catch (e) { b.disabled = false; ntErr("ntF", e.message); return ntErrs(["ntF"], "ntTop"); }
  try {
    const r = await q(sb.rpc("notice_send", { p: { units: F.units, template: F.template, lang: F.lang, subject: F.subject, body: F.body, reply_by: F.reply_by || null, facilities: F.facilities, to_tenant: F.to_tenant, block_now: F.block_now, block_since: F.block_since || null, files } }));
    NTC.f = null; await ntLoad(true);
    modal(`<h3 style="margin-top:0">✅ ${r.length} notice(s) sent</h3><table class="btable"><thead><tr><th>Flat</th><th>Outward no.</th><th>In the app</th></tr></thead><tbody>${r.map((x) => `<tr><td>${esc(x.unit)}</td><td class="mono">${esc(x.out_no)}</td><td>${x.recipients ? `📱 ${x.recipients} person(s)` : "🖨️ print & deliver"}</td></tr>`).join("")}</tbody></table>
      <div class="row" style="margin-top:10px"><button class="btn" onclick="ntPrint(${esc(JSON.stringify(r.map((x) => x.id)))})">🖨️ Print all</button><button class="btn s" onclick="this.closest('.modal').remove();go('ntcList')">Go to the register</button></div>`);
  } finally { b.disabled = false; }
}
function ntPrint(ids) { const list = NTC.d.notices.filter((n) => ids.includes(n.id)).map((n) => ({ ...n, signatories: NTC.d.cfg.signatories })); if (!list.length) return toast("Notice not found in this year.", "err"); AppPrint.notice(list.length === 1 ? list[0] : list); }

// ---------- one notice: the full thread ----------
async function ntOpen(id) {
  let n = NTC.d.notices.find((x) => x.id === id); if (!n) { await ntLoad(true); n = NTC.d.notices.find((x) => x.id === id); } if (!n) return toast("Notice not found.", "err");
  const ed = canEditMod("notices") && n.status !== "closed", today = new Date().toISOString().slice(0, 10);
  const items = [{ at: n.created_at, html: `<b class="mono">${esc(n.out_no)}</b> · OUT · notice sent by ${esc(n.created_by_name || "")}${ntFiles(n.files) ? " " + ntFiles(n.files) : ""}` },
    ...(n.recipients || []).flatMap((r) => [r.delivered_at && { at: r.delivered_at, html: `✓ delivered in the app to ${esc(r.role)} ${esc(r.name || "")}` }, r.read_at && { at: r.read_at, html: `👁 read by ${esc(r.role)} ${esc(r.name || "")}` }]).filter(Boolean),
    ...(n.deliveries || []).filter((x) => x.mode !== "app").map((x) => ({ at: x.on_date + "T12:00:00+05:30", html: `${NTC_MODE[x.mode]} on ${fmtDate(x.on_date)} by ${esc(x.by_name)}${x.ref ? ` · receipt <span class="mono">${esc(x.ref)}</span>` : ""}${x.note ? ` – ${esc(x.note)}` : ""}` })),
    ...(n.inward || []).map((i) => ({ at: i.at, html: `<b class="mono">${esc(i.in_no)}</b> · IN · ${NTC_KIND[i.kind]} from ${esc(i.from_name)} (${NTC_MODE[i.mode]}, ${fmtDate(i.received_on)}): ${esc(i.summary)} ${ntFiles(i.files)}` })),
    ...(n.blocks || []).flatMap((b) => [{ at: b.since + "T00:00:00+05:30", html: `⛔ ${NTC_FAC[b.facility]} on hold from ${fmtDate(b.since)} – ${esc(b.reason)}` }, b.lifted_at && { at: b.lifted_at, html: `✅ ${NTC_FAC[b.facility]} restored by ${esc(b.lifted_by_name || "")} – ${esc(b.lift_reason || "")}${b.lift_in_no ? ` (${esc(b.lift_in_no)})` : ""}` }]).filter(Boolean),
    ...(n.status === "closed" ? [{ at: n.closed_at, html: `🔒 closed by ${esc(n.closed_by_name || "")} – ${esc(n.close_note || "")}` }] : [])].sort((a, b) => (a.at < b.at ? -1 : 1));
  const act = (n.blocks || []).filter((b) => b.active);
  modal(`<h3 style="margin-top:0">📨 ${esc(n.out_no)} · ${esc(n.unit)} ${ntStatus(n)} ${ntRead(n)}</h3>
    <div class="muted">${esc(n.owner_name || "")} · ${fmtDateTime(n.created_at)}${n.reply_by ? ` · reply by <b>${fmtDate(n.reply_by)}</b>` : ""}${n.amount_due != null ? ` · dues at sending ${ntRs(n.amount_due)}` : ""}</div>
    <div style="margin:8px 0;padding:8px;border:1px solid var(--line,#e7e5e4);border-radius:10px;max-height:180px;overflow:auto;white-space:pre-wrap"><b>${esc(n.subject)}</b>\n\n${esc(n.body)}</div>
    <h4 style="margin:10px 0 4px">🧵 Communication chain</h4><ol class="ntchain">${items.map((x) => `<li><span class="muted">${fmtDateTime(x.at)}</span> ${x.html}</li>`).join("")}</ol>
    ${act.length ? `<h4 style="margin:10px 0 4px">⛔ On hold now</h4>${act.map((b) => `<div class="row" style="align-items:center">${NTC_FAC[b.facility]} since ${fmtDate(b.since)} ${ed || canEditMod("notices") ? `<button class="btn s xs" onclick="ntRestore('${b.id}','${n.id}')">Restore</button>` : ""}</div>`).join("")}` : ""}
    <div class="row" style="margin-top:12px;flex-wrap:wrap"><button class="btn s" data-ro="ok" onclick="ntPrint(['${n.id}'])">🖨️ Print / PDF</button>
      ${ed ? `<button class="btn s" onclick="ntDelivForm('${n.id}')">✋ Record hand / post delivery</button><button class="btn s" onclick="ntInForm('${n.id}')">📥 Add inward (reply / letter)</button>
      <button class="btn s" onclick="ntHoldForm('${n.id}')">⛔ Put facilities on hold</button><button class="btn s" onclick="ntCloseForm('${n.id}')">🔒 Close</button>` : ""}
      <button class="btn s" data-ro="ok" onclick="this.closest('.modal').remove();NTC.hist='${esc(n.unit)}';go('ntcFlat')">🏠 Flat history</button><button class="btn s" data-ro="ok" onclick="this.closest('.modal').remove()">Close window</button></div>
    <div id="ntSub"></div>`);
}
const ntReopen = async (id) => { document.querySelector(".modal")?.remove(); await ntLoad(true); ntOpen(id); if (typeof tab !== "undefined") go(tab); };
function ntDelivForm(id) {
  document.getElementById("ntSub").innerHTML = `<div class="card" style="margin-top:10px"><h4 style="margin-top:0">✋ Record delivery</h4><div id="ndTop"></div>
    <div class="row"><div data-f><label>How ${ntReq}</label><select id="ndM"><option value="hand">Hand delivery</option><option value="post">Registered post</option></select></div>
      <div data-f><label>Date ${ntReq}</label><input id="ndD" type="date" value="${new Date().toISOString().slice(0, 10)}" max="${new Date().toISOString().slice(0, 10)}"></div>
      <div data-f><label>Delivered by ${ntReq}</label><input id="ndB" placeholder="Name"></div><div data-f><label>Post receipt no. (needed for registered post)</label><input id="ndR" placeholder="e.g. RG123456789IN"></div></div>
    <div data-f><label>Note</label><input id="ndN" style="width:100%" placeholder="e.g. received by the owner's wife, signed the slip"></div>
    <button class="btn" style="margin-top:8px" onclick="ntDeliv('${id}',this)">Save</button></div>`;
}
async function ntDeliv(id, b) {
  const v = (x) => document.getElementById(x).value.trim(), bad = [];
  ["ndB", "ndR", "ndD"].forEach((x) => ntErr(x, ""));
  if (!v("ndD")) { ntErr("ndD", "Please choose the date."); bad.push("ndD"); }
  if (v("ndB").length < 2) { ntErr("ndB", "Please write who delivered it."); bad.push("ndB"); }
  if (v("ndM") === "post" && v("ndR").length < 4) { ntErr("ndR", "Please enter the registered post receipt number."); bad.push("ndR"); }
  ntErrs(bad, "ndTop"); if (bad.length) return;
  b.disabled = true; try { await q(sb.rpc("notice_delivery_add", { p: { notice_id: id, mode: v("ndM"), on_date: v("ndD"), by_name: v("ndB"), ref: v("ndR"), note: v("ndN") } })); toast("Delivery recorded ✓"); ntReopen(id); } finally { b.disabled = false; }
}
function ntInForm(id, unit) {
  const box = document.getElementById("ntSub") || (modal(`<h3 style="margin-top:0">📥 New inward entry</h3><div id="ntSub"></div>`), document.getElementById("ntSub"));
  box.innerHTML = `<div class="card" style="margin-top:10px"><h4 style="margin-top:0">📥 Inward entry ${ntInfo("A reply, objection, payment proof or any letter received. It gets the next SS/NOTICE/IN/… number.")}</h4><div id="niTop"></div>
    ${id ? "" : `<div data-f><label>Flat ${ntReq}</label><input id="niU" placeholder="e.g. E-903" value="${esc(unit || "")}" style="width:140px"></div>`}
    <div class="row"><div data-f><label>What is it ${ntReq}</label><select id="niK">${Object.entries(NTC_KIND).map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select></div>
      <div data-f><label>Received how ${ntReq}</label><select id="niM"><option value="hand">Hand</option><option value="post">Post</option><option value="email">Email</option><option value="other">Other</option></select></div>
      <div data-f><label>Date received ${ntReq}</label><input id="niD" type="date" value="${new Date().toISOString().slice(0, 10)}" max="${new Date().toISOString().slice(0, 10)}"></div>
      <div data-f><label>From ${ntReq}</label><input id="niF" placeholder="Name"></div></div>
    <div data-f><label>Short summary ${ntReq}</label><textarea id="niS" rows="2" style="width:100%" maxlength="2000"></textarea></div>
    <div data-f><label>Photo or PDF (up to 5)</label><input id="niFl" type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf"></div>
    <button class="btn" style="margin-top:8px" onclick="ntIn('${id || ""}',this)">Save inward entry</button></div>`;
}
async function ntIn(id, b) {
  const v = (x) => (document.getElementById(x)?.value || "").trim(), bad = [];
  ["niU", "niF", "niS", "niD", "niFl"].forEach((x) => ntErr(x, ""));
  const u = ntNorm(v("niU"));
  if (!id && !/^[A-I]-\d{1,4}$/.test(u)) { ntErr("niU", "Type the flat as block-number, e.g. E-903."); bad.push("niU"); }
  if (!v("niD")) { ntErr("niD", "Please choose the date received."); bad.push("niD"); }
  if (v("niF").length < 2) { ntErr("niF", "Please write who it is from."); bad.push("niF"); }
  if (v("niS").length < 3) { ntErr("niS", "Please write a short summary."); bad.push("niS"); }
  if (v("niK") === "payment_proof" && !document.getElementById("niFl").files.length) { ntErr("niFl", "Please attach the payment receipt."); bad.push("niFl"); }
  ntErrs(bad, "niTop"); if (bad.length) return;
  b.disabled = true;
  try {
    let files; try { files = await ntUpload(document.getElementById("niFl")); } catch (e) { ntErr("niFl", e.message); return ntErrs(["niFl"], "niTop"); }
    const [bl, fl] = u.split("-");
    const r = await q(sb.rpc("notice_inward_add", { p: { notice_id: id || null, block: bl, flat: fl, kind: v("niK"), mode: v("niM"), received_on: v("niD"), from_name: v("niF"), summary: v("niS"), files } }));
    toast(`Inward ${r.in_no} saved ✓`); if (id) ntReopen(id); else { document.querySelector(".modal")?.remove(); await ntLoad(true); go(tab); }
  } finally { b.disabled = false; }
}
function ntHoldForm(id) {
  const n = NTC.d.notices.find((x) => x.id === id), on = new Set((n.blocks || []).filter((b) => b.active).map((b) => b.facility));
  document.getElementById("ntSub").innerHTML = `<div class="card" style="margin-top:10px"><h4 style="margin-top:0">⛔ Put facilities on hold for ${esc(n.unit)} ${ntInfo("The flat cannot book or use these until restored, and sees a message naming this notice. Water, electricity, lift, security and garbage are never stopped.")}</h4><div id="nhTop"></div>
    <div data-f class="row" style="gap:14px">${Object.entries(NTC_FAC).map(([k, l]) => `<label style="display:flex;gap:6px;align-items:center;font-weight:500"><input type="checkbox" class="nhF" value="${k}" ${on.has(k) ? "disabled checked" : (n.facilities || []).includes(k) ? "checked" : ""}> ${l}${on.has(k) ? " (already)" : ""}</label>`).join("")}<span id="nhFx"></span></div>
    <div class="row"><div data-f><label>From ${ntReq}</label><input id="nhS" type="date" value="${new Date().toISOString().slice(0, 10)}"></div><div data-f style="flex:1"><label>Reason ${ntReq}</label><input id="nhR" style="width:100%" value="Dues not cleared after notice ${esc(n.out_no)}"></div></div>
    <button class="btn d" style="margin-top:8px" onclick="ntHold('${id}',this)">Put on hold</button></div>`;
}
async function ntHold(id, b) {
  const f = [...document.querySelectorAll(".nhF:checked:not(:disabled)")].map((x) => x.value), s = document.getElementById("nhS").value, r = document.getElementById("nhR").value.trim(), bad = [];
  ["nhFx", "nhS", "nhR"].forEach((x) => ntErr(x, ""));
  if (!f.length) { ntErr("nhFx", "Tick at least one facility."); bad.push("nhFx"); }
  if (!s) { ntErr("nhS", "Choose the start date."); bad.push("nhS"); }
  if (r.length < 5) { ntErr("nhR", "Write the reason (at least 5 letters)."); bad.push("nhR"); }
  ntErrs(bad, "nhTop"); if (bad.length) return;
  if (!confirm(`Put ${f.length} facility(ies) on hold from ${s}? The flat will see the reason and the notice number.`)) return;
  b.disabled = true; try { const c = await q(sb.rpc("notice_block_apply", { p_notice: id, p_facs: f, p_since: s, p_reason: r })); toast(`${c} facility(ies) on hold`); ntReopen(id); } finally { b.disabled = false; }
}
function ntRestore(blockId, noticeId) {
  const host = document.getElementById("ntSub") || (modal(`<h3 style="margin-top:0">✅ Restore facility</h3><div id="ntSub"></div>`), document.getElementById("ntSub"));
  host.innerHTML = `<div class="card" style="margin-top:10px"><h4 style="margin-top:0">✅ Restore</h4><div id="nrTop"></div>
    <div data-f><label>Reason ${ntReq}</label><input id="nrR" style="width:100%" placeholder="e.g. dues cleared on 20-Dec"></div>
    <div data-f><label>Inward no. of the payment proof (optional) ${ntInfo("Links the restore to the reply or receipt, e.g. SS/NOTICE/IN/2026-27/0003.")}</label><input id="nrI" list="nrIl" class="mono" style="width:100%"><datalist id="nrIl">${NTC.d.inward.map((i) => `<option value="${esc(i.in_no)}">${esc(i.unit)} · ${esc(NTC_KIND[i.kind])}</option>`).join("")}</datalist></div>
    <button class="btn g" style="margin-top:8px" onclick="ntRestoreGo('${blockId}','${noticeId || ""}',this)">Restore</button></div>`;
}
async function ntRestoreGo(bid, nid, b) {
  const r = document.getElementById("nrR").value.trim(), i = document.getElementById("nrI").value.trim(); ntErr("nrR", ""); ntErr("nrI", "");
  if (r.length < 5) { ntErr("nrR", "Write why it is restored (at least 5 letters)."); return ntErrs(["nrR"], "nrTop"); }
  if (i && !NTC.d.inward.some((x) => x.in_no === i)) { ntErr("nrI", `${i} is not in this year's inward register. Pick it from the list or leave it empty.`); return ntErrs(["nrI"], "nrTop"); }
  b.disabled = true; try { await q(sb.rpc("notice_unblock", { p_block_id: bid, p_reason: r, p_in_no: i || null })); toast("Restored ✓"); if (nid) ntReopen(nid); else { document.querySelector(".modal")?.remove(); await ntLoad(true); go(tab); } } finally { b.disabled = false; }
}
function ntCloseForm(id) {
  document.getElementById("ntSub").innerHTML = `<div class="card" style="margin-top:10px"><h4 style="margin-top:0">🔒 Close this notice</h4><div id="ncTop"></div><div data-f><label>Why ${ntReq}</label><input id="ncN" style="width:100%" placeholder="e.g. dues cleared, matter settled"></div>
    <p class="help">Facilities on hold stay on hold until you restore them.</p><button class="btn" onclick="ntClose('${id}',this)">Close notice</button></div>`;
}
async function ntClose(id, b) {
  const n = document.getElementById("ncN").value.trim(); ntErr("ncN", "");
  if (n.length < 5) { ntErr("ncN", "Write why it is closed (at least 5 letters)."); return ntErrs(["ncN"], "ncTop"); }
  b.disabled = true; try { await q(sb.rpc("notice_close", { p_id: id, p_note: n })); toast("Closed ✓"); ntReopen(id); } finally { b.disabled = false; }
}

// ---------- registers ----------
function ntFilterBar(view, extra = "") {
  return `<div class="card"><div class="row" style="align-items:flex-end;flex-wrap:wrap">
    <div><label>Year</label>${ntFy(NTC.d)}</div><div><label>From</label><input type="date" value="${esc(NTC.from)}" onchange="NTC.from=this.value;go('${view}')"></div><div><label>To</label><input type="date" value="${esc(NTC.to)}" onchange="NTC.to=this.value;go('${view}')"></div>
    <div><label>Block</label><select onchange="NTC.bl=this.value;go('${view}')"><option value="">All</option>${"ABCDEFGHI".split("").map((b) => `<option ${NTC.bl === b ? "selected" : ""}>${b}</option>`).join("")}</select></div>
    <div style="flex:1;min-width:160px"><label>Search</label><input value="${esc(NTC.q)}" placeholder="Number, flat, name or words" onchange="NTC.q=this.value;go('${view}')"></div>${extra}</div></div>`;
}
const ntIn_ = (x, at) => (!NTC.from || at.slice(0, 10) >= NTC.from) && (!NTC.to || at.slice(0, 10) <= NTC.to) && (!NTC.bl || x.unit.startsWith(NTC.bl + "-"));
VIEWS.ntcList = async (m) => {
  const d = await ntLoad(), t = NTC.q.toLowerCase();
  const rows = d.notices.filter((n) => ntIn_(n, n.created_at) && (!NTC.st || (NTC.st === "overdue" ? n.status === "sent" && n.reply_by && n.reply_by < new Date().toISOString().slice(0, 10) : NTC.st === "unread" ? !n.read : NTC.st.startsWith("t:") ? n.template === NTC.st.slice(2) : n.status === NTC.st))
    && (!t || `${n.out_no} ${n.unit} ${n.owner_name} ${n.subject}`.toLowerCase().includes(t)));
  m.innerHTML = ntFilterBar("ntcList", `<div><label>Status / type</label><select onchange="NTC.st=this.value;go('ntcList')">${[["", "All"], ["sent", "Awaiting reply"], ["overdue", "Reply overdue"], ["replied", "Reply received"], ["closed", "Closed"], ["unread", "Not read"], ...(d.cfg.templates || []).map((x) => ["t:" + x.k, x.name])].map(([v, l]) => `<option value="${v}" ${NTC.st === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></div>
    <button class="btn s" data-ro="ok" onclick="ntXl('out')">📊 Excel</button><button class="btn s" data-ro="ok" onclick="ntPdf('out')">🖨️ PDF</button>`)
    + `<div class="card"><h3>📤 Outward register – notices (${rows.length})</h3>${ntTable(rows)}</div>`;
  NTC.rowsOut = rows;
};
VIEWS.ntcIn = async (m) => {
  const d = await ntLoad(), t = NTC.q.toLowerCase();
  const rows = d.inward.filter((i) => ntIn_(i, i.at) && (!NTC.st || i.kind === NTC.st) && (!t || `${i.in_no} ${i.unit} ${i.from_name} ${i.summary} ${i.out_no || ""}`.toLowerCase().includes(t)));
  m.innerHTML = ntFilterBar("ntcIn", `<div><label>Type</label><select onchange="NTC.st=this.value;go('ntcIn')"><option value="">All</option>${Object.entries(NTC_KIND).map(([k, l]) => `<option value="${k}" ${NTC.st === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
    ${canEditMod("notices") ? `<button class="btn" onclick="ntInForm('')">📥 New inward entry</button>` : ""}<button class="btn s" data-ro="ok" onclick="ntXl('in')">📊 Excel</button><button class="btn s" data-ro="ok" onclick="ntPdf('in')">🖨️ PDF</button>`)
    + `<div class="card"><h3>📥 Inward register (${rows.length})</h3>${rows.length ? `<table class="btable"><thead><tr><th>Inward no.</th><th>Received</th><th>Flat</th><th>From</th><th>Type</th><th>Summary</th><th>Against notice</th><th></th></tr></thead><tbody>
      ${rows.map((i) => `<tr><td class="mono">${esc(i.in_no)}</td><td>${fmtDate(i.received_on)}<div class="muted">${NTC_MODE[i.mode]}</div></td><td><b>${esc(i.unit)}</b></td><td>${esc(i.from_name)}</td><td>${NTC_KIND[i.kind]}</td><td>${esc(i.summary)}</td>
        <td class="mono">${i.notice_id ? `<a href="#" onclick="ntOpen('${i.notice_id}');return false">${esc(i.out_no || "")}</a>` : "–"}</td><td>${ntFiles(i.files)}</td></tr>`).join("")}</tbody></table>` : '<div class="empty">Nothing received yet.</div>'}</div>`;
  NTC.rowsIn = rows;
};
function ntXl(k) {
  if (k === "out") csv(`notices-outward-${NTC.fy}.csv`, [["Outward no.", "Date", "Flat", "Owner", "Subject", "Template", "Reply by", "Delivered", "Read", "Status", "Inward replies", "On hold", "Dues at sending"],
    ...(NTC.rowsOut || []).map((n) => [n.out_no, fmtDate(n.created_at), n.unit, n.owner_name || "", n.subject, n.template || "own", n.reply_by || "", n.delivered ? "Yes" : "No", n.read ? "Yes" : "No", n.status, n.replies, (n.blocks || []).filter((b) => b.active).map((b) => b.facility).join("; "), n.amount_due ?? ""])]);
  else if (k === "in") csv(`notices-inward-${NTC.fy}.csv`, [["Inward no.", "Received", "Mode", "Flat", "From", "Type", "Summary", "Against notice"], ...(NTC.rowsIn || []).map((i) => [i.in_no, i.received_on, i.mode, i.unit, i.from_name, NTC_KIND[i.kind], i.summary, i.out_no || ""])]);
  else csv(`facilities-on-hold-${new Date().toISOString().slice(0, 10)}.csv`, [["Block", "Flat", "Owner", "Facility", "Since", "Notice", "Reason", "Amount due"], ...(NTC.rowsHold || []).map((b) => [b.block, b.flat, b.owner, NTC_FAC[b.facility].replace(/^\S+\s/, ""), b.since, b.out_no || "", b.reason, b.due ?? ""])]);
}
// a plain A4 table for the registers, through the browser's print dialog
function ntPdf(k) {
  const [title, head, rows] = k === "out" ? ["Outward register – notices", ["Outward no.", "Date", "Flat", "Owner", "Subject", "Status"], (NTC.rowsOut || []).map((n) => [n.out_no, fmtDate(n.created_at), n.unit, n.owner_name || "", n.subject, n.status])]
    : k === "in" ? ["Inward register", ["Inward no.", "Received", "Flat", "From", "Type", "Summary"], (NTC.rowsIn || []).map((i) => [i.in_no, fmtDate(i.received_on), i.unit, i.from_name, NTC_KIND[i.kind], i.summary])]
    : ["Facilities on hold", ["Flat", "Owner", "Facility", "Since", "Notice", "Amount due"], (NTC.rowsHold || []).map((b) => [b.unit, b.owner, NTC_FAC[b.facility].replace(/^\S+\s/, ""), fmtDate(b.since), b.out_no || "", ntRs(b.due)])];
  const w = window.open("", "_blank"); if (!w) return toast("Please allow pop-ups to print.", "err");
  w.document.write(`<!doctype html><title>${esc(title)}</title><style>body{font:11px system-ui,sans-serif;margin:14mm}h1{font-size:15px;color:#1f3864}table{width:100%;border-collapse:collapse}th,td{border:1px solid #999;padding:4px 6px;text-align:left;vertical-align:top}th{background:#eef2f7}@page{size:A4 landscape;margin:10mm}</style>
    <h1>Serenity Space · ${esc(title)} · FY ${esc(NTC.fy)}</h1><p>Printed ${fmtDateTime(new Date().toISOString())} · ${rows.length} rows</p><table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table><script>print()<\/script>`);
  w.document.close();
}

// ---------- facilities on hold ----------
VIEWS.ntcHolds = async (m) => {
  const d = await ntLoad(true), rows = d.blocks.filter((b) => (!NTC.bl || b.block === NTC.bl) && (!NTC.fac || b.facility === NTC.fac) && (!NTC.from || b.since >= NTC.from) && (!NTC.to || b.since <= NTC.to));
  NTC.rowsHold = rows;
  m.innerHTML = `<div class="card"><div class="row" style="align-items:flex-end;flex-wrap:wrap">
      <div><label>Block</label><select onchange="NTC.bl=this.value;go('ntcHolds')"><option value="">All</option>${"ABCDEFGHI".split("").map((b) => `<option ${NTC.bl === b ? "selected" : ""}>${b}</option>`).join("")}</select></div>
      <div><label>Facility</label><select onchange="NTC.fac=this.value;go('ntcHolds')"><option value="">All</option>${Object.entries(NTC_FAC).map(([k, l]) => `<option value="${k}" ${NTC.fac === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
      <div><label>Since from</label><input type="date" value="${esc(NTC.from)}" onchange="NTC.from=this.value;go('ntcHolds')"></div><div><label>to</label><input type="date" value="${esc(NTC.to)}" onchange="NTC.to=this.value;go('ntcHolds')"></div>
      <button class="btn s" data-ro="ok" onclick="ntXl('hold')">📊 Excel</button><button class="btn s" data-ro="ok" onclick="ntPdf('hold')">🖨️ PDF</button></div>
      <p class="help">Water, electricity, lift, security and garbage collection are never stopped. A flat on hold sees the notice number when it tries to book. Gym holds take effect once the gym door app is connected to this system.</p></div>
    <div class="card"><h3>⛔ Facilities on hold now (${rows.length} · ${new Set(rows.map((b) => b.unit)).size} flats)</h3>${rows.length ? `<table class="btable"><thead><tr><th>Flat</th><th>Owner</th><th>Facility</th><th>Since</th><th>Notice</th><th>Reason</th><th class="r">Due now</th><th></th></tr></thead><tbody>
      ${rows.map((b) => `<tr><td><b>${esc(b.unit)}</b></td><td>${esc(b.owner || "")}</td><td>${NTC_FAC[b.facility]}</td><td>${fmtDate(b.since)}</td><td class="mono">${b.notice_id ? `<a href="#" onclick="ntOpen('${b.notice_id}');return false">${esc(b.out_no || "")}</a>` : esc(b.out_no || "")}</td><td>${esc(b.reason)}</td><td class="r">${ntRs(b.due)}</td>
        <td>${canEditMod("notices") ? `<button class="btn s xs" onclick="ntRestore('${b.id}','')">Restore</button>` : ""}</td></tr>`).join("")}</tbody></table>` : '<div class="empty">No flat has a facility on hold.</div>'}</div>
    ${d.blocks_past.length ? `<div class="card"><details><summary><b>Restored earlier (${d.blocks_past.length})</b></summary><table class="btable"><thead><tr><th>Flat</th><th>Facility</th><th>Held from</th><th>Restored</th><th>By</th><th>Reason</th></tr></thead><tbody>
      ${d.blocks_past.map((b) => `<tr><td>${esc(b.unit)}</td><td>${NTC_FAC[b.facility]}</td><td>${fmtDate(b.since)}</td><td>${fmtDateTime(b.lifted_at)}</td><td>${esc(b.lifted_by_name || "")}</td><td>${esc(b.lift_reason || "")}${b.lift_in_no ? ` <span class="mono">${esc(b.lift_in_no)}</span>` : ""}</td></tr>`).join("")}</tbody></table></details></div>` : ""}`;
};

// ---------- flat history ----------
VIEWS.ntcFlat = async (m) => {
  m.innerHTML = `<div class="card"><div class="row" style="align-items:flex-end"><div data-f><label>Flat</label><input id="nhU" value="${esc(NTC.hist)}" placeholder="e.g. E-903" style="width:140px" onkeydown="if(event.key==='Enter')ntHist()"></div><button class="btn" onclick="ntHist()">Show history</button></div></div><div id="nhOut"></div>`;
  if (NTC.hist) ntHist();
};
async function ntHist() {
  const u = ntNorm(document.getElementById("nhU").value); ntErr("nhU", "");
  if (!/^[A-I]-\d{1,4}$/.test(u)) return ntErr("nhU", "Type the flat as block-number, e.g. E-903.");
  NTC.hist = u; const h = await q(sb.rpc("notice_flat_history", { p_unit: u }));
  document.getElementById("nhOut").innerHTML = `<div class="card"><h3>🏠 ${esc(h.unit)} · ${esc(h.owner)} – ${h.notices.length} notice(s)</h3>
    ${h.notices.map((n) => `<div style="border-top:1px solid var(--line,#e7e5e4);padding:8px 0"><div class="row" style="align-items:center"><b class="mono">${esc(n.out_no)}</b> · ${fmtDate(n.created_at)} · ${esc(n.subject)} ${ntStatus(n)} ${ntRead(n)}<button class="btn s xs" data-ro="ok" onclick="ntOpenAny('${n.id}')">Open</button></div>
      ${(n.inward || []).map((i) => `<div class="muted" style="margin-left:14px">↳ <span class="mono">${esc(i.in_no)}</span> · ${NTC_KIND[i.kind]} · ${fmtDate(i.received_on)} · ${esc(i.summary)} ${ntFiles(i.files)}</div>`).join("")}
      ${(n.blocks || []).map((b) => `<div class="muted" style="margin-left:14px">${b.active ? "⛔" : "✅"} ${NTC_FAC[b.facility]} ${b.active ? "on hold since " + fmtDate(b.since) : "restored " + fmtDate(b.lifted_at)}</div>`).join("")}</div>`).join("") || '<p class="muted">No notices for this flat.</p>'}
    ${h.inward_other.length ? `<h4>Other letters received</h4>${h.inward_other.map((i) => `<div class="muted"><span class="mono">${esc(i.in_no)}</span> · ${NTC_KIND[i.kind]} · ${fmtDate(i.received_on)} · ${esc(i.summary)} ${ntFiles(i.files)}</div>`).join("")}` : ""}
    ${canEditMod("notices") ? `<button class="btn s" style="margin-top:8px" onclick="ntInForm('','${esc(u)}')">📥 Add a letter received from this flat</button>` : ""}</div>`;
  NTC.histData = h;
}
async function ntOpenAny(id) { if (!NTC.d.notices.some((x) => x.id === id)) { const n = (NTC.histData?.notices || []).find((x) => x.id === id); if (n) NTC.d.notices.push(n); } ntOpen(id); }

// ---------- settings ----------
VIEWS.ntcSet = async (m) => {
  const d = await ntLoad(true), sg = d.cfg.signatories || [];
  m.innerHTML = `<div class="card"><h3>✍️ Who signs printed notices ${ntInfo("Printed at the bottom of every notice, in this order. 1 to 4 people.")}</h3><div id="nsTop"></div>
    ${[0, 1, 2, 3].map((i) => `<div class="row" data-f><input id="nsR${i}" placeholder="Role, e.g. Chairman" value="${esc(sg[i]?.role || "")}"><input id="nsG${i}" placeholder="Role in Gujarati" value="${esc(sg[i]?.role_gu || "")}"><input id="nsN${i}" placeholder="Name" value="${esc(sg[i]?.name || "")}"></div>`).join("")}
    <p class="muted">Pilot (in the app): ${esc((d.cfg.pilot_flats || []).join(", "))}. Templates: ${(d.cfg.templates || []).map((t) => esc(t.name)).join(", ")}.</p>
    ${canEditMod("notices") ? '<button class="btn" onclick="ntSetSave(this)">Save</button>' : ""}</div>`;
};
async function ntSetSave(b) {
  const list = [], bad = [];
  for (let i = 0; i < 4; i++) {
    const r = document.getElementById("nsR" + i).value.trim(), g = document.getElementById("nsG" + i).value.trim(), n = document.getElementById("nsN" + i).value.trim();
    ntErr("nsN" + i, ""); if (!r && !n && !g) continue;
    if (r.length < 2 || n.length < 2) { ntErr("nsN" + i, `Line ${i + 1}: please give both the role and the name.`); bad.push("nsN" + i); continue; }
    list.push({ role: r, role_gu: g || r, name: n });
  }
  if (!list.length && !bad.length) { ntErr("nsN0", "At least one signatory is needed."); bad.push("nsN0"); }
  ntErrs(bad, "nsTop"); if (bad.length) return;
  b.disabled = true; try { await q(sb.rpc("notice_settings", { p: { signatories: list } })); toast("Saved ✓"); await ntLoad(true); } finally { b.disabled = false; }
}
