// Serenity Society Management — Maintenance payments for residents (pilot flats + committee; "Maintenance payments" switch)
// Dues (oldest bill first, late fee last), pay by UPI (QR / app link) and send the 12-digit UTR, or tell the Treasurer about cash / cheque / NEFT with a photo;
// yearly payment with discount inside the window; receipts and flat statement as PDF; owner can ask to change owner / rented / vacant status.
const Mp = (() => {
  Object.assign(TX.en, {
    tMp: "Maintenance", mpIntro: "Your maintenance dues, receipts and statement.", mpDue: "Amount due", mpAdv: "Advance with the society", mpClear: "No dues. Thank you! 🎉",
    mpOldest: "Oldest unpaid since {m} · {d} days", mpRate: "Monthly maintenance ₹{a} · due by the {d} of each month", mpPay: "💳 Pay now", mpBack: "‹ Back",
    mpOpen: "What is due", mpHist: "Payments & bills", mpSent: "Payments sent to the Treasurer", mpNone: "Nothing yet.",
    mpKind: { opening: "Opening balance", bill: "Maintenance bill", penalty: "Late fee", payment: "Payment", credit: "Credit", waiver: "Late fee waived", discount: "Yearly discount", reversal: "Correction", refund: "Refund / returned cheque", amenity: "Amenity charge" },
    mpSt: { pending: "Waiting for Treasurer", verified: "Confirmed", rejected: "Not confirmed", cancelled: "Withdrawn" },
    mpReceipt: "🧾 Receipt", mpStatement: "📄 Statement (PDF)", mpPayT: "Pay maintenance – {u}", mpAmt: "Amount (₹)", mpAmtInfo: "We fill in your full dues. You can pay less; it clears your oldest bill first and the late fee last.",
    mpStep1: "1. Pay by UPI", mpStep1i: "Scan the QR with any UPI app, or tap the button on this phone. Then come back here.", mpOpenUpi: "Open UPI app", mpUpiTo: "To: {n} ({u})",
    mpStep2: "2. Tell the Treasurer you paid", mpMode: "How did you pay?", mpModes: { upi: "UPI", neft: "NEFT / bank", cheque: "Cheque", cash: "Cash at office" },
    mpRef: "UPI reference (UTR)", mpRefInfo: "The 12-digit number shown in your UPI app after payment (UTR / UPI Ref. No.). It lets the Treasurer find your payment in the bank statement.",
    mpRefCq: "Cheque / NEFT reference no.", mpRefCash: "Office receipt no. (if any)", mpDate: "Date paid", mpPhoto: "Photo of receipt / cheque", mpPhotoInfo: "Needed for cash and cheque. A clear photo helps the Treasurer confirm quickly.",
    mpNote: "Note (optional)", mpSend: "Send to Treasurer", mpSending: "Sending…", mpSentOk: "Sent ✓ The Treasurer will confirm it and your receipt will come here.",
    mpReqd: "required", mpFix: "Please correct the {n} field(s) marked in red.", mpNoUpi: "The society's UPI ID is not set yet. Please pay at the office.",
    mpGw: "💳 Pay by card / net banking", mpGwInfo: "Online payment through {g}. {n}",
    mpYear: "Pay for the whole year", mpYearInfo: "Pay the rest of this financial year ({m} months) in one go between {w} and get {p}% off.", mpYearAmt: "₹{a} (you save ₹{s})", mpYearBtn: "Pay for the year",
    mpYearNote: "Includes your present dues of ₹{d}.",
    mpOcc: "Flat status", mpOccNow: "Now: {s}", mpOccS: { owner: "We (owners) live here", rented: "Rented out", vacant: "Vacant" }, mpOccAsk: "Ask committee to change", mpOccInfo: "Maintenance is ₹200 more for rented flats. The committee checks and approves the change.",
    mpOccPend: "Waiting for committee: {s}", mpOccSent: "Sent to the committee ✓",
    fMpAmt: "Enter the amount you paid.", fMpRef: "UPI reference (UTR) is the 12-digit number in your UPI app.", fMpRefCq: "Write the cheque or NEFT reference number.", fMpPhoto: "Add a photo of the receipt or cheque.", fMpDate: "Choose the date you paid (within the last 60 days).", fMpMode: "Choose how you paid.",
    mpDues: "Maintenance due ₹{a}", mpCardInfo: "Your society maintenance account. Payments clear the oldest bill first and the late fee last. Receipts and the statement are under Payments & bills.", mpPending: "{n} payment(s) waiting for the Treasurer",
  });
  Object.assign(TX.gu, {
    tMp: "મેઇન્ટેનન્સ", mpIntro: "આપના મેઇન્ટેનન્સ બાકી, રસીદો અને સ્ટેટમેન્ટ.", mpDue: "બાકી રકમ", mpAdv: "સોસાયટી પાસે એડવાન્સ", mpClear: "કોઈ બાકી નથી. આભાર! 🎉",
    mpOldest: "{m} થી બાકી · {d} દિવસ", mpRate: "માસિક મેઇન્ટેનન્સ ₹{a} · દર મહિનાની {d} તારીખ સુધી", mpPay: "💳 હમણાં ભરો", mpBack: "‹ પાછા",
    mpOpen: "શું બાકી છે", mpHist: "ચુકવણી અને બિલ", mpSent: "ખજાનચીને મોકલેલ ચુકવણી", mpNone: "હજી કંઈ નથી.",
    mpKind: { opening: "શરૂઆતી બાકી", bill: "મેઇન્ટેનન્સ બિલ", penalty: "મોડા ભરવાનો દંડ", payment: "ચુકવણી", credit: "જમા", waiver: "દંડ માફ", discount: "વાર્ષિક વળતર", reversal: "સુધારો", refund: "પરત / ચેક પાછો", amenity: "સુવિધા ચાર્જ" },
    mpSt: { pending: "ખજાનચીની રાહ", verified: "પુષ્ટિ થઈ", rejected: "પુષ્ટિ નહીં", cancelled: "પાછું ખેંચ્યું" },
    mpReceipt: "🧾 રસીદ", mpStatement: "📄 સ્ટેટમેન્ટ (PDF)", mpPayT: "મેઇન્ટેનન્સ ભરો – {u}", mpAmt: "રકમ (₹)", mpAmtInfo: "આખી બાકી રકમ ભરેલી છે. ઓછું પણ ભરી શકો; પહેલાં જૂનું બિલ અને છેલ્લે દંડ ચુકવાય.",
    mpStep1: "1. UPI થી ભરો", mpStep1i: "કોઈ પણ UPI એપથી QR સ્કેન કરો, અથવા આ ફોન પર બટન દબાવો. પછી અહીં પાછા આવો.", mpOpenUpi: "UPI એપ ખોલો", mpUpiTo: "કોને: {n} ({u})",
    mpStep2: "2. ખજાનચીને જણાવો", mpMode: "કેવી રીતે ભર્યું?", mpModes: { upi: "UPI", neft: "NEFT / બેંક", cheque: "ચેક", cash: "ઓફિસમાં રોકડ" },
    mpRef: "UPI રેફરન્સ (UTR)", mpRefInfo: "ચુકવણી પછી UPI એપમાં દેખાતો 12 આંકડાનો નંબર (UTR / UPI Ref. No.).",
    mpRefCq: "ચેક / NEFT રેફરન્સ નં.", mpRefCash: "ઓફિસ રસીદ નં. (હોય તો)", mpDate: "ભર્યાની તારીખ", mpPhoto: "રસીદ / ચેકનો ફોટો", mpPhotoInfo: "રોકડ અને ચેક માટે જરૂરી.",
    mpNote: "નોંધ (મરજિયાત)", mpSend: "ખજાનચીને મોકલો", mpSending: "મોકલાય છે…", mpSentOk: "મોકલ્યું ✓ ખજાનચી પુષ્ટિ કરશે અને રસીદ અહીં આવશે.",
    mpReqd: "જરૂરી", mpFix: "લાલ નિશાનવાળી {n} વિગત સુધારો.", mpNoUpi: "સોસાયટીનું UPI ID હજી નથી. કૃપા કરીને ઓફિસમાં ભરો.",
    mpGw: "💳 કાર્ડ / નેટ બેંકિંગથી ભરો", mpGwInfo: "{g} દ્વારા ઓનલાઇન ચુકવણી. {n}",
    mpYear: "આખા વર્ષનું ભરો", mpYearInfo: "{w} વચ્ચે આ નાણાકીય વર્ષના બાકી {m} મહિના એક સાથે ભરો અને {p}% વળતર મેળવો.", mpYearAmt: "₹{a} (₹{s} બચત)", mpYearBtn: "વર્ષનું ભરો",
    mpYearNote: "હાલની બાકી ₹{d} સાથે.",
    mpOcc: "ફ્લેટની સ્થિતિ", mpOccNow: "હાલ: {s}", mpOccS: { owner: "અમે (માલિક) રહીએ છીએ", rented: "ભાડે આપેલ", vacant: "ખાલી" }, mpOccAsk: "કમિટીને બદલવા કહો", mpOccInfo: "ભાડે આપેલ ફ્લેટનું મેઇન્ટેનન્સ ₹200 વધુ છે. કમિટી ચકાસી મંજૂર કરે.",
    mpOccPend: "કમિટીની રાહ: {s}", mpOccSent: "કમિટીને મોકલ્યું ✓",
    fMpAmt: "ભરેલી રકમ લખો.", fMpRef: "UTR એ UPI એપમાંનો 12 આંકડાનો નંબર છે.", fMpRefCq: "ચેક કે NEFT નંબર લખો.", fMpPhoto: "રસીદ કે ચેકનો ફોટો ઉમેરો.", fMpDate: "ભર્યાની તારીખ પસંદ કરો (છેલ્લા 60 દિવસમાં).", fMpMode: "કેવી રીતે ભર્યું તે પસંદ કરો.",
    mpDues: "મેઇન્ટેનન્સ બાકી ₹{a}", mpCardInfo: "આપનું સોસાયટી મેઇન્ટેનન્સ ખાતું. ચુકવણી પહેલાં જૂના બિલમાં અને છેલ્લે દંડમાં જાય. રસીદ અને સ્ટેટમેન્ટ ‘ચુકવણી અને બિલ’ માં.", mpPending: "{n} ચુકવણી ખજાનચીની રાહમાં",
  });
  let D = null, VIEW = "home", CUR = null, F = {}, ERR = {}, BUSY = false, PHOTO = null;
  const rs = (n) => Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  const today = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
  const fdate = (d) => (d ? new Date(String(d).length === 10 ? d + "T00:00:00Z" : d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: String(d).length === 10 ? "UTC" : "Asia/Kolkata" }) : "");
  const fmon = (d) => (d ? new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }) : "");
  const ord = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
  const UPI_OK = (u) => /^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(u || "");
  async function load() { try { const r = await sb.rpc("mt_res_home"); D = r.error ? null : r.data; } catch (_) { D = null; } return D; }
  const open = () => D?.pilot_ok === true;
  const units = () => D?.units || [];
  const unit = (k) => units().find((u) => u.unit === k) || units()[0];
  const pendingN = () => units().reduce((s, u) => s + (u.intimations || []).filter((i) => i.status === "pending").length, 0);
  function go(tab, k) {
    APP = "mpay"; localStorage.setItem("res_app", "mpay");
    if (k) CUR = k; if (!CUR) CUR = units()[0]?.unit;
    if (tab === "pay" || tab === "year") { const u = unit(CUR), y = u?.yearly || {}; VIEW = "pay"; ERR = {}; PHOTO = null;
      F = { mode: "upi", paid_on: today(), amount: tab === "year" ? Number(y.pay || 0) : Math.max(0, Number(u?.dues?.due || 0)) || Number(u?.rate || 0), yearly: tab === "year" }; }
    else VIEW = tab === "occ" ? "occ" : "home";
    render();
  }
  async function render() {
    clearInterval(TICK); setBack();
    if (!D) await load();
    if (!open()) { APP = "pay"; localStorage.setItem("res_app", "pay"); return openApp("pay"); }
    document.getElementById("nav").style.display = "none"; app.classList.add("noNav");
    if (!CUR) CUR = units()[0]?.unit;
    if (VIEW === "pay") return renderPayForm();
    if (VIEW === "occ") return renderOcc();
    const u = unit(CUR); if (!u) return;
    const d = u.dues || {}, open_ = d.open || [];
    app.innerHTML = `<div class="rise"><button class="btn s" onclick="openApp('pay')">${t("mpBack")}</button>
      ${units().length > 1 ? `<div class="bdchips" role="tablist" style="margin-top:10px">${units().map((x) => `<button role="tab" aria-selected="${x.unit === CUR}" class="${x.unit === CUR ? "on" : ""}" onclick="Mp.go('home','${esc(x.unit)}')">${esc(x.unit)}</button>`).join("")}</div>` : ""}
      <div style="margin-top:10px">${summary(u, true)}</div>
      ${open_.length ? `<div class="card"><h3>${t("mpOpen")}</h3>${open_.map((x) => `<div class="shrow"><span>${t("mpKind")[x.kind] || x.kind}${x.month ? " – " + fmon(x.month) : ""}<br><small class="muted">${esc(x.doc_no || "")}</small></span><b style="margin-left:auto">₹${rs(x.due)}${Number(x.due) < Number(x.amount) ? ` <small class="muted">/ ${rs(x.amount)}</small>` : ""}</b></div>`).join("")}</div>` : ""}
      ${yearCard(u)}
      ${(u.intimations || []).length ? `<div class="card"><h3>${t("mpSent")}</h3>${u.intimations.map((i) => `<div class="shrow"><span>₹${rs(i.amount)} · ${t("mpModes")[i.mode] || i.mode}${i.ref ? ` · ${esc(i.ref)}` : ""}<br><small class="muted">${fdate(i.paid_on)}${i.reason ? ` · ${esc(i.reason)}` : ""}</small></span>
          <span class="st ${i.status === "verified" ? "ok" : i.status === "rejected" ? "bad" : "warn"}" style="margin-left:auto">${t("mpSt")[i.status]}</span></div>`).join("")}</div>` : ""}
      <div class="card"><div class="row" style="justify-content:space-between;align-items:center"><h3 style="margin:0">${t("mpHist")}</h3><button class="btn s sm" id="mpStmt" onclick="Mp.statement()">${t("mpStatement")}</button></div>
        ${(u.entries || []).length ? u.entries.map((x) => `<div class="shrow"><span>${t("mpKind")[x.kind] || x.kind}${x.month && x.kind !== "payment" ? " – " + fmon(x.month) : ""}${x.reversed ? " ↩" : ""}<br><small class="muted">${fdate(x.paid_on || x.at)}${x.doc_no ? " · " + esc(x.doc_no) : ""}${x.mode ? " · " + (t("mpModes")[x.mode] || x.mode) : ""}</small></span>
          <span style="margin-left:auto;text-align:right"><b class="${Number(x.amount) < 0 ? "ok" : ""}">${Number(x.amount) < 0 ? "−" : ""}₹${rs(Math.abs(x.amount))}</b>${x.kind === "payment" && x.doc_no && !x.reversed ? `<br><button class="btn s sm" onclick="Mp.receipt('${x.id}')">${t("mpReceipt")}</button>` : ""}</span></div>`).join("") : `<p class="muted">${t("mpNone")}</p>`}</div>
      ${u.role === "owner" ? `<div class="card"><h3>${t("mpOcc")} ${UIInfo.i(t("mpOccInfo"))}</h3><p style="margin:4px 0">${t("mpOccNow", { s: t("mpOccS")[u.status === "rented" ? "rented" : u.status === "vacant" ? "vacant" : "owner"] })}</p>
        ${u.occ?.status === "pending" ? `<div class="vbav mid">${t("mpOccPend", { s: t("mpOccS")[u.occ.want] })}</div>` : `<button class="btn s sm" onclick="Mp.go('occ')">${t("mpOccAsk")}</button>`}</div>` : ""}</div>`;
  }
  function summary(u, inside) {
    const d = u.dues || {}, due = Number(d.due || 0), adv = Number(d.advance || 0);
    return `<div class="card" id="mpCard"><h3 style="margin:0">🏢 ${t("tMp")} – ${esc(u.unit)} ${UIInfo.i(t("mpCardInfo"))}</h3>
      ${due > 0 ? `<div class="bignum" style="margin-top:8px;cursor:default"><span class="l">${t("mpDue")}</span><span class="v">₹${rs(due)}</span><span class="r"><span>${d.oldest && Number(d.days) > 0 ? t("mpOldest", { m: fmon(d.oldest), d: d.days }) : ""}</span></span></div>`
        : `<p style="margin:8px 0">${t("mpClear")}</p>${adv > 0 ? `<p class="muted" style="margin:0">${t("mpAdv")}: <b>₹${rs(adv)}</b></p>` : ""}`}
      <p class="muted" style="font-size:12.5px;margin:6px 0 0">${t("mpRate", { a: rs(u.rate), d: L === "gu" ? D.due_day : ord(D.due_day) })}</p>
      ${pendingN() ? `<div class="vbav mid">${t("mpPending", { n: pendingN() })}</div>` : ""}
      <div class="row" style="gap:8px;margin-top:10px"><button class="btn" style="flex:1;min-height:46px" onclick="Mp.go('pay','${esc(u.unit)}')">${t("mpPay")}</button>${inside ? "" : `<button class="btn s" style="flex:1;min-height:46px" onclick="Mp.go('home','${esc(u.unit)}')">${t("mpHist")}</button>`}</div></div>`;
  }
  function yearCard(u) {
    const y = u.yearly || {}; if (!y.open || !y.eligible || !(Number(y.discount) > 0)) return "";
    return `<div class="card" style="border:2px solid #16a34a"><h3>🎁 ${t("mpYear")} ${UIInfo.i(t("mpYearInfo", { m: y.months, w: y.window, p: y.pct }))}</h3>
      <div style="font-size:20px;font-weight:800">${t("mpYearAmt", { a: rs(y.pay), s: rs(y.discount) })}</div>${Number(y.dues) > 0 ? `<p class="muted" style="margin:4px 0 0">${t("mpYearNote", { d: rs(y.dues) })}</p>` : ""}
      <button class="btn" style="width:100%;margin-top:10px" onclick="Mp.go('year','${esc(u.unit)}')">${t("mpYearBtn")}</button></div>`;
  }
  // ---------- pay ----------
  const er = (k) => (ERR[k] ? `<div class="ferr" role="alert">⚠ ${ERR[k]}</div>` : ""), inv = (k) => (ERR[k] ? ' class="inv" aria-invalid="true"' : "");
  function keep() { const v = (id) => document.getElementById(id)?.value; ["amount", "ref", "paid_on", "note"].forEach((k) => { const x = v("mt_" + k); if (x !== undefined) F[k] = k === "amount" ? x : x; }); }
  function setF(k, v) { keep(); F[k] = v; delete ERR[k]; if (k === "mode") { delete ERR.ref; delete ERR.photo; } renderPayForm(); }
  function upiBlock() {
    const u = unit(CUR), pc = D.pay || {}, amt = Number(F.amount || 0);
    const upi = UPI_OK(pc.upi) && amt > 0 ? `upi://pay?pa=${pc.upi}&pn=${encodeURIComponent(pc.name || "")}&am=${amt.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Maint ${u.unit}${F.yearly ? " year" : ""}`.slice(0, 40))}` : "";
    let qr = ""; if (upi) { try { const q = qrcode(0, "M"); q.addData(upi); q.make(); qr = q.createSvgTag({ cellSize: 5, margin: 2, scalable: true }); } catch (_) {} }
    return upi ? `<div class="qr2" style="max-width:220px;margin:6px auto">${qr}</div><p class="muted" style="text-align:center;font-size:12.5px;margin:0">${t("mpUpiTo", { n: esc(pc.name || ""), u: esc(pc.upi) })}</p>
          <a class="btn s" style="display:block;text-align:center;margin-top:8px" href="${upi}">📲 ${t("mpOpenUpi")} · ₹${rs(amt)}</a>` : `<p class="muted">${UPI_OK(pc.upi) ? "" : t("mpNoUpi")}</p>`;
  }
  function renderPayForm() {
    const u = unit(CUR);
    const chips = Object.entries(t("mpModes")).map(([k, l]) => `<button type="button" role="radio" aria-checked="${F.mode === k}" class="chipbtn ${F.mode === k ? "on" : ""}" onclick="Mp.setF('mode','${k}')">${l}</button>`).join("");
    const refLabel = F.mode === "upi" ? t("mpRef") : F.mode === "cash" ? t("mpRefCash") : t("mpRefCq"), refReq = F.mode !== "cash";
    app.innerHTML = `<div class="rise"><button class="btn s" onclick="Mp.go('home')">${t("mpBack")}</button>
      <div class="card" id="mt_form" style="margin-top:10px"><h3>${F.yearly ? "🎁 " + t("mpYear") : t("mpPayT", { u: esc(u.unit) })}</h3><p class="muted" style="font-size:12.5px;margin:0 0 6px"><span class="req">*</span> = ${t("mpReqd")}</p>
        ${Object.keys(ERR).length ? `<div class="vbav bad" role="alert" id="mpTop">⚠ ${t("mpFix", { n: Object.keys(ERR).length })}</div>` : ""}
        <div data-f id="mf_amount"><label for="mt_amount">${t("mpAmt")} ${UIInfo.req()} ${UIInfo.i(t("mpAmtInfo"))}</label><input id="mt_amount" type="number" inputmode="decimal" min="1" step="1" value="${esc(F.amount)}" ${F.yearly ? "readonly" : ""} oninput="Mp.amt(this.value)"${inv("amount")}>${er("amount")}</div>
        <h4 style="margin:14px 0 4px">${t("mpStep1")} ${UIInfo.i(t("mpStep1i"))}</h4>
        <div id="mpUpi">${upiBlock()}</div>
        ${D.gateway_on ? `<button class="btn s" style="width:100%;margin-top:8px" onclick="Mp.gateway()">${t("mpGw")}</button><p class="muted" style="font-size:12px;margin:4px 0 0">${t("mpGwInfo", { g: esc(D.gateway_name || ""), n: esc(D.gateway_note || "") })}</p>` : ""}
        <h4 style="margin:16px 0 4px">${t("mpStep2")}</h4>
        <div id="mf_mode"><label>${t("mpMode")} ${UIInfo.req()}</label><div class="chipsrow" role="radiogroup">${chips}</div>${er("mode")}</div>
        <div class="g2" style="margin-top:8px"><div data-f id="mf_ref"><label for="mt_ref">${refLabel} ${refReq ? UIInfo.req() : ""} ${F.mode === "upi" ? UIInfo.i(t("mpRefInfo")) : ""}</label><input id="mt_ref" maxlength="30" ${F.mode === "upi" ? 'inputmode="numeric" placeholder="e.g. 412345678901"' : ""} value="${esc(F.ref || "")}"${inv("ref")}>${er("ref")}</div>
          <div data-f id="mf_paid_on"><label for="mt_paid_on">${t("mpDate")} ${UIInfo.req()}</label><input id="mt_paid_on" type="date" max="${today()}" value="${esc(F.paid_on || "")}"${inv("paid_on")}>${er("paid_on")}</div></div>
        ${F.mode === "cash" || F.mode === "cheque" || F.mode === "neft" ? `<div data-f id="mf_photo" style="margin-top:8px"><label for="mt_photo">${t("mpPhoto")} ${F.mode !== "neft" ? UIInfo.req() : ""} ${UIInfo.i(t("mpPhotoInfo"))}</label><input id="mt_photo" type="file" accept="image/*" onchange="Mp.photo(this)"${inv("photo")}>${PHOTO ? `<small class="muted">🖼️ ${esc(PHOTO.name.slice(0, 30))}</small>` : ""}${er("photo")}</div>` : ""}
        <div data-f style="margin-top:8px"><label for="mt_note">${t("mpNote")}</label><input id="mt_note" maxlength="200" value="${esc(F.note || "")}"></div>
        <button class="btn" id="mpGo" style="width:100%;min-height:48px;margin-top:14px" onclick="Mp.send()" ${BUSY ? "disabled" : ""}>${BUSY ? t("mpSending") : t("mpSend")}</button></div></div>`;
  }
  function amt(v) { F.amount = v; const b = document.getElementById("mpUpi"); if (b) b.innerHTML = upiBlock(); }
  function photo(inp) { keep(); PHOTO = inp.files[0] || null; delete ERR.photo; renderPayForm(); }
  function showErr() { renderPayForm(); const k = Object.keys(ERR)[0]; (document.getElementById("mf_" + k) || document.getElementById("mpTop"))?.scrollIntoView({ block: "center" }); document.querySelector("#mt_form .inv")?.focus(); }
  async function send() {
    keep(); ERR = {};
    const ref = String(F.ref || "").replace(/\s/g, "");
    if (!(Number(F.amount) > 0)) ERR.amount = t("fMpAmt");
    if (!F.mode) ERR.mode = t("fMpMode");
    if (F.mode === "upi" && !/^\d{12}$/.test(ref)) ERR.ref = t("fMpRef");
    if ((F.mode === "cheque" || F.mode === "neft") && ref.length < 4) ERR.ref = t("fMpRefCq");
    if ((F.mode === "cash" || F.mode === "cheque") && !PHOTO) ERR.photo = t("fMpPhoto");
    if (!F.paid_on || F.paid_on > today()) ERR.paid_on = t("fMpDate");
    if (Object.keys(ERR).length) return showErr();
    BUSY = true; renderPayForm();
    try {
      let path = null;
      if (PHOTO) { const { data: { user } } = await sb.auth.getUser(); path = `${user.id}/${Date.now()}.jpg`;
        const up = await sb.storage.from("mpay").upload(path, await shrink(PHOTO), { contentType: "image/jpeg", upsert: false }); if (up.error) throw up.error; }
      const { error } = await sb.rpc("mt_intimate", { p: { unit: CUR, amount: Number(F.amount), mode: F.mode, ref: ref || null, paid_on: F.paid_on, photo: path, note: F.note || null, yearly: !!F.yearly } });
      BUSY = false;
      if (error) { if (error.hint === "bFields") { try { JSON.parse(error.details || "[]").forEach((x) => (ERR[x.f] = x.m)); } catch (_) {} return showErr(); } renderPayForm(); return toast(E(error), "err"); }
      toast(t("mpSentOk")); await load(); go("home");
    } catch (e) { BUSY = false; renderPayForm(); toast(E(e), "err"); }
  }
  async function gateway() {
    keep(); const { data, error } = await sb.rpc("mt_gateway_start", { p: { unit: CUR, amount: Number(F.amount) } }); if (error) return toast(E(error), "err");
    const r = await sb.functions.invoke("pay-gateway", { body: { action: "link", intimation: data.intimation } });
    if (r.error || !r.data?.url) return toast(E(r.error || { message: "Online payment could not start. Please pay by UPI." }), "err");
    location.href = r.data.url;
  }
  // ---------- owner status ----------
  function renderOcc() {
    const u = unit(CUR), now = u.status === "rented" ? "rented" : u.status === "vacant" ? "vacant" : "owner";
    app.innerHTML = `<div class="rise"><button class="btn s" onclick="Mp.go('home')">${t("mpBack")}</button>
      <div class="card" id="mt_occ" style="margin-top:10px"><h3>${t("mpOcc")} – ${esc(u.unit)} ${UIInfo.i(t("mpOccInfo"))}</h3><p>${t("mpOccNow", { s: t("mpOccS")[now] })}</p>
        <div class="chipsrow" role="radiogroup">${["owner", "rented", "vacant"].filter((k) => k !== now).map((k) => `<button type="button" role="radio" aria-checked="${F.want === k}" class="chipbtn ${F.want === k ? "on" : ""}" onclick="Mp.want('${k}')">${t("mpOccS")[k]}</button>`).join("")}</div>
        ${ERR.want ? `<div class="ferr" role="alert">⚠ ${ERR.want}</div>` : ""}
        <label for="mt_occ_note" style="margin-top:8px">${t("mpNote")}</label><input id="mt_occ_note" maxlength="200">
        <button class="btn" style="width:100%;margin-top:12px" onclick="Mp.occSend()">${t("mpOccAsk")}</button></div></div>`;
  }
  function want(k) { F.want = k; ERR = {}; renderOcc(); }
  async function occSend() {
    if (!F.want) { ERR.want = t("mpOcc"); return renderOcc(); }
    const { error } = await sb.rpc("mt_occ_request", { p: { unit: CUR, want: F.want, note: document.getElementById("mt_occ_note").value } });
    if (error) return toast(E(error), "err");
    toast(t("mpOccSent")); F.want = null; await load(); go("home");
  }
  // ---------- PDFs ----------
  const me = () => (typeof CAT !== "undefined" && CAT?.profile?.name) || "";
  function receipt(id) { const u = unit(CUR), x = (u.entries || []).find((e) => e.id === id); if (!x) return;
    AppPrint.receipt({ ...x, unit: u.unit, name: me(), balance: u.balance }); }
  function statement() { const u = unit(CUR); AppPrint.ledger({ unit: u.unit, name: me(), entries: u.entries, balance: u.balance }); }
  return { load, open, go, render, summary: (k) => { const u = units().find((x) => x.unit === k); return open() && u ? summary(u, false) : ""; }, dueOf: (k) => Number(units().find((x) => x.unit === k)?.dues?.due || 0), pendingN, setF, amt, photo, send, gateway, want, occSend, receipt, statement, _d: () => D };
})();
