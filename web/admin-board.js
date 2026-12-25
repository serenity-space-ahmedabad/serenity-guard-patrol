// Phase 2 – committee side: Notice board (circulars), groups, email copies, documents library, settings.
// Builds on the Notices module: numbered circulars use the same outward series (SS/NOTICE/OUT/…).
const BD = { d: null, at: 0, f: { q: "", block: "", unit: "", cat: "", status: "", from: "", to: "" }, ed: null, files: [], prevT: 0, people: null };
const BD_CAT = { general: ["📢", "General"], maintenance: ["🛠️", "Maintenance"], shutdown: ["🚱", "Water / power shutdown"], events: ["🎉", "Events"], rules: ["📜", "Rules"], emergency: ["🚨", "Emergency"] };
const BD_ST = { draft: ["Draft", ""], scheduled: ["Scheduled", "pending"], published: ["Sent", "approved"], archived: ["Archived", ""] };
const bdI = (t) => (typeof UIInfo !== "undefined" ? UIInfo.i(t) : ""), bdR = () => (typeof UIInfo !== "undefined" ? UIInfo.req() : '<span class="req">*</span>');
async function bdLoad(force) { if (force || !BD.d || Date.now() - BD.at > 15000) { BD.d = await q(sb.rpc("board_admin_home")); BD.at = Date.now(); } return BD.d; }
function bdErr(id, msg) { const el = document.getElementById(id); if (!el) return; const box = el.closest("[data-f]") || el.parentElement; box.querySelector(".ferr")?.remove(); el.classList.toggle("inv", !!msg); if (msg) box.insertAdjacentHTML("beforeend", `<div class="ferr" role="alert">⚠ ${esc(msg)}</div>`); }
function bdTop(id, n) { const t = document.getElementById(id); if (t) t.innerHTML = n ? `<div class="ferr" role="alert" style="font-weight:700">⚠ Please correct the ${n} field(s) marked in red.</div>` : ""; const f = document.querySelector("main .inv, .modal .inv"); if (f) { f.scrollIntoView({ block: "center" }); f.focus?.(); } }
const bdFieldErrs = (e) => { try { return JSON.parse(e?.details || "[]"); } catch (_) { return []; } };
const bdTargetTxt = (p) => p.target_text || "–";

// ---------- list ----------
VIEWS.bdList = async (m) => {
  const d = await bdLoad(true), F = BD.f, ed = d.can_edit;
  m.innerHTML = `<div class="card"><div class="row" style="gap:10px;flex-wrap:wrap;align-items:flex-end">
      <div style="flex:2;min-width:180px"><label for="bdQ">Search</label><input id="bdQ" value="${esc(F.q)}" placeholder="Title, text or ref. no." oninput="BD.f.q=this.value;bdDraw()"></div>
      <div><label for="bdB">Block</label><select id="bdB" onchange="BD.f.block=this.value;bdDraw()"><option value="">All</option>${d.blocks.map((b) => `<option ${F.block === b ? "selected" : ""}>${b}</option>`).join("")}</select></div>
      <div><label for="bdU">Flat ${bdI("Shows notices that reached this flat (all-flats notices included).")}</label><input id="bdU" style="width:96px" value="${esc(F.unit)}" placeholder="E-903" oninput="BD.f.unit=this.value.toUpperCase();bdDraw()"></div>
      <div><label for="bdC">Type</label><select id="bdC" onchange="BD.f.cat=this.value;bdDraw()"><option value="">All</option>${Object.entries(BD_CAT).map(([k, [i, l]]) => `<option value="${k}" ${F.cat === k ? "selected" : ""}>${i} ${l}</option>`).join("")}</select></div>
      <div><label for="bdS">Status</label><select id="bdS" onchange="BD.f.status=this.value;bdDraw()"><option value="">All</option>${Object.entries(BD_ST).map(([k, [l]]) => `<option value="${k}" ${F.status === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
      <div><label for="bdF">From</label><input id="bdF" type="date" value="${F.from}" onchange="BD.f.from=this.value;bdDraw()"></div>
      <div><label for="bdT">To</label><input id="bdT" type="date" value="${F.to}" onchange="BD.f.to=this.value;bdDraw()"></div>
      ${ed ? `<button class="btn" onclick="bdNew()">➕ New circular</button>` : ""}</div>
      ${d.email_queue.waiting ? `<div class="vbav" style="margin-top:10px">✉️ ${d.email_queue.waiting} email(s) are waiting – the email service is not connected yet. ${bdI("The super admin adds the Resend key in Supabase → Edge Functions → Secrets as RESEND_API_KEY. Emails then go out automatically.")}</div>` : ""}</div>
    <div class="card" id="bdTbl"></div>`;
  bdDraw();
};
function bdRows() {
  const F = BD.f, s = F.q.trim().toLowerCase();
  return BD.d.posts.filter((p) => {
    const at = (p.published_at || p.publish_at || p.created_at || "").slice(0, 10), t = p.target || {};
    if (s && !`${p.title_en} ${p.title_gu || ""} ${p.body_en} ${p.out_no || ""}`.toLowerCase().includes(s)) return false;
    if (F.cat && p.category !== F.cat) return false;
    if (F.status && p.status !== F.status) return false;
    if (F.from && at < F.from) return false;
    if (F.to && at > F.to) return false;
    if (F.block && !(t.all || (t.blocks || []).includes(F.block) || (t.units || []).some((u) => String(u).toUpperCase().startsWith(F.block + "-")))) return false;
    if (F.unit && !(t.all || (t.blocks || []).includes(F.unit.split("-")[0]) || (t.units || []).map((u) => String(u).toUpperCase()).includes(F.unit))) return false;
    return true;
  });
}
function bdDraw() {
  const el = document.getElementById("bdTbl"); if (!el) return;
  const rows = bdRows(), ed = BD.d.can_edit;
  el.innerHTML = `<div class="muted" style="margin-bottom:6px">${rows.length} notice(s)</div>` + (rows.length ? `<table class="btable"><thead><tr><th>Date</th><th>Notice</th><th>To</th><th>Status</th><th>Sent · delivered · read ${bdI("Sent = put in the residents' app. Delivered = the resident opened the notice board. Read = opened this notice.")}</th><th>Actions</th></tr></thead><tbody>
    ${rows.map((p) => { const st = BD_ST[p.status] || [p.status, ""], pct = p.recipients ? Math.round((100 * p.read) / p.recipients) : 0;
      return `<tr><td>${p.status === "scheduled" ? "⏰ " + fmtDateTime(p.publish_at) : fmtDate(p.published_at || p.created_at)}</td>
        <td><b>${p.pinned ? "📌 " : ""}${(BD_CAT[p.category] || ["📢"])[0]} ${esc(p.title_en)}</b>${p.out_no ? `<div class="muted mono" style="font-size:12px">${esc(p.out_no)}</div>` : ""}${p.expires_on ? `<div class="muted" style="font-size:12px">Until ${fmtDate(p.expires_on + "T12:00:00+05:30")}</div>` : ""}</td>
        <td style="font-size:13px">${esc(bdTargetTxt(p))}</td><td><span class="chip ${st[1]}">${st[0]}</span>${p.email ? `<div class="muted" style="font-size:12px">✉️ ${p.emailed}/${p.emails}${p.email_failed ? ` · ⚠ ${p.email_failed}` : ""}</div>` : ""}</td>
        <td>${p.status === "published" || p.status === "archived" ? `${p.recipients} · ${p.delivered} · ${p.read}<div class="bdbar" aria-hidden="true"><i style="width:${pct}%"></i></div><span class="muted" style="font-size:12px">${pct}% read</span>` : "–"}</td>
        <td><div class="row" style="gap:4px;flex-wrap:wrap"><button class="btn s xs" data-ro="ok" onclick="bdView('${p.id}')">👁 View</button>
          ${ed && p.status !== "archived" ? `<button class="btn s xs" onclick="bdEdit('${p.id}')">✏️ Edit</button>` : ""}${ed ? `<button class="btn s xs" onclick="bdCopy('${p.id}')">📋 Copy</button>` : ""}
          <button class="btn s xs" data-ro="ok" onclick="bdPrint('${p.id}')">🖨️ Print</button>
          ${ed ? (p.status === "archived" ? `<button class="btn s xs" onclick="bdArch('${p.id}',false)">↩️ Restore</button>` : `<button class="btn s xs" onclick="bdArch('${p.id}',true)">🗄️ Archive</button>`) : ""}</div></td></tr>`; }).join("")}</tbody></table>`
    : `<div class="empty">No notices match. ${BD.d.can_edit ? "Use ➕ New circular to send one." : ""}</div>`);
  tidy(el);
}
async function bdView(id) {
  const r = await q(sb.rpc("board_report", { p_id: id })), p = r.post, pct = p.recipients ? Math.round((100 * p.read) / p.recipients) : 0;
  modal(`<div class="row" style="align-items:flex-start"><h3 style="flex:1;margin:0">${(BD_CAT[p.category] || ["📢"])[0]} ${esc(p.title_en)}</h3><button class="btn s xs" data-ro="ok" onclick="this.closest('.modal').remove()" aria-label="Close">✕</button></div>
    <div class="muted" style="font-size:13px;margin:4px 0">${esc(BD_CAT[p.category]?.[1] || p.category)} · ${esc(bdTargetTxt(p))}${p.out_no ? ` · <span class="mono">${esc(p.out_no)}</span>` : ""}</div>
    <div class="ntbody">${esc(p.body_en)}</div>${p.title_gu || p.body_gu ? `<h4 lang="gu">${esc(p.title_gu || "")}</h4><div class="ntbody" lang="gu">${esc(p.body_gu || "")}</div>` : ""}
    ${(p.files || []).length ? `<div class="row" style="gap:6px;flex-wrap:wrap">${p.files.map((f) => `<button class="btn s xs" data-ro="ok" onclick="bdFile('${esc(f.path)}')">📎 ${esc(f.name)}</button>`).join("")}</div>` : ""}
    <h4>📊 Delivery report</h4><div class="csnums"><div class="csnum"><span class="l">Sent</span><b>${p.recipients}</b></div><div class="csnum"><span class="l">Delivered</span><b>${p.delivered}</b></div><div class="csnum"><span class="l">Read</span><b>${p.read}</b><small>${pct}%</small></div>${p.email ? `<div class="csnum"><span class="l">Emails sent</span><b>${p.emailed}/${p.emails}</b>${p.email_failed ? `<small>⚠ ${p.email_failed} not sent</small>` : ""}</div>` : ""}</div>
    <div class="row" style="gap:6px;margin:8px 0"><button class="btn s xs" data-ro="ok" onclick="bdRepXl('${id}')">⬇️ Excel</button></div>
    ${r.people.length ? `<table class="btable"><thead><tr><th>Flat</th><th>Name</th><th>Reached by</th><th>Delivered</th><th>Read</th></tr></thead><tbody>${r.people.map((x) => `<tr><td>${esc(x.unit || "–")}</td><td>${esc(x.name || "")}</td><td>${esc(x.via || "")}</td><td>${x.delivered_at ? fmtDateTime(x.delivered_at) : "–"}</td><td>${x.read_at ? "✅ " + fmtDateTime(x.read_at) : "–"}</td></tr>`).join("")}</tbody></table>` : `<div class="empty">Not sent yet.</div>`}
    ${r.emails.length ? `<h4>✉️ Emails</h4><table class="btable"><thead><tr><th>To</th><th>Status</th><th>Note</th></tr></thead><tbody>${r.emails.map((x) => `<tr><td>${esc(x.to)}</td><td>${esc({ sent: "✅ Sent", queued: "⏳ Queued", waiting: "⏸ Waiting", failed: "⚠ Not sent" }[x.status] || x.status)}</td><td style="font-size:12px">${esc(x.error || "")}</td></tr>`).join("")}</tbody></table>` : ""}
    <h4>🧵 History</h4>${r.log.map((l) => `<div style="font-size:13px;border-top:1px solid var(--line,#e7e5e4);padding:6px 0">${fmtDateTime(l.at)} · <b>${esc(l.action)}</b> · ${esc(l.by_name || "")}${l.note ? " · " + esc(l.note) : ""}</div>`).join("")}`);
  BD.rep = r;
}
async function bdRepXl(id) {
  const r = BD.rep; if (!r) return; await loadXlsx();
  const out = [["Flat", "Name", "Reached by", "Delivered", "Read"], ...r.people.map((x) => [x.unit || "", x.name || "", x.via || "", x.delivered_at ? fmtDateTime(x.delivered_at) : "", x.read_at ? fmtDateTime(x.read_at) : ""])];
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(out), "Delivery"); XLSX.writeFile(wb, `Notice_delivery_${(r.post.out_no || r.post.title_en).replace(/[^\w]+/g, "_").slice(0, 40)}.xlsx`);
}
async function bdFile(path) { const { data } = await sb.storage.from("board").createSignedUrl(path, 300); if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener"); else toast("Could not open the file – please try again.", "err"); }
async function bdArch(id, on) {
  if (on && !confirm("Move this notice to the archive? Residents still find it under Archive; it is no longer pinned.")) return;
  await q(sb.rpc("board_archive", { p_id: id, p_archive: on })); toast(on ? "Archived ✓" : "Back from archive ✓"); BD.at = 0; go("bdList");
}
function bdPrint(id) {
  const p = BD.d.posts.find((x) => x.id === id); if (!p) return;
  AppPrint.circular({ ...p, signatories: BD.d.signatories });
}

// ---------- compose / edit ----------
function bdNew() { BD.ed = { category: "general", target: { all: true }, files: [], action: "publish" }; go("bdNew"); }
function bdEdit(id) { const p = BD.d.posts.find((x) => x.id === id); BD.ed = JSON.parse(JSON.stringify(p)); go("bdNew"); }
function bdCopy(id) { const p = BD.d.posts.find((x) => x.id === id); const c = JSON.parse(JSON.stringify(p)); ["id", "status", "out_no", "published_at", "publish_at", "archived_at", "recipients", "emails"].forEach((k) => delete c[k]); c.copied_from = id; c.title_en = c.title_en; c.files = []; BD.ed = c; go("bdNew"); toast("Copied – change what you need and send."); }
VIEWS.bdNew = async (m) => {
  const d = await bdLoad(); if (!BD.ed) BD.ed = { category: "general", target: { all: true }, files: [], action: "publish" };
  const e = BD.ed, t = e.target || {}, sent = e.status === "published", ed = d.can_edit;
  if (!ed) { m.innerHTML = `<div class="empty">Only committee members who can change Notices can create circulars.</div>`; return; }
  BD.files = e.files || [];
  const chk = (id, on, label, extra = "") => `<label class="chk" style="min-height:40px"><input type="checkbox" id="${id}" ${on ? "checked" : ""} onchange="bdPrev()" ${extra}> ${label}</label>`;
  m.innerHTML = `<div class="card bdform"><h3 style="margin-top:0">${e.id ? (sent ? "✏️ Correct a sent notice" : "✏️ Edit notice") : e.copied_from ? "📋 Copy of a notice" : "➕ New circular"}</h3>
    <p class="muted" style="margin:0 0 8px"><span class="req">*</span> = required${sent ? " · Already sent: you can correct the text, type, pin, attachments and expiry. Recipients stay as they were." : ""}</p><div id="bdTop"></div>
    <div class="grid2"><div data-f><label for="bdCat">Type ${bdR()} ${bdI("Emergency notices ring on residents' phones until they tap 'I have seen it', even if they switched off notice alerts. Use only for real emergencies.")}</label>
        <select id="bdCat">${Object.entries(BD_CAT).map(([k, [i, l]]) => `<option value="${k}" ${e.category === k ? "selected" : ""}>${i} ${l}</option>`).join("")}</select></div>
      <div style="display:flex;gap:14px;align-items:flex-end;flex-wrap:wrap">${chk("bdPin", e.pinned, "📌 Pin on top")} ${chk("bdNum", e.numbered, "🔢 Give an outward number " + bdI("Adds a number from the notices outward register (SS/NOTICE/OUT/…) when sent – use it for formal circulars."), sent ? "disabled" : "")}</div></div>
    <div data-f><label for="bdTe">Title (English) ${bdR()}</label><input id="bdTe" maxlength="150" value="${esc(e.title_en || "")}" placeholder="e.g. Water shutdown on Sunday 10 am – 2 pm"></div>
    <div data-f><label for="bdTg" lang="gu">શીર્ષક (ગુજરાતી)</label><input id="bdTg" lang="gu" maxlength="150" value="${esc(e.title_gu || "")}" placeholder="દા.ત. રવિવારે સવારે 10 થી 2 પાણી બંધ"></div>
    <div data-f><label for="bdBe">Text (English) ${bdR()}</label><textarea id="bdBe" rows="5" maxlength="6000">${esc(e.body_en || "")}</textarea></div>
    <div data-f><label for="bdBg" lang="gu">લખાણ (ગુજરાતી) ${bdI("Residents who use the app in Gujarati see this text; if it is empty they see the English text.")}</label><textarea id="bdBg" lang="gu" rows="5" maxlength="6000">${esc(e.body_gu || "")}</textarea></div>
    <div data-f id="bdFilesBox"><label for="bdFl">Attachments – image or PDF, up to 3, 10 MB each</label><input id="bdFl" type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" onchange="bdUp(this)">
      <div id="bdFileList" class="row" style="gap:6px;flex-wrap:wrap;margin-top:6px"></div></div></div>
  <div class="card"><h3 style="margin-top:0">👥 Who receives it ${bdR()} ${bdI("Choose any mix. People are counted once even if they match twice. Residents on pilot flats get it in the app; the committee always does.")}</h3>
    <div data-f id="bdTarget"><div class="row" style="gap:14px;flex-wrap:wrap">${chk("bdAll", t.all, "🏢 All flats", sent ? "disabled" : "")} ${chk("bdCom", t.committee, "🧑‍💼 Committee", sent ? "disabled" : "")}
      ${["owner", "tenant", "family"].map((r) => chk("bdRole_" + r, (t.roles || []).includes(r), { owner: "Owners only", tenant: "Tenants only", family: "Family members only" }[r], sent ? "disabled" : "")).join(" ")}</div>
      <div style="margin-top:8px"><label>Blocks</label><div class="row" style="gap:6px;flex-wrap:wrap">${d.blocks.map((b) => chk("bdBlk_" + b, (t.blocks || []).includes(b), "Block " + b, sent ? "disabled" : "")).join("")}</div></div>
      <div style="margin-top:8px"><label for="bdUnits">Chosen flats ${bdI("Type flat numbers separated by commas, e.g. E-903, A-101, SHOP-5.")}</label><input id="bdUnits" value="${esc((t.units || []).join(", "))}" placeholder="E-903, A-101" oninput="bdPrev()" ${sent ? "disabled" : ""}></div>
      ${d.groups.length ? `<div style="margin-top:8px"><label>Saved groups</label><div class="row" style="gap:6px;flex-wrap:wrap">${d.groups.map((g) => chk("bdGrp_" + g.id, (t.groups || []).includes(g.id), `${esc(g.name)} <span class="muted">(${g.reach})</span>`, sent ? "disabled" : "")).join("")}</div></div>` : ""}</div>
    <div id="bdReach" class="vbav" style="margin-top:10px" aria-live="polite">Counting…</div></div>
  <div class="card"><h3 style="margin-top:0">⏰ When and how</h3>
    <div class="grid2">${sent ? "" : `<div data-f><label>Send</label><div class="row" style="gap:12px;flex-wrap:wrap">${[["publish", "Now"], ["schedule", "Later"], ["draft", "Save as draft"]].map(([k, l]) => `<label class="chk"><input type="radio" name="bdAct" value="${k}" ${e.action === k || (!e.action && k === "publish") || (e.status === "scheduled" && k === "schedule") ? "checked" : ""} onchange="bdActTog()"> ${l}</label>`).join("")}</div></div>
      <div data-f id="bdWhenBox"><label for="bdWhen">Date & time ${bdR()}</label><input id="bdWhen" type="datetime-local" value="${e.publish_at ? new Date(new Date(e.publish_at).getTime() + 19800000).toISOString().slice(0, 16) : ""}"></div>`}
      <div data-f><label for="bdExp">Expiry date ${bdI("After this date the notice moves to the archive by itself (residents still find it under Archive). Leave empty to keep it on the board.")}</label><input id="bdExp" type="date" value="${e.expires_on || ""}"></div></div>
    ${sent ? "" : `<div class="row" style="gap:14px;flex-wrap:wrap;margin-top:8px;align-items:flex-end">${chk("bdEm", e.email, "✉️ Also send by email " + bdI("Each recipient with an email address gets a copy, plus any extra addresses in the chosen groups. Replies go to the sender you choose."))}
      <div data-f><label for="bdSnd">Sender</label><select id="bdSnd">${(d.cfg.senders || []).map((s) => `<option value="${esc(s.email)}" ${(e.sender || d.cfg.default_sender) === s.email ? "selected" : ""}>${esc(s.name ? `${s.name} <${s.email}>` : s.email)}</option>`).join("")}</select></div></div>`}
    <div class="row" style="gap:8px;margin-top:14px"><button class="btn" id="bdGo" onclick="bdSave(this)">${sent ? "💾 Save corrections" : "📤 Save"}</button><button class="btn s" onclick="BD.ed=null;go('bdList')">Cancel</button>
      <button class="btn s" data-ro="ok" onclick="bdPrintDraft()">🖨️ Preview print</button></div></div>`;
  bdFilesDraw(); bdActTog(); bdPrev();
};
function bdActTog() { const a = document.querySelector("input[name=bdAct]:checked")?.value, b = document.getElementById("bdWhenBox"); if (b) b.style.display = a === "schedule" ? "" : "none";
  const g = document.getElementById("bdGo"); if (g && BD.ed?.status !== "published") g.textContent = a === "schedule" ? "⏰ Schedule" : a === "draft" ? "💾 Save draft" : "📤 Send now"; }
function bdGrab() {
  const v = (id) => document.getElementById(id)?.value ?? "", c = (id) => !!document.getElementById(id)?.checked, d = BD.d;
  const target = { all: c("bdAll"), committee: c("bdCom"), roles: ["owner", "tenant", "family"].filter((r) => c("bdRole_" + r)), blocks: d.blocks.filter((b) => c("bdBlk_" + b)),
    units: v("bdUnits").split(/[,\s]+/).map((x) => x.trim().toUpperCase()).filter(Boolean), groups: d.groups.filter((g) => c("bdGrp_" + g.id)).map((g) => g.id) };
  const when = v("bdWhen");
  return { id: BD.ed?.id || "", copied_from: BD.ed?.copied_from || "", category: v("bdCat"), title_en: v("bdTe"), title_gu: v("bdTg"), body_en: v("bdBe"), body_gu: v("bdBg"), pinned: c("bdPin"), numbered: c("bdNum"),
    target: BD.ed?.status === "published" ? BD.ed.target : target, files: BD.files, expires_on: v("bdExp"), email: c("bdEm"), sender: v("bdSnd"),
    publish_at: when ? new Date(when + ":00+05:30").toISOString() : "", action: BD.ed?.status === "published" ? "draft" : document.querySelector("input[name=bdAct]:checked")?.value || "publish" };
}
function bdPrev() {
  clearTimeout(BD.prevT); BD.prevT = setTimeout(async () => {
    const el = document.getElementById("bdReach"); if (!el) return;
    if (BD.ed?.status === "published") { el.innerHTML = `Sent to <b>${BD.ed.recipients}</b> people · ${esc(bdTargetTxt(BD.ed))}`; return; }
    const g = bdGrab(); const { data, error } = await sb.rpc("comm_preview", { p: g.target });
    if (error) { el.textContent = friendly(error); return; }
    el.innerHTML = data.people ? `Reaches <b>${data.people}</b> people in <b>${data.flats}</b> flat(s)${document.getElementById("bdEm")?.checked ? ` · <b>${data.emails}</b> email address(es)` : ""} · ${esc(data.text || "")}` : `⚠ Nobody yet – ${data.text ? "the chosen flats have no residents on the app or are outside the pilot." : "choose who receives it."}`;
  }, 250);
}
async function bdUp(input) {
  const { data: { user } } = await sb.auth.getUser(); bdErr("bdFl", "");
  for (const f of [...input.files]) {
    if (BD.files.length >= 3) { bdErr("bdFl", "Attach at most 3 files."); break; }
    if (f.size > 10485760) { bdErr("bdFl", `${f.name} is larger than 10 MB – attach a smaller file.`); continue; }
    if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(f.type)) { bdErr("bdFl", `${f.name}: only photos (JPG, PNG) or PDF can be attached.`); continue; }
    const path = `${user.id}/${crypto.randomUUID()}-${f.name.replace(/[^\w.\-]+/g, "_").slice(-60)}`;
    const { error } = await sb.storage.from("board").upload(path, f, { contentType: f.type });
    if (error) { bdErr("bdFl", `${f.name} did not upload – check the internet and try again.`); continue; }
    BD.files.push({ path, name: f.name, mime: f.type, size: f.size });
  }
  input.value = ""; bdFilesDraw();
}
function bdFilesDraw() { const el = document.getElementById("bdFileList"); if (el) el.innerHTML = BD.files.map((f, i) => `<span class="chip">📎 ${esc(f.name)} <button class="btn s xs" aria-label="Remove ${esc(f.name)}" onclick="BD.files.splice(${i},1);bdFilesDraw()">✕</button></span>`).join(""); }
const BD_FID = { title_en: "bdTe", body_en: "bdBe", category: "bdCat", target: "bdUnits", publish_at: "bdWhen", expires_on: "bdExp", files: "bdFl", sender: "bdSnd" };
async function bdSave(b) {
  const g = bdGrab(), errs = [];
  Object.values(BD_FID).forEach((id) => bdErr(id, ""));
  if (g.title_en.trim().length < 3) errs.push(["title_en", "Write a title in English (at least 3 letters)."]);
  if (g.body_en.trim().length < 5) errs.push(["body_en", "Write the notice text in English."]);
  const t = g.target; if (g.action !== "draft" && BD.ed?.status !== "published" && !(t.all || t.committee || t.blocks.length || t.units.length || t.groups.length || t.roles.length)) errs.push(["target", "Choose who receives it: all flats, blocks, flats, owners / tenants, committee or a group."]);
  if (g.action === "schedule" && !g.publish_at) errs.push(["publish_at", "Choose the date and time to send it."]);
  if (errs.length) { errs.forEach(([f, m]) => bdErr(BD_FID[f], m)); return bdTop("bdTop", errs.length); }
  if (g.category === "emergency" && g.action === "publish" && !confirm("Send an EMERGENCY notice now? It rings on every recipient's phone until they tap 'I have seen it'.")) return;
  b.disabled = true; const { data, error } = await sb.rpc("board_save", { p: g }); b.disabled = false;
  if (error) { const fe = bdFieldErrs(error); if (fe.length) { fe.forEach((x) => bdErr(BD_FID[x.f] || "bdTe", x.m)); return bdTop("bdTop", fe.length); } return toast(friendly(error), "err"); }
  toast(data.status === "published" ? (g.action === "publish" ? `Sent ✓ to ${data.recipients} people${data.emails ? ` · ${data.emails} emails queued` : ""}` : "Corrections saved ✓") : data.status === "scheduled" ? "Scheduled ✓" : "Draft saved ✓");
  BD.ed = null; BD.at = 0; go("bdList");
}
function bdPrintDraft() { const g = bdGrab(); AppPrint.circular({ ...g, out_no: BD.ed?.out_no || "", published_at: new Date().toISOString(), signatories: BD.d.signatories }); }

// ---------- groups ----------
VIEWS.bdGroups = async (m) => {
  const d = await bdLoad(true), ed = d.can_edit;
  m.innerHTML = `<div class="card"><div class="row"><h3 style="flex:1;margin:0">👥 Groups ${bdI("Groups are saved recipient lists for notices and email, e.g. Committee, Block E, Tenants, Shop owners, Gym members. Resident groups follow the records (new tenants join automatically); admin groups list chosen committee logins.")}</h3>
      ${ed ? `<button class="btn" onclick="bdGroupForm()">➕ New group</button>` : ""}</div></div>
    <div class="card">${d.groups.length ? `<table class="btable"><thead><tr><th>Name</th><th>Kind</th><th>Members</th><th>Reach</th><th></th></tr></thead><tbody>${d.groups.map((g) => `<tr><td><b>${esc(g.name)}</b>${g.name_gu ? `<div class="muted" lang="gu">${esc(g.name_gu)}</div>` : ""}</td>
      <td>${g.kind === "admin" ? "🧑‍💼 Admin" : "🏠 Resident"}</td><td style="font-size:13px">${esc([g.blocks.length ? "Blocks " + g.blocks.join(", ") : "", g.units.join(", "), g.roles.length ? g.roles.map((r) => r + "s").join(" + ") + " only" : "", g.user_ids.length ? g.user_ids.length + " committee login(s)" : "", g.emails.length ? g.emails.length + " extra email(s)" : ""].filter(Boolean).join(" · "))}</td>
      <td>${g.reach} people</td><td>${ed ? `<button class="btn s xs" onclick="bdGroupForm('${g.id}')">✏️ Edit</button> <button class="btn s xs" onclick="bdGroupDel('${g.id}')">🗑️</button>` : ""}</td></tr>`).join("")}</tbody></table>` : `<div class="empty">No groups yet.</div>`}</div>`;
};
async function bdGroupForm(id) {
  const d = BD.d, g = d.groups.find((x) => x.id === id) || { kind: "resident", blocks: [], units: [], roles: [], user_ids: [], emails: [] };
  BD.people ||= await q(sb.rpc("comm_admin_people"));
  const el = modal(`<div class="bdform"><h3 style="margin-top:0">${id ? "✏️ Edit group" : "➕ New group"}</h3><p class="muted" style="margin:0 0 8px"><span class="req">*</span> = required</p><div id="bgTop"></div>
    <div data-f><label for="bgN">Name ${bdR()}</label><input id="bgN" maxlength="60" value="${esc(g.name || "")}" placeholder="e.g. Gym members"></div>
    <div data-f><label for="bgNg" lang="gu">નામ (ગુજરાતી)</label><input id="bgNg" lang="gu" maxlength="60" value="${esc(g.name_gu || "")}"></div>
    <div data-f><label>Kind</label><div class="row" style="gap:12px">${[["resident", "🏠 Residents"], ["admin", "🧑‍💼 Committee logins"]].map(([k, l]) => `<label class="chk"><input type="radio" name="bgK" value="${k}" ${g.kind === k ? "checked" : ""}> ${l}</label>`).join("")}</div></div>
    <div data-f id="bgMembers"><label>Members ${bdR()} ${bdI("Residents: pick blocks and/or flats, optionally only owners / tenants / family. Leave blocks and flats empty with a role ticked to mean that role in every block.")}</label>
      <div class="row" style="gap:6px;flex-wrap:wrap">${d.blocks.map((b) => `<label class="chk"><input type="checkbox" class="bgB" value="${b}" ${g.blocks.includes(b) ? "checked" : ""}> ${b}</label>`).join("")}</div>
      <div class="row" style="gap:10px;flex-wrap:wrap;margin-top:6px">${["owner", "tenant", "family"].map((r) => `<label class="chk"><input type="checkbox" class="bgR" value="${r}" ${g.roles.includes(r) ? "checked" : ""}> ${r[0].toUpperCase() + r.slice(1)}s</label>`).join("")}</div></div>
    <div data-f><label for="bgU">Flats ${bdI("Separate with commas, e.g. E-903, SHOP-5.")}</label><input id="bgU" value="${esc(g.units.join(", "))}"></div>
    <div data-f><label>Committee logins</label><div class="row" style="gap:6px;flex-wrap:wrap">${BD.people.map((p) => `<label class="chk"><input type="checkbox" class="bgP" value="${p.id}" ${g.user_ids.includes(p.id) ? "checked" : ""}> ${esc(p.name)} <span class="muted">${esc(p.roles)}</span></label>`).join("")}</div></div>
    <div data-f><label for="bgE">Extra email addresses (one per line) ${bdI("For people without the app, e.g. the society's auditor. Used only for email copies.")}</label><textarea id="bgE" rows="3">${esc(g.emails.join("\n"))}</textarea></div>
    <div class="row" style="gap:8px;margin-top:10px"><button class="btn" onclick="bdGroupSave(this,'${id || ""}')">💾 Save group</button><button class="btn s" onclick="this.closest('.modal').remove()">Cancel</button></div></div>`);
  el.querySelector("#bgN").focus();
}
async function bdGroupSave(b, id) {
  const v = (s) => document.getElementById(s).value, all = (c) => [...document.querySelectorAll(c + ":checked")].map((x) => x.value);
  const p = { id, name: v("bgN"), name_gu: v("bgNg"), kind: document.querySelector("input[name=bgK]:checked")?.value || "resident", blocks: all(".bgB"), roles: all(".bgR"),
    units: v("bgU").split(/[,\s]+/).map((x) => x.trim().toUpperCase()).filter(Boolean), user_ids: all(".bgP"), emails: v("bgE").split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean) };
  const FID = { name: "bgN", members: "bgMembers", units: "bgU", emails: "bgE", kind: "bgN" }; Object.values(FID).forEach((x) => bdErr(x, ""));
  if (p.name.trim().length < 2) { bdErr("bgN", "Give the group a name (e.g. Block E, Tenants, Gym members)."); return bdTop("bgTop", 1); }
  b.disabled = true; const { error } = await sb.rpc("comm_group_save", { p }); b.disabled = false;
  if (error) { const fe = bdFieldErrs(error); if (fe.length) { fe.forEach((x) => bdErr(FID[x.f] || "bgN", x.m)); return bdTop("bgTop", fe.length); } return toast(friendly(error), "err"); }
  b.closest(".modal").remove(); toast("Group saved ✓"); BD.at = 0; go("bdGroups");
}
async function bdGroupDel(id) { if (!confirm("Delete this group? Notices already sent are not affected.")) return; await q(sb.rpc("comm_group_delete", { p_id: id })); toast("Group deleted ✓"); BD.at = 0; go("bdGroups"); }

// ---------- documents library ----------
const DOC_LV = { society: "🏢 Society", block: "🏘️ Block", flat: "🏠 Flat-wise", personal: "🔒 Personal" };
const DOC_CAT = { byelaws: "Bye-laws", rules: "Rules (Suchi Patrak)", agm: "AGM minutes", audit: "Audit reports", notice: "Block notices", plan: "Plans & drawings", share: "Share certificate", noc: "NOC", receipt: "Receipts", personal: "Personal", other: "Other" };
const DL = { d: null, lv: "society", q: "" };
VIEWS.docLib = async (m) => {
  DL.d = await q(sb.rpc("doc_list"));
  const d = DL.d, can = d.can || {}, canAny = can.society || can.flat || (can.block || []).length;
  m.innerHTML = `<div class="card"><div class="row" style="gap:10px;flex-wrap:wrap;align-items:flex-end"><h3 style="flex:1;margin:0">📁 Documents ${bdI("Society: every resident (pilot) can read. Block: residents of that block. Flat-wise: only the flat's owner and the committee. Personal documents are private to each resident – the committee cannot open them. Every download is logged.")}</h3>
      <div><label for="dlQ">Search</label><input id="dlQ" value="${esc(DL.q)}" placeholder="Title or flat" oninput="DL.q=this.value;dlDraw()"></div>
      ${canAny ? `<button class="btn" onclick="dlForm()">⬆️ Upload document</button>` : ""}</div>
      <div class="bdchips" role="tablist">${["society", "block", "flat"].map((k) => `<button role="tab" aria-selected="${DL.lv === k}" class="${DL.lv === k ? "on" : ""}" onclick="DL.lv='${k}';dlDraw();this.parentNode.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b===this))">${DOC_LV[k]}</button>`).join("")}</div></div>
    <div class="card" id="dlTbl"></div>`;
  dlDraw();
};
function dlDraw() {
  const el = document.getElementById("dlTbl"); if (!el) return;
  const s = DL.q.trim().toLowerCase(), rows = DL.d.docs.filter((x) => x.level === DL.lv && (!s || `${x.title} ${x.unit || ""} ${x.block || ""}`.toLowerCase().includes(s)));
  el.innerHTML = rows.length ? `<table class="btable"><thead><tr><th>Document</th>${DL.lv !== "society" ? "<th>" + (DL.lv === "block" ? "Block" : "Flat") + "</th>" : ""}<th>Category</th><th>Version</th><th>Updated</th><th>Downloads</th><th></th></tr></thead><tbody>
    ${rows.map((x) => `<tr><td><b>${esc(x.title)}</b>${x.file ? `<div class="muted" style="font-size:12px">${esc(x.file.name)} · ${Math.max(1, Math.round(x.file.size / 1024))} KB</div>` : ""}</td>${DL.lv !== "society" ? `<td>${esc(x.unit || x.block)}</td>` : ""}
      <td>${esc(DOC_CAT[x.category] || x.category)}</td><td>v${x.ver}</td><td>${fmtDate(x.updated_at)}${x.by_name ? `<div class="muted" style="font-size:12px">${esc(x.by_name)}</div>` : ""}</td><td>${x.downloads ?? "–"}</td>
      <td><div class="row" style="gap:4px;flex-wrap:wrap"><button class="btn s xs" data-ro="ok" onclick="dlGet('${x.id}')">⬇️ Open</button><button class="btn s xs" data-ro="ok" onclick="dlHist('${x.id}')">🕘 History</button>
        ${x.can_edit ? `<button class="btn s xs" onclick="dlForm('${x.id}')">⬆️ New version</button><button class="btn s xs" onclick="dlRm('${x.id}')">🗑️</button>` : ""}</div></td></tr>`).join("")}</tbody></table>`
    : `<div class="empty">No ${DOC_LV[DL.lv].replace(/^\S+\s/, "").toLowerCase()} documents yet.</div>`;
  tidy(el);
}
async function dlGet(id, ver) {
  const r = await q(sb.rpc("doc_download", { p_doc: id, p_ver: ver || null }));
  const s = await sb.storage.from("docs").createSignedUrl(r.path, 300); if (s.data?.signedUrl) window.open(s.data.signedUrl, "_blank", "noopener"); else toast("Could not open the file – please try again.", "err");
}
async function dlHist(id) {
  const x = DL.d.docs.find((y) => y.id === id), h = await q(sb.rpc("doc_history", { p_doc: id }));
  modal(`<div class="row"><h3 style="flex:1;margin:0">🕘 ${esc(x?.title || "")}</h3><button class="btn s xs" data-ro="ok" onclick="this.closest('.modal').remove()" aria-label="Close">✕</button></div>
    <h4>Versions</h4><table class="btable"><thead><tr><th>Version</th><th>File</th><th>Uploaded</th><th>Note</th><th></th></tr></thead><tbody>${h.versions.map((v) => `<tr><td>v${v.ver}</td><td>${esc(v.name)}</td><td>${fmtDateTime(v.at)} · ${esc(v.by_name || "")}</td><td>${esc(v.note || "")}</td><td><button class="btn s xs" data-ro="ok" onclick="dlGet('${id}',${v.ver})">⬇️</button></td></tr>`).join("")}</tbody></table>
    ${h.downloads ? `<h4>Download log (${h.downloads.length})</h4>${h.downloads.length ? `<table class="btable"><thead><tr><th>When</th><th>Who</th><th>Version</th></tr></thead><tbody>${h.downloads.map((x) => `<tr><td>${fmtDateTime(x.at)}</td><td>${esc(x.by_name || "")}</td><td>v${x.ver}</td></tr>`).join("")}</tbody></table>` : `<div class="empty">Not downloaded yet.</div>`}` : ""}`);
}
function dlForm(id) {
  const d = DL.d, can = d.can, x = id ? d.docs.find((y) => y.id === id) : null;
  const lvls = [can.society && "society", (can.block || []).length && "block", can.flat && "flat"].filter(Boolean);
  modal(`<div class="bdform"><h3 style="margin-top:0">${x ? "⬆️ New version – " + esc(x.title) : "⬆️ Upload document"}</h3><p class="muted" style="margin:0 0 8px"><span class="req">*</span> = required · PDF, JPG or PNG up to ${d.cfg.max_mb} MB</p><div id="dfTop"></div>
    ${x ? "" : `<div data-f><label for="dfL">Where it belongs ${bdR()}</label><select id="dfL" onchange="dlLv()">${lvls.map((k) => `<option value="${k}" ${DL.lv === k ? "selected" : ""}>${DOC_LV[k]}</option>`).join("")}</select></div>
      <div data-f id="dfBBox"><label for="dfB">Block ${bdR()}</label><select id="dfB">${(can.block || []).map((b) => `<option>${b}</option>`).join("")}</select></div>
      <div data-f id="dfUBox"><label for="dfU">Flat ${bdR()}</label><input id="dfU" placeholder="E-903"></div>
      <div data-f><label for="dfC">Category ${bdR()}</label><select id="dfC"></select></div>
      <div data-f><label for="dfT">Title ${bdR()}</label><input id="dfT" maxlength="120" placeholder="e.g. AGM minutes 2026"></div>
      <div data-f><label for="dfTg" lang="gu">શીર્ષક (ગુજરાતી)</label><input id="dfTg" lang="gu" maxlength="120"></div>`}
    <div data-f><label for="dfF">File ${bdR()}</label><input id="dfF" type="file" accept="application/pdf,image/jpeg,image/png"></div>
    <div data-f><label for="dfN">Note ${bdI("Optional, e.g. 'Amended at the AGM of 12-Jan-2026'. Shown in the version history.")}</label><input id="dfN" maxlength="200"></div>
    <div class="row" style="gap:8px;margin-top:10px"><button class="btn" onclick="dlSave(this,'${id || ""}')">⬆️ Upload</button><button class="btn s" onclick="this.closest('.modal').remove()">Cancel</button></div></div>`);
  if (!x) dlLv();
}
function dlLv() {
  const lv = document.getElementById("dfL")?.value, cats = DL.d.cats[lv] || [];
  document.getElementById("dfBBox").style.display = lv === "block" ? "" : "none"; document.getElementById("dfUBox").style.display = lv === "flat" ? "" : "none";
  document.getElementById("dfC").innerHTML = cats.map((c) => `<option value="${c}">${DOC_CAT[c] || c}</option>`).join("");
}
async function dlSave(b, id) {
  const v = (s) => document.getElementById(s)?.value || "", f = document.getElementById("dfF").files[0], FID = { level: "dfL", block: "dfB", unit: "dfU", category: "dfC", title: "dfT", file: "dfF" };
  Object.values(FID).forEach((x) => bdErr(x, "")); const errs = [];
  if (!id && v("dfT").trim().length < 3) errs.push(["title", "Write a title (at least 3 letters), e.g. AGM minutes 2026."]);
  if (!id && v("dfL") === "flat" && !/^[A-I]-\d{3,4}$|^SHOP-\d{1,2}$/i.test(v("dfU").trim())) errs.push(["unit", "Write the flat like E-903."]);
  if (!f || !["application/pdf", "image/jpeg", "image/png"].includes(f.type)) errs.push(["file", "Choose a PDF, JPG or PNG file."]);
  else if (f.size > DL.d.cfg.max_mb * 1048576) errs.push(["file", `The file must be smaller than ${DL.d.cfg.max_mb} MB.`]);
  if (errs.length) { errs.forEach(([k, m]) => bdErr(FID[k], m)); return bdTop("dfTop", errs.length); }
  b.disabled = true; b.textContent = "Uploading…";
  const p = id ? { doc_id: id } : { level: v("dfL"), block: v("dfB"), unit: v("dfU").trim().toUpperCase(), category: v("dfC"), title: v("dfT"), title_gu: v("dfTg") };
  const r = await sb.rpc("doc_begin", { p: { ...p, note: v("dfN"), file_name: f.name, mime: f.type, size: f.size } });
  if (r.error) { b.disabled = false; b.textContent = "⬆️ Upload"; const fe = bdFieldErrs(r.error); if (fe.length) { fe.forEach((x) => bdErr(FID[x.f] || "dfF", x.m)); return bdTop("dfTop", fe.length); } return toast(friendly(r.error), "err"); }
  const u = await sb.storage.from("docs").upload(r.data.path, f, { contentType: f.type });
  const fin = u.error ? u : await sb.rpc("doc_finish", { p_doc: r.data.doc_id, p_ver: r.data.ver });
  b.disabled = false; b.textContent = "⬆️ Upload";
  if (fin.error) return toast(friendly(fin.error) || "The file did not upload – check the internet and try again.", "err");
  b.closest(".modal").remove(); toast(`Uploaded ✓ (version ${r.data.ver})`); go("docLib");
}
async function dlRm(id) { if (!confirm("Remove this document? Residents will no longer see it. Its versions and download log are kept.")) return; await q(sb.rpc("doc_remove", { p_doc: id })); toast("Removed ✓"); go("docLib"); }

// ---------- settings (super admin) ----------
VIEWS.bdSet = async (m) => {
  const d = await bdLoad(true), c = d.cfg;
  m.innerHTML = `<div class="card bdform"><h3 style="margin-top:0">✉️ Email copies ${bdI("Emails go through Resend (free plan: 3,000 a month). Until the society has its own domain, mails are sent from Resend's test address and replies go to the sender chosen on each notice.")}</h3><div id="bsTop"></div>
      <div data-f id="bsSendBox"><label>Senders ${bdR()} ${bdI("People who may appear as the sender. Replies from residents go to this address.")}</label><div id="bsSend"></div><button class="btn s xs" onclick="bsAdd()">➕ Add sender</button></div>
      <div data-f><label for="bsDef">Default sender ${bdR()}</label><select id="bsDef"></select></div>
      <div data-f><label for="bsFrom">Sending address ${bdI("Change this only after the society's domain is verified in Resend, e.g. Serenity Space <notices@serenityspace.in>.")}</label><input id="bsFrom" value="${esc(c.email_from)}"></div>
      <div class="vbav" style="margin-top:8px">Queue: ${d.email_queue.queued} waiting to send · ${d.email_queue.waiting} waiting for the email service · ${d.email_queue.failed} not sent</div></div>
    <div class="card"><h3 style="margin-top:0">🧪 Pilot ${bdI("Residents of these flats see the notice board and documents (when the switches are on in Modules on / off). The committee always sees them.")}</h3>
      <div data-f><label for="bsPil">Notice board – pilot flats</label><input id="bsPil" value="${esc((c.pilot_flats || []).join(", "))}"></div><label class="chk"><input type="checkbox" id="bsAll" ${c.pilot_all ? "checked" : ""}> Open the notice board to all residents</label>
      <div data-f style="margin-top:10px"><label for="bsDPil">Documents – pilot flats</label><input id="bsDPil" value="${esc((c.docs_pilot_flats || []).join(", "))}"></div><label class="chk"><input type="checkbox" id="bsDAll" ${c.docs_pilot_all ? "checked" : ""}> Open documents to all residents</label></div>
    <button class="btn" onclick="bsSave(this)">💾 Save settings</button>`;
  BD.snd = JSON.parse(JSON.stringify(c.senders || [])); bsDraw(c.default_sender);
};
function bsDraw(def) {
  document.getElementById("bsSend").innerHTML = BD.snd.map((s, i) => `<div class="row" style="gap:6px;margin-bottom:6px"><input aria-label="Sender name" placeholder="Name" value="${esc(s.name || "")}" oninput="BD.snd[${i}].name=this.value" style="flex:1"><input aria-label="Sender email" placeholder="name@example.com" value="${esc(s.email || "")}" oninput="BD.snd[${i}].email=this.value;bsDefDraw()" style="flex:2"><button class="btn s xs" aria-label="Remove sender" onclick="BD.snd.splice(${i},1);bsDraw()">✕</button></div>`).join("");
  bsDefDraw(def);
}
function bsDefDraw(def) { const el = document.getElementById("bsDef"), cur = def || el.value; el.innerHTML = BD.snd.filter((s) => s.email).map((s) => `<option ${s.email === cur ? "selected" : ""}>${esc(s.email)}</option>`).join(""); }
function bsAdd() { BD.snd.push({ name: "", email: "" }); bsDraw(); }
async function bsSave(b) {
  ["bsSendBox", "bsDef", "bsFrom", "bsPil", "bsDPil"].forEach((x) => bdErr(x, ""));
  const p = { senders: BD.snd.filter((s) => s.email || s.name), default_sender: document.getElementById("bsDef").value, email_from: document.getElementById("bsFrom").value,
    pilot_flats: document.getElementById("bsPil").value.split(/[,\s]+/).map((x) => x.trim().toUpperCase()).filter(Boolean), pilot_all: document.getElementById("bsAll").checked,
    docs_pilot_flats: document.getElementById("bsDPil").value.split(/[,\s]+/).map((x) => x.trim().toUpperCase()).filter(Boolean), docs_pilot_all: document.getElementById("bsDAll").checked };
  if (p.senders.some((s) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s.email || ""))) { bdErr("bsSendBox", "Each sender needs a valid email address, like name@gmail.com."); return bdTop("bsTop", 1); }
  b.disabled = true; const { error } = await sb.rpc("board_settings", { p }); b.disabled = false;
  if (error) { const map = { bSenders: "bsSendBox", bDefault: "bsDef", bFrom: "bsFrom", bPilot: "bsPil", dPilot: "bsDPil" }; if (map[error.hint]) { bdErr(map[error.hint], friendly(error)); return bdTop("bsTop", 1); } return toast(friendly(error), "err"); }
  toast("Saved ✓"); BD.at = 0;
}
