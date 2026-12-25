// Serenity Society Management — Meal Pass for residents (tile in the residents' app)
// Book food passes for society events, pay by UPI (same flow as Sports & Events),
// then show one QR per person at the food counter or share the passes on WhatsApp.
const Meal = (() => {
  Object.assign(TX.en, {
    mBook: "Book", mPasses: "My passes", mNone: "No food events are open for booking right now.", mNoPass: "You have not booked any meal pass yet.",
    mAdult: "Adult", mChild: "Child", mAdults: "Adults", mChildren: "Children", mRates: "Adult ₹{a} · Child ₹{c}", mChildNote: "Child rate: {n}",
    mLeft: "{n} places left", mFull: "Fully booked", mOpenOn: "Booking opens on {d}", mClosed: "Booking closed", mCloses: "Book by {d}",
    mPkg: "All-sessions package: adult ₹{a}{c}", mPkgC: ", child ₹{c}", mLate: "From {d}: ₹{x} extra per person per session", mChoose: "Choose sessions", meSess: "Please tick at least one meal session to continue.", meName: "Please enter the name to print on the pass.", meMob: "Please enter a 10-digit mobile number (for example 98250 12345) to continue.",
    mAll: "All sessions", mWho: "Name on the pass", mTotal: "Total", mBookBtn: "Book passes", mDone: "Booked! Pay now to get your QR passes.",
    mFree: "Free", st_pending: "To pay", st_paid_m: "Paid ✓", st_cancelled_m: "Cancelled", mPayFirst: "Pay to get your QR passes.",
    mShow: "Show this QR at the food counter. One QR per person; the family QR covers everyone.", mFamily: "Family QR – all {n} persons", mPerson: "Person {i} of {n} · {k}",
    mGiven: "Food given ✓", mShare: "Share passes on WhatsApp", mCancel: "Cancel booking", mSure: "Cancel this booking?", mVenue: "Venue", mPassNo: "Pass no.",
    mWaText: "Meal passes – {e} ({f}). Show the QR at the food counter: {l}", mPersons: "{n} persons", mMax: "Maximum 20",
    mCanUntil: "Paid bookings can be cancelled until {d} (money returned by the committee).", mNoCanPaid: "Paid bookings cannot be cancelled – please contact the committee.",
    mAutoCan: "Unpaid bookings are cancelled automatically {n} days before the event.", mSurePaid: "Cancel this paid booking? The committee will return ₹{a}.",
    mRefDue: "Refund of ₹{a} due from the committee", mRefPaid: "Refund given ✓", mSave: "Save passes as image", mGroup: "Group QR (one scan for many passes)",
    mGroupHelp: "Tick the passes to collect together – one person can show this single QR at the counter for all of them.", mGroupNone: "You need two or more paid bookings for a group QR.",
    mGroupShow: "Show this QR at the food counter – food for {n} persons.", mClose: "Close", mMakeQR: "Make QR",
  });
  Object.assign(TX.gu, {
    mBook: "બુક કરો", mPasses: "મારા પાસ", mNone: "હાલ કોઈ ભોજન કાર્યક્રમનું બુકિંગ ચાલુ નથી.", mNoPass: "તમે હજી કોઈ ભોજન પાસ બુક કર્યો નથી.",
    mAdult: "મોટા", mChild: "બાળક", mAdults: "મોટા", mChildren: "બાળકો", mRates: "મોટા ₹{a} · બાળક ₹{c}", mChildNote: "બાળકનો દર: {n}",
    mLeft: "{n} જગ્યા બાકી", mFull: "બધું બુક થઈ ગયું", mOpenOn: "બુકિંગ {d} થી શરૂ", mClosed: "બુકિંગ બંધ", mCloses: "{d} સુધી બુક કરો",
    mPkg: "બધા સત્રનું પેકેજ: મોટા ₹{a}{c}", mPkgC: ", બાળક ₹{c}", mLate: "{d} થી: દરેક વ્યક્તિ દીઠ દરેક સત્રના ₹{x} વધારે", mChoose: "સત્ર પસંદ કરો", meSess: "આગળ વધવા ઓછામાં ઓછું એક ભોજન સત્ર પસંદ કરો.", meName: "પાસ પર છાપવાનું નામ લખો.", meMob: "આગળ વધવા 10 અંકનો મોબાઇલ નંબર લખો (જેમ કે 98250 12345).",
    mAll: "બધા સત્ર", mWho: "પાસ પર નામ", mTotal: "કુલ", mBookBtn: "પાસ બુક કરો", mDone: "બુક થઈ ગયું! QR પાસ મેળવવા હમણાં ચુકવણી કરો.",
    mFree: "ફ્રી", st_pending: "ભરવાનું બાકી", st_paid_m: "ભર્યું ✓", st_cancelled_m: "રદ", mPayFirst: "QR પાસ મેળવવા ચુકવણી કરો.",
    mShow: "ભોજન કાઉન્ટર પર આ QR બતાવો. દરેક વ્યક્તિ માટે એક QR; ફેમિલી QR માં બધા આવી જાય.", mFamily: "ફેમિલી QR – બધા {n} વ્યક્તિ", mPerson: "વ્યક્તિ {i} / {n} · {k}",
    mGiven: "ભોજન આપ્યું ✓", mShare: "WhatsApp પર પાસ મોકલો", mCancel: "બુકિંગ રદ કરો", mSure: "આ બુકિંગ રદ કરવું છે?", mVenue: "સ્થળ", mPassNo: "પાસ નં.",
    mWaText: "ભોજન પાસ – {e} ({f}). ભોજન કાઉન્ટર પર QR બતાવો: {l}", mPersons: "{n} વ્યક્તિ", mMax: "વધુમાં વધુ 20",
    mCanUntil: "ભરેલું બુકિંગ {d} સુધી રદ કરી શકાશે (કમિટી પૈસા પાછા આપશે).", mNoCanPaid: "ભરેલું બુકિંગ રદ નહીં થાય – કમિટીનો સંપર્ક કરો.",
    mAutoCan: "ન ભરેલું બુકિંગ કાર્યક્રમના {n} દિવસ પહેલાં આપમેળે રદ થશે.", mSurePaid: "આ ભરેલું બુકિંગ રદ કરવું છે? કમિટી ₹{a} પાછા આપશે.",
    mRefDue: "કમિટી તરફથી ₹{a} પાછા મળવાના બાકી", mRefPaid: "પૈસા પાછા મળ્યા ✓", mSave: "પાસ ફોટા તરીકે સાચવો", mGroup: "ગ્રુપ QR (ઘણા પાસ માટે એક સ્કેન)",
    mGroupHelp: "સાથે લેવાના પાસ પસંદ કરો – એક વ્યક્તિ કાઉન્ટર પર આ એક QR બતાવીને બધાનું ભોજન લઈ શકે.", mGroupNone: "ગ્રુપ QR માટે બે કે વધુ ભરેલા બુકિંગ જોઈએ.",
    mGroupShow: "ભોજન કાઉન્ટર પર આ QR બતાવો – {n} વ્યક્તિનું ભોજન.", mClose: "બંધ કરો", mMakeQR: "QR બનાવો",
  });
  let CATM = [], MYM = [], MT = localStorage.getItem("mp_tab") || "book", F = null;
  const nm = (e) => (L === "gu" && e.name_gu) || e.name;
  const dt = (d) => new Date(d + "T12:00:00+05:30").toLocaleDateString(L === "gu" ? "gu-IN" : "en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
  const MEAL_GU = { Snacks: "નાસ્તો", Breakfast: "સવારનો નાસ્તો", Lunch: "બપોરનું ભોજન", Dinner: "રાત્રિ ભોજન", "Hi-Tea": "હાઇ-ટી" };
  const sLabel = (s) => (L === "gu" ? s.label_gu || (!s.label ? MEAL_GU[s.meal] : s.label) : s.label) || s.meal;
  const sessTxt = (s) => `${dt(s.date)} · ${esc(sLabel(s))}${s.time_text ? ` · ${esc(tTime(s.time_text))}` : ""}`;
  const childNote = (n) => (L === "gu" ? String(n || "").replace(/below (\d+) years?/i, "$1 વર્ષથી નીચે").replace(/up to (\d+) years?/i, "$1 વર્ષ સુધી") : n);
  const venue = (e) => (L === "gu" && e.venue_gu) || e.venue, notes = (e) => (L === "gu" && e.notes_gu) || e.notes;
  const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  async function load() {
    const [c, m] = await Promise.all([sb.rpc("mp_catalog"), sb.rpc("mp_my")]);
    CATM = c.data || []; MYM = m.data || [];
  }
  const due = () => MYM.filter((b) => b.status === "pending" && Number(b.amount) > 0 && b.pay?.status !== "submitted");
  const paidCount = () => MYM.filter((b) => b.status === "paid").length;
  function nav() {
    const n = document.getElementById("nav"); n.style.display = ""; app.classList.remove("noNav");
    const pend = MYM.filter((b) => b.status === "pending").length;
    document.getElementById("navIn").innerHTML = [["home", "🏠", "home"], ["book", "🍽️", "mBook"], ["passes", "🎫", "mPasses"]].map(([k, e, l]) =>
      `<button class="${MT === k ? "on" : ""}" data-nobusy onclick="${k === "home" ? "openApp('home')" : `Meal.go('${k}')`}"><span class="e">${e}</span>${t(l)}${k === "passes" && pend ? `<span class="dot">${pend}</span>` : ""}</button>`).join("");
  }
  function go(tab) { MT = tab; localStorage.setItem("mp_tab", tab); APP = "meal"; localStorage.setItem("res_app", "meal"); render(); window.scrollTo({ top: 0, behavior: "smooth" }); }
  function render() {
    clearInterval(TICK); setBack(); nav(); F = null;
    const p = CAT.profile;
    app.innerHTML = `<div class="hello"><span>${t("hi", { n: `<b style="color:var(--text)">${esc(p.name.split(" ")[0])}</b>` })} · ${esc(p.block)}-${esc(p.flat)}</span><a href="#" onclick="renderProfile();return false">✏️ ${t("edit")}</a></div><div id="body" class="rise"></div>`;
    MT === "passes" ? renderPasses() : renderBook();
  }
  // ---------- booking ----------
  function renderBook() {
    const b = document.getElementById("body");
    if (!CATM.length) return (b.innerHTML = `<div class="card empty"><div class="big">🍽️</div>${t("mNone")}</div>`);
    b.innerHTML = CATM.map((e) => {
      const left = e.capacity ? Math.max(0, e.capacity - e.booked) : null, pct = e.capacity ? Math.min(100, Math.round((e.booked / e.capacity) * 100)) : 0;
      const state = e.open ? (left === 0 ? `<span class="full">${t("mFull")}</span>` : `<span class="left">${left !== null ? t("mLeft", { n: left }) : t("mCloses", { d: dt(e.close_date) })}</span>`)
        : today() < e.open_date ? `<span class="muted">${t("mOpenOn", { d: dt(e.open_date) })}</span>` : `<span class="full">${t("mClosed")}</span>`;
      return `<div class="card mpe"><div style="display:flex;gap:12px;align-items:center"><span class="logo" style="width:48px;height:48px;font-size:26px;background:linear-gradient(135deg,#22c55e,#15803d)">${esc(e.icon)}</span>
          <div style="min-width:0"><h2 style="margin:0">${esc(nm(e))}</h2>${venue(e) ? `<div class="muted" style="font-size:13px">📍 ${esc(venue(e))}</div>` : ""}</div></div>
        <div style="margin-top:10px">${e.sessions.map((s) => `<div class="sched" style="border-color:#16a34a;background:#f0fdf4">🍴 ${sessTxt(s)}</div>`).join("")}</div>
        <div class="seats" style="margin-top:10px"><span><b>${Number(e.adult_rate) || Number(e.child_rate) ? t("mRates", { a: Number(e.adult_rate), c: Number(e.child_rate) }) : t("mFree")}</b></span>${state}</div>
        ${e.capacity ? `<div class="bar"><i style="width:${Math.max(pct, 3)}%;background:linear-gradient(90deg,#4ade80,#15803d)"></i></div>` : ""}
        ${e.child_note && Number(e.child_rate) ? `<div class="muted" style="font-size:12.5px;margin-top:6px">${t("mChildNote", { n: esc(childNote(e.child_note)) })}</div>` : ""}
        ${Number(e.pkg_adult) ? `<div class="muted" style="font-size:12.5px">🎁 ${t("mPkg", { a: Number(e.pkg_adult), c: Number(e.pkg_child) ? t("mPkgC", { c: Number(e.pkg_child) }) : "" })}</div>` : ""}
        ${e.late_from && Number(e.late_extra) ? `<div class="muted" style="font-size:12.5px">⏰ ${t("mLate", { d: dt(e.late_from), x: Number(e.late_extra) })}</div>` : ""}
        ${notes(e) ? `<div class="info" style="margin:10px 0 0">${esc(notes(e))}</div>` : ""}
        ${e.open && left !== 0 ? `<button class="btn g" onclick="Meal.open('${e.id}')">🍽️ ${t("mBookBtn")}</button>` : ""}</div>`;
    }).join("");
  }
  function open(id) {
    const e = CATM.find((x) => x.id === id), p = CAT.profile;
    F = { e, sess: new Set(e.sessions.map((s) => s.id)), adults: 1, children: 0, name: p.name, mobile: p.mobile };
    window.scrollTo({ top: 0 }); drawForm();
  }
  function price() {   // estimate (the server calculates the final amount)
    const e = F.e, n = F.sess.size, all = n === e.sessions.length;
    let base = e.kind === "multi" && all && Number(e.pkg_adult) > 0
      ? F.adults * Number(e.pkg_adult) + F.children * (Number(e.pkg_child) > 0 ? Number(e.pkg_child) : Number(e.child_rate) * n)
      : n * (F.adults * Number(e.adult_rate) + F.children * Number(e.child_rate));
    if (e.late_from && Number(e.late_extra) && today() >= e.late_from) base += Number(e.late_extra) * (F.adults + F.children) * n;
    return base;
  }
  function step(k, d) { F[k] = Math.max(0, Math.min(20, F[k] + d)); if (F.adults + F.children < 1) F[k] = 1; drawForm(); }
  function drawForm(msg) {
    const e = F.e, b = document.getElementById("body"), multi = e.kind === "multi";
    const stepper = (k, l) => `<div class="stp"><span>${l}</span><div><button data-nobusy onclick="Meal.step('${k}',-1)">−</button><b>${F[k]}</b><button data-nobusy onclick="Meal.step('${k}',1)">+</button></div></div>`;
    b.innerHTML = `<div class="card"><button class="btn s sm" data-nobusy onclick="Meal.render()">${t("back")}</button>
      <div style="display:flex;gap:12px;align-items:center;margin:14px 0 6px"><span class="logo" style="width:46px;height:46px;font-size:24px;background:linear-gradient(135deg,#22c55e,#15803d)">${esc(e.icon)}</span><h2 style="margin:0">${esc(nm(e))}</h2></div>
      <label>${t("mChoose")}</label>
      <div id="mpSess">${e.sessions.map((s) => `<label class="cap" style="margin-top:6px;font-weight:600"><input type="checkbox" ${F.sess.has(s.id) ? "checked" : ""} ${multi ? "" : "disabled"} onchange="Meal.toggle('${s.id}',this.checked)"> ${sessTxt(s)}</label>`).join("")}</div>
      ${stepper("adults", t("mAdults"))}${stepper("children", `${t("mChildren")}${e.child_note ? ` <small class="muted">(${esc(childNote(e.child_note))})</small>` : ""}`)}
      <label>${t("mWho")}</label><input id="mpName" value="${esc(F.name)}" oninput="Meal.set('name',this.value)">
      <label>${t("mobile")}</label><input id="mpMob" type="tel" inputmode="tel" maxlength="14" placeholder="98250 12345" value="${esc(F.mobile)}" oninput="Meal.set('mobile',this.value)">
      ${rulesTxt(e)}
      ${msg ? `<p class="err">${esc(msg)}</p>` : ""}
      <div class="stick"><button class="btn g" onclick="Meal.book()">✅ ${t("mBookBtn")} · ${price() ? `₹${price()}` : t("mFree")}</button></div></div>`;
  }
  const canPaid = (ev) => ev && ev.cancel_paid === "until" && ev.cancel_until && today() <= ev.cancel_until;
  function rulesTxt(e) {
    const a = [e.cancel_paid === "until" && e.cancel_until ? t("mCanUntil", { d: dt(e.cancel_until) }) : t("mNoCanPaid")];
    if (e.unpaid_cancel_days != null) a.push(t("mAutoCan", { n: e.unpaid_cancel_days }));
    return `<p class="muted" style="font-size:12.5px;margin:10px 0 0">ℹ️ ${a.join(" ")}</p>`;
  }
  function toggle(id, on) { on ? F.sess.add(id) : F.sess.delete(id); drawForm(); }
  function set(k, v) { F[k] = v; }
  async function book() {
    if (!F.sess.size) return fieldErr("mpSess", t("meSess"));
    if (!F.name.trim()) return fieldErr("mpName", t("meName"));
    if (!MOB_OK(F.mobile)) return fieldErr("mpMob", t("meMob"));
    const { data, error } = await sb.rpc("mp_book", { p_event: F.e.id, p_sessions: [...F.sess], p_adults: F.adults, p_children: F.children, p_name: F.name.trim(), p_mobile: F.mobile });
    if (error) return drawForm(E(error));
    await load(); toast(data.status === "paid" ? "✓" : t("mDone")); go("passes");
  }
  // ---------- my passes ----------
  const passLink = (tok) => (typeof SSP !== "undefined" && SSP.publicUrl ? SSP.publicUrl("pass.html") : `${location.origin}${location.pathname.replace(/[^/]*$/, "")}pass.html`) + `?t=${tok}`;
  function qrSvg(text) { try { const q = qrcode(0, "M"); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); } catch (_) { return ""; } }
  function renderPasses() {
    const b = document.getElementById("body");
    const amtOf = (x) => Number(x.amount), pend = MYM.filter((x) => x.status === "pending" && Number(x.amount) > 0);
    const top = payCardHtml("mp", due().map((x) => ({ id: x.id, amt: amtOf(x), pay: x.pay })), "Meal") + waitingHtml(pend, amtOf);
    if (!MYM.length) return (b.innerHTML = `<div class="card empty"><div class="big">🎫</div>${t("mNoPass")}<button class="btn g" style="margin-top:16px" onclick="Meal.go('book')">🍽️ ${t("mBook")}</button></div>`);
    const grp = MYM.filter((x) => x.status === "paid" && x.token).length >= 2 ? `<button class="btn s" style="width:100%;margin-bottom:12px" onclick="Meal.group()">👥 ${t("mGroup")}</button>` : "";
    b.innerHTML = top + grp + MYM.map((x) => {
      const n = x.adults + x.children, st = { pending: ["due", t("st_pending")], paid: ["ok", t("st_paid_m")], cancelled: ["missed", t("st_cancelled_m")] }[x.status];
      const given = (i) => x.given.filter((g) => g.person_no === i).length;
      let passes = "";
      if (x.status === "paid" && x.token) {
        const cards = [`<div class="pcard fam"><div class="qr2">${qrSvg(`SSMP:${x.token}:0`)}</div><b>👨‍👩‍👧 ${t("mFamily", { n })}</b><small>${esc(x.pass_no)}</small></div>`]
          .concat(Array.from({ length: n }, (_, k) => { const i = k + 1, g = given(i);
            return `<div class="pcard ${g >= x.sessions.length ? "used" : ""}"><div class="qr2">${qrSvg(`SSMP:${x.token}:${i}`)}</div><b>${t("mPerson", { i, n, k: i <= x.adults ? t("mAdult") : t("mChild") })}</b><small>${g ? `${t("mGiven")} ${g}/${x.sessions.length}` : esc(x.pass_no)}</small></div>`; }));
        passes = `<p class="muted" style="font-size:13px;margin:10px 0 6px">${t("mShow")}</p><div class="pscroll">${cards.join("")}</div>
          <button class="btn s" onclick="Meal.saveImg('${x.id}')">⬇️ ${t("mSave")}</button>
          <a class="btn s" style="text-align:center;text-decoration:none" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(t("mWaText", { e: nm(x.event), f: `${x.block}-${x.flat}`, l: passLink(x.token) }))}">💬 ${t("mShare")}</a>`;
      } else if (x.status === "pending") passes = `<p class="info" style="margin:10px 0 0">🔒 ${t("mPayFirst")}</p>`;
      return `<div class="card" style="${x.status === "cancelled" ? "opacity:.55" : ""}"><div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start"><h3>${esc(x.event.icon)} ${esc(nm(x.event))}</h3><span class="chip ${st[0]}">${st[1]}</span></div>
        <div class="muted" style="font-size:13.5px">${t("mPassNo")} <b style="color:var(--text)">${esc(x.pass_no)}</b> · ${esc(x.name)}${x.mine === false && x.by_name ? ` · 👤 ${esc(x.by_name)}` : ""} · ${x.adults} ${t("mAdults")}${x.children ? ` + ${x.children} ${t("mChildren")}` : ""}</div>
        ${x.sessions.map((s) => `<div class="sched" style="border-color:#16a34a;background:#f0fdf4">🍴 ${sessTxt(s)}</div>`).join("")}
        <p style="margin:8px 0 0">${t("mTotal")} <b>₹${Number(x.amount)}</b>${venue(x.event) ? ` · 📍 ${esc(venue(x.event))}` : ""}</p>
        ${x.refund_status === "due" ? `<p class="info" style="margin:8px 0 0">↩️ ${t("mRefDue", { a: Number(x.amount) })}</p>` : x.refund_status === "paid" ? `<p class="muted" style="margin:8px 0 0">↩️ ${t("mRefPaid")}</p>` : ""}
        ${passes}
        ${(x.status === "pending" && x.pay?.status !== "submitted") || (x.status === "paid" && canPaid(x.event) && !x.given.length) ? `<button class="btn s" style="margin-top:12px;color:var(--red)" onclick="Meal.cancel('${x.id}')">${t("mCancel")}</button>` : ""}</div>`;
    }).join("");
  }
  async function cancel(id) {
    const x = MYM.find((y) => y.id === id) || {};
    if (!confirm(x.status === "paid" ? t("mSurePaid", { a: Number(x.amount) }) : t("mSure"))) return;
    const { error } = await sb.rpc("mp_cancel", { p_booking: id, p_note: null });
    if (error) return toast(E(error), "err");
    await load(); render();
  }
  // ---------- group QR ----------
  function group() {
    const ok = MYM.filter((x) => x.status === "paid" && x.token);
    if (ok.length < 2) return toast(t("mGroupNone"), "err");
    const d = document.createElement("div"); d.id = "mpGrp"; d.className = "ovl";
    d.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:60;display:flex;align-items:flex-end;justify-content:center";
    d.innerHTML = `<div class="card" style="width:100%;max-width:520px;max-height:88vh;overflow:auto;margin:0;border-radius:18px 18px 0 0"><h3>👥 ${t("mGroup")}</h3><p class="muted" style="font-size:13px">${t("mGroupHelp")}</p>
      ${ok.slice(0, 12).map((x) => `<label class="cap" style="font-weight:600;margin:6px 0"><input type="checkbox" class="mgS" value="${x.token}" data-n="${x.adults + x.children}" checked onchange="Meal.groupMake()"> ${esc(x.event.icon)} ${esc(x.pass_no)} · ${esc(x.name)} · ${t("mPersons", { n: x.adults + x.children })}</label>`).join("")}
      <div id="mgQ" style="text-align:center"></div><button class="btn s" style="width:100%;margin-top:10px" onclick="document.getElementById('mpGrp').remove()">${t("mClose")}</button></div>`;
    d.onclick = (ev) => { if (ev.target === d) d.remove(); };
    document.body.appendChild(d); groupMake();
  }
  function groupMake() {
    const sel = [...document.querySelectorAll(".mgS:checked")], n = sel.reduce((a, x) => a + Number(x.dataset.n), 0), box = document.getElementById("mgQ");
    if (!box) return; if (sel.length < 1) return (box.innerHTML = "");
    box.innerHTML = `<div class="qr2" style="max-width:260px;margin:12px auto 4px">${qrSvg("SSMG:" + sel.map((x) => x.value).join(","))}</div><b>${t("mGroupShow", { n })}</b>`;
  }
  // ---------- pass images (one PNG with every person's QR) ----------
  function drawQR(ctx, text, x, y, size) {
    const q = qrcode(0, "M"); q.addData(text); q.make(); const n = q.getModuleCount(), c = size / (n + 4);
    ctx.fillStyle = "#fff"; ctx.fillRect(x, y, size, size); ctx.fillStyle = "#000";
    for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) ctx.fillRect(Math.floor(x + (k + 2) * c), Math.floor(y + (r + 2) * c), Math.ceil(c), Math.ceil(c));
  }
  async function saveImg(id) {
    const x = MYM.find((y) => y.id === id); if (!x || !x.token) return;
    const n = x.adults + x.children, cards = [{ code: `SSMP:${x.token}:0`, lab: t("mFamily", { n }) }].concat(Array.from({ length: n }, (_, k) => ({ code: `SSMP:${x.token}:${k + 1}`, lab: t("mPerson", { i: k + 1, n, k: k < x.adults ? t("mAdult") : t("mChild") }) })));
    const W = 360, H = 470, cols = cards.length > 1 ? 2 : 1, rows = Math.ceil(cards.length / cols), cv = document.createElement("canvas");
    cv.width = W * cols; cv.height = H * rows + 70; const ctx = cv.getContext("2d");
    ctx.fillStyle = "#f0fdf4"; ctx.fillRect(0, 0, cv.width, cv.height); ctx.textAlign = "center"; ctx.fillStyle = "#166534";
    ctx.font = "bold 26px 'Noto Sans Gujarati', system-ui, sans-serif"; ctx.fillText(`${x.event.icon || ""} ${nm(x.event)}`, cv.width / 2, 44);
    cards.forEach((c, i) => {
      const ox = (i % cols) * W, oy = 70 + Math.floor(i / cols) * H;
      ctx.fillStyle = "#fff"; ctx.strokeStyle = "#16a34a"; ctx.lineWidth = 3; ctx.setLineDash([10, 6]); ctx.strokeRect(ox + 12, oy + 8, W - 24, H - 20); ctx.fillRect(ox + 14, oy + 10, W - 28, H - 24); ctx.setLineDash([]);
      drawQR(ctx, c.code, ox + 40, oy + 24, W - 80);
      ctx.fillStyle = "#111"; ctx.font = "bold 20px 'Noto Sans Gujarati', system-ui, sans-serif"; ctx.fillText(c.lab, ox + W / 2, oy + W - 20, W - 40);
      ctx.font = "17px system-ui, sans-serif"; ctx.fillText(`${x.block}-${x.flat} · ${x.name}`, ox + W / 2, oy + W + 8, W - 40);
      ctx.fillStyle = "#555"; ctx.font = "14px 'Noto Sans Gujarati', system-ui, sans-serif"; ctx.fillText(x.sessions.map((s) => `${dt(s.date)} ${sLabel(s)}`).join(" · "), ox + W / 2, oy + W + 34, W - 40);
      ctx.fillStyle = "#111"; ctx.font = "bold 16px monospace"; ctx.fillText(x.pass_no, ox + W / 2, oy + W + 62);
    });
    const blob = await new Promise((r) => cv.toBlob(r, "image/png")), name = `MealPass_${x.pass_no}.png`;
    try { const f = new File([blob], name, { type: "image/png" }); if (navigator.canShare && navigator.canShare({ files: [f] })) return await navigator.share({ files: [f], title: name }); } catch (e) { if (e && e.name === "AbortError") return; }
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  return { load, due, paidCount, go, render, tab: () => MT, open, step, toggle, set, book, cancel, group, groupMake, saveImg };
})();
