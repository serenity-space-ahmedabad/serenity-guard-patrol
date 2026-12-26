// Phase 6 – committee side: Amenities. Overview (today, approvals, passes expiring), day board per amenity (check in / no-show / cancel),
// passes, amenity setup (every rule per amenity, plans, closures, dues allowances), reports (usage, busy hours, flats, passes, door log), settings.
const AM = { d: null, at: 0, day: "", am: "", rep: { from: "", to: "" }, cur: null };
const amToday = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
const AM_ST = { pending: ["Waiting for approval", "pending"], booked: ["Booked", "info"], checked_in: ["Checked in", "approved"], no_show: ["Missed", "bad"], cancelled: ["Cancelled", ""], rejected: ["Not approved", ""] };
const amHm = (s) => { const [h, m] = String(s).split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`; };
async function amLoad(force, day) { if (force || !AM.d || Date.now() - AM.at > 15000 || (day && day !== AM.d.date)) { AM.d = await q(sb.rpc("am_admin_home", { p_date: day || null })); AM.at = Date.now(); } return AM.d; }
const amOff = (d) => (d.module_on ? "" : `<div class="vbav">ℹ️ The Amenities switch is off – residents do not see it yet. Turn it on in Settings → Modules. ${mtI("Pilot: E-903 and committee members, until you open it to more flats in Amenities → Settings.")}</div>`);
const amName = (id) => { const a = (AM.d?.amenities || []).find((x) => x.id === id); return a ? `${a.icon} ${a.name}` : id; };
const amPeople = (b) => (b.people || []).map((p) => p.name).join(", ") + (b.guests ? ` + ${b.guests} guest(s)` : "");

VIEWS.amHome = async (m) => {
  const d = await amLoad(true), k = d.kpi, today = d.bookings.filter((b) => b.date === d.date && ["booked", "checked_in", "no_show"].includes(b.status)), pend = d.bookings.filter((b) => b.status === "pending");
  const exp = d.passes.filter((p) => p.status === "active" && p.to >= d.date && p.to <= new Date(Date.parse(d.date) + 7 * 864e5).toISOString().slice(0, 10));
  m.innerHTML = `${amOff(d)}<div class="achero" style="margin-bottom:12px">${[["Bookings today", k.today, ""], ["Checked in", k.checked_in, ""], ["To approve", k.pending, k.pending ? "pend" : ""], ["Active passes", k.passes, ""],
      ["Passes ending in 7 days", k.expiring, k.expiring ? "pend" : ""], ["Missed (30 days)", k.noshow30, k.noshow30 ? "bad" : ""], ["Door opened today", k.doors_today, ""], ["Door refused today", k.door_refused, ""]].map(([l, v, c]) =>
      `<div class="card hdk ${c}"><div class="muted" style="font-size:12px">${l}</div><div style="font-size:21px;font-weight:800">${v}</div></div>`).join("")}</div>
    ${pend.length ? `<div class="card" style="border:2px solid #f59e0b"><h3>📅 Bookings to approve (${pend.length})</h3>${mtTbl(pend, [["no", "No."], ["amenity", "Amenity", amName], ["date", "When", (v, r) => `${fmtDate(v)} ${amHm(r.start)}–${amHm(r.end)}`], ["unit", "Flat"], ["people", "Who", (v, r) => esc(amPeople(r))],
      ["id", "Actions", (v) => d.can_admin ? `<button class="btn xs" onclick="amAct('${v}','approve')">✅ Approve</button> <button class="btn s xs" onclick="amAct('${v}','reject')">✖ Reject</button>` : ""]])}</div>` : ""}
    <div class="card"><h3>🗓️ Today (${fmtDate(d.date)})</h3>${today.length ? mtTbl(today, [["start", "Time", (v, r) => `${amHm(v)}–${amHm(r.end)}`], ["amenity", "Amenity", amName], ["unit", "Flat"], ["people", "Who", (v, r) => esc(amPeople(r))],
      ["status", "Status", (v) => `<span class="chip ${AM_ST[v][1]}">${AM_ST[v][0]}</span>`], ["id", "Actions", (v, r) => amBtns(r)]]) : `<div class="empty">No bookings today.</div>`}</div>
    ${exp.length ? `<div class="card"><h3>🎫 Passes ending in the next 7 days</h3>${mtTbl(exp, [["person", "Person"], ["unit", "Flat"], ["amenity", "Amenity", amName], ["plan", "Plan"], ["to", "Ends", fmtDate]])}</div>` : ""}`;
};
const amBtns = (r) => !AM.d.can_admin ? "" : `<div class="row" style="gap:4px;flex-wrap:wrap">${["booked", "no_show"].includes(r.status) ? `<button class="btn s xs" onclick="amAct('${r.id}','checked_in')">✅ Came</button>` : ""}${["booked", "checked_in"].includes(r.status) ? `<button class="btn s xs" onclick="amAct('${r.id}','no_show')">🚫 Missed</button>` : ""}${["pending", "booked"].includes(r.status) ? `<button class="btn s xs" onclick="amAct('${r.id}','cancel')">✖ Cancel</button>` : ""}</div>`;
async function amAct(id, action) {
  let reason = null;
  if (["reject", "cancel", "pass_cancel"].includes(action)) { reason = prompt(action === "pass_cancel" ? "Reason for cancelling the pass:" : "Reason (the flat sees it):"); if (reason === null) return; if (reason.trim().length < 5) return toast("Write a reason of at least 5 letters.", "err"); }
  const { error } = await sb.rpc("am_admin_act", { p_id: id, p_action: action, p_reason: reason }); if (error) return toast(friendly(error), "err");
  toast("Saved ✓"); AM.at = 0; go(tab);
}

// ---------- day board ----------
VIEWS.amBook = async (m) => {
  if (!AM.day) AM.day = amToday();
  const d = await amLoad(true, AM.day), slots = d.amenities.filter((a) => a.kind === "slot" && a.active); if (!AM.am || !slots.some((a) => a.id === AM.am)) AM.am = slots[0]?.id || "";
  const day = d.bookings.filter((b) => b.date === AM.day && b.amenity === AM.am);
  let sl = []; try { sl = (await q(sb.rpc("am_day", { p_am: AM.am, p_date: AM.day }))).slots || []; } catch (_) {}
  m.innerHTML = `<div class="card"><div class="row" style="gap:10px;flex-wrap:wrap;align-items:flex-end">
      <div><label for="amA">Amenity</label><select id="amA" onchange="AM.am=this.value;go('amBook')">${slots.map((a) => `<option value="${a.id}" ${a.id === AM.am ? "selected" : ""}>${a.icon} ${esc(a.name)}</option>`).join("")}</select></div>
      <div><label for="amD">Day</label><input id="amD" type="date" value="${AM.day}" onchange="AM.day=this.value;go('amBook')"></div>
      <button class="btn s" data-ro="ok" onclick="amDayXlsx()">⬇️ Excel</button></div></div>
    <div class="card"><h3>${amName(AM.am)} · ${fmtDate(AM.day)}</h3>${sl.length ? `<table class="btable"><thead><tr><th>Slot</th><th>Places</th><th>Bookings</th></tr></thead><tbody>
      ${sl.map((s) => { const bs = day.filter((b) => b.start <= s.start && b.end > s.start);
        return `<tr><td><b>${amHm(s.start)}–${amHm(s.end)}</b>${s.closed ? `<div class="chip bad">Closed: ${esc(s.closed)}</div>` : ""}</td><td>${s.taken} / ${s.cap}</td>
          <td>${bs.length ? bs.map((b) => `<div style="margin-bottom:6px"><b>${esc(b.unit)}</b> · ${esc(amPeople(b))} <span class="chip ${AM_ST[b.status][1]}">${AM_ST[b.status][0]}</span> <span class="muted mono" style="font-size:12px">${esc(b.no)}</span>${amBtns(b)}</div>`).join("") : '<span class="muted">–</span>'}</td></tr>`; }).join("")}</tbody></table>` : `<div class="empty">Closed on this day.</div>`}</div>`;
};
async function amDayXlsx() { await loadXlsx(); const rows = [["No.", "Amenity", "Date", "From", "To", "Flat", "Who", "Guests", "Fee", "Status"]];
  AM.d.bookings.filter((b) => b.date === AM.day && b.amenity === AM.am).forEach((b) => rows.push([b.no, b.amenity, b.date, b.start, b.end, b.unit, amPeople(b), b.guests, Number(b.fee), AM_ST[b.status][0]]));
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "Bookings"); XLSX.writeFile(wb, `Bookings_${AM.am}_${AM.day}.xlsx`); }

// ---------- passes ----------
VIEWS.amPasses = async (m) => {
  const d = await amLoad(true);
  m.innerHTML = `<div class="card"><h3>🎫 Passes ${mtI("Residents buy passes in the app; the fee goes on the flat's maintenance account. Cancelling a pass before it starts reverses the fee.")}</h3>
    ${d.passes.length ? mtTbl(d.passes, [["person", "Person"], ["unit", "Flat"], ["amenity", "Amenity", amName], ["plan", "Plan"], ["from", "From", fmtDate], ["to", "To", fmtDate], ["price", "Fee", mtRs],
      ["status", "Status", (v, r) => v === "cancelled" ? '<span class="chip">Cancelled</span>' : r.to < d.date ? '<span class="chip">Ended</span>' : r.from > d.date ? '<span class="chip pending">Starts later</span>' : '<span class="chip approved">Active</span>'],
      ["id", "", (v, r) => d.can_admin && r.status === "active" && r.to >= d.date ? `<button class="btn s xs" onclick="amAct('${v}','pass_cancel')">✖ Cancel</button>` : ""]]) : `<div class="empty">No passes yet.</div>`}</div>`;
};

// ---------- setup ----------
VIEWS.amSetup = async (m) => {
  const d = await amLoad(true), ad = d.can_admin;
  m.innerHTML = `<div class="card"><div class="row" style="justify-content:space-between;align-items:center"><h3 style="margin:0">⚙️ Amenities ${mtI("Every amenity has its own timings, slots, limits, fees, pass, age, approval, check-in and no-show rules.")}</h3>${ad ? `<button class="btn" onclick="amEdit()">➕ Add amenity</button>` : ""}</div>
    ${mtTbl(d.amenities, [["name", "Amenity", (v, r) => `${r.icon} <b>${esc(v)}</b>${r.active ? "" : ' <span class="chip">off</span>'}`], ["kind", "Type", (v, r) => v === "slot" ? `Slots of ${r.slot_min} min` : v === "link" ? "Opens function booking" : "Pass only"],
      ["windows", "Open", (v, r) => r.kind === "slot" ? (v || []).map((w) => `${w.from}–${w.to}`).join(", ") : "–"], ["capacity", "Capacity", (v, r) => r.kind !== "slot" ? "–" : r.book_mode === "exclusive" ? "Whole court" : `${v} people`],
      ["per_day", "Limits", (v, r) => r.kind !== "slot" ? "–" : `${v}/day · ${r.per_week}/week · ${r.advance_days} d ahead`], ["fee_slot", "Fee", (v, r) => Number(v) || Number(r.fee_guest) ? `${mtRs(v)}/slot${Number(r.fee_guest) ? ` · guest ${mtRs(r.fee_guest)}` : ""}` : "Free"],
      ["pass_required", "Rules", (v, r) => r.kind === "link" ? "–" : [v ? "🎫 pass" : "", r.min_age ? `${r.min_age}+` : "", r.approval ? "approval" : "", r.checkin !== "none" ? `check-in: ${r.checkin}` : "", r.block_days ? `dues > ${r.block_days} d block` : ""].filter(Boolean).join(" · ")],
      ["id", "", (v) => ad ? `<button class="btn s xs" onclick="amEdit('${v}')">✏️ Edit</button>` : ""]])}</div>
    <div class="card"><div class="row" style="justify-content:space-between;align-items:center"><h3 style="margin:0">🎫 Pass plans</h3>${ad ? `<button class="btn s" onclick="amPlan()">➕ Add plan</button>` : ""}</div>
      ${mtTbl(d.plans, [["amenity", "Amenity", amName], ["name", "Plan"], ["months", "Months"], ["price", "Price", mtRs], ["active", "On", (v) => (v ? "✓" : "–")], ["id", "", (v) => ad ? `<button class="btn s xs" onclick="amPlan('${v}')">✏️</button>` : ""]])}
      <p class="muted" style="font-size:12.5px">Gym fee: ₹200 a month (Chairman, 25-Dec). Quarterly ₹600 and yearly ₹2,400 are simple multiples – change them here if needed.</p></div>
    <div class="card"><div class="row" style="justify-content:space-between;align-items:center"><h3 style="margin:0">⚠️ Closures ${mtI("Residents see the reason; flats with bookings inside the closure get a push message.")}</h3>${ad ? `<button class="btn s" onclick="amClose()">➕ Close an amenity</button>` : ""}</div>
      ${d.closures.length ? mtTbl(d.closures, [["amenity", "Amenity", (v) => (v ? amName(v) : "All")], ["from_at", "From", fmtDateTime], ["to_at", "To", fmtDateTime], ["reason", "Reason"], ["id", "", (v) => ad ? `<button class="btn s xs" onclick="amMaster({type:'closure',remove:'${v}'})">Remove</button>` : ""]]) : `<p class="muted">None.</p>`}</div>
    <div class="card"><div class="row" style="justify-content:space-between;align-items:center"><h3 style="margin:0">🔓 Allowed despite dues ${mtI("Flats with dues older than the limit cannot book or open the door. The committee can allow a flat until a date, e.g. when a cheque is clearing.")}</h3>${ad ? `<button class="btn s" onclick="amAllow()">➕ Allow a flat</button>` : ""}</div>
      ${d.overrides.length ? mtTbl(d.overrides, [["block", "Flat", (v, r) => `${esc(v)}-${esc(r.flat)}`], ["until", "Until", fmtDate], ["reason", "Reason"], ["by_name", "By"], ["id", "", (v) => ad ? `<button class="btn s xs" onclick="amMaster({type:'override',remove:'${v}'})">Remove</button>` : ""]]) : `<p class="muted">None.</p>`}</div>`;
};
async function amMaster(p) { const { error } = await sb.rpc("am_master", { p }); if (error) return toast(friendly(error), "err"); AM.at = 0; go(tab); }
const AM_F = [
  ["Basics", [["id", "Short code", "text", "Small letters, digits or _ – cannot change later (e.g. swimming).", 1], ["name", "Name", "text", "", 1], ["name_gu", "Name in Gujarati", "text"], ["icon", "Icon (emoji)", "text"], ["color", "Colour", "color"], ["sort", "Order", "number"],
    ["kind", "Type", [["slot", "Book time slots"], ["pass", "Pass only (walk in)"], ["link", "Opens another booking (functions)"]], "", 1], ["link_app", "Opens", [["", "–"], ["vb", "Function booking"], ["evc", "EV charging"]]], ["active", "Shown to residents", "check"]]],
  ["Timings & slots", [["windows", "Open times", "text", "One or more, e.g. 05:00-11:00, 16:00-23:00", 1], ["closed_days", "Closed on", "days"], ["slot_min", "Slot length (minutes)", "number", "15 to 480", 1],
    ["book_mode", "Capacity counts", [["person", "People per slot"], ["exclusive", "One flat takes the whole slot"]]], ["capacity", "Capacity", "number", "People per slot (or 1 for a whole court)", 1], ["max_slots", "Slots in a row allowed", "number"]]],
  ["Limits", [["per_day", "Bookings a day per flat", "number", "", 1], ["per_week", "Bookings a week per flat", "number", "", 1], ["advance_days", "Book up to (days ahead)", "number", "0 = today only", 1],
    ["cutoff_min", "Stop booking (minutes before start)", "number"], ["cancel_min", "Cancel up to (minutes before start)", "number", "Cancelled in time: any fee is reversed."]]],
  ["Fees", [["fee_slot", "Fee per slot (₹)", "number", "0 = free. Charged to the flat's maintenance account."], ["fee_guest", "Fee per guest per slot (₹)", "number"], ["guests_max", "Guests allowed per booking", "number"],
    ["ledger_code", "Income account", [["4040", "4040 Gym fees"], ["4070", "4070 Hall booking"], ["4100", "4100 Rent / advertisement"], ["4110", "4110 Other income"]]]]],
  ["Who & rules", [["pass_required", "Pass needed", "check"], ["min_age", "Minimum age", "number", "0 = any age. Uses the date of birth of flat members."], ["who", "Who may book", [["all", "Owners, family and tenants"], ["owners", "Owner families only"]]], ["approval", "Committee approves each booking", "check"],
    ["block_days", "Pause when dues are older than (days)", "number", "Chairman's rule: 90. 0 = dues never block."], ["rules", "Rules (English)", "area"], ["rules_gu", "Rules (Gujarati)", "area"]]],
  ["Check-in & missed bookings", [["checkin", "Check-in", [["none", "Not needed"], ["self", "Resident taps 'I'm here'"], ["door", "Door opens from the app"], ["guard", "Guard / committee marks"]]], ["early_min", "Check-in / door opens early (minutes)", "number"],
    ["noshow_limit", "Pause after missed bookings", "number", "0 = never. Self and door check-in mark missed bookings automatically."], ["noshow_days", "…counted over (days)", "number"], ["pause_days", "Pause for (days)", "number"], ["door_id", "Door code", "text", "For the Bluetooth door board, e.g. GYM1."]]],
];
function amEdit(id) {
  const a = (AM.d.amenities || []).find((x) => x.id === id) || { kind: "slot", active: true, windows: [{ from: "06:00", to: "22:00" }], closed_days: [], slot_min: 60, book_mode: "person", capacity: 10, max_slots: 1, per_day: 2, per_week: 10, advance_days: 2, cutoff_min: 0, cancel_min: 60, fee_slot: 0, fee_guest: 0, guests_max: 0, ledger_code: "4110", min_age: 0, who: "all", checkin: "none", early_min: 10, noshow_limit: 0, noshow_days: 30, pause_days: 7, block_days: 90, icon: "🏸", color: "#0ea5e9", sort: 100 };
  const val = (k) => (k === "windows" ? (a.windows || []).map((w) => `${w.from}-${w.to}`).join(", ") : a[k] ?? "");
  const field = ([k, l, ty, info, req]) => {
    const lab = `<label for="ae_${k}">${l} ${req ? mtR() : ""} ${info ? mtI(info) : ""}</label>`;
    if (ty === "check") return `<label class="chk" style="min-height:44px"><input type="checkbox" id="ae_${k}" ${a[k] ? "checked" : ""}> ${l} ${info ? mtI(info) : ""}</label>`;
    if (ty === "days") return `<div data-f id="ae_${k}">${lab}<div class="row" style="gap:6px;flex-wrap:wrap">${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((n, i) => `<label class="chk"><input type="checkbox" data-day="${i}" ${(a.closed_days || []).includes(i) ? "checked" : ""}> ${n}</label>`).join("")}</div></div>`;
    if (Array.isArray(ty)) return `<div data-f>${lab}<select id="ae_${k}">${ty.map(([v, t2]) => `<option value="${v}" ${String(a[k] ?? "") === v ? "selected" : ""}>${t2}</option>`).join("")}</select></div>`;
    if (ty === "area") return `<div data-f>${lab}<textarea id="ae_${k}" rows="2" maxlength="1500">${esc(val(k))}</textarea></div>`;
    return `<div data-f>${lab}<input id="ae_${k}" type="${ty}" value="${esc(val(k))}" ${k === "id" && id ? "readonly" : ""}></div>`;
  };
  const el = modal(`<div class="bdform"><h3 style="margin-top:0">${id ? "✏️ " + esc(a.name) : "➕ New amenity"}</h3><p class="muted"><span class="req">*</span> = required</p><div id="aeTop"></div>
    ${AM_F.map(([g, fs]) => `<h4 style="margin:14px 0 4px">${g}</h4><div class="g2">${fs.map(field).join("")}</div>`).join("")}
    <div class="row" style="gap:8px;margin-top:14px;position:sticky;bottom:0;background:var(--card);padding:8px 0"><button class="btn" id="aeGo">Save</button><button class="btn s" onclick="closeModal()">Cancel</button></div></div>`);
  el.querySelector("#aeGo").onclick = async () => {
    const v = (k) => el.querySelector("#ae_" + k); el.querySelectorAll(".ferr").forEach((x) => x.remove()); el.querySelectorAll(".inv").forEach((x) => x.classList.remove("inv"));
    const p = {}; AM_F.forEach(([, fs]) => fs.forEach(([k, , ty]) => { if (ty === "check") p[k] = v(k).checked; else if (ty === "days") p[k] = [...el.querySelectorAll("[data-day]:checked")].map((x) => +x.dataset.day); else if (ty === "number") p[k] = v(k).value === "" ? null : Number(v(k).value); else p[k] = v(k).value; }));
    const wins = String(p.windows || "").split(",").map((s) => s.trim()).filter(Boolean).map((s) => { const [f, t2] = s.split(/\s*[-–]\s*/); return { from: (f || "").padStart(5, "0"), to: (t2 || "").padStart(5, "0") }; });
    p.windows = wins; let bad = 0;
    if (!/^[a-z0-9_]{2,30}$/.test(p.id || "")) { bdErr("ae_id", "2–30 small letters, digits or _ (e.g. swimming)."); bad++; }
    if ((p.name || "").trim().length < 2) { bdErr("ae_name", "Write the name."); bad++; }
    if (p.kind === "slot" && (!wins.length || wins.some((w) => !/^\d\d:\d\d$/.test(w.from) || !/^\d\d:\d\d$/.test(w.to) || w.to <= w.from))) { bdErr("ae_windows", "Write open times like 06:00-10:00, 17:00-22:00."); bad++; }
    if (bad) return bdTop("aeTop", bad);
    const { error } = await sb.rpc("am_save", { p });
    if (error) { const fe = bdFieldErrs(error); if (fe.length) { fe.forEach((x) => bdErr("ae_" + x.f, x.m)); return bdTop("aeTop", fe.length); } return toast(friendly(error), "err"); }
    closeModal(); toast("Saved ✓"); AM.at = 0; go("amSetup");
  };
}
function amPlan(id) {
  const p = (AM.d.plans || []).find((x) => x.id === id) || { amenity: "gym", months: 1, price: 0, active: true };
  const el = modal(`<div class="bdform"><h3 style="margin-top:0">${id ? "✏️ Edit plan" : "➕ New pass plan"}</h3><p class="muted"><span class="req">*</span> = required</p><div id="apTop"></div>
    <div data-f><label for="apA">Amenity ${mtR()}</label><select id="apA" ${id ? "disabled" : ""}>${AM.d.amenities.filter((a) => a.kind !== "link").map((a) => `<option value="${a.id}" ${p.amenity === a.id ? "selected" : ""}>${a.icon} ${esc(a.name)}</option>`).join("")}</select></div>
    <div class="g2"><div data-f><label for="apN">Plan name ${mtR()}</label><input id="apN" value="${esc(p.name || "")}" placeholder="e.g. Monthly"></div><div data-f><label for="apM">Months ${mtR()}</label><input id="apM" type="number" min="1" max="24" value="${p.months}"></div></div>
    <div class="g2"><div data-f><label for="apP">Price (₹) ${mtR()}</label><input id="apP" type="number" min="0" value="${p.price}"></div>${id ? `<label class="chk" style="align-self:end"><input type="checkbox" id="apX" ${p.active ? "checked" : ""}> Offered to residents</label>` : ""}</div>
    <div class="row" style="gap:8px;margin-top:12px"><button class="btn" id="apGo">Save</button><button class="btn s" onclick="closeModal()">Cancel</button></div></div>`);
  el.querySelector("#apGo").onclick = async () => { const v = (x) => el.querySelector("#" + x).value; ["apN", "apM", "apP"].forEach((x) => bdErr(x, ""));
    let bad = 0; if (v("apN").trim().length < 2) { bdErr("apN", "Write the plan name."); bad++; } if (!(+v("apM") >= 1 && +v("apM") <= 24)) { bdErr("apM", "1 to 24 months."); bad++; } if (v("apP") === "" || +v("apP") < 0) { bdErr("apP", "Enter the price (0 if free)."); bad++; }
    if (bad) return bdTop("apTop", bad);
    const { error } = await sb.rpc("am_master", { p: { type: "plan", id: id || null, amenity: v("apA"), name: v("apN"), months: +v("apM"), price: +v("apP"), active: id ? el.querySelector("#apX").checked : true } });
    if (error) { if (mtFieldErr(error, { amenity: "apA", name: "apN", months: "apM", price: "apP" }, "apTop")) return; return toast(friendly(error), "err"); }
    closeModal(); AM.at = 0; go("amSetup"); };
}
function amClose() {
  const el = modal(`<div class="bdform"><h3 style="margin-top:0">⚠️ Close an amenity</h3><p class="muted"><span class="req">*</span> = required · flats with bookings in this time are told.</p><div id="acTop"></div>
    <div data-f><label for="acA">Amenity</label><select id="acA"><option value="">All amenities</option>${AM.d.amenities.filter((a) => a.kind === "slot").map((a) => `<option value="${a.id}">${a.icon} ${esc(a.name)}</option>`).join("")}</select></div>
    <div class="g2"><div data-f><label for="acF">From ${mtR()}</label><input id="acF" type="datetime-local"></div><div data-f><label for="acT">To ${mtR()}</label><input id="acT" type="datetime-local"></div></div>
    <div data-f><label for="acR">Reason residents see ${mtR()}</label><input id="acR" maxlength="200" placeholder="e.g. Court repainting"></div>
    <div class="row" style="gap:8px;margin-top:12px"><button class="btn" id="acGo">Save</button><button class="btn s" onclick="closeModal()">Cancel</button></div></div>`);
  el.querySelector("#acGo").onclick = async () => { const v = (x) => el.querySelector("#" + x).value; ["acF", "acT", "acR"].forEach((x) => bdErr(x, ""));
    let bad = 0; if (!v("acF")) { bdErr("acF", "Choose the start."); bad++; } if (!v("acT") || v("acT") <= v("acF")) { bdErr("acT", "End must be after the start."); bad++; } if (v("acR").trim().length < 3) { bdErr("acR", "Write the reason."); bad++; }
    if (bad) return bdTop("acTop", bad);
    const { error } = await sb.rpc("am_master", { p: { type: "closure", amenity: v("acA"), from: v("acF") + ":00+05:30", to: v("acT") + ":00+05:30", reason: v("acR") } });
    if (error) { if (mtFieldErr(error, { from: "acF", to: "acT", reason: "acR" }, "acTop")) return; return toast(friendly(error), "err"); }
    closeModal(); AM.at = 0; go("amSetup"); };
}
function amAllow() {
  const el = modal(`<div class="bdform"><h3 style="margin-top:0">🔓 Allow a flat despite dues</h3><p class="muted"><span class="req">*</span> = required</p><div id="aaTop"></div>
    <div class="g2"><div data-f><label for="aaU">Flat ${mtR()}</label><input id="aaU" placeholder="E-903"></div><div data-f><label for="aaD">Until ${mtR()} ${mtI("Up to 90 days.")}</label><input id="aaD" type="date" min="${amToday()}"></div></div>
    <div data-f><label for="aaR">Committee's reason ${mtR()}</label><input id="aaR" maxlength="200" placeholder="e.g. Cheque given, clearing"></div>
    <div class="row" style="gap:8px;margin-top:12px"><button class="btn" id="aaGo">Save</button><button class="btn s" onclick="closeModal()">Cancel</button></div></div>`);
  el.querySelector("#aaGo").onclick = async () => { const v = (x) => el.querySelector("#" + x).value; ["aaU", "aaD", "aaR"].forEach((x) => bdErr(x, ""));
    let bad = 0; if (!/^[A-Za-z]+-?\d+$/.test(v("aaU").trim())) { bdErr("aaU", "Write the flat like E-903."); bad++; } if (!v("aaD")) { bdErr("aaD", "Choose until when."); bad++; } if (v("aaR").trim().length < 5) { bdErr("aaR", "Write the reason."); bad++; }
    if (bad) return bdTop("aaTop", bad);
    const { error } = await sb.rpc("am_master", { p: { type: "override", unit: v("aaU"), until: v("aaD"), reason: v("aaR") } });
    if (error) { if (mtFieldErr(error, { unit: "aaU", until: "aaD", reason: "aaR" }, "aaTop")) return; return toast(friendly(error), "err"); }
    closeModal(); AM.at = 0; go("amSetup"); };
}

// ---------- reports ----------
VIEWS.amRep = async (m) => {
  const R = AM.rep; if (!R.to) { R.to = amToday(); R.from = new Date(Date.now() + 5.5 * 3600e3 - 30 * 864e5).toISOString().slice(0, 10); }
  m.innerHTML = `<div class="card"><div class="row" style="gap:10px;flex-wrap:wrap;align-items:flex-end"><div><label for="arF">From</label><input id="arF" type="date" value="${R.from}"></div><div><label for="arT">To</label><input id="arT" type="date" value="${R.to}"></div>
    <button class="btn s" data-ro="ok" onclick="AM.rep.from=document.getElementById('arF').value;AM.rep.to=document.getElementById('arT').value;go('amRep')">Show</button></div></div><div class="card" id="arOut"><div class="empty">Loading…</div></div>`;
  const r = await q(sb.rpc("am_report", { p_from: R.from, p_to: R.to })); await amLoad();
  const n = (x) => Number(x || 0).toLocaleString("en-IN");
  AM.cur = { title: "Amenities report", sub: `${fmtDate(R.from)} to ${fmtDate(R.to)}`, tables: [
    { title: "Use by amenity", cols: ["Amenity", "Bookings", "Used", "Missed", "Cancelled", "People", "Slots open", "Fees ₹"], num: [0, 1, 1, 1, 1, 1, 1, 1], rows: r.by_amenity.map((x) => [x.name, x.bookings, x.used, x.noshow, x.cancelled, x.people, x.slots_open, n(x.fee)]) },
    { title: "Busiest hours", cols: ["Amenity", "Hour", "Bookings"], num: [0, 0, 1], rows: r.by_hour.map((x) => [amName(x.amenity).replace(/^\S+\s/, ""), amHm(`${x.hour}:00`), x.n]) },
    { title: "Flats that book most", cols: ["Flat", "Bookings", "Missed"], num: [0, 1, 1], rows: r.top_flats.map((x) => [x.unit, x.n, x.noshow]) },
    { title: "Passes sold", cols: ["Amenity", "Flat", "Person", "Plan", "From", "To", "Fee ₹", "Status"], num: [0, 0, 0, 0, 0, 0, 1], rows: r.passes.map((x) => [x.amenity, x.unit, x.person, x.plan || "", fmtDate(x.from), fmtDate(x.to), n(x.price), x.status]) },
    { title: "All bookings", cols: ["No.", "Amenity", "Date", "Time", "Flat", "Who", "Guests", "Fee ₹", "Status"], num: [0, 0, 0, 0, 0, 0, 1, 1], rows: r.bookings.map((x) => [x.no, x.amenity, fmtDate(x.date), `${x.start}–${x.end}`, x.unit, x.people || "", x.guests, n(x.fee), AM_ST[x.status][0]]) },
    { title: "Door log", cols: ["When", "Amenity", "Flat", "Opened", "Reason"], rows: r.door.map((x) => [fmtDateTime(x.at), x.amenity, x.unit || "", x.ok ? "Yes" : "No", x.reason || ""]) }] };
  document.getElementById("arOut").innerHTML = `<div class="row" style="justify-content:flex-end;gap:6px"><button class="btn s" data-ro="ok" onclick="amRepXlsx()">⬇️ Excel</button><button class="btn s" data-ro="ok" onclick="AppPrint.report(AM.cur)">🖨️ PDF</button></div>
    ${AM.cur.tables.map((t) => `<h4>${t.title}</h4><div style="overflow:auto"><table class="gtable" style="width:100%;font-size:13px"><thead><tr>${t.cols.map((c, i) => `<th style="${t.num?.[i] ? "text-align:right" : ""}">${c}</th>`).join("")}</tr></thead>
      <tbody>${t.rows.map((row) => `<tr>${row.map((v, i) => `<td style="${t.num?.[i] ? "text-align:right" : ""}">${esc(v)}</td>`).join("")}</tr>`).join("") || `<tr><td colspan="${t.cols.length}" class="muted">Nothing in this period.</td></tr>`}</tbody></table></div>`).join("")}`;
};
async function amRepXlsx() { await loadXlsx(); const wb = XLSX.utils.book_new(); AM.cur.tables.forEach((t) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([t.cols, ...t.rows]), t.title.slice(0, 28))); XLSX.writeFile(wb, `Amenities_${AM.rep.from}_${AM.rep.to}.xlsx`); }

// ---------- settings ----------
VIEWS.amSet = async (m) => {
  const d = await amLoad(true), c = d.cfg;
  m.innerHTML = `<div class="card bdform"><h3>⚙️ Amenities settings</h3><div id="asTop"></div>
    <div data-f><label for="as_pilot_flats">Pilot flats ${mtI("Committee members' flats are always included. e.g. E-903, A-101")}</label><input id="as_pilot_flats" value="${esc((c.pilot_flats || []).join(", "))}"></div>
    <label class="chk"><input type="checkbox" id="as_pilot_all" ${c.pilot_all ? "checked" : ""}> Open to all flats</label>
    <div data-f><label for="as_remind_min">Reminder before a booking (minutes)</label><input id="as_remind_min" type="number" min="0" max="240" value="${c.remind_min}"></div>
    <label class="chk"><input type="checkbox" id="as_door_on" ${c.door_on ? "checked" : ""}> Open the gym door from the app ${mtI("Switched off. Needs the Bluetooth door board fitted at the gym and its secret added in Supabase. Cards and the exit button keep working either way.")}</label>
    ${d.can_admin ? `<button class="btn" style="margin-top:12px" onclick="amSaveSet()">Save</button>` : ""}<p class="muted" style="font-size:12px">Last saved ${c.updated_at ? fmtDateTime(c.updated_at) + " by " + esc(c.updated_by_name || "") : "–"}</p></div>`;
};
async function amSaveSet() {
  ["as_pilot_flats", "as_door_on"].forEach((x) => bdErr(x, ""));
  const v = (x) => document.getElementById(x);
  const { error } = await sb.rpc("am_master", { p: { type: "settings", pilot_flats: v("as_pilot_flats").value.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean), pilot_all: v("as_pilot_all").checked, remind_min: +v("as_remind_min").value || 0, door_on: v("as_door_on").checked } });
  if (error) { if (mtFieldErr(error, { pilot_flats: "as_pilot_flats", door_on: "as_door_on" }, "asTop")) return; return toast(friendly(error), "err"); }
  toast("Saved ✓"); AM.at = 0; go("amSet");
}
