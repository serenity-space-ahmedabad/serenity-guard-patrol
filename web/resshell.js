// Serenity Society Management — residents' app layout (pilot flats; switch "App layout" in admin settings)
// Bottom bar Home · Gate · Pay · Bookings · More; "Needs you"; today's daily help; quick actions; notification inbox;
// profile (my flats, family, vehicles, emergency contacts, language, alerts per module); one flat switcher for the whole app.
const Shell = (() => {
  Object.assign(TX.en, {
    shHome: "Home", shGate: "Gate", shPay: "Pay", shBook: "Bookings", shMore: "More", shInbox: "Notifications", shProfile: "My profile",
    shNeeds: "Needs you", shClear: "All clear – nothing needs you right now. ✓", shVisitors: "{n} visitor(s) waiting at the gate", shDues: "Maintenance dues ₹{a}",
    shDuesInfo: "From the latest statement uploaded by the committee ({m}). Online payment comes with the Payments module; until then pay the society as usual.",
    shNotices: "{n} new notice(s) from the committee", shApprove: "{n} member request(s) to approve", shEvDue: "₹{a} to pay for events / meal passes", shRole: "Confirm your role in {u}",
    shHelp: "Today's daily help", shHelpIn: "in {t}", shHelpOut: "left {t}", shHelpInside: "inside now", shHelpNone: "Not come yet",
    shQuick: "Quick actions", shPre: "Pre-approve a guest", shPayNow: "Pay", shBookNow: "Book", shServices: "Services",
    shFlat: "Flat", shSwitch: "Choose a flat", shUnread: "{n} unread",
    shPayT: "Pay", shPayFlat: "Maintenance – {u}", shPayNoDues: "No dues in the latest statement. 🎉", shPayStatement: "📊 Open budget & statement", shPayEv: "Event fees and meal passes",
    shPayNone: "Nothing to pay for events or meal passes.", shPayGo: "Pay now ›",
    shBookT: "Bookings", shBookHall: "Hall / common area", shBookEv: "EV charging point", shBookMeal: "Meal passes", shBookEvents: "Event registrations", shBookMove: "Move-in / move-out",
    shBookOpen: "Open ›", shBookNone: "Nothing to book for your flat right now.", shBookCount: "{n} active",
    shMoreT: "More", shLang: "Language", shTheme: "Light / dark", shLogout: "Log out", shAlerts: "Phone alerts",
    shAlertsInfo: "Switch off alerts you don't need. Every message is still saved in Notifications (kept {d} days). Gate alerts cannot be switched off – a visitor may be waiting.",
    shMods: { gate: "🚪 Gate – visitors", residents: "🏠 My flat – requests and moves", notices: "📨 Notices", staff: "🧹 Daily help", roles: "👥 Committee roles", other: "🔔 Other" },
    shAlwaysOn: "always on", shSaved: "Saved ✓",
    shInboxNone: "No notifications yet.", shAll: "All", shMarkAll: "Mark all read", shMore50: "Show older", shKept: "Messages are kept for {d} days.",
    shProfMe: "Me", shProfFamily: "People in {u}", shProfVeh: "Vehicles", shProfEm: "Emergency contacts", shProfNone: "None recorded.", shProfAsk: "To change these, ask the committee (Flats & residents).",
    shYou: "you", shNotJoined: "not in the app yet", shR: { owner: "Owner", tenant: "Tenant", family: "Family" },
  });
  Object.assign(TX.gu, {
    shHome: "હોમ", shGate: "ગેટ", shPay: "ચુકવણી", shBook: "બુકિંગ", shMore: "વધુ", shInbox: "સૂચનાઓ", shProfile: "મારી પ્રોફાઇલ",
    shNeeds: "આપની રાહ જુએ છે", shClear: "બધું બરાબર – અત્યારે કંઈ બાકી નથી. ✓", shVisitors: "ગેટ પર {n} મુલાકાતી રાહ જુએ છે", shDues: "મેઇન્ટેનન્સ બાકી ₹{a}",
    shDuesInfo: "કમિટીએ અપલોડ કરેલ છેલ્લા સ્ટેટમેન્ટ ({m}) મુજબ. ઓનલાઇન ચુકવણી પેમેન્ટ મોડ્યુલ સાથે આવશે; ત્યાં સુધી સોસાયટીને હંમેશની જેમ ભરો.",
    shNotices: "કમિટીની {n} નવી નોટિસ", shApprove: "{n} સભ્ય વિનંતી મંજૂર કરવાની બાકી", shEvDue: "કાર્યક્રમ / મીલ પાસના ₹{a} ભરવાના બાકી", shRole: "{u} માં આપની ભૂમિકા જણાવો",
    shHelp: "આજનો ઘરકામ સ્ટાફ", shHelpIn: "{t} એ આવ્યા", shHelpOut: "{t} એ ગયા", shHelpInside: "હમણાં અંદર", shHelpNone: "હજી આવ્યા નથી",
    shQuick: "ઝડપી કામ", shPre: "મહેમાનને પહેલેથી મંજૂરી", shPayNow: "ચુકવણી", shBookNow: "બુક કરો", shServices: "સેવાઓ",
    shFlat: "ફ્લેટ", shSwitch: "ફ્લેટ પસંદ કરો", shUnread: "{n} ન વાંચેલ",
    shPayT: "ચુકવણી", shPayFlat: "મેઇન્ટેનન્સ – {u}", shPayNoDues: "છેલ્લા સ્ટેટમેન્ટમાં કંઈ બાકી નથી. 🎉", shPayStatement: "📊 બજેટ અને સ્ટેટમેન્ટ ખોલો", shPayEv: "કાર્યક્રમ ફી અને મીલ પાસ",
    shPayNone: "કાર્યક્રમ કે મીલ પાસ માટે કંઈ ભરવાનું નથી.", shPayGo: "હમણાં ભરો ›",
    shBookT: "બુકિંગ", shBookHall: "હૉલ / કોમન એરિયા", shBookEv: "EV ચાર્જિંગ", shBookMeal: "મીલ પાસ", shBookEvents: "કાર્યક્રમ નોંધણી", shBookMove: "આવવું / ખાલી કરવું",
    shBookOpen: "ખોલો ›", shBookNone: "અત્યારે આપના ફ્લેટ માટે બુક કરવાનું કંઈ નથી.", shBookCount: "{n} ચાલુ",
    shMoreT: "વધુ", shLang: "ભાષા", shTheme: "લાઇટ / ડાર્ક", shLogout: "લૉગ આઉટ", shAlerts: "ફોન પર સૂચના",
    shAlertsInfo: "જરૂર ન હોય તે સૂચના બંધ કરો. દરેક સંદેશ 'સૂચનાઓ'માં સચવાય છે ({d} દિવસ). ગેટની સૂચના બંધ થઈ શકતી નથી – મુલાકાતી રાહ જોતા હોય.",
    shMods: { gate: "🚪 ગેટ – મુલાકાતી", residents: "🏠 મારો ફ્લેટ – વિનંતી અને સ્થળાંતર", notices: "📨 નોટિસ", staff: "🧹 ઘરકામ સ્ટાફ", roles: "👥 કમિટી ભૂમિકા", other: "🔔 અન્ય" },
    shAlwaysOn: "હંમેશા ચાલુ", shSaved: "સાચવ્યું ✓",
    shInboxNone: "હજી કોઈ સૂચના નથી.", shAll: "બધી", shMarkAll: "બધી વાંચી", shMore50: "જૂની જુઓ", shKept: "સંદેશ {d} દિવસ સચવાય છે.",
    shProfMe: "હું", shProfFamily: "{u} ના સભ્યો", shProfVeh: "વાહનો", shProfEm: "કટોકટી સંપર્ક", shProfNone: "કંઈ નોંધાયું નથી.", shProfAsk: "બદલવા માટે કમિટીને કહો (ફ્લેટ અને રહેવાસીઓ).",
    shYou: "આપ", shNotJoined: "હજી એપમાં નથી", shR: { owner: "માલિક", tenant: "ભાડૂત", family: "પરિવારજન" },
  });
  let D = null, IB = null, IBF = "", PF = null;
  const MOD_IC = { gate: "🚪", residents: "🏠", notices: "📨", staff: "🧹", roles: "👥", other: "🔔" };
  const rupee = (n) => Number(n || 0).toLocaleString("en-IN");
  const hm = (d) => (d ? new Date(d).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "");
  const when = (d) => { const x = new Date(d), s = (Date.now() - x) / 1000; return s < 3600 ? Math.max(1, Math.round(s / 60)) + " min" : s < 86400 ? hm(d) : x.toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "Asia/Kolkata" }); };
  async function load() { try { const r = await sb.rpc("shell_home"); D = r.error ? null : r.data; } catch (_) { D = null; } return D; }
  const on = () => D?.pilot_ok === true;
  function unit() { const us = D?.units || []; let u = null; try { u = localStorage.getItem("res_unit"); } catch (_) {} return us.find((x) => x.unit === u) || us[0] || null; }
  function pick(u) { try { localStorage.setItem("res_unit", u); } catch (_) {} document.querySelector(".modal")?.remove(); render(APP === "home" ? "home" : APP); }
  function chooser() {
    const us = D?.units || [];
    const el = document.createElement("div"); el.className = "modal"; el.onclick = (e) => { if (e.target === el) el.remove(); };
    el.innerHTML = `<div class="box" role="dialog" aria-label="${esc(t("shSwitch"))}"><h3>${t("shSwitch")}</h3>${us.map((x) => `<button class="btn ${x.unit === unit()?.unit ? "" : "s"}" style="width:100%;margin-top:8px;min-height:48px" onclick="Shell.pick('${esc(x.unit)}')">${esc(x.unit)} · ${t("shR")[x.role] || x.role}</button>`).join("")}</div>`;
    document.body.appendChild(el);
  }
  function go(v) { APP = v || "home"; localStorage.setItem("res_app", APP); render(APP); window.scrollTo({ top: 0 }); }
  // the bottom bar (only what this flat may use)
  function bar(cur) {
    const n = document.getElementById("nav"); n.style.display = ""; app.classList.remove("noNav");
    const items = [["home", "🏠", "shHome"], ...(typeof Gate !== "undefined" && Gate.open() ? [["gate", "🚪", "shGate"]] : []), ["pay", "💳", "shPay"], ["bookings", "📅", "shBook"], ["more", "☰", "shMore"]];
    document.getElementById("navIn").innerHTML = items.map(([k, e, l]) => `<button class="${cur === k ? "on" : ""}" data-nobusy aria-current="${cur === k ? "page" : "false"}" onclick="openApp('${k}')"><span class="e">${e}</span>${t(l)}${k === "gate" && Gate.waiting() ? `<span class="dot">${Gate.waiting()}</span>` : k === "more" && D?.inbox_unread ? `<span class="dot">${D.inbox_unread}</span>` : ""}</button>`).join("");
  }
  function top() {
    const p = CAT.profile, u = unit(), many = (D?.units || []).length > 1;
    return `<div class="hello"><span>${t("hi", { n: `<b style="color:var(--text)">${esc(p.name.split(" ")[0])}</b>` })} · ${many ? `<button class="chipbtn" style="min-height:32px" aria-label="${esc(t("shSwitch"))}" onclick="Shell.chooser()">${esc(u?.unit || "")} ▾</button>` : esc(u?.unit || `${p.block}-${p.flat}`)}</span>
      <button class="chipbtn" style="min-height:36px" aria-label="${esc(t("shInbox"))}" onclick="openApp('inbox')">🔔${D?.inbox_unread ? ` <b>${D.inbox_unread}</b>` : ""}</button></div>`;
  }
  async function render(v) {
    clearInterval(TICK); setBack(); if (!D) await load();
    if (!on()) { APP = "home"; return renderHome(); }
    if (v === "inbox") return renderInbox();
    if (v === "profile") return renderProfileShell();
    bar(v === "profile" || v === "inbox" ? "more" : v);
    if (v === "pay") return renderPay();
    if (v === "bookings") return renderBook();
    if (v === "more") return renderMore();
    renderHomeShell();
  }
  function needs() {
    const u = unit() || {}, list = [], evDue = dueTotal();
    const banner = typeof MyFlat !== "undefined" && MyFlat.banner();   // the one-time prompt (with "Later") shows above; afterwards it stays here
    if (!banner) (D.role_needed || []).forEach((x) => list.push(["🏠", t("shRole", { u: esc(x) }), `MyFlat.go('role','${esc(x)}')`, "pend"]));
    if (u.visitors) list.push(["🚪", t("shVisitors", { n: u.visitors }), "openApp('gate')", "bad"]);
    if (u.approvals) list.push(["✅", t("shApprove", { n: u.approvals }), "openApp('myflat')", "pend"]);
    if (u.notices) list.push(["📨", t("shNotices", { n: u.notices }), "openApp('notices')", "pend"]);
    const mpOn = typeof Mp !== "undefined" && Mp.open() && Mp.summary(u.unit);
    if (mpOn) { if (Mp.dueOf(u.unit) > 0) list.push(["💳", t("mpDues", { a: rupee(Mp.dueOf(u.unit)) }), "openApp('pay')", "pend"]); }
    else if (Number(u.dues) > 0) list.push(["💳", t("shDues", { a: rupee(u.dues) }), "openApp('pay')", "pend"]);
    if (evDue > 0) list.push(["🎟️", t("shEvDue", { a: rupee(evDue) }), "openApp('pay')", "pend"]);
    if (typeof Gov !== "undefined" && Gov.open() && Gov.todo()) list.push(["🗳️", t("tGov") + ` · ${Gov.todo()}`, "openApp('gov')", "pend"]);
    if (typeof Hd !== "undefined" && Hd.open() && Hd.toConfirm()) list.push(["🛠️", t("hdNeedConfirm", { n: Hd.toConfirm() }), "openApp('helpdesk')", "pend"]);
    return list;
  }
  function renderHomeShell() {
    const u = unit() || {}, n = needs(), help = u.help;
    const gateOk = typeof Gate !== "undefined" && Gate.open();
    // one compact strip: needs (chips), today's daily help (one line), quick actions (small chips) – the service icons get the space
    const q = [gateOk ? ["🎫", t("shPre"), "Gate.go('gate')"] : null, ["💳", t("shPayNow"), "openApp('pay')"], ["📅", t("shBookNow"), "openApp('bookings')"],
      typeof Hd !== "undefined" && Hd.open() ? ["🛠️", t("hdNew").replace("➕ ", ""), "Hd.go('new')"] : null].filter(Boolean);
    app.innerHTML = `${top()}<div class="rise">${typeof MyFlat !== "undefined" ? MyFlat.banner() : ""}
      <div class="card shstrip">
        <div class="shsrow" aria-label="${esc(t("shNeeds"))}"><span class="shsl">🔔</span>${n.length ? n.map(([ic, txt, act, c]) => `<button class="shchip ${c}" onclick="${act}" title="${esc(String(txt).replace(/<[^>]+>/g, ""))}"><span aria-hidden="true">${ic}</span>${txt}</button>`).join("") : `<span class="muted shclear">${t("shClear")}</span>`}</div>
        ${Array.isArray(help) && help.length ? `<div class="shsrow" aria-label="${esc(t("shHelp"))}"><span class="shsl">🧹</span>${help.map((h) => `<span class="shchip info"><b>${esc(h.name)}</b>&nbsp;${h.inside ? t("shHelpInside") : h.in_at ? t("shHelpIn", { t: hm(h.in_at) }) : t("shHelpNone")}</span>`).join("")}</div>` : ""}
        <div class="shsrow" aria-label="${esc(t("shQuick"))}"><span class="shsl">⚡</span>${q.map(([ic, l, act]) => `<button class="shchip q" onclick="${act}"><span aria-hidden="true">${ic}</span>${l}</button>`).join("")}</div>
      </div>
      <h3 style="margin:10px 4px 6px">${t("shServices")}</h3>${homeTiles()}${installRow()}</div>`;
  }
  function renderPay() {
    const u = unit() || {}, regs = dueRegs(), meals = typeof Meal !== "undefined" ? Meal.due() : [];
    const accOk = typeof AccRes !== "undefined" && AccRes.open();
    const mpCard = typeof Mp !== "undefined" && Mp.open() ? Mp.summary(u.unit) : "";
    app.innerHTML = `${top()}<div class="rise">${mpCard}
      ${!mpCard && u.dues !== null && u.dues !== undefined ? `<div class="card"><h3 style="margin:0">🏢 ${t("shPayFlat", { u: esc(u.unit) })} ${UIInfo.i(t("shDuesInfo", { m: u.dues_month ? new Date(u.dues_month + "T00:00:00").toLocaleDateString("en-GB", { month: "short", year: "numeric" }) : "–" }))}</h3>
        ${Number(u.dues) > 0 ? `<div class="bignum" style="margin-top:8px;cursor:default"><span class="l">${t("shDues", { a: "" }).replace("₹", "").trim()}</span><span class="v">₹${rupee(u.dues)}</span></div>` : `<p class="muted">${t("shPayNoDues")}</p>`}
        ${accOk ? `<button class="btn s" style="width:100%;margin-top:8px" onclick="openApp('acc')">${t("shPayStatement")}</button>` : ""}</div>` : ""}
      <div class="card"><h3 style="margin:0 0 6px">🎟️ ${t("shPayEv")}</h3>
        ${regs.length || meals.length ? `<div class="bignum" style="cursor:default"><span class="v">₹${rupee(dueTotal())}</span><span class="r"><span>${t("duePend", { n: regs.length + meals.length })}</span></span></div>
          <div class="row" style="gap:8px;margin-top:8px">${regs.length ? `<button class="btn" style="flex:1" onclick="openApp('events','mine')">🏆 ${t("shPayGo")}</button>` : ""}${meals.length ? `<button class="btn" style="flex:1" onclick="openApp('meal','passes')">🍽️ ${t("shPayGo")}</button>` : ""}</div>`
        : `<p class="muted" style="margin:0">${t("shPayNone")}</p>`}</div></div>`;
  }
  function renderBook() {
    const rows = [], mine = MY.filter((r) => r.status !== "cancelled").length, mp = typeof Meal !== "undefined" ? Meal.paidCount() : 0;
    if (typeof Vb !== "undefined" && Vb.open()) rows.push(["🏛️", t("shBookHall"), "", "openApp('vb')"]);
    if (typeof Evc !== "undefined" && Evc.open()) rows.push(["🔌", t("shBookEv"), "", "openApp('evc')"]);
    if (typeof MyFlat !== "undefined" && MyFlat.open()) rows.push(["🚚", t("shBookMove"), "", "MyFlat.go('move')"]);
    rows.push(["🍽️", t("shBookMeal"), mp ? t("shBookCount", { n: mp }) : "", "openApp('meal')"]);
    rows.push(["🏆", t("shBookEvents"), mine ? t("shBookCount", { n: mine }) : "", "openApp('events','mine')"]);
    app.innerHTML = `${top()}<div class="rise"><div class="card"><h3 style="margin:0 0 6px">📅 ${t("shBookT")}</h3>
      ${rows.map(([ic, l, c, act]) => `<button class="shneed" onclick="${act}"><span aria-hidden="true">${ic}</span><span style="flex:1;text-align:left">${l}${c ? ` <span class="st info">${c}</span>` : ""}</span><span class="muted">${t("shBookOpen")}</span></button>`).join("")}</div></div>`;
  }
  function renderMore() {
    const pr = D.prefs || {};
    app.innerHTML = `${top()}<div class="rise">
      <div class="card"><button class="shneed" onclick="openApp('profile')"><span>👤</span><span style="flex:1;text-align:left">${t("shProfile")}</span><span class="muted">›</span></button>
        <button class="shneed" onclick="openApp('inbox')"><span>🔔</span><span style="flex:1;text-align:left">${t("shInbox")}${D.inbox_unread ? ` <span class="st pend">${t("shUnread", { n: D.inbox_unread })}</span>` : ""}</span><span class="muted">›</span></button>
        ${typeof MyFlat !== "undefined" && MyFlat.open() ? `<button class="shneed" onclick="openApp('myflat')"><span>🏠</span><span style="flex:1;text-align:left">${t("tMyFlat")}</span><span class="muted">›</span></button>` : ""}</div>
      <div class="card"><h3 style="margin:0 0 6px">📲 ${t("shAlerts")} ${UIInfo.i(t("shAlertsInfo", { d: 90 }))}</h3>
        ${Object.keys(t("shMods")).map((k) => `<label class="shrow" style="min-height:44px"><span style="flex:1">${t("shMods")[k]}</span>${k === "gate" ? `<span class="st ok">${t("shAlwaysOn")}</span>`
          : `<input type="checkbox" role="switch" aria-label="${esc(t("shMods")[k])}" ${pr[k] === false ? "" : "checked"} onchange="Shell.pref('${k}',this.checked)" style="width:24px;height:24px">`}</label>`).join("")}</div>
      <div class="card"><div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn s" onclick="toggleLang()">🌐 ${t("shLang")}: ${L === "gu" ? "ગુજરાતી" : "English"}</button>
        <button class="btn s" onclick="UITheme.toggle()">🌓 ${t("shTheme")}</button><button class="btn s" onclick="logout()">⏻ ${t("shLogout")}</button></div></div></div>`;
  }
  async function pref(k, v) { const { data, error } = await sb.rpc("notif_pref_set", { p_module: k, p_push: v }); if (error) { toast(E(error), "err"); return renderMore(); } D.prefs = data; toast(t("shSaved")); }
  async function renderInbox(more) {
    document.getElementById("nav").style.display = "none"; app.classList.add("noNav");
    const before = more && IB?.items?.length ? IB.items[IB.items.length - 1].id : null;
    const r = await sb.rpc("inbox_list", { p_module: IBF || null, p_before: before }); if (r.error) return toast(E(r.error), "err");
    IB = before ? { ...r.data, items: [...IB.items, ...r.data.items] } : r.data;
    const un = IB.unread || {}, tot = Object.values(un).reduce((a, b) => a + b, 0);
    app.innerHTML = `<div class="rise"><button class="btn s" onclick="openApp('more')">‹ ${t("shMore")}</button>
      <div class="card" style="margin-top:10px"><div class="row" style="justify-content:space-between;gap:8px"><h3 style="margin:0">🔔 ${t("shInbox")}</h3>${tot ? `<button class="btn s sm" onclick="Shell.readAll()">${t("shMarkAll")}</button>` : ""}</div>
        <div class="chipsrow" role="tablist">${[["", t("shAll")], ...Object.keys(MOD_IC).map((k) => [k, MOD_IC[k] + " " + (t("shMods")[k] || k).replace(/^\S+\s/, "")])].map(([k, l]) => `<button role="tab" aria-selected="${IBF === k}" class="chipbtn ${IBF === k ? "on" : ""}" onclick="Shell.filter('${k}')">${l}${(k ? un[k] : tot) ? ` (${k ? un[k] : tot})` : ""}</button>`).join("")}</div></div>
      <div class="card">${IB.items.length ? IB.items.map((i) => `<button class="shmsg ${i.read ? "" : "unread"}" onclick="Shell.openMsg(${i.id})"><span class="shic" aria-hidden="true">${MOD_IC[i.module] || "🔔"}</span>
          <span style="flex:1;text-align:left;min-width:0"><b>${esc((L === "gu" && i.title_gu) || i.title_en || "")}</b><span class="muted" style="display:block;font-size:13.5px">${esc((L === "gu" && i.body_gu) || i.body_en || "")}</span></span>
          <span class="muted" style="font-size:12px;white-space:nowrap">${when(i.at)}${i.read ? "" : ' <span class="st pend" aria-label="unread">●</span>'}</span></button>`).join("")
        : `<p class="muted">${t("shInboxNone")}</p>`}
        ${IB.items.length < IB.total ? `<button class="btn s" style="width:100%;margin-top:8px" onclick="Shell.older()">${t("shMore50")}</button>` : ""}
        <p class="muted" style="font-size:12px;margin:8px 0 0">${t("shKept", { d: IB.days || 90 })}</p></div></div>`;
  }
  function filter(k) { IBF = k; renderInbox(); }
  async function readAll() { await sb.rpc("inbox_read", { p_ids: null, p_module: IBF || null }); await load(); renderInbox(); }
  async function openMsg(id) {
    const i = IB.items.find((x) => x.id === id); if (!i) return;
    if (!i.read) { await sb.rpc("inbox_read", { p_ids: [id], p_module: null }); i.read = true; if (D?.inbox_unread) D.inbox_unread--; }
    const u = i.url || "";
    if (/admin\.html/.test(u)) return window.open("admin.html", "_blank", "noopener");
    if (/[?&]app=notices/.test(u)) return openApp("notices");
    if (/[?&]app=residents/.test(u)) return openApp("myflat");
    if (/[?&]gate=/.test(u) && typeof Gate !== "undefined" && Gate.open()) return openApp("gate");
    renderInbox();
  }
  async function renderProfileShell() {
    document.getElementById("nav").style.display = "none"; app.classList.add("noNav");
    const r = await sb.rpc("shell_profile"); if (r.error) return toast(E(r.error), "err"); PF = r.data;
    const R = t("shR"), me = PF.me || {};
    app.innerHTML = `<div class="rise"><button class="btn s" onclick="openApp('more')">‹ ${t("shMore")}</button>
      <div class="card" style="margin-top:10px"><h3 style="margin:0 0 6px">👤 ${t("shProfMe")}</h3><b>${esc(me.name || "")}</b><div class="muted">📱 ${esc(me.mobile || "")}${me.email ? " · " + esc(me.email) : ""}</div>
        <button class="btn s sm" style="margin-top:8px" onclick="renderProfile()">✏️ ${t("edit")}</button></div>
      ${(PF.units || []).map((u) => `<div class="card"><h3 style="margin:0 0 6px">🏠 ${esc(u.unit)} <span class="st info">${R[u.role] || u.role}</span> <span class="muted" style="font-size:13px">${esc(u.type || "")}</span></h3>
        <h4 style="margin:8px 0 4px">${t("shProfFamily", { u: esc(u.unit) })}</h4>${u.people.length ? u.people.map((p) => `<div class="shrow"><b>${esc(p.name)}</b>${p.me ? ` <span class="st info">${t("shYou")}</span>` : ""}
            <span class="muted" style="margin-left:auto;font-size:13px">${R[p.role] || p.role}${p.relation ? " · " + esc(p.relation) : ""}${p.joined ? "" : " · " + t("shNotJoined")}</span></div>`).join("") : `<p class="muted">${t("shProfNone")}</p>`}
        <h4 style="margin:10px 0 4px">🚗 ${t("shProfVeh")}</h4>${u.vehicles.length ? u.vehicles.map((v) => `<div class="shrow"><b class="mono">${esc(v.number)}</b><span class="muted" style="margin-left:auto">${esc(v.type)}${v.sticker ? " · " + esc(v.sticker) : ""}${v.slot ? " · " + esc(v.slot) : ""}</span></div>`).join("") : `<p class="muted">${t("shProfNone")}</p>`}
        <h4 style="margin:10px 0 4px">🆘 ${t("shProfEm")}</h4>${u.emergency.length ? u.emergency.map((e) => `<div class="shrow"><b>${esc(e.name)}</b><span class="muted" style="margin-left:auto">${esc(e.relation)} · ${esc(e.mobile || "")}</span></div>`).join("") : `<p class="muted">${t("shProfNone")}</p>`}
        <p class="muted" style="font-size:12.5px;margin:8px 0 0">${t("shProfAsk")}</p></div>`).join("")}</div>`;
  }
  return { load, on, unit, pick, chooser, go, render, pref, filter, readAll, openMsg, older: () => renderInbox(true) };
})();
