// Serenity Society Management — Amenities for residents (pilot flats + committee; "Amenities" switch)
// Each amenity has its own rules (set by the committee): pick a day and a slot, choose who comes, guests, fee; my bookings with cancel / check-in;
// passes (e.g. gym monthly / yearly) per person, charged to the flat's maintenance account. The hall opens its own booking module.
const Am = (() => {
  Object.assign(TX.en, {
    tAm: "Amenities", tAmSub: "Gym, courts & bookings", amIntro: "Book the gym, table tennis and courts. Each place has its own timings and rules.",
    amBack: "‹ Back", amMine: "My bookings", amPasses: "Passes", amNone: "No bookings yet.", amRules: "Rules", amDay: "Day", amSlot: "Time slot", amSlotInfo: "Numbers show places left. Grey slots are past, full or closed.",
    amLeft: "{n} left", amFull: "Full", amClosed: "Closed", amWho: "Who will come?", amWhoInfo: "Only members of your flat. A pass is needed for some places, e.g. the gym.", amGuests: "Guests", amSlots: "Slots in a row",
    amFee: "Fee ₹{a} – added to your maintenance account", amFree: "Free", amBook: "Book", amBooking: "Booking…", amBooked: "Booked ✓ {n}", amPend: "Sent for committee approval ✓ {n}",
    amCancel: "Cancel", amCancelQ: "Cancel this booking?", amCheckin: "✅ I'm here (check in)", amReqd: "required", amFix: "Please correct the {n} field(s) marked in red.",
    amSt: { pending: "Waiting for approval", booked: "Booked", checked_in: "Checked in", no_show: "Missed", cancelled: "Cancelled", rejected: "Not approved" },
    amNeedPass: "Pass needed", amPassTill: "Pass till {d}", amNoPass: "No pass", amBuy: "Buy / renew pass", amPlan: "Plan", amPerson: "For", amFrom: "Start from", amPassInfo: "The fee is added to your flat's maintenance account. A renewal starts the day after the current pass ends.",
    amPassOk: "Pass ready ✓ {f} to {t}", amOpenLink: "Open booking", amHours: "Open {w}", amSlotLen: "{m}-minute slots", amCap: "Up to {n} people", amExcl: "Whole court for your flat",
    amLimits: "{d} a day · {w} a week per flat · book up to {a} day(s) ahead · cancel {c} min before", amAge: "Age {n}+", amApproval: "Needs committee approval", amNoshow: "{n} missed bookings pause booking",
    fAmPeople: "Choose who will come.", fAmSlot: "Choose a time slot.", fAmPlan: "Choose a plan.", fAmPerson: "Choose the person.", amCutoff: "Too late to cancel online – please inform the office.",
    amUpcoming: "Upcoming", amPast: "Earlier", amClosedDays: "Closed on {d}", amDays: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
  });
  Object.assign(TX.gu, {
    tAm: "સુવિધાઓ", tAmSub: "જિમ, કોર્ટ અને બુકિંગ", amIntro: "જિમ, ટેબલ ટેનિસ અને કોર્ટ બુક કરો. દરેકના સમય અને નિયમ અલગ છે.",
    amBack: "‹ પાછા", amMine: "મારા બુકિંગ", amPasses: "પાસ", amNone: "હજી કોઈ બુકિંગ નથી.", amRules: "નિયમો", amDay: "દિવસ", amSlot: "સમય", amSlotInfo: "આંકડા બાકી જગ્યા બતાવે છે. ગ્રે સમય વીતી ગયો, ભરાઈ ગયો કે બંધ છે.",
    amLeft: "{n} બાકી", amFull: "ભરાઈ ગયું", amClosed: "બંધ", amWho: "કોણ આવશે?", amWhoInfo: "ફક્ત આપના ફ્લેટના સભ્યો. અમુક જગ્યા (જેમ કે જિમ) માટે પાસ જરૂરી.", amGuests: "મહેમાન", amSlots: "સળંગ સમય",
    amFee: "ફી ₹{a} – મેઇન્ટેનન્સ ખાતામાં ઉમેરાશે", amFree: "મફત", amBook: "બુક કરો", amBooking: "બુક થાય છે…", amBooked: "બુક થયું ✓ {n}", amPend: "કમિટી મંજૂરી માટે મોકલ્યું ✓ {n}",
    amCancel: "રદ કરો", amCancelQ: "આ બુકિંગ રદ કરવું છે?", amCheckin: "✅ હું આવી ગયો (ચેક-ઇન)", amReqd: "જરૂરી", amFix: "લાલ નિશાનવાળી {n} વિગત સુધારો.",
    amSt: { pending: "મંજૂરીની રાહ", booked: "બુક", checked_in: "ચેક-ઇન", no_show: "ગેરહાજર", cancelled: "રદ", rejected: "મંજૂર નહીં" },
    amNeedPass: "પાસ જરૂરી", amPassTill: "{d} સુધી પાસ", amNoPass: "પાસ નથી", amBuy: "પાસ લો / રિન્યૂ કરો", amPlan: "પ્લાન", amPerson: "કોના માટે", amFrom: "શરૂઆત", amPassInfo: "ફી ફ્લેટના મેઇન્ટેનન્સ ખાતામાં ઉમેરાશે. રિન્યૂ હાલના પાસ પછીના દિવસથી શરૂ થાય.",
    amPassOk: "પાસ તૈયાર ✓ {f} થી {t}", amOpenLink: "બુકિંગ ખોલો", amHours: "સમય {w}", amSlotLen: "{m} મિનિટનો સ્લોટ", amCap: "{n} લોકો સુધી", amExcl: "આખું કોર્ટ આપના ફ્લેટ માટે",
    amLimits: "ફ્લેટ દીઠ દિવસમાં {d} · અઠવાડિયામાં {w} · {a} દિવસ અગાઉ સુધી · {c} મિનિટ પહેલાં રદ", amAge: "ઉંમર {n}+", amApproval: "કમિટી મંજૂરી જરૂરી", amNoshow: "{n} વખત ગેરહાજર રહેતાં બુકિંગ અટકે",
    fAmPeople: "કોણ આવશે તે પસંદ કરો.", fAmSlot: "સમય પસંદ કરો.", fAmPlan: "પ્લાન પસંદ કરો.", fAmPerson: "વ્યક્તિ પસંદ કરો.", amCutoff: "ઓનલાઇન રદ કરવા મોડું થયું – ઓફિસને જણાવો.",
    amUpcoming: "આગામી", amPast: "અગાઉના", amClosedDays: "{d} બંધ", amDays: ["રવિ", "સોમ", "મંગળ", "બુધ", "ગુરુ", "શુક્ર", "શનિ"],
  });
  let D = null, VIEW = "list", CUR = null, UNIT = null, F = {}, ERR = {}, BUSY = false, SL = null;
  const rs = (n) => Number(n || 0).toLocaleString("en-IN");
  const nm = (a) => (L === "gu" && a.name_gu) || a.name;
  const fdt = (d) => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short", timeZone: "UTC" });
  const hm = (s) => { const [h, m] = s.split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`; };
  async function load() { try { const r = await sb.rpc("am_res_home"); D = r.error ? null : r.data; } catch (_) { D = null; } return D; }
  const open = () => D?.pilot_ok === true;
  const unit = () => (D?.units || []).find((u) => u.unit === UNIT) || D?.units?.[0];
  const am = (id) => (D?.amenities || []).find((a) => a.id === id);
  const upcoming = () => (D?.units || []).flatMap((u) => u.bookings).filter((b) => ["pending", "booked"].includes(b.status) && b.date >= D.today);
  function go(tab, x) {
    APP = "amen"; localStorage.setItem("res_app", "amen"); if (!UNIT) UNIT = D?.units?.[0]?.unit;
    if (tab === "one") { const a = am(x); if (a?.kind === "link") return openApp(a.link_app); VIEW = "one"; CUR = x; F = { date: D.today, people: [], guests: 0, slots: 1 }; ERR = {}; SL = null; }
    else if (tab === "pass") { VIEW = "pass"; CUR = x || "gym"; F = { from: D.today }; ERR = {}; }
    else VIEW = tab || "list";
    render();
  }
  async function render() {
    clearInterval(TICK); setBack();
    if (!D) await load();
    if (!open()) { APP = "home"; localStorage.setItem("res_app", "home"); return openApp("home"); }
    document.getElementById("nav").style.display = "none"; app.classList.add("noNav");
    if (VIEW === "one") return renderOne();
    if (VIEW === "pass") return renderPass();
    const u = unit(), up = upcoming();
    app.innerHTML = `<div class="rise"><div class="card" data-keep style="background:linear-gradient(135deg,#0ea5e9,#4f46e5);color:#fff"><div style="font-size:20px;font-weight:800">🏸 ${t("tAm")}</div><div style="opacity:.9;font-size:13.5px;margin-top:4px">${t("amIntro")}</div></div>
      ${(D.units || []).length > 1 ? `<div class="bdchips">${D.units.map((x) => `<button class="${x.unit === u.unit ? "on" : ""}" onclick="Am.unit('${esc(x.unit)}')">${esc(x.unit)}</button>`).join("")}</div>` : ""}
      <div class="amgrid">${D.amenities.map((a) => { const blk = u.blocks?.[a.id];
        return `<button class="amcard" style="--c:${a.color}" onclick="Am.go('one','${a.id}')"><span class="ai">${a.icon}</span><b>${esc(nm(a))}</b><small>${a.kind === "link" ? t("amOpenLink") + " ›" : a.windows.map((w) => `${hm(w.from)}–${hm(w.to)}`).join(", ")}</small>
          ${blk ? `<span class="st bad">⛔</span>` : a.pass_required ? `<span class="st">🎫 ${t("amNeedPass")}</span>` : ""}</button>`; }).join("")}</div>
      ${D.amenities.some((a) => (a.plans || []).length) ? `<button class="btn s" style="width:100%;margin:8px 0" onclick="Am.go('pass','${D.amenities.find((a) => (a.plans || []).length).id}')">🎫 ${t("amPasses")}</button>` : ""}
      <div class="card"><h3>${t("amMine")}</h3>${u.bookings.length ? bookList(u.bookings) : `<p class="muted">${t("amNone")}</p>`}</div></div>`;
  }
  function bookList(list) {
    const up = list.filter((b) => b.date >= D.today && ["pending", "booked", "checked_in"].includes(b.status)).reverse(), past = list.filter((b) => !up.includes(b));
    const row = (b) => { const a = am(b.amenity) || { icon: "🏸", name: b.amenity };
      return `<div class="shrow" style="flex-wrap:wrap"><span style="flex:1;min-width:180px"><b>${a.icon} ${esc(nm(a))}</b> · ${fdt(b.date)} ${hm(b.start)}–${hm(b.end)}<br><small class="muted">${esc(b.no)} · ${b.people.map((p) => esc(p.name)).join(", ")}${b.guests ? ` + ${b.guests}` : ""}${Number(b.fee) ? ` · ₹${rs(b.fee)}` : ""}${b.reason ? ` · ${esc(b.reason)}` : ""}</small></span>
        <span class="st ${b.status === "booked" || b.status === "checked_in" ? "ok" : b.status === "pending" ? "warn" : b.status === "no_show" || b.status === "rejected" ? "bad" : ""}">${t("amSt")[b.status]}</span>
        ${b.can_checkin ? `<button class="btn sm" onclick="Am.checkin('${b.id}')">${t("amCheckin")}</button>` : ""}${b.can_cancel ? `<button class="btn s sm" onclick="Am.cancel('${b.id}')">${t("amCancel")}</button>` : ""}</div>`; };
    return `${up.length ? `<h4 style="margin:6px 0">${t("amUpcoming")}</h4>${up.map(row).join("")}` : ""}${past.length ? `<details ${up.length ? "" : "open"}><summary class="muted">${t("amPast")} (${past.length})</summary>${past.map(row).join("")}</details>` : ""}`;
  }
  // ---------- one amenity: day, slot, people ----------
  const er = (k) => (ERR[k] ? `<div class="ferr" role="alert">⚠ ${ERR[k]}</div>` : "");
  async function slots() { const { data, error } = await sb.rpc("am_day", { p_am: CUR, p_date: F.date }); SL = error ? [] : data.slots || []; }
  async function renderOne() {
    const a = am(CUR), u = unit(), blk = u.blocks?.[a.id];
    if (SL === null) await slots();
    const days = [...Array(a.advance_days + 1)].map((_, i) => { const x = new Date(D.today + "T00:00:00Z"); x.setUTCDate(x.getUTCDate() + i); return x.toISOString().slice(0, 10); });
    const passOf = (p) => (p.passes || []).find((s) => s.amenity === a.id && s.from <= F.date && s.to >= F.date);
    const fee = Number(a.fee_slot) * F.slots + Number(a.fee_guest) * F.guests * F.slots;
    app.innerHTML = `<div class="rise"><button class="btn s" onclick="Am.go('list')">${t("amBack")}</button>
      <div class="card" style="margin-top:10px;border-top:4px solid ${a.color}"><h2 style="margin:0">${a.icon} ${esc(nm(a))} ${a.rules ? UIInfo.i(esc((L === "gu" && a.rules_gu) || a.rules), t("amRules")) : ""}</h2>
        <div class="muted" style="font-size:13px;margin-top:4px">${[t("amSlotLen", { m: a.slot_min }), a.book_mode === "exclusive" ? t("amExcl") : t("amCap", { n: a.capacity }), a.min_age ? t("amAge", { n: a.min_age }) : "", a.approval ? t("amApproval") : "", a.closed_days.length ? t("amClosedDays", { d: a.closed_days.map((d) => t("amDays")[d]).join(", ") }) : ""].filter(Boolean).join(" · ")}</div>
        <div class="muted" style="font-size:12.5px">${t("amLimits", { d: a.per_day, w: a.per_week, a: a.advance_days, c: a.cancel_min })}${a.noshow_limit ? " · " + t("amNoshow", { n: a.noshow_limit }) : ""}</div>
        ${(a.closures || []).map((c) => `<div class="vbav mid">⚠️ ${esc(c.reason)} · ${fdate(c.from)} – ${fdate(c.to)}</div>`).join("")}</div>
      ${blk ? `<div class="vbav bad" role="alert">⛔ ${esc(blk.m)}</div>` : `
      <div class="card" id="am_form"><p class="muted" style="font-size:12.5px;margin:0 0 6px"><span class="req">*</span> = ${t("amReqd")}</p>
        ${Object.keys(ERR).length ? `<div class="vbav bad" role="alert" id="amTop">⚠ ${t("amFix", { n: Object.keys(ERR).length })}</div>` : ""}
        <label>${t("amDay")} ${UIInfo.req()}</label><div class="chipsrow">${days.map((d) => `<button type="button" class="chipbtn ${F.date === d ? "on" : ""}" aria-pressed="${F.date === d}" onclick="Am.day('${d}')">${fdt(d)}</button>`).join("")}</div>
        <div id="af_start" style="margin-top:10px"><label>${t("amSlot")} ${UIInfo.req()} ${UIInfo.i(t("amSlotInfo"))}</label>
          ${SL.length ? `<div class="amslots">${SL.map((s) => { const off = s.past || s.closed || s.left <= 0; return `<button type="button" class="amslot ${F.start === s.start ? "on" : ""}" ${off ? "disabled" : ""} aria-pressed="${F.start === s.start}" onclick="Am.pick('${s.start}')"><b>${hm(s.start)}</b><small>${s.closed ? t("amClosed") : s.left <= 0 ? t("amFull") : a.book_mode === "exclusive" ? "✓" : t("amLeft", { n: s.left })}</small></button>`; }).join("")}</div>` : `<p class="muted">${t("amClosed")}</p>`}${er("start")}</div>
        ${a.max_slots > 1 ? `<div style="margin-top:10px"><label for="am_slots">${t("amSlots")}</label><select id="am_slots" onchange="Am.set('slots',+this.value)">${[...Array(a.max_slots)].map((_, i) => `<option ${F.slots === i + 1 ? "selected" : ""}>${i + 1}</option>`).join("")}</select>${er("slots")}</div>` : ""}
        <div id="af_people" style="margin-top:10px"><label>${t("amWho")} ${UIInfo.req()} ${UIInfo.i(t("amWhoInfo"))}</label>
          <div class="chipsrow">${u.people.map((p) => { const ps = passOf(p), young = a.min_age && p.age != null && p.age < a.min_age, off = young || (a.pass_required && !ps);
            return `<button type="button" class="chipbtn ${F.people.includes(p.id) ? "on" : ""}" aria-pressed="${F.people.includes(p.id)}" ${off ? "disabled" : ""} onclick="Am.who('${p.id}',${!F.people.includes(p.id)})">${esc(p.name)}${young ? ` · ${t("amAge", { n: a.min_age })}` : a.pass_required ? (ps ? ` · 🎫 ${fdt(ps.to)}` : ` · ${t("amNoPass")}`) : ""}</button>`; }).join("")}</div>
          ${a.pass_required && u.people.some((p) => !passOf(p)) ? `<p style="margin:6px 0 0;font-size:13px"><a href="#" onclick="Am.go('pass','${a.id}');return false">🎫 ${t("amBuy")}</a></p>` : ""}${er("people")}</div>
        ${a.guests_max ? `<div style="margin-top:10px" id="af_guests"><label for="am_guests">${t("amGuests")} (0–${a.guests_max})</label><input id="am_guests" type="number" min="0" max="${a.guests_max}" value="${F.guests}" onchange="Am.set('guests',Math.max(0,Math.min(${a.guests_max},+this.value||0)))">${er("guests")}</div>` : ""}
        <p style="margin:12px 0 0;font-weight:700">${fee > 0 ? t("amFee", { a: rs(fee) }) : t("amFree")}</p>
        <button class="btn" id="amGo" style="width:100%;min-height:48px;margin-top:10px" onclick="Am.book()" ${BUSY ? "disabled" : ""}>${BUSY ? t("amBooking") : t("amBook")}</button></div>`}
      <div class="card"><h3>${t("amMine")}</h3>${u.bookings.filter((b) => b.amenity === a.id).length ? bookList(u.bookings.filter((b) => b.amenity === a.id)) : `<p class="muted">${t("amNone")}</p>`}</div></div>`;
  }
  const fdate = (d) => new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" });
  async function day(d) { F.date = d; F.start = null; SL = null; delete ERR.start; renderOne(); }
  function pick(s) { F.start = s; delete ERR.start; renderOne(); }
  function who(id, on) { F.people = on ? [...new Set([...F.people, id])] : F.people.filter((x) => x !== id); delete ERR.people; renderOne(); }
  function set(k, v) { F[k] = v; delete ERR[k]; renderOne(); }
  function showErr() { renderOne().then(() => { const k = Object.keys(ERR)[0]; (document.getElementById("af_" + k) || document.getElementById("amTop"))?.scrollIntoView({ block: "center" }); }); }
  async function book() {
    ERR = {}; if (!F.start) ERR.start = t("fAmSlot"); if (!F.people.length) ERR.people = t("fAmPeople");
    if (Object.keys(ERR).length) return showErr();
    BUSY = true; renderOne();
    const { data, error } = await sb.rpc("am_book", { p: { unit: unit().unit, amenity: CUR, date: F.date, start: F.start, slots: F.slots, people: F.people, guests: F.guests } });
    BUSY = false;
    if (error) { if (error.hint === "bFields") { try { JSON.parse(error.details || "[]").forEach((x) => (ERR[x.f] = x.m)); } catch (_) {} SL = null; return showErr(); } renderOne(); return toast(E(error), "err"); }
    toast(t(data.status === "pending" ? "amPend" : "amBooked", { n: data.no })); await load(); F = { date: F.date, people: [], guests: 0, slots: 1 }; SL = null; renderOne();
  }
  async function cancel(id) { if (!confirm(t("amCancelQ"))) return; const { error } = await sb.rpc("am_cancel", { p_id: id, p_reason: null }); if (error) return toast(error.hint === "amLate" ? t("amCutoff") : E(error), "err"); await load(); SL = null; render(); }
  async function checkin(id) { const { error } = await sb.rpc("am_checkin", { p_id: id }); if (error) return toast(E(error), "err"); await load(); render(); }
  // ---------- passes ----------
  function renderPass() {
    const a = am(CUR), u = unit(), plans = a.plans || [];
    app.innerHTML = `<div class="rise"><button class="btn s" onclick="Am.go('list')">${t("amBack")}</button>
      <div class="card" style="margin-top:10px"><h3>🎫 ${t("amPasses")} – ${a.icon} ${esc(nm(a))}</h3>
        ${u.people.map((p) => { const ps = (p.passes || []).filter((s) => s.amenity === a.id); const cur = ps.find((s) => s.to >= D.today);
          return `<div class="shrow"><span>${esc(p.name)}</span><span style="margin-left:auto" class="st ${cur ? "ok" : ""}">${cur ? t("amPassTill", { d: fdt(cur.to) }) : t("amNoPass")}</span></div>`; }).join("")}</div>
      <div class="card" id="am_pass"><h3>${t("amBuy")} ${UIInfo.i(t("amPassInfo"))}</h3><p class="muted" style="font-size:12.5px;margin:0 0 6px"><span class="req">*</span> = ${t("amReqd")}</p>
        ${Object.keys(ERR).length ? `<div class="vbav bad" role="alert">⚠ ${t("amFix", { n: Object.keys(ERR).length })}</div>` : ""}
        <div id="ap_person_id"><label>${t("amPerson")} ${UIInfo.req()}</label><div class="chipsrow">${u.people.map((p) => { const young = a.min_age && p.age != null && p.age < a.min_age;
          return `<button type="button" class="chipbtn ${F.person_id === p.id ? "on" : ""}" ${young ? "disabled" : ""} onclick="Am.pf('person_id','${p.id}')">${esc(p.name)}${young ? ` (${t("amAge", { n: a.min_age })})` : ""}</button>`; }).join("")}</div>${er("person_id")}</div>
        <div id="ap_plan_id" style="margin-top:10px"><label>${t("amPlan")} ${UIInfo.req()}</label><div class="chipsrow">${plans.map((p) => `<button type="button" class="chipbtn ${F.plan_id === p.id ? "on" : ""}" onclick="Am.pf('plan_id','${p.id}')">${esc(p.name)} · ₹${rs(p.price)}</button>`).join("")}</div>${er("plan_id")}</div>
        <div style="margin-top:10px" id="ap_from"><label for="am_from">${t("amFrom")}</label><input id="am_from" type="date" min="${D.today}" value="${F.from}" onchange="Am.pf('from',this.value)">${er("from")}</div>
        <button class="btn" id="amPassGo" style="width:100%;min-height:48px;margin-top:12px" onclick="Am.buy()" ${BUSY ? "disabled" : ""}>${t("amBuy")}</button></div></div>`;
  }
  function pf(k, v) { F[k] = v; delete ERR[k]; renderPass(); }
  async function buy() {
    ERR = {}; if (!F.person_id) ERR.person_id = t("fAmPerson"); if (!F.plan_id) ERR.plan_id = t("fAmPlan");
    if (Object.keys(ERR).length) { renderPass(); return document.getElementById("ap_" + Object.keys(ERR)[0])?.scrollIntoView({ block: "center" }); }
    BUSY = true; renderPass();
    const { data, error } = await sb.rpc("am_pass_buy", { p: { unit: unit().unit, plan_id: F.plan_id, person_id: F.person_id, from: F.from } });
    BUSY = false;
    if (error) { if (error.hint === "bFields") { try { JSON.parse(error.details || "[]").forEach((x) => (ERR[x.f] = x.m)); } catch (_) {} return renderPass(); } renderPass(); return toast(E(error), "err"); }
    toast(t("amPassOk", { f: fdt(data.from), t: fdt(data.to) })); await load(); F = { from: D.today }; renderPass();
    if (typeof Mp !== "undefined") Mp.load();
  }
  return { load, open, go, render, unit: (k) => { UNIT = k; render(); }, day, pick, who, set, book, cancel, checkin, pf, buy, upcomingN: () => (open() ? upcoming().length : 0), _d: () => D };
})();
