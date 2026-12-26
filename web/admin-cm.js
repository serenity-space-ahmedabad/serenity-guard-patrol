// Phase 9 – committee side: 🅿️ Parking (overview, slots & zones, flats, requests, vehicle rounds), 🤝 Community (moderation, groups, buy & sell, pets,
// local services, settings) and 📈 MIS (live month, one-page monthly report for the Chairman, Secretary and Treasurer). Uses the form helpers of admin-ops.js.
const PK = { d: null, at: 0, rep: null, f: "" }, CM = { d: null, at: 0 }, MIS = { m: null, d: null };
const PK_LEVELS = ["Ground", "Basement 1", "Basement 2", "Podium", "Open"];
const PK_KIND = { slot: "Car slot", extra_slot: "Extra car slot", sticker: "Sticker / RFID", change: "Change" };
const PK_RES = { ok: ["✅ Registered", "approved"], no_sticker: ["🏷️ No sticker", "pending"], wrong_place: ["⚠️ Wrong place", "pending"], unknown: ["⛔ Unknown", "rejected"] };
async function pkLoad(force) { if (force || !PK.d || Date.now() - PK.at > 10000) { PK.d = await q(sb.rpc("pk_admin_home")); PK.at = Date.now(); } return PK.d; }
async function cmLoad(force) { if (force || !CM.d || Date.now() - CM.at > 10000) { CM.d = await q(sb.rpc("cm_admin_home")); CM.at = Date.now(); } return CM.d; }
const pkOff = (d) => (d.module_on ? "" : `<div class="vbav">ℹ️ The Parking switch is off – residents and the guard phone do not see it yet. Turn it on in Settings → Modules (then switch off the 19:50 / 07:50 vehicle list in Guard Patrol → Daily duties: the vehicle round replaces it).</div>`);
async function cmDo(rpc, args, el, ok) { const x = await opDo(rpc, args, el, ok); PK.at = 0; CM.at = 0; return x; }

// ---------- parking ----------
VIEWS.pkHome = async (m) => {
  const d = await pkLoad(true), k = d.kpi;
  const card = (ic, n, l, go, warn) => `<button class="card ${warn ? "warn" : ""}" style="text-align:left;cursor:pointer;min-width:150px;flex:1" onclick="go('${go}')"><div style="font-size:26px">${ic}</div><div style="font-size:26px;font-weight:800">${n}</div><div class="muted">${l}</div></button>`;
  const byLevel = {}; d.slots.filter((s) => s.kind === "car").forEach((s) => ((byLevel[(s.block || "–") + " · " + s.level] ||= []).push(s)));
  m.innerHTML = `${pkOff(d)}<div class="row" style="gap:10px;flex-wrap:wrap">${card("🅿️", `${k.car_slots - k.car_free}/${k.car_slots}`, "Car slots given", "pkSlots")}${card("🛵", `${k.tw_used}/${k.tw_capacity}`, "Two-wheeler zones used", "pkSlots")}
      ${card("🚗", k.vehicles, "Vehicles registered", "pkFlats")}${card("🏷️", k.no_sticker, "Without sticker / RFID", "pkFlats", k.no_sticker)}${card("📨", k.requests, "Requests waiting", "pkReq", k.requests)}${card("⛔", k.unknown_30, "Unknown vehicles (30 days)", "pkRounds", k.unknown_30)}</div>
    <div class="card"><h3>🅿️ Car slots ${mtI("Green = free, blue = given (flat shown), grey = blocked. Click a slot to give or free it.")}</h3>
      ${Object.keys(byLevel).length ? Object.entries(byLevel).map(([lv, list]) => `<h4 style="margin:10px 0 4px">${esc(lv)}</h4><div style="display:flex;flex-wrap:wrap;gap:6px">${list.map((s) => `<button class="chip ${s.status === "blocked" ? "" : s.flat ? "info" : "approved"}" style="cursor:pointer;min-width:84px" onclick="pkSlotAct('${s.id}')" title="${esc(s.zone || "")}">${esc(s.code)}<br><b>${esc(s.flat || (s.status === "blocked" ? "blocked" : "free"))}</b></button>`).join("")}</div>`).join("")
        : `<div class="empty">No slots yet. Add them in Slots & zones.</div>`}</div>`;
};
VIEWS.pkSlots = async (m) => {
  const d = await pkLoad(true);
  m.innerHTML = `<div class="card"><div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"><h3 style="margin:0">🗂️ Slots & zones ${mtI("Car slots are numbered places given to one flat. Two-wheeler zones hold many vehicles up to their capacity; each two-wheeler is placed in a zone.")}</h3>
      ${d.can_edit ? `<div class="row" style="gap:6px"><button class="btn" onclick="pkSlotF()">➕ Slot / zone</button><button class="btn s" onclick="pkBulk()">➕➕ Many car slots</button></div>` : ""}</div>
    ${d.slots.length ? mtTbl(d.slots, [["code", "Code", (v, s) => `<b class="mono">${esc(v)}</b>`], ["kind", "Type", (v) => (v === "car" ? "🚗 Car slot" : "🛵 Two-wheeler zone")], ["block", "Block", (v) => esc(v || "–")], ["level", "Level"], ["zone", "Area", (v) => esc(v || "")],
      ["used", "Used", (v, s) => (s.kind === "car" ? (s.flat ? `<b>${esc(s.flat)}</b>` : '<span class="chip approved">free</span>') : `${v} / ${s.capacity}`)], ["status", "", (v) => (v === "blocked" ? '<span class="chip">blocked</span>' : "")],
      ["id", "", (v) => (d.can_edit ? `<button class="btn s xs" onclick="pkSlotF('${v}')">✏️</button><button class="btn s xs" onclick="pkSlotAct('${v}')">🔁</button>` : "")]]) : `<div class="empty">No slots yet.</div>`}</div>`;
};
function pkSlotF(id) {
  const s = PK.d.slots.find((x) => x.id === id) || { kind: "car", level: "Ground", capacity: 1, status: "open" };
  const el = modal(`${opFormHead(id ? "✏️ " + esc(s.code) : "➕ Slot / zone")}${opG(opF(["code", "Code", "text", { req: true, ph: "e.g. E-B1-014 or E-TW-1" }], s.code), opF(["kind", "Type", "select", { req: true, blank: false, opts: [["car", "🚗 Car slot (one flat)"], ["tw", "🛵 Two-wheeler zone (many)"]] }], s.kind))}
    ${opG(opF(["block", "Block", "text", { max: 2, ph: "A–I or empty" }], s.block), opF(["level", "Level", "select", { blank: false, opts: PK_LEVELS.map((x) => [x, x]) }], s.level))}
    ${opG(opF(["zone", "Area / description", "text", { ph: "e.g. Behind E block" }], s.zone), opF(["capacity", "Capacity (two-wheeler zone)", "number", { min: 1, info: "How many two-wheelers fit here. Car slots are always 1." }], s.capacity))}
    ${opF(["status", "Status", "select", { blank: false, opts: [["open", "In use"], ["blocked", "Blocked (repair, fire exit…)"]] }], s.status)}${opF(["note", "Note"], s.note)}${opBtns()}`);
  el.querySelector("#ofGo").onclick = async () => { const p = { action: "slot", id: id || null }; ["code", "kind", "block", "level", "zone", "capacity", "status", "note"].forEach((k) => (p[k] = opV(el, k)));
    if (await cmDo("pk_admin_act", { p }, el, "Saved ✓")) { closeModal(); go("pkSlots"); } };
}
function pkBulk() {
  const el = modal(`${opFormHead("➕➕ Many car slots", "codes are made like E-B1-001 … E-B1-040")}${opG(opF(["prefix", "Code start", "text", { req: true, ph: "E-B1-" }]), opF(["block", "Block", "text", { max: 2 }]))}
    ${opG(opF(["from", "From number", "number", { req: true, min: 1 }], 1), opF(["to", "To number", "number", { req: true, min: 1 }], 20))}${opG(opF(["level", "Level", "select", { blank: false, opts: PK_LEVELS.map((x) => [x, x]) }], "Basement 1"), opF(["zone", "Area"]))}${opBtns("Add slots")}`);
  el.querySelector("#ofGo").onclick = async () => { const p = { action: "bulk" }; ["prefix", "block", "from", "to", "level", "zone"].forEach((k) => (p[k] = opV(el, k)));
    const x = await cmDo("pk_admin_act", { p }, el); if (x) { toast(`Added ✓`); closeModal(); go("pkSlots"); } };
}
function pkSlotAct(id) {
  const s = PK.d.slots.find((x) => x.id === id); if (!s || !PK.d.can_edit) return;
  if (s.kind === "car" && s.flat) {
    const r = prompt(`Free slot ${s.code} (now ${s.flat})? Write the reason:`); if (r === null) return;
    return cmDo("pk_admin_act", { p: { action: "free", allot_id: s.allot_id, reason: r } }, null, "Freed ✓").then((x) => x && go("pkHome"));
  }
  if (s.kind === "tw") return pkZoneF(s);
  const el = modal(`${opFormHead("🅿️ Give " + esc(s.code), "the flat is told in the app")}${opF(["unit", "Flat", "text", { req: true, ph: "E-903" }])}
    ${opF(["note", "Reason (needed only above the flat's limit)", "text", { info: "Limits per flat type are in Community → Settings (car slots per 2 BHK / 3 BHK / shop)." }])}<input type="hidden" id="of_slot_id" value="${s.id}">${opBtns("Give slot")}`);
  el.querySelector("#ofGo").onclick = async () => { if (await cmDo("pk_admin_act", { p: { action: "allot", slot_id: s.id, unit: opV(el, "unit").toUpperCase().trim(), note: opV(el, "note") } }, el, "Slot given ✓")) { closeModal(); go("pkHome"); } };
}
async function pkZoneF(s) {
  const el = modal(`${opFormHead("🛵 Place a two-wheeler in " + esc(s.code), `${s.used} of ${s.capacity} used`)}${opF(["number", "Vehicle number", "text", { req: true, ph: "GJ01CD1234" }])}<div id="pkzR"></div>${opBtns("Place here")}`);
  el.querySelector("#ofGo").onclick = async () => {
    const r = await sb.rpc("pk_lookup", { p_q: opV(el, "number") }); const v = r.data?.vehicles?.find((x) => x.number === opV(el, "number").toUpperCase().replace(/\W/g, "")) || r.data?.vehicles?.[0];
    if (!v) { bdErr("of_number", "No vehicle with this number. Add it in Flats & residents."); return bdTop("ofTop", 1); }
    if (await cmDo("pk_admin_act", { p: { action: "zone", slot_id: s.id, vehicle_id: v.id } }, el, `${v.number} placed ✓`)) { closeModal(); go("pkSlots"); }
  };
}
VIEWS.pkFlats = async (m) => {
  const d = await pkLoad(true), f = PK.f.toLowerCase();
  const list = d.flats.filter((x) => !f || x.unit.toLowerCase().includes(f));
  m.innerHTML = `<div class="card"><div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"><h3 style="margin:0">🏠 Flats with vehicles ${mtI("Vehicles come from Flats & residents (residents can also add them in the app). Give stickers here.")}</h3>
      <input placeholder="🔍 Flat, e.g. E-9" value="${esc(PK.f)}" onchange="PK.f=this.value;go('pkFlats')" style="max-width:180px"></div>
    ${list.length ? mtTbl(list, [["unit", "Flat", (v, x) => `<b>${esc(v)}</b><div class="muted" style="font-size:12px">${esc(x.type)}</div>`], ["cars", "Cars"], ["tws", "Two-wheelers"], ["slots", "Car slots", (v) => (v.length ? v.map(esc).join(", ") : '<span class="muted">none</span>')],
      ["no_sticker", "Without sticker", (v) => (v ? `<span class="chip pending">${v}</span>` : "✓")], ["unit", "", (v) => `<button class="btn s xs" data-ro="ok" onclick="pkFlat('${v}')">Vehicles</button>`]]) : `<div class="empty">No vehicles yet.</div>`}</div>`;
};
async function pkFlat(unit) {
  const r = await q(sb.rpc("pk_lookup", { p_q: unit.replace("-", "") })); const vs = r.flat?.vehicles || [];
  const el = modal(`<div class="bdform"><h3 style="margin-top:0">🚗 ${esc(unit)}</h3>${vs.length ? mtTbl(vs, [["number", "Number", (v) => `<b class="mono">${esc(v)}</b>`], ["type", "Type"], ["sticker", "Sticker", (v) => esc(v || "–")], ["rfid", "RFID", (v) => esc(v || "–")], ["zone", "Zone", (v) => esc(v || "")],
      ["id", "", (v) => (PK.d.can_edit ? `<button class="btn s xs" onclick="pkSticker('${v}','${unit}')">🏷️ Sticker</button>` : "")]]) : `<p class="muted">No vehicles.</p>`}
    <div class="row" style="margin-top:12px"><button class="btn s" onclick="closeModal()">Close</button></div></div>`);
}
function pkSticker(vid, unit) {
  closeModal(); const el = modal(`${opFormHead("🏷️ Sticker / RFID", unit)}${opG(opF(["sticker", "Sticker number", "text", { ph: "SS2W…" }]), opF(["rfid", "RFID card / tag"]))}${opBtns()}`);
  el.querySelector("#ofGo").onclick = async () => { if (await cmDo("pk_admin_act", { p: { action: "sticker", vehicle_id: vid, sticker: opV(el, "sticker"), rfid: opV(el, "rfid") } }, el, "Saved ✓")) { closeModal(); go("pkFlats"); } };
}
VIEWS.pkReq = async (m) => {
  const d = await pkLoad(true);
  m.innerHTML = `<div class="card"><h3>📨 Requests from flats</h3>${d.requests.length ? mtTbl(d.requests, [["created_at", "When", (v) => fmtDateTime(v)], ["unit", "Flat", (v) => `<b>${esc(v)}</b>`], ["kind", "Wants", (v) => PK_KIND[v]], ["number", "Vehicle", (v) => esc(v || "")], ["note", "Details"], ["by_name", "By"],
      ["id", "", (v, r) => (d.can_edit ? `${r.kind === "sticker" && r.vehicle_id ? `<button class="btn xs" onclick="pkSticker('${r.vehicle_id}','${r.unit}')">🏷️ Give sticker</button>` : `<button class="btn xs" onclick="pkReqDo('${v}','done')">✅ Done</button>`}<button class="btn s xs" onclick="pkReqDo('${v}','rejected')">✖</button>` : "")]]) : `<div class="empty">No requests waiting.</div>`}</div>`;
};
async function pkReqDo(id, dec) {
  const reply = prompt(dec === "rejected" ? "Reason (the flat sees it):" : "Reply to the flat (e.g. Slot E-B1-014 given):", ""); if (reply === null) return;
  const { error } = await sb.rpc("pk_admin_act", { p: { action: "request", id, decision: dec, reply } }); if (error) return toast(bdFieldErrs(error)[0]?.m || friendly(error), "err");
  toast("Saved ✓"); PK.at = 0; go("pkReq");
}
VIEWS.pkRounds = async (m) => {
  const d = await pkLoad(); const r = await q(sb.rpc("pk_rounds_report", { p_days: 30 })); PK.rep = r;
  m.innerHTML = `${pkOff(d)}<div class="card"><h3>⛔ Unknown vehicles – last 30 days ${mtI("Numbers the guard found that are not registered in any flat. Repeated ones are probably a resident's vehicle not yet added, or regular outside parking.")}</h3>
      ${r.unknown.length ? mtTbl(r.unknown, [["number", "Number", (v) => `<b class="mono">${esc(v)}</b>`], ["times", "Times seen", (v) => `<b>${v}</b>`], ["last", "Last seen", (v) => fmtDateTime(v)], ["places", "Where", (v) => esc(v || "")],
        ["photo", "", (v) => (v ? `<button class="btn s xs" data-ro="ok" onclick="opOpen('patrol-media','${v}')">📷</button>` : "")], ["number", "", (v) => (d.can_edit ? `<button class="btn s xs" onclick="pkClear('${v}')">✓ Sorted</button>` : "")]]) : `<div class="empty">None. 👍</div>`}</div>
    <div class="card"><h3>⚠️ Wrong place / no sticker</h3>${r.wrong.length ? mtTbl(r.wrong, [["at", "When", (v) => fmtDateTime(v)], ["number", "Number", (v) => `<b class="mono">${esc(v)}</b>`], ["unit", "Flat"], ["place", "Where", (v) => esc(v || "")], ["result", "", (v) => `<span class="chip ${PK_RES[v][1]}">${PK_RES[v][0]}</span>`],
        ["id", "", (v) => (d.can_edit ? `<button class="btn s xs" onclick="pkClear(null,'${v}')">✓ Sorted</button>` : "")]]) : `<div class="empty">None.</div>`}</div>
    <div class="card"><h3>🚗 Rounds</h3>${r.rounds.length ? mtTbl(r.rounds, [["started_at", "Started", (v) => fmtDateTime(v)], ["guard_name", "Guard"], ["slot_time", "Round"], ["done_at", "Finished", (v) => (v ? fmtDateTime(v) : '<span class="chip pending">not finished</span>')],
        ["counts", "Checked", (v) => (v ? `${v.total} · ✅ ${v.ok} · 🏷️ ${v.no_sticker} · ⚠️ ${v.wrong_place} · ⛔ ${v.unknown}` : "")]]) : `<div class="empty">No rounds yet.</div>`}</div>`;
};
async function pkClear(number, id) { const n = prompt("What was done? (e.g. Guest of E-501, told to park outside)"); if (n === null) return;
  const { error } = await sb.rpc("pk_admin_act", { p: { action: "clear", number, id, note: n } }); if (error) return toast(bdFieldErrs(error)[0]?.m || friendly(error), "err"); toast("Marked sorted ✓"); go("pkRounds"); }

// ---------- community ----------
const cmOff = (d, k, l) => (d.switches[k] ? "" : `<div class="vbav">ℹ️ The ${l} switch is off – residents do not see it yet (Settings → Modules).</div>`);
VIEWS.cmHome = async (m) => {
  const d = await cmLoad(true); const pg = d.groups.filter((g) => g.status === "pending"), rep = d.ads.filter((a) => a.reports > 0 && a.status === "active");
  const due = d.pets.filter((p) => p.next_due && new Date(p.next_due) < new Date(Date.now() + 7 * 864e5));
  m.innerHTML = `<div class="card"><h3>🔌 Switches</h3><div class="row" style="gap:6px;flex-wrap:wrap">${[["parking", "🅿️ Parking"], ["groups", "👥 Groups"], ["classifieds", "🛍️ Buy & sell"], ["pets", "🐾 Pets"], ["svc", "🧑‍🔧 Local services"]].map(([k, l]) => `<span class="chip ${d.switches[k] ? "approved" : ""}">${l}: ${d.switches[k] ? "On" : "Off"}</span>`).join("")}</div>
      <p class="muted" style="font-size:12.5px">Residents' pilot: ${esc((d.cfg.pilot_flats || []).join(", "))}. Switches are in Settings → Modules.</p></div>
    <div class="card"><h3>👥 Groups waiting for approval</h3>${pg.length ? mtTbl(pg, [["name", "Group", (v, g) => `${g.icon} <b>${esc(v)}</b><div class="muted" style="font-size:12px">${esc(g.about || "")}</div>`], ["created_by_name", "Suggested by"], ["join_mode", "Joining", (v) => (v === "open" ? "Anyone" : "With approval")],
      ["id", "", (v) => (d.can_edit ? `<button class="btn xs" onclick="cmGroupDo('${v}','group_approve')">✅ Approve</button><button class="btn s xs" onclick="cmGroupDo('${v}','group_reject')">✖</button>` : "")]]) : `<div class="empty">None.</div>`}</div>
    <div class="card"><h3>⚑ Reported posts</h3>${rep.length ? mtTbl(rep, [["title", "Post", (v, a) => `<b>${esc(v)}</b><div class="muted" style="font-size:12px">${esc(a.unit)} · ${esc(a.no)}</div>`], ["reports", "Reports"], ["report_reasons", "Why", (v) => v.map(esc).join("<br>")],
      ["id", "", (v) => (d.can_edit ? `<button class="btn s xs" onclick="cmAdRemove('${v}')">🗑 Remove</button>` : "")]]) : `<div class="empty">None.</div>`}</div>
    <div class="card"><h3>🐾 Pet vaccinations due within a week</h3>${due.length ? mtTbl(due, [["unit", "Flat"], ["name", "Pet"], ["species", "Animal"], ["next_due", "Due", (v) => fmtDate(v)]]) : `<div class="empty">None.</div>`}</div>`;
};
async function cmGroupDo(id, a) { let reason = null; if (a === "group_reject") { reason = prompt("Reason (the resident sees it):"); if (reason === null) return; }
  const { error } = await sb.rpc("cm_admin_act", { p: { action: a, id, reason } }); if (error) return toast(bdFieldErrs(error)[0]?.m || friendly(error), "err"); toast("Done ✓"); CM.at = 0; go("cmHome"); }
async function cmAdRemove(id) { const reason = prompt("Why is the post removed? (the flat sees it)"); if (reason === null) return;
  const { error } = await sb.rpc("cm_admin_act", { p: { action: "ad_remove", id, reason } }); if (error) return toast(bdFieldErrs(error)[0]?.m || friendly(error), "err"); toast("Removed"); CM.at = 0; go(document.querySelector("#nav .on")?.dataset?.v || "cmAds"); }
VIEWS.cmGroups = async (m) => {
  const d = await cmLoad(true);
  m.innerHTML = `${cmOff(d, "groups", "Groups")}<div class="card"><div class="row" style="justify-content:space-between;align-items:center"><h3 style="margin:0">👥 Interest groups</h3>${d.can_edit ? `<button class="btn" onclick="cmGroupF()">➕ Group</button>` : ""}</div>
    ${d.groups.length ? mtTbl(d.groups, [["name", "Group", (v, g) => `${g.icon} <b>${esc(v)}</b><div class="muted" style="font-size:12px">${esc(g.about || "")}</div>`], ["members", "Members"], ["posts", "Posts"], ["admins", "Admins", (v) => v.map(esc).join(", ")],
      ["status", "Status", (v) => `<span class="chip ${v === "active" ? "approved" : v === "pending" ? "pending" : ""}">${v}</span>`], ["id", "", (v) => (d.can_edit ? `<button class="btn s xs" onclick="cmGroupF('${v}')">✏️</button>` : "")]]) : `<div class="empty">No groups yet.</div>`}</div>`;
};
function cmGroupF(id) {
  const g = CM.d.groups.find((x) => x.id === id) || { icon: "👥", join_mode: "open", status: "active" };
  const el = modal(`${opFormHead(id ? "✏️ " + esc(g.name) : "➕ New group")}${opG(opF(["name", "Name", "text", { req: true, ph: "e.g. Morning yoga" }], g.name), opF(["name_gu", "Name in Gujarati"], g.name_gu))}
    ${opF(["about", "What is it for?", "area", { rows: 2 }], g.about)}${opG(opF(["icon", "Icon (emoji)", "text", { max: 4 }], g.icon), opF(["join_mode", "Who can join", "select", { blank: false, opts: [["open", "Anyone"], ["approval", "With the group admin's approval"]] }], g.join_mode))}
    ${id ? opF(["status", "Status", "select", { blank: false, opts: [["active", "Active"], ["closed", "Closed"]] }], g.status) : ""}${opBtns()}`);
  el.querySelector("#ofGo").onclick = async () => { const p = { action: "group", id: id || null }; ["name", "name_gu", "about", "icon", "join_mode", "status"].forEach((k) => (p[k] = opV(el, k)));
    if (await cmDo("cm_admin_act", { p }, el, "Saved ✓")) { closeModal(); go("cmGroups"); } };
}
VIEWS.cmAds = async (m) => {
  const d = await cmLoad(true);
  m.innerHTML = `${cmOff(d, "classifieds", "Buy & sell")}<div class="card"><h3>🛍️ Buy & sell posts (last 120 days)</h3>${d.ads.length ? mtTbl(d.ads, [["no", "No.", (v) => `<span class="mono" style="font-size:12px">${esc(v)}</span>`], ["title", "Post", (v, a) => `<b>${esc(v)}</b><div class="muted" style="font-size:12px">${esc(a.kind)} · ${esc(a.category)}</div>`],
      ["unit", "Flat"], ["price", "Price", (v) => (v != null ? mtRs(v) : "–")], ["interested", "Interested"], ["reports", "Reports", (v) => (v ? `<span class="chip rejected">${v}</span>` : "")], ["status", "Status", (v, a) => `<span class="chip ${v === "active" ? "approved" : ""}">${v}</span>${a.removed_reason ? `<div class="muted" style="font-size:11px">${esc(a.removed_reason)}</div>` : ""}`],
      ["id", "", (v, a) => (d.can_edit && a.status === "active" ? `<button class="btn s xs" onclick="cmAdRemove('${v}')">🗑</button>` : "")]]) : `<div class="empty">No posts yet.</div>`}</div>`;
};
VIEWS.cmPets = async (m) => {
  const d = await cmLoad(true);
  m.innerHTML = `${cmOff(d, "pets", "Pets")}<div class="card"><div class="row" style="justify-content:space-between;align-items:center"><h3 style="margin:0">🐾 Pets register</h3><button class="btn s" data-ro="ok" onclick="cmPetsXlsx()">⬇️ Excel</button></div>
    ${d.pets.length ? mtTbl(d.pets, [["unit", "Flat", (v) => `<b>${esc(v)}</b>`], ["name", "Name"], ["species", "Animal"], ["breed", "Breed", (v) => esc(v || "")], ["reg_no", "Reg. no.", (v) => esc(v || "–")], ["friendly", "Friendly", (v) => (v === false ? "⚠️ No" : v ? "Yes" : "–")],
      ["last_vax", "Last vaccine", (v) => (v ? fmtDate(v) : '<span class="chip pending">none</span>')], ["next_due", "Next due", (v) => (v ? `<span class="chip ${new Date(v) < new Date() ? "rejected" : ""}">${fmtDate(v)}</span>` : "–")]]) : `<div class="empty">No pets registered yet.</div>`}</div>`;
};
async function cmPetsXlsx() { await loadXlsx(); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Flat", "Name", "Animal", "Breed", "Gender", "Reg no", "Friendly", "Last vaccine", "Next due"], ...CM.d.pets.map((p) => [p.unit, p.name, p.species, p.breed || "", p.gender || "", p.reg_no || "", p.friendly == null ? "" : p.friendly ? "Yes" : "No", p.last_vax || "", p.next_due || ""])]), "Pets"); XLSX.writeFile(wb, "Pets_register.xlsx"); }
VIEWS.cmSvc = async (m) => {
  const d = await cmLoad(true);
  m.innerHTML = `${cmOff(d, "svc", "Local services")}<div class="card"><h3>🧑‍🔧 Local services ${mtI("On-call people from the Daily help directory (electrician, plumber, carpenter, other – the trades are in Settings). Residents rate them; the average shows after the minimum number of ratings set in Daily help.")}</h3>
    ${d.svc.length ? mtTbl(d.svc, [["name", "Name", (v, s) => `<b>${esc(v)}</b><div class="muted" style="font-size:12px">${esc(s.kind)}</div>`], ["n", "Ratings"], ["avg", "Average", (v) => (v ? `⭐ ${v}` : "–")], ["low", "1–2 stars", (v) => (v ? `<span class="chip rejected">${v}</span>` : "")]]) : `<div class="empty">No on-call people approved in Daily help yet.</div>`}</div>`;
};
VIEWS.cmSet = async (m) => {
  const d = await cmLoad(true), c = d.cfg;
  m.innerHTML = `<div class="card bdform"><h3>⚙️ Parking & community settings</h3><div id="ofTop"></div>
    <h4>🅿️ Parking</h4>${opG(opF(["car2", "Car slots per 2 BHK", "number", { min: 0 }], c.car_limit["2 BHK"]), opF(["car3", "Car slots per 3 BHK", "number", { min: 0 }], c.car_limit["3 BHK"]))}
    ${opG(opF(["carshop", "Car slots per shop", "number", { min: 0 }], c.car_limit["Shop"] ?? 0), opF(["tw_limit", "Two-wheelers per flat", "number", { min: 0 }], c.tw_limit))}
    ${opF(["round_times", "Vehicle round times (comma separated)", "text", { info: "The guard phone shows the Vehicles tile in red from each time for one hour." }], (c.round_times || []).join(", "))}
    <h4>🛍️ Buy & sell</h4>${opG(opF(["ad_days", "Post stays live for (days)", "number", { min: 3 }], c.ad_days), opF(["ad_max", "Active posts per flat", "number", { min: 1 }], c.ad_max))}
    <h4>🐾 Pets & 🧑‍🔧 services</h4>${opF(["pet_remind_days", "Remind before vaccination due (days, comma separated)", "text"], (c.pet_remind_days || []).join(", "))}
    ${opF(["svc_trades", "Trades shown in Local services", "text", { info: "Keys from Daily help → Settings, e.g. electrician, plumber, carpenter, other." }], (c.svc_trades || []).join(", "))}
    <h4>📈 MIS</h4>${opF(["mis_roles", "Monthly report goes to (roles)", "text", { info: "Role keys: chairman, secretary, treasurer, facility, … The super admin always gets it." }], (c.mis_roles || []).join(", "))}
    <h4>🧪 Residents' pilot</h4>${opF(["pilot_flats", "Pilot flats", "text"], (c.pilot_flats || []).join(", "))}
    ${d.can_super ? `<button class="btn" onclick="cmSetSave()">💾 Save settings</button>` : `<p class="muted">Only the super admin can change these.</p>`}</div>`;
};
async function cmSetSave() {
  const m = document.getElementById("main"), list = (k) => opV(m, k).split(/[ ,]+/).filter(Boolean);
  const p = { car_limit: { "2 BHK": +opV(m, "car2"), "3 BHK": +opV(m, "car3"), Shop: +opV(m, "carshop") }, tw_limit: opV(m, "tw_limit"), round_times: list("round_times"), ad_days: opV(m, "ad_days"), ad_max: opV(m, "ad_max"),
    pet_remind_days: list("pet_remind_days").map(Number), svc_trades: list("svc_trades").map((x) => x.toLowerCase()), mis_roles: list("mis_roles").map((x) => x.toLowerCase()), pilot_flats: list("pilot_flats") };
  if (await cmDo("cm_settings", { p }, m, "Settings saved ✓")) go("cmSet");
}

// ---------- MIS ----------
const misN = (v, suf = "") => (v === null || v === undefined ? "–" : typeof v === "number" ? v.toLocaleString("en-IN") + suf : esc(String(v)) + suf);
const misDelta = (a, b, good = "up") => { if (a == null || b == null || isNaN(a) || isNaN(b)) return ""; const d = Number(a) - Number(b); if (!d) return ""; const ok = good === "up" ? d > 0 : d < 0; return ` <span style="font-size:12px;color:${ok ? "#16a34a" : "#dc2626"}">${d > 0 ? "▲" : "▼"} ${Math.abs(Math.round(d * 10) / 10)}</span>`; };
function misRows(x, p) {
  const s = x.security || {}, c = x.community || {}, a = x.accounts || {}, f = x.facilities || {}, o = x.operations || {}, ps = p?.security || {}, pc = p?.community || {}, pa = p?.accounts || {};
  return [
    ["🛡️ Security", [["Gate entries", misN(s.entries) + misDelta(s.entries, ps.entries)], ["Guests / deliveries / staff", `${misN(s.guests)} / ${misN(s.deliveries)} / ${misN(s.staff)}`], ["Denied at the gate", misN(s.denied)],
      ["SOS alerts", misN(s.sos) + (s.sos_mins != null ? ` (answered in ${s.sos_mins} min avg)` : "")], ["Patrol rounds complete", s.patrol_pct != null ? `${s.patrol_pct}% (${s.rounds_done}/${s.rounds})` + misDelta(s.patrol_pct, ps.patrol_pct) : "–"], ["Unknown vehicles found", misN(s.unknown_vehicles)]]],
    ["🤝 Community", [["Circulars published", misN(c.circulars)], ["Letters to flats", misN(c.letters)], ["Complaints raised / resolved", `${misN(c.complaints)} / ${misN(c.resolved)}`], ["Resolved in time (SLA)", c.sla_pct != null ? c.sla_pct + "%" + misDelta(c.sla_pct, pc.sla_pct) : "–"],
      ["Average hours to fix", misN(c.avg_hours)], ["Open at month end", misN(c.open_end)], ["Polls / meetings", `${misN(c.polls)} / ${misN(c.meetings)}`]]],
    ["💰 Accounts", [["Billed" + (a.source === "statement" ? ` (statement ${a.statement_month ? fmtDate(a.statement_month).slice(3) : ""})` : ""), mtRs(a.billed)], ["Collected", mtRs(a.collected)], ["Collection", a.collection_pct != null ? a.collection_pct + "%" + misDelta(a.collection_pct, pa.collection_pct) : "–"],
      ["Outstanding", mtRs(a.outstanding)], ["Flats overdue 1–30 / 31–90 / 90+ days", a.ageing ? `${a.ageing.d0_30} / ${a.ageing.d31_90} / ${a.ageing.d90}` : "–"], ["Vendor bills approved", mtRs(a.expenses)]]],
    ["🏸 Facilities", [["Amenity bookings (no-shows)", `${misN(f.amenity_bookings)} (${misN(f.no_shows)})`], ["Amenity & pass income", mtRs(f.amenity_income)], ["Function bookings", misN(f.hall_bookings)], ["Function booking income", mtRs(f.hall_income)]]],
    ["🔧 Operations", [["Staff attendance (check-ins, late)", `${misN(o.staff_present)} (${misN(o.staff_late)} late)`], ["Housekeeping average present", o.hk_avg != null ? `${o.hk_avg} of ${o.hk_required}` : "–"], ["Days housekeeping was short", misN(o.hk_short_days)],
      ["AMC / licence ending next month", misN(o.amc_due)], ["AMC / licence lapsed", misN(o.amc_lapsed)], ["Purchase orders (value)", `${misN(o.purchases)} (${mtRs(o.purchase_value)})`], ["Store items below minimum", misN(o.low_stock)], ["Solar readings taken (days)", misN(o.solar_days)]]],
  ];
}
VIEWS.misMonth = async (m) => {
  MIS.m = MIS.m || new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 7);
  const { data, error } = await sb.rpc("mis_home", { p_month: MIS.m + "-01" });
  if (error) { m.innerHTML = `<div class="card"><div class="empty">📈 ${esc(error.hint === "denied" ? "The monthly MIS report is for the Chairman, Secretary and Treasurer." : friendly(error))}</div></div>`; return; }
  MIS.d = data; const x = data.data, rows = misRows(x, data.prev);
  const tr = data.trend || [];
  m.innerHTML = `<div class="card"><div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"><h3 style="margin:0">📈 Monthly report – ${new Date(data.month + "T12:00:00").toLocaleDateString("en-IN", { month: "long", year: "numeric" })} ${mtI("One page for the Chairman, Secretary and Treasurer. Made automatically on the 2nd for the previous month and sent to them. The current month is live; a closed month is a saved copy.")}</h3>
      <div class="row" style="gap:6px"><input type="month" value="${MIS.m}" onchange="MIS.m=this.value;go('misMonth')"><button class="btn s xs" data-ro="ok" onclick="misPrint()">🖨️ Print / PDF</button>${!data.current ? `<button class="btn s xs" onclick="misMake()">${data.saved ? "🔁 Re-make & send" : "📤 Close & send"}</button>` : ""}</div></div>
    <p class="muted" style="font-size:12.5px">${data.current ? "Live – this month is not finished yet." : data.saved ? `Saved ${fmtDateTime(data.saved.made_at)} by ${esc(data.saved.by || "")}${data.saved.sent_to ? ` · sent to ${data.saved.sent_to}` : ""}` : "Not closed yet – numbers are calculated now."}${data.prev ? " · ▲▼ compared with the month before." : ""}</p></div>
    <div class="g2">${rows.map(([h, list]) => `<div class="card"><h3>${h}</h3><table class="btable" style="font-size:13.5px"><tbody>${list.map(([l, v]) => `<tr><td>${l}</td><td style="text-align:right"><b>${v}</b></td></tr>`).join("")}</tbody></table></div>`).join("")}
      ${tr.length > 1 ? `<div class="card"><h3>📊 Trend (saved months)</h3>${mtTbl(tr, [["month", "Month", (v) => fmtDate(v).slice(3)], ["collection_pct", "Collection %", (v) => misN(v)], ["sla_pct", "SLA %", (v) => misN(v)], ["patrol_pct", "Patrol %", (v) => misN(v)], ["entries", "Gate entries", (v) => misN(v)]])}</div>` : ""}</div>`;
};
function misPrint() {
  const d = MIS.d, mon = new Date(d.month + "T12:00:00").toLocaleDateString("en-IN", { month: "long", year: "numeric" });
  const strip = (s) => String(s).replace(/<[^>]+>/g, "").replace(/▲|▼/g, (c) => (c === "▲" ? " up " : " down "));
  AppPrint.report({ title: "Monthly MIS report – " + mon, sub: (d.current ? "Live figures (month not finished)" : "For the Chairman, Secretary and Treasurer") + " · Serenity Space", sign: true,
    tables: misRows(d.data, d.prev).map(([h, list]) => ({ title: h.replace(/^\S+\s/, ""), cols: ["Measure", "Value"], num: [0, 1], rows: list.map(([l, v]) => [l, strip(v)]) })),
    note: "Sources: gate register, SOS, patrol scans, helpdesk, circulars, maintenance ledger / statement, bookings, staff attendance, assets and store in the society app." });
}
async function misMake() { if (!confirm(`Close ${MIS.m} and send the report to the Chairman, Secretary and Treasurer?`)) return;
  const { data, error } = await sb.rpc("mis_make", { p_month: MIS.m + "-01", p_send: true }); if (error) return toast(bdFieldErrs(error)[0]?.m || friendly(error), "err"); toast(`Saved and sent to ${data.sent_to} ✓`); go("misMonth"); }
