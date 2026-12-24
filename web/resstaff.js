// Serenity Society Management — Daily help & services for residents (pilot flats; module switch in admin settings)
// Directory of maids, cooks, electricians, plumbers … with the society's rate card, ratings (shown after 5), attendance
// from gate entries; link a person to your flat with the services taken (and, if you pay more, the amount and reason –
// seen only by the committee); rate and review; propose a new person (the committee approves).
const Staff = (() => {
  Object.assign(TX.en, {
    stGuideT: "Need someone new for your home?", stGuide1: "Choose from the approved people below – tap the person, then “Add to my flat”.", stGuide2: "Hired someone yourself? Tap “Add a new person”, fill the details with one government ID, a live photo and the current address, and send it to the committee for approval.", stAddNew: "➕ Add a new person",
    stPhoto: "Live photo", stPhotoInfo: "Take the photo now with the camera, with the person in front of you. Pictures from the gallery are not accepted. The guard uses it to recognise the person.", stShoot: "📷 Take live photo", stReshoot: "Retake",
    stIdType: "Government ID", stIdPick: "Choose the ID type", stIdNo: "ID number", stIdInfo: "Any one government ID is needed. Only the ID type and the last 4 characters of the number are saved. The picture of the ID is seen only by the committee and you.", stIdDoc: "Photo of the ID card", stIdDocBtn: "📷 Photograph the ID", stIdFile: "📎 Choose file (photo or PDF)", stIdDocOk: "ID added ✓",
    stAddr: "Current residential address", stAddrPh: "House no., society / chawl, area, city", stAddrInfo: "Where the person lives now – needed for police verification if required.", stSending: "Sending…", stCamTitle: "Live photo", stCamCancel: "Cancel", stCamShoot: "📸 Capture", stNoCam: "Camera not available – please allow camera access for this app in the phone settings.",
    fStPhoto: "Please take a live photo of the person with the camera.", fStIdType: "Please choose the type of government ID.", fStIdNo: "The {t} number should be {f}.", fStIdDoc: "Please add a clear photo (or PDF) of the ID card.", fStAddr: "Please write the full current address – house / society, area and city (at least 15 letters).", fStBig: "The file is too large – please keep it under 5 MB.",
    tStaff: "Daily help & services", tStaffSub: "Maids, cooks, electricians, plumbers…", stIntro: "People who work in our society, with the society's rates. Add the ones who work for your flat – you then get an alert when they come in and go out.",
    stMine: "Working for my flat", stDir: "Directory", stAll: "All", stSearch: "Search name or mobile", stNone: "Nobody here yet.", stMineNone: "Nobody is linked to your flat yet. Find the person in the directory and tap “Add to my flat”.",
    stPending: "⏳ Waiting for committee approval", stRejected: "✖ Not approved by the committee", stBlack: "⛔ Not allowed by the committee", stRatings: "{n} ratings", stRatingsHidden: "Rating shown after {m} ratings ({n} so far)",
    stAttAvg: "{d} days / month on average", stWorks: "Works in {n} homes", stRates: "Society rate card", stPer: { month: "/ month", visit: "/ visit", job: "/ job", hour: "/ hour", day: "/ day" },
    stNoRates: "The committee has not set rates for this person yet.", stFlats: "Works in", stFixed: "Fixed rate", stHigher: "Higher rate",
    stFlatsInfo: "For each flat you see only whether this person is paid the society's fixed rate or more. Services, amounts and reasons are seen only by the committee.",
    stAtt: "Attendance (from gate entries)", stThis: "This month", stAvg: "Average per month", stBest: "Best month", stWeak: "Weakest month", stDays: "{n} days", stNoAtt: "No gate entries yet.",
    stAttInfo: "Counted from the guard's gate entries: a day counts once even if the person comes to several flats. The current month is not counted in the average, best or weakest month.",
    stReviews: "Reviews", stMyRating: "My rating", stRateInfo: "Only a flat this person works (or worked) for can rate. You can change your rating any time. Everyone sees the average only after {m} ratings.",
    stStars: "Stars", stComment: "Review (optional)", stSaveRating: "Save my rating", stRated: "Thank you – rating saved ✓",
    stLink: "➕ Add to my flat", stEdit: "✏️ Change services / amount", stRemove: "Remove from my flat", stSureRemove: "Remove {n} from your flat? You will stop getting gate alerts for this person.",
    stLinkT: "Add {n} to {f}", stServices: "Services this person does for your flat", stServicesInfo: "Tick the work done for your flat. The society rate for these is added up so you can compare with what you pay.",
    stRateTotal: "Society rate for these: ₹{a} / month", stPaid: "What you pay per month (₹, optional)", stPaidInfo: "Optional. Fill it only if you want to record what you pay. If it is more than the society rate, please give the reason – only the committee sees the amount and the reason.",
    stReason: "Why do you pay more than the society rate?", stReasonPh: "e.g. also works on Sundays, extra cooking for guests", stSave: "Save", stSaved: "Saved ✓", stRemoved: "Removed ✓",
    stNew: "➕ Person not in the list? Add new", stNewT: "Add a new person", stNewInfo: "The committee checks the ID, photo and address and approves new people before they appear in the directory. Until then only your flat sees them; the guard can still let them in after checking with you.",
    stName: "Full name", stMobile: "Mobile number", stWork: "Work", stNote: "Note for the committee (optional)", stSend: "Send to committee", stSent: "Sent to the committee for approval ✓", stExists: "{n} is already registered – opening the profile.",
    stBack: "‹ Back", stReqd: "Required", stFix: "Please correct the {n} field(s) marked in red.", stUnit: "Flat",
    fStServices: "Please tick at least one service.", fStPaid: "Please enter the amount in rupees (numbers only).", fStReason: "You pay ₹{p}, more than the society rate of ₹{r}. Please write the reason (at least 5 letters).",
    fStStars: "Please choose 1 to 5 stars.", fStName: "Please enter the full name (at least 2 letters).", fStMob: "Please enter a 10-digit mobile number starting with 6, 7, 8 or 9.", fStWork: "Please choose at least one type of work.",
  });
  Object.assign(TX.gu, {
    stGuideT: "ઘર માટે નવી વ્યક્તિ જોઈએ છે?", stGuide1: "નીચેની મંજૂર યાદીમાંથી પસંદ કરો – વ્યક્તિ પર ટૅપ કરીને “મારા ફ્લેટમાં ઉમેરો” દબાવો.", stGuide2: "તમે જાતે કોઈને રાખ્યા છે? “નવી વ્યક્તિ ઉમેરો” દબાવો, એક સરકારી ઓળખપત્ર, લાઇવ ફોટો અને હાલનું સરનામું ભરીને કમિટીને મંજૂરી માટે મોકલો.", stAddNew: "➕ નવી વ્યક્તિ ઉમેરો",
    stPhoto: "લાઇવ ફોટો", stPhotoInfo: "વ્યક્તિ સામે હોય ત્યારે કેમેરાથી હમણાં ફોટો લો. ગેલેરીના ફોટા ચાલશે નહીં. ગાર્ડ ઓળખવા માટે તેનો ઉપયોગ કરે છે.", stShoot: "📷 લાઇવ ફોટો લો", stReshoot: "ફરી લો",
    stIdType: "સરકારી ઓળખપત્ર", stIdPick: "ઓળખપત્રનો પ્રકાર પસંદ કરો", stIdNo: "ઓળખપત્ર નંબર", stIdInfo: "કોઈપણ એક સરકારી ઓળખપત્ર જરૂરી છે. ફક્ત પ્રકાર અને નંબરના છેલ્લા 4 અક્ષર સચવાય છે. ઓળખપત્રનો ફોટો ફક્ત કમિટી અને તમે જોઈ શકો.", stIdDoc: "ઓળખપત્રનો ફોટો", stIdDocBtn: "📷 ઓળખપત્રનો ફોટો લો", stIdFile: "📎 ફાઇલ પસંદ કરો (ફોટો કે PDF)", stIdDocOk: "ઓળખપત્ર ઉમેરાયું ✓",
    stAddr: "હાલનું રહેઠાણનું સરનામું", stAddrPh: "ઘર નં., સોસાયટી / ચાલી, વિસ્તાર, શહેર", stAddrInfo: "વ્યક્તિ હાલ ક્યાં રહે છે – જરૂર પડે તો પોલીસ વેરિફિકેશન માટે.", stSending: "મોકલાય છે…", stCamTitle: "લાઇવ ફોટો", stCamCancel: "રદ કરો", stCamShoot: "📸 ફોટો લો", stNoCam: "કેમેરા મળતો નથી – ફોનના સેટિંગમાં આ એપને કેમેરાની મંજૂરી આપો.",
    fStPhoto: "કૃપા કરીને કેમેરાથી વ્યક્તિનો લાઇવ ફોટો લો.", fStIdType: "કૃપા કરીને સરકારી ઓળખપત્રનો પ્રકાર પસંદ કરો.", fStIdNo: "{t} નંબર {f} હોવો જોઈએ.", fStIdDoc: "કૃપા કરીને ઓળખપત્રનો સ્પષ્ટ ફોટો (કે PDF) ઉમેરો.", fStAddr: "કૃપા કરીને પૂરું હાલનું સરનામું લખો – ઘર / સોસાયટી, વિસ્તાર અને શહેર (ઓછામાં ઓછા 15 અક્ષર).", fStBig: "ફાઇલ બહુ મોટી છે – 5 MB થી ઓછી રાખો.",
    tStaff: "ઘરકામ સ્ટાફ અને સેવાઓ", tStaffSub: "કામવાળા, રસોઈયા, ઇલેક્ટ્રિશિયન, પ્લમ્બર…", stIntro: "સોસાયટીમાં કામ કરતા લોકો, સોસાયટીના દર સાથે. તમારા ફ્લેટ માટે કામ કરતા લોકોને ઉમેરો – તેઓ આવે-જાય ત્યારે તમને સૂચના મળશે.",
    stMine: "મારા ફ્લેટ માટે કામ કરે છે", stDir: "યાદી", stAll: "બધા", stSearch: "નામ કે મોબાઈલ શોધો", stNone: "હજી કોઈ નથી.", stMineNone: "તમારા ફ્લેટ સાથે હજી કોઈ જોડાયેલ નથી. યાદીમાં વ્યક્તિ શોધીને “મારા ફ્લેટમાં ઉમેરો” દબાવો.",
    stPending: "⏳ કમિટીની મંજૂરીની રાહ", stRejected: "✖ કમિટીએ મંજૂર કર્યું નથી", stBlack: "⛔ કમિટીએ મનાઈ કરી છે", stRatings: "{n} રેટિંગ", stRatingsHidden: "{m} રેટિંગ પછી રેટિંગ દેખાશે (હાલ {n})",
    stAttAvg: "સરેરાશ મહિને {d} દિવસ", stWorks: "{n} ઘરમાં કામ કરે છે", stRates: "સોસાયટીના દર", stPer: { month: "/ મહિને", visit: "/ વિઝિટ", job: "/ કામ", hour: "/ કલાક", day: "/ દિવસ" },
    stNoRates: "કમિટીએ હજી આ વ્યક્તિના દર નક્કી કર્યા નથી.", stFlats: "અહીં કામ કરે છે", stFixed: "નક્કી દર", stHigher: "વધુ દર",
    stFlatsInfo: "દરેક ફ્લેટ માટે ફક્ત એટલું દેખાય છે કે સોસાયટીના નક્કી દરે કે વધુ ચૂકવાય છે. સેવાઓ, રકમ અને કારણ ફક્ત કમિટી જુએ છે.",
    stAtt: "હાજરી (ગેટ એન્ટ્રી મુજબ)", stThis: "આ મહિને", stAvg: "મહિનાની સરેરાશ", stBest: "સૌથી વધુ હાજરીનો મહિનો", stWeak: "સૌથી ઓછી હાજરીનો મહિનો", stDays: "{n} દિવસ", stNoAtt: "હજી કોઈ ગેટ એન્ટ્રી નથી.",
    stAttInfo: "ગાર્ડની ગેટ એન્ટ્રી પરથી ગણાય છે: એક દિવસમાં ઘણા ફ્લેટમાં જાય તો પણ દિવસ એક જ ગણાય. ચાલુ મહિનો સરેરાશ, સૌથી વધુ કે ઓછી હાજરીમાં ગણાતો નથી.",
    stReviews: "અભિપ્રાય", stMyRating: "મારું રેટિંગ", stRateInfo: "જે ફ્લેટ માટે આ વ્યક્તિ કામ કરે છે (કે કરતી હતી) તે જ રેટિંગ આપી શકે. તમે ગમે ત્યારે રેટિંગ બદલી શકો. {m} રેટિંગ પછી જ બધાને સરેરાશ દેખાશે.",
    stStars: "સ્ટાર", stComment: "અભિપ્રાય (જરૂરી નથી)", stSaveRating: "મારું રેટિંગ સાચવો", stRated: "આભાર – રેટિંગ સચવાયું ✓",
    stLink: "➕ મારા ફ્લેટમાં ઉમેરો", stEdit: "✏️ સેવાઓ / રકમ બદલો", stRemove: "મારા ફ્લેટમાંથી દૂર કરો", stSureRemove: "{n} ને તમારા ફ્લેટમાંથી દૂર કરવા છે? પછી આ વ્યક્તિની ગેટ સૂચના નહીં મળે.",
    stLinkT: "{n} ને {f} માં ઉમેરો", stServices: "તમારા ફ્લેટ માટે કરે છે તે સેવાઓ", stServicesInfo: "તમારા ફ્લેટ માટે થતું કામ ટિક કરો. તેનો સોસાયટી દર ઉમેરીને બતાવાશે જેથી તમે ચૂકવો છો તેની સાથે સરખાવી શકો.",
    stRateTotal: "આ સેવાઓનો સોસાયટી દર: ₹{a} / મહિને", stPaid: "તમે મહિને કેટલું ચૂકવો છો (₹, જરૂરી નથી)", stPaidInfo: "જરૂરી નથી. ચૂકવણી નોંધવી હોય તો જ ભરો. સોસાયટી દર કરતાં વધુ હોય તો કારણ લખો – રકમ અને કારણ ફક્ત કમિટી જુએ છે.",
    stReason: "સોસાયટી દર કરતાં વધુ કેમ ચૂકવો છો?", stReasonPh: "દા.ત. રવિવારે પણ આવે છે, મહેમાન માટે વધારાની રસોઈ", stSave: "સાચવો", stSaved: "સચવાયું ✓", stRemoved: "દૂર કર્યું ✓",
    stNew: "➕ યાદીમાં નથી? નવી વ્યક્તિ ઉમેરો", stNewT: "નવી વ્યક્તિ ઉમેરો", stNewInfo: "નવી વ્યક્તિ યાદીમાં દેખાય તે પહેલાં કમિટી તપાસીને મંજૂરી આપે છે. ત્યાં સુધી ફક્ત તમારો ફ્લેટ જુએ છે; ગાર્ડ પ્રવેશ આપી શકે છે.",
    stName: "પૂરું નામ", stMobile: "મોબાઈલ નંબર", stWork: "કામ", stNote: "કમિટી માટે નોંધ (જરૂરી નથી)", stSend: "કમિટીને મોકલો", stSent: "મંજૂરી માટે કમિટીને મોકલ્યું ✓", stExists: "{n} પહેલેથી નોંધાયેલ છે – પ્રોફાઇલ ખુલે છે.",
    stBack: "‹ પાછા", stReqd: "જરૂરી", stFix: "કૃપા કરીને લાલ નિશાનવાળા {n} ખાના સુધારો.", stUnit: "ફ્લેટ",
    fStServices: "કૃપા કરીને ઓછામાં ઓછી એક સેવા ટિક કરો.", fStPaid: "કૃપા કરીને રકમ રૂપિયામાં લખો (ફક્ત અંક).", fStReason: "તમે ₹{p} ચૂકવો છો, સોસાયટી દર ₹{r} કરતાં વધુ. કૃપા કરીને કારણ લખો (ઓછામાં ઓછા 5 અક્ષર).",
    fStStars: "કૃપા કરીને 1 થી 5 સ્ટાર પસંદ કરો.", fStName: "કૃપા કરીને પૂરું નામ લખો (ઓછામાં ઓછા 2 અક્ષર).", fStMob: "કૃપા કરીને 6, 7, 8 કે 9 થી શરૂ થતો 10 અંકનો મોબાઈલ નંબર લખો.", fStWork: "કૃપા કરીને ઓછામાં ઓછું એક કામ પસંદ કરો.",
  });
  let D = null, V = "home", TABX = "mine", TR = "", Q = "", CUR = null, F = null, ERR = {};
  const PH = {};
  async function load() { try { const r = await sb.rpc("staff_res_home"); D = r.error ? null : r.data; } catch (e) { D = null; } return D; }
  const open = () => D?.pilot_ok === true;
  const trName = (k) => { const x = (D?.cfg?.trades || []).find((y) => y.k === k); return x ? (L === "gu" && x.gu ? x.gu : x.name) : k; };
  const trIcon = (k) => ({ maid: "🧹", cook: "🍳", nanny: "🧸", driver: "🚗", electrician: "💡", plumber: "🔧", carpenter: "🪚", car_wash: "🚿" }[k] || "👷");
  const rs = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;
  const mon = (m) => new Date(m + "T00:00:00Z").toLocaleDateString(L === "gu" ? "gu-IN" : "en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
  const mine = () => (D?.staff || []).filter((s) => (s.mine || []).length);
  const unitOf = () => (D?.units || [])[0] || "";
  const stars = (n) => "★★★★★".slice(0, Math.round(n)) + "☆☆☆☆☆".slice(0, 5 - Math.round(n));
  const ph = (s, size = 56) => `<span class="gph stph" style="width:${size}px;height:${size}px" ${s.photo_path ? `data-sph="${esc(s.photo_path)}"` : ""}>${trIcon((s.trades || [])[0])}</span>`;
  async function photos() {
    for (const el of document.querySelectorAll("[data-sph]")) {
      const p = el.dataset.sph; if (!(p in PH)) { PH[p] = await UICam.sign(p); }
      if (PH[p]) el.innerHTML = `<img src="${PH[p]}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:inherit">`;
    }
  }
  function go(v) { V = v || "home"; APP = "staff"; localStorage.setItem("res_app", "staff"); if (V === "home") { CUR = null; F = null; } render(); window.scrollTo({ top: 0 }); }
  const badges = (s) => `${s.blacklisted ? `<span class="stbad">${t("stBlack")}</span>` : ""}${s.status === "pending" ? `<span class="stpend">${t("stPending")}</span>` : ""}${s.status === "rejected" ? `<span class="stbad">${t("stRejected")}</span>` : ""}`;
  const rateLine = (s) => s.avg_rating != null ? `<span class="strate">★ ${s.avg_rating} · ${t("stRatings", { n: s.n_ratings })}</span>` : `<span class="muted" style="font-size:12.5px">${t("stRatingsHidden", { m: D.cfg.min_ratings, n: s.n_ratings })}</span>`;
  function card(s) {
    const my = (s.mine || [])[0];
    return `<button class="stcard ${s.blacklisted ? "stblk" : ""}" onclick="Staff.profile('${s.id}')">${ph(s)}<span class="stcb"><b>${esc(s.name)}</b>
      <span class="muted" style="font-size:13px">${(s.trades || []).map((k) => `${trIcon(k)} ${esc(trName(k))}`).join(" · ")}</span>${rateLine(s)}
      <span class="muted" style="font-size:12.5px">${s.att?.avg != null ? t("stAttAvg", { d: s.att.avg }) + " · " : ""}${t("stWorks", { n: (s.flats || []).length })}</span>
      ${my ? `<span class="muted" style="font-size:12.5px">✓ ${esc(my.unit)}${my.paid != null ? ` · ${rs(my.paid)}` : ""}</span>` : ""}${badges(s)}</span><span class="stgo">›</span></button>`;
  }
  async function render() {
    clearInterval(TICK); setBack();
    if (!D) await load();
    if (!open()) { APP = "home"; localStorage.setItem("res_app", "home"); return CAT?.profile ? openApp("home") : null; }
    document.getElementById("nav").style.display = "none"; app.classList.add("noNav");
    if (V === "profile") return renderProfile();
    if (V === "link") return renderLink();
    if (V === "new") return renderNew();
    const list = TABX === "mine" ? mine() : (D.staff || []).filter((s) => (!TR || (s.trades || []).includes(TR)) && (!Q || (s.name + " " + (s.mobile || "")).toLowerCase().includes(Q.toLowerCase())));
    const trs = [...new Set((D.staff || []).flatMap((s) => s.trades || []))];
    app.innerHTML = `<div class="rise">
      <div class="card" data-keep style="background:linear-gradient(135deg,#0f766e,#155e75);color:#fff"><div style="font-size:22px;font-weight:800">🧹 ${t("tStaff")}</div><div style="opacity:.9;font-size:13.5px;margin-top:6px">${t("stIntro")}</div></div>
      <div class="sttabs" role="tablist"><button role="tab" aria-selected="${TABX === "mine"}" class="${TABX === "mine" ? "on" : ""}" onclick="Staff.tab('mine')">🏠 ${t("stMine")} (${mine().length})</button>
        <button role="tab" aria-selected="${TABX === "dir"}" class="${TABX === "dir" ? "on" : ""}" onclick="Staff.tab('dir')">📋 ${t("stDir")} (${(D.staff || []).length})</button></div>
      ${TABX === "dir" || !mine().length ? `<div class="stguide" style="margin-bottom:10px"><b>🧭 ${t("stGuideT")}</b><ol><li>${t("stGuide1")}</li><li>${t("stGuide2")}</li></ol><button class="btn" style="width:100%" onclick="Staff.newP()">${t("stAddNew")}</button></div>` : ""}
      ${TABX === "dir" ? `<div class="card" style="padding:12px"><input id="stQ" placeholder="🔍 ${t("stSearch")}" value="${esc(Q)}" oninput="Staff.search(this.value)" aria-label="${t("stSearch")}">
        <div class="stchips"><button class="${!TR ? "on" : ""}" onclick="Staff.trade('')">${t("stAll")}</button>${trs.map((k) => `<button class="${TR === k ? "on" : ""}" onclick="Staff.trade('${k}')">${trIcon(k)} ${esc(trName(k))}</button>`).join("")}</div></div>` : ""}
      <div class="card" id="stList">${list.length ? list.map(card).join("") : `<p class="muted">${TABX === "mine" ? t("stMineNone") : t("stNone")}</p>`}</div>
      ${TABX === "mine" && mine().length ? `<button class="btn s" style="width:100%" onclick="Staff.newP()">${t("stNew")}</button>` : ""}</div>`;
    photos();
  }
  function renderProfile() {
    const s = (D.staff || []).find((x) => x.id === CUR); if (!s) return go("home");
    const my = (s.mine || [])[0], a = s.att || {}, canRate = !!my || (s.flats || []).some((f) => (D.units || []).includes(f.unit));
    const mx = Math.max(1, ...(a.months || []).map((m) => m.days));
    app.innerHTML = `<div class="rise"><button class="btn s" onclick="Staff.go('home')">${t("stBack")}</button>
      <div class="card" style="margin-top:10px"><div style="display:flex;gap:12px;align-items:center">${ph(s, 72)}<div style="flex:1"><div style="font-size:20px;font-weight:800">${esc(s.name)}</div>
        <div class="muted">${(s.trades || []).map((k) => `${trIcon(k)} ${esc(trName(k))}`).join(" · ")}</div>${rateLine(s)}${badges(s)}</div></div>
        ${s.mobile ? `<a class="btn s" style="margin-top:10px;display:inline-block" href="tel:${esc(s.mobile)}">📞 ${esc(s.mobile)}</a>` : ""}${s.code ? ` <span class="muted">· Gate code <b>${esc(s.code)}</b></span>` : ""}
        ${my ? `<div class="vbav ok" style="margin-top:10px">✓ ${esc(my.unit)}${my.services?.length ? " · " + my.services.map((k) => esc((s.rates.find((r) => r.key === k) || {}).label || k)).join(", ") : ""}${my.paid != null ? ` · ${rs(my.paid)}/${L === "gu" ? "મહિને" : "month"}${my.above ? " ⬆" : ""}` : ""}</div>` : ""}
        <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">${s.blacklisted || s.status === "rejected" ? "" : `<button class="btn" onclick="Staff.link('${s.id}')">${my ? t("stEdit") : t("stLink")}</button>`}
          ${my ? `<button class="btn s" onclick="Staff.unlink('${s.id}')">${t("stRemove")}</button>` : ""}</div></div>
      <div class="card"><h2>💰 ${t("stRates")}</h2>${(s.rates || []).length ? `<table class="sttbl">${s.rates.map((r) => `<tr><td>${esc(r.label)}</td><td class="r"><b>${rs(r.rate)}</b> <span class="muted">${t("stPer")[r.unit] || ""}</span></td></tr>`).join("")}</table>` : `<p class="muted">${t("stNoRates")}</p>`}</div>
      <div class="card"><h2>🏠 ${t("stFlats")} (${(s.flats || []).length}) ${UIInfo.i(t("stFlatsInfo"))}</h2><div class="stflats">${(s.flats || []).map((f) => `<span class="${f.above ? "hi" : ""}">${esc(f.unit)} · ${f.above ? "⬆ " + t("stHigher") : "✓ " + t("stFixed")}</span>`).join("") || "–"}</div></div>
      <div class="card"><h2>📅 ${t("stAtt")} ${UIInfo.i(t("stAttInfo"))}</h2>${(a.months || []).length ? `<div class="stkpis"><div><b>${a.this_month ?? 0}</b><span>${t("stThis")}</span></div><div><b>${a.avg ?? "–"}</b><span>${t("stAvg")}</span></div>
          <div><b>${a.best ? t("stDays", { n: a.best.days }) : "–"}</b><span>${t("stBest")}${a.best ? `<br>${mon(a.best.m)}` : ""}</span></div><div><b>${a.weak ? t("stDays", { n: a.weak.days }) : "–"}</b><span>${t("stWeak")}${a.weak ? `<br>${mon(a.weak.m)}` : ""}</span></div></div>
        <div class="stbars" role="img" aria-label="${t("stAtt")}">${a.months.map((m) => `<div title="${mon(m.m)}: ${m.days}"><i style="height:${Math.round((m.days / mx) * 100)}%" class="${m.current ? "cur" : ""}"></i><span>${mon(m.m).split(" ")[0]}</span></div>`).join("")}</div>`
        : `<p class="muted">${t("stNoAtt")}</p>`}</div>
      ${canRate ? `<div class="card" id="f_rate"><h2>⭐ ${t("stMyRating")} ${UIInfo.i(t("stRateInfo", { m: D.cfg.min_ratings }))}</h2>
        <label>${t("stStars")} ${UIInfo.req()}</label><div class="ststars" role="radiogroup" aria-label="${t("stStars")}">${[1, 2, 3, 4, 5].map((n) => `<button role="radio" aria-checked="${(F?.stars || s.my_rating?.stars) === n}" class="${(F?.stars || s.my_rating?.stars || 0) >= n ? "on" : ""}" onclick="Staff.star(${n})" aria-label="${n}">★</button>`).join("")}</div>
        ${ERR.stars ? `<div class="ferr" role="alert">⚠ ${ERR.stars}</div>` : ""}
        <label for="stCm" style="margin-top:8px">${t("stComment")}</label><textarea id="stCm" rows="2" maxlength="500">${esc(F?.comment ?? s.my_rating?.comment ?? "")}</textarea>
        <button class="btn" style="margin-top:8px" onclick="Staff.rate('${s.id}')">${t("stSaveRating")}</button></div>` : ""}
      ${(s.reviews || []).length ? `<div class="card"><h2>💬 ${t("stReviews")}</h2>${s.reviews.map((r) => `<div class="strev"><span class="strate">${stars(r.stars)}</span> <span class="muted">${new Date(r.at).toLocaleDateString("en-IN")}</span><div>${esc(r.comment)}</div></div>`).join("")}</div>` : ""}</div>`;
    photos();
  }
  function link(id) {
    const s = (D.staff || []).find((x) => x.id === id), my = (s.mine || [])[0];
    F = { id, unit: my?.unit || unitOf(), services: my ? [...(my.services || [])] : [], paid: my?.paid != null ? String(my.paid) : "", reason: my?.reason || "", tried: false };
    ERR = {}; V = "link"; render(); window.scrollTo({ top: 0 });
  }
  const tot = (s) => (s.rates || []).filter((r) => r.unit === "month" && F.services.includes(r.key)).reduce((a, r) => a + Number(r.rate), 0);
  function vLink(s) {
    const e = {}, t0 = tot(s), p = F.paid.trim();
    if ((s.rates || []).length && !F.services.length) e.services = t("fStServices");
    if (p && !/^\d+(\.\d{1,2})?$/.test(p)) e.paid = t("fStPaid");
    else if (p && t0 > 0 && Number(p) > t0 && F.reason.trim().length < 5) e.reason = t("fStReason", { p: Number(p).toLocaleString("en-IN"), r: t0.toLocaleString("en-IN") });
    return e;
  }
  function grab() { for (const k of ["paid", "reason", "unit"]) { const el = document.getElementById("stf_" + k); if (el) F[k] = el.value; } }
  function renderLink() {
    const s = (D.staff || []).find((x) => x.id === F.id); if (!s) return go("home");
    if (F.tried) ERR = vLink(s);
    const t0 = tot(s), above = F.paid && t0 > 0 && Number(F.paid) > t0;
    const er = (k) => (ERR[k] ? `<div class="ferr" id="err_${k}" role="alert">⚠ ${ERR[k]}</div>` : "");
    const inv = (k) => (ERR[k] ? ` class="inv" aria-invalid="true" aria-describedby="err_${k}"` : "");
    app.innerHTML = `<div class="rise"><button class="btn s" onclick="Staff.profile('${s.id}')">${t("stBack")}</button>
      <div class="card" style="margin-top:10px"><h2>${t("stLinkT", { n: esc(s.name), f: esc(F.unit) })}</h2><p class="muted" style="font-size:12.5px;margin:0 0 6px"><span class="req">*</span> = ${t("stReqd")}</p>
        ${Object.keys(ERR).length ? `<div class="vbav bad" role="alert">⚠ ${t("stFix", { n: Object.keys(ERR).length })}</div>` : ""}
        ${(D.units || []).length > 1 ? `<label for="stf_unit">${t("stUnit")} ${UIInfo.req()}</label><select id="stf_unit">${D.units.map((u) => `<option ${u === F.unit ? "selected" : ""}>${esc(u)}</option>`).join("")}</select>` : ""}
        ${(s.rates || []).length ? `<div id="f_services" style="margin-top:10px"><label>${t("stServices")} ${UIInfo.req()} ${UIInfo.i(t("stServicesInfo"))}</label>
          <div class="stsvc ${ERR.services ? "inv" : ""}">${s.rates.map((r) => `<label><input type="checkbox" ${F.services.includes(r.key) ? "checked" : ""} onchange="Staff.svc('${r.key}',this.checked)"> <span>${esc(r.label)}</span><b>${rs(r.rate)} <span class="muted">${t("stPer")[r.unit] || ""}</span></b></label>`).join("")}</div>${er("services")}
          <div class="muted" style="margin-top:6px">${t("stRateTotal", { a: t0.toLocaleString("en-IN") })}</div></div>` : `<p class="muted">${t("stNoRates")}</p>`}
        <div id="f_paid" style="margin-top:12px"><label for="stf_paid">${t("stPaid")} ${UIInfo.i(t("stPaidInfo"))}</label><input id="stf_paid" inputmode="decimal" value="${esc(F.paid)}"${inv("paid")} oninput="Staff.paidIn(this.value)">${er("paid")}</div>
        <div id="f_reason" style="margin-top:12px;${above ? "" : "display:none"}"><label for="stf_reason">${t("stReason")} ${UIInfo.req()}</label><textarea id="stf_reason" rows="2" maxlength="300" placeholder="${esc(t("stReasonPh"))}"${inv("reason")}>${esc(F.reason)}</textarea>${er("reason")}</div>
        <button class="btn" id="stGo" style="width:100%;margin-top:14px" onclick="Staff.saveLink()">${t("stSave")}</button></div></div>`;
  }
  function paidIn(v) { F.paid = v; const s = (D.staff || []).find((x) => x.id === F.id), t0 = tot(s); const box = document.getElementById("f_reason"); if (box) box.style.display = v && t0 > 0 && Number(v) > t0 ? "" : "none"; }
  function svc(k, on) { grab(); F.services = on ? [...new Set([...F.services, k])] : F.services.filter((x) => x !== k); renderLink(); }
  async function saveLink() {
    grab(); F.tried = true; const s = (D.staff || []).find((x) => x.id === F.id); ERR = vLink(s);
    if (Object.keys(ERR).length) { renderLink(); toast(t("stFix", { n: Object.keys(ERR).length }), "err"); document.querySelector(".ferr")?.closest("[id^=f_]")?.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
    const [block, flat] = F.unit.split("-"); const b = document.getElementById("stGo"); if (b) b.disabled = true;
    const { error } = await sb.rpc("staff_res_link", { p: { block, flat, staff_id: F.id, services: F.services, paid: F.paid.trim(), reason: F.reason.trim() } });
    if (b) b.disabled = false;
    if (error) return toast(E(error), "err");
    toast(t("stSaved")); const id = F.id; F = null; ERR = {}; await load(); profile(id);
  }
  async function unlink(id) {
    const s = (D.staff || []).find((x) => x.id === id), my = (s.mine || [])[0]; if (!my || !confirm(t("stSureRemove", { n: s.name }))) return;
    const [block, flat] = my.unit.split("-"); const { error } = await sb.rpc("staff_res_unlink", { p_staff: id, p_block: block, p_flat: flat });
    if (error) return toast(E(error), "err"); toast(t("stRemoved")); await load(); profile(id);
  }
  function star(n) { const c = document.getElementById("stCm"); F = { ...(F || {}), stars: n, comment: c ? c.value : F?.comment }; ERR = {}; renderProfile(); }
  async function rate(id) {
    const s = (D.staff || []).find((x) => x.id === id), n = F?.stars || s.my_rating?.stars, c = document.getElementById("stCm")?.value || "";
    if (!n) { ERR = { stars: t("fStStars") }; F = { ...(F || {}), comment: c }; renderProfile(); document.getElementById("f_rate")?.scrollIntoView({ block: "center" }); return toast(t("fStStars"), "err"); }
    const { error } = await sb.rpc("staff_rate", { p_staff: id, p_stars: n, p_comment: c }); if (error) return toast(E(error), "err");
    toast(t("stRated")); F = null; await load(); profile(id);
  }
  function newP() { F = { name: "", mobile: "", trades: [], note: "", unit: unitOf(), tried: false, isNew: true, id_type: "", id_number: "", address: "", photo: null, photoUrl: "", iddoc: null, iddocName: "", iddocUrl: "" }; ERR = {}; V = "new"; APP = "staff"; localStorage.setItem("res_app", "staff"); render(); window.scrollTo({ top: 0 }); }
  function vNew() {
    const e = {}; if (F.name.trim().length < 2) e.name = t("fStName");
    if (!/^[6-9][0-9]{9}$/.test(F.mobile.replace(/^(\+?91)|[^0-9]/g, ""))) e.mobile = t("fStMob");
    if (!F.trades.length) e.trades = t("fStWork");
    if (!F.photo) e.photo = t("fStPhoto");
    const it = UICam.ID_TYPES.find((x) => x[0] === F.id_type);
    if (!it) e.id_type = t("fStIdType"); else if (!it[3].test(UICam.idNorm(F.id_number))) e.id_number = t("fStIdNo", { t: L === "gu" ? it[2] : it[1], f: L === "gu" ? it[5] : it[4] });
    if (!F.iddoc) e.iddoc = t("fStIdDoc"); else if (F.iddoc.size > 5242880) e.iddoc = t("fStBig");
    if (F.address.trim().replace(/\s+/g, " ").length < 15) e.address = t("fStAddr");
    return e;
  }
  function grabN() { for (const k of ["name", "mobile", "note", "unit", "id_type", "id_number", "address"]) { const el = document.getElementById("stn_" + k); if (el) F[k] = el.value; } }
  function renderNew() {
    if (F.tried) ERR = vNew();
    const er = (k) => (ERR[k] ? `<div class="ferr" id="err_${k}" role="alert">⚠ ${ERR[k]}</div>` : "");
    const inv = (k) => (ERR[k] ? ` class="inv" aria-invalid="true" aria-describedby="err_${k}"` : "");
    app.innerHTML = `<div class="rise"><button class="btn s" onclick="Staff.go('home')">${t("stBack")}</button>
      <div class="card" style="margin-top:10px"><h2>${t("stNewT")} ${UIInfo.i(t("stNewInfo"))}</h2><p class="muted" style="font-size:12.5px;margin:0 0 6px"><span class="req">*</span> = ${t("stReqd")}</p>
        ${Object.keys(ERR).length ? `<div class="vbav bad" role="alert">⚠ ${t("stFix", { n: Object.keys(ERR).length })}</div>` : ""}
        <div id="f_name"><label for="stn_name">${t("stName")} ${UIInfo.req()}</label><input id="stn_name" maxlength="80" value="${esc(F.name)}"${inv("name")}>${er("name")}</div>
        <div id="f_mobile" style="margin-top:10px"><label for="stn_mobile">${t("stMobile")} ${UIInfo.req()}</label><input id="stn_mobile" inputmode="tel" maxlength="16" value="${esc(F.mobile)}"${inv("mobile")}>${er("mobile")}</div>
        <div id="f_trades" style="margin-top:10px"><label>${t("stWork")} ${UIInfo.req()}</label><div class="stchips ${ERR.trades ? "inv" : ""}">${(D.cfg.trades || []).map((x) => `<button type="button" class="${F.trades.includes(x.k) ? "on" : ""}" aria-pressed="${F.trades.includes(x.k)}" onclick="Staff.work('${x.k}')">${trIcon(x.k)} ${esc(L === "gu" && x.gu ? x.gu : x.name)}</button>`).join("")}</div>${er("trades")}</div>
        <div id="f_photo" style="margin-top:12px"><label>${t("stPhoto")} ${UIInfo.req()} ${UIInfo.i(t("stPhotoInfo"))}</label>
          <div class="stshot ${ERR.photo ? "inv" : ""}">${F.photoUrl ? `<img src="${F.photoUrl}" alt="">` : ""}<button type="button" class="btn s" onclick="Staff.shoot()">${F.photo ? t("stReshoot") : t("stShoot")}</button></div>${er("photo")}</div>
        <div id="f_id_type" style="margin-top:12px"><label for="stn_id_type">${t("stIdType")} ${UIInfo.req()} ${UIInfo.i(t("stIdInfo"))}</label>
          <select id="stn_id_type"${inv("id_type")} onchange="Staff.idType(this.value)"><option value="">${t("stIdPick")}</option>${UICam.ID_TYPES.map((x) => `<option value="${x[0]}" ${F.id_type === x[0] ? "selected" : ""}>${L === "gu" ? x[2] : x[1]}</option>`).join("")}</select>${er("id_type")}</div>
        <div id="f_id_number" style="margin-top:10px"><label for="stn_id_number">${t("stIdNo")} ${UIInfo.req()}</label><input id="stn_id_number" autocomplete="off" maxlength="24" style="text-transform:uppercase" value="${esc(F.id_number)}" placeholder="${esc((UICam.ID_TYPES.find((x) => x[0] === F.id_type) || [])[L === "gu" ? 5 : 4] || "")}"${inv("id_number")}>${er("id_number")}</div>
        <div id="f_iddoc" style="margin-top:10px"><label>${t("stIdDoc")} ${UIInfo.req()}</label>
          <div class="stshot ${ERR.iddoc ? "inv" : ""}">${F.iddocUrl ? `<img src="${F.iddocUrl}" alt="">` : F.iddoc ? `<span class="vbav ok">📄 ${esc(F.iddocName)} · ${t("stIdDocOk")}</span>` : ""}
            <button type="button" class="btn s" onclick="Staff.shootId()">${t("stIdDocBtn")}</button><label class="btn s" style="margin:0">${t("stIdFile")}<input type="file" accept="image/*,application/pdf" style="display:none" onchange="Staff.idFile(this)"></label></div>${er("iddoc")}</div>
        <div id="f_address" style="margin-top:10px"><label for="stn_address">${t("stAddr")} ${UIInfo.req()} ${UIInfo.i(t("stAddrInfo"))}</label><textarea id="stn_address" rows="2" maxlength="300" placeholder="${esc(t("stAddrPh"))}"${inv("address")}>${esc(F.address)}</textarea>${er("address")}</div>
        ${(D.units || []).length > 1 ? `<label for="stn_unit" style="margin-top:10px">${t("stUnit")} ${UIInfo.req()}</label><select id="stn_unit">${D.units.map((u) => `<option ${u === F.unit ? "selected" : ""}>${esc(u)}</option>`).join("")}</select>` : ""}
        <label for="stn_note" style="margin-top:10px">${t("stNote")}</label><textarea id="stn_note" rows="2" maxlength="300">${esc(F.note)}</textarea>
        <button class="btn" id="stnGo" style="width:100%;margin-top:14px" onclick="Staff.sendNew()">${t("stSend")}</button></div></div>`;
  }
  const cam = () => ({ title: t("stCamTitle"), cancel: t("stCamCancel"), shoot: t("stCamShoot"), noCam: t("stNoCam") });
  async function shoot() { grabN(); const b = await UICam.live({ facing: "environment", ...cam() }); if (b) { F.photo = b; F.photoUrl = URL.createObjectURL(b); } renderNew(); }
  async function shootId() { grabN(); const b = await UICam.live({ facing: "environment", ...cam(), title: t("stIdDoc") }); if (b) { F.iddoc = b; F.iddocName = "ID.jpg"; F.iddocUrl = URL.createObjectURL(b); } renderNew(); }
  async function idFile(inp) {
    grabN(); const f = inp.files?.[0]; if (!f) return;
    if (f.type === "application/pdf") { F.iddoc = f; F.iddocName = f.name; F.iddocUrl = ""; }
    else { const b = await UICam.shrink(f, 1600, 0.8); F.iddoc = b || f; F.iddocName = f.name; F.iddocUrl = URL.createObjectURL(F.iddoc); }
    renderNew();
  }
  function idType(v) { grabN(); F.id_type = v; renderNew(); }
  function work(k) { grabN(); F.trades = F.trades.includes(k) ? F.trades.filter((x) => x !== k) : [...F.trades, k]; renderNew(); }
  async function sendNew() {
    grabN(); F.tried = true; ERR = vNew();
    if (Object.keys(ERR).length) { renderNew(); toast(t("stFix", { n: Object.keys(ERR).length }), "err"); document.querySelector(".ferr")?.closest("[id^=f_]")?.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
    const [block, flat] = F.unit.split("-"); const b = document.getElementById("stnGo"); if (b) b.disabled = true;
    if (b) b.textContent = t("stSending");
    let ph, idp;
    try { ph = "staff:" + await UICam.upload("photo", F.photo); idp = await UICam.upload("id", F.iddoc, F.iddoc.type === "application/pdf" ? "pdf" : "jpg"); }
    catch (e) { if (b) { b.disabled = false; b.textContent = t("stSend"); } return toast(e.message, "err"); }
    const { data, error } = await sb.rpc("staff_res_add", { p: { block, flat, name: F.name.trim(), mobile: F.mobile, trades: F.trades, note: F.note.trim(), id_type: F.id_type, id_number: UICam.idNorm(F.id_number), id_doc_path: idp, photo_path: ph, address: F.address.trim() } });
    if (b) { b.disabled = false; b.textContent = t("stSend"); }
    if (error) { const k = { stPhoto: "photo", stIdType: "id_type", stIdNo: "id_number", stIdDoc: "iddoc", stAddr: "address", stName: "name", stMobile: "mobile", stTrade: "trades" }[error.hint]; if (k) { ERR = { [k]: E(error) }; F.tried = false; renderNew(); document.getElementById("f_" + k)?.scrollIntoView({ block: "center" }); } return toast(E(error), "err"); }
    F = null; ERR = {}; await load();
    if (data.exists) { toast(t("stExists", { n: data.name })); return profile(data.id); }
    toast(t("stSent")); TABX = "mine"; go("home");
  }
  function profile(id) { CUR = id; if (F && !F.stars) F = null; ERR = {}; V = "profile"; APP = "staff"; render(); window.scrollTo({ top: 0 }); }
  const tab = (x) => { TABX = x; render(); };
  const trade = (k) => { TR = k; render(); };
  let qt = null; const search = (v) => { Q = v; clearTimeout(qt); qt = setTimeout(() => { const pos = document.getElementById("stQ")?.selectionStart; render(); const q = document.getElementById("stQ"); if (q) { q.focus(); q.setSelectionRange(pos, pos); } }, 250); };
  const byId = (id) => (D?.staff || []).find((x) => x.id === id);
  return { load, open, go, render, profile, link, svc, paidIn, saveLink, unlink, star, rate, newP, work, sendNew, shoot, shootId, idFile, idType, tab, trade, search, byId };
})();
