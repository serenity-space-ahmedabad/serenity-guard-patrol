// Serenity Society Management — Applications for residents: one place for NOC, Hall booking and EV charging (pilot flats only)
// NOC: apply for the society's No Objection Certificate to sell, let out or transfer a flat / shop – dues check, documents,
// joint declarations; follow the committee's decision; print the form and the NOC (English / Hindi / Gujarati).
const Apps = (() => {
  Object.assign(TX.en, {
    tApps: "Applications", tAppsSub: "NOC, function booking, EV charger", apIntro: "Apply to the committee and follow your applications. Every application gets an inward number; the committee's letter gets an outward number.",
    apIn: "Inward", apOut: "Outward", apPrint: "Print / PDF", apPrintL: "Print form & letter / PDF", apOpen: "{n} waiting", apBack: "{n} sent back", apNone: "No applications yet",
    apNocSub: "To sell, let out or transfer your flat / shop", apVbSub: "Book a common place for your function", apEvSub: "Register your EV charger",
  });
  Object.assign(TX.gu, {
    tApps: "અરજીઓ", tAppsSub: "NOC, પ્રસંગ બુકિંગ, EV ચાર્જર", apIntro: "કમિટીને અરજી કરો અને તેની સ્થિતિ જુઓ. દરેક અરજીને આવક (ઇનવર્ડ) નંબર મળે છે; કમિટીના પત્રને જાવક (આઉટવર્ડ) નંબર મળે છે.",
    apIn: "આવક", apOut: "જાવક", apPrint: "છાપો / PDF", apPrintL: "ફોર્મ અને પત્ર છાપો / PDF", apOpen: "{n} રાહમાં", apBack: "{n} સુધારા માટે પાછી", apNone: "હજી કોઈ અરજી નથી",
    apNocSub: "ફ્લેટ / દુકાન વેચવા, ભાડે આપવા કે તબદીલી માટે", apVbSub: "તમારા પ્રસંગ માટે કોમન જગ્યા બુક કરો", apEvSub: "તમારું EV ચાર્જર નોંધાવો",
  });
  const mods = () => [
    typeof Noc !== "undefined" && Noc.open() && { k: "noc", icon: "📄", name: t("tNoc"), sub: t("apNocSub"), c1: "#0e7490", c2: "#1e3a8a", m: Noc },
    typeof Vb !== "undefined" && Vb.open() && { k: "vb", icon: "🏛️", name: t("tVb"), sub: t("apVbSub"), c1: "#7c3aed", c2: "#9d174d", m: Vb },
    typeof Evc !== "undefined" && Evc.open() && { k: "evc", icon: "🔌", name: t("tEvc"), sub: t("apEvSub"), c1: "#059669", c2: "#065f46", m: Evc },
  ].filter(Boolean);
  const open = () => mods().length > 0;
  const sentBack = () => mods().reduce((n, x) => n + (x.m.sentBack ? x.m.sentBack().length : 0), 0);
  function go() { APP = "apps"; localStorage.setItem("res_app", "apps"); render(); window.scrollTo({ top: 0 }); }
  function render() {
    clearInterval(TICK); setBack();
    const ms = mods();
    if (!ms.length) { APP = "home"; localStorage.setItem("res_app", "home"); return CAT?.profile ? openApp("home") : null; }
    document.getElementById("nav").style.display = "none"; app.classList.add("noNav");
    app.innerHTML = `<div class="rise">
      <div class="card" data-keep style="background:linear-gradient(135deg,#0f172a,#1e3a8a);color:#fff"><div style="font-size:22px;font-weight:800">📝 ${t("tApps")}</div>
        <div style="opacity:.85;font-size:13.5px;margin-top:4px">${t("apIntro")}</div></div>
      <div class="tiles aptiles">${ms.map((x) => { const b = x.m.sentBack ? x.m.sentBack().length : 0, w = x.m.openCount ? x.m.openCount() : 0;
        return `<button class="tile" onclick="openApp('${x.k}')" style="--g1:${x.c1};--g2:${x.c2}"><span class="ti">${x.icon}</span><span class="tn">${x.name}</span><span class="ts">${x.sub}</span>
          ${b ? `<span class="tb due">↩️ ${t("apBack", { n: b })}</span>` : w ? `<span class="tb">⏳ ${t("apOpen", { n: w })}</span>` : ""}</button>`; }).join("")}</div></div>`;
  }
  return { open, go, render, sentBack };
})();

const Noc = (() => {
  Object.assign(TX.en, {
    tNoc: "NOC", nocTitle: "No Objection Certificate (NOC)", nocWhy: "The society's NOC is needed before you sell, let out or transfer your flat or shop (society rules 1.3 and 1.4). The committee issues it after checking dues and documents.",
    nocSteps: "1. Fill the form with the details of the purchaser / tenant · 2. Attach documents · 3. Accept the declarations · 4. Committee checks dues and documents · 5. NOC issued with an outward number, valid {n} days.",
    nocApply: "➕ Apply for NOC", nocMine: "My NOC applications", nocNone: "No NOC applications for your flat yet.", nocOpenOne: "You already have an application waiting – edit it instead of starting a new one.",
    nocForm: "NOC application", nocUnit: "Flat / shop", nocTxn: "What is the NOC for?", tx_sale: "🏷️ Sale", tx_rent: "🔑 Letting out on rent", tx_gift: "🎁 Transfer – gift / family", tx_other: "✳️ Other", nocTxnOther: "Describe the transaction",
    nocDues: "Maintenance dues", nocDuesOk: "✅ No maintenance pending (as per the {m} statement).", nocDuesBad: "⚠ Maintenance pending: ₹{a} as per the {m} statement{d}. The NOC can be issued only after the dues are cleared – please pay through the society's billing app. The treasurer confirms before the NOC is issued.",
    nocDuesDays: ", {n} days overdue", nocDuesNone: "ℹ Your maintenance record was not found in the latest statement – the treasurer will confirm your dues.",
    nocOwner: "Owner / applicant (existing member)", nocInc: "Purchaser / tenant (incoming party)", nocName: "Full name", nocMob: "Mobile number", nocEmail: "Email (optional)", nocCo: "Co-owners (optional)", nocShare: "Share certificate number (optional)",
    nocNewAddr: "Your address after the sale (optional)", nocAddr: "Present address", nocOcc: "Occupation", nocWork: "Employer / business (optional)", nocNative: "Native place (optional)",
    nocRel: "Religion (optional – only for the Ashant Dhara check)", nocComing: "Coming to stay as", ca_family: "👨‍👩‍👧 Family", ca_bachelor: "🧑 Bachelor", ca_live_in: "💑 Live-in", ca_other: "✳️ Other", nocComingOther: "Who will stay?",
    nocBachelorRule: "Rule 1.4: a flat can be let only to a joint or nuclear family – not to bachelors.", nocAdults: "Adults", nocKids: "Children", nocMembers: "Names of family members and relation (optional)", nocMembersPh: "e.g. Ravi (self), Riya (wife), Kabir (son, 6)",
    nocBiz: "Business that will run in the shop", nocBizPh: "e.g. medical store", nocPeriod: "Tenancy period", nocFrom: "From", nocTo: "To", nocDeal: "Expected date of sale / transfer (optional)",
    nocAsh: "Ashant Dhara (Disturbed Areas Act) permission", as_na: "Not applicable", as_obtained: "Obtained from the Collector", as_applied: "Applied for", nocAshNote: "Ashant Dhara reference (optional)",
    nocAshHelp: "Where the area is notified under the Ashant Dhara Act, the Collector's permission is needed for the transfer. The society NOC does not replace it.",
    nocDocs: "Documents", nocDocsHelp: "Photo or PDF, up to 5 MB each. Drafts are fine (e.g. unsigned agreement).", nocAttach: "📎 Attach", nocMore: "More documents (optional)", nocUploading: "Uploading documents…", nocTooBig: "This file is larger than 5 MB.",
    dk_deed: "Sale deed / agreement to sell", dk_rent: "Rent agreement", dk_id_owner: "ID & address proof of owner", dk_id_in: "ID & address proof of purchaser / tenant", dk_share: "Share certificate",
    dk_receipt: "Latest maintenance receipt", dk_ashant: "Ashant Dhara / Collector permission", dk_police: "Police verification", dk_photo: "Photo of purchaser / tenant", dk_other: "Other document",
    nocDecl: "Declarations", nocDeclIntro: "We, the owner and the purchaser / tenant, jointly declare that:",
    nocD1: "Ashant Dhara: we will obtain the Collector's permission where the Act applies, and follow the latest rules and amendments under it.",
    nocD2: "The flat will be used only to live in, and the shop only for a lawful business. No paying-guest (PG), hostel or commercial lodging, and nothing illegal, hazardous or disturbing.",
    nocD3: "The purchaser / tenant will follow the society's byelaws and rules (Suchi Patrak 1 and 2) and pay maintenance on time.",
    nocD4: "All dues of the unit are / will be cleared; the NOC is issued only after that.",
    nocD5: "The NOC covers society matters only – it is not proof of title. For letting out, the rent agreement and police verification will be given to the society within 7 days.",
    nocD6: "All the information is true. The society may cancel the NOC if anything is found false.",
    nocDeclOk: "We accept these declarations", nocSubmit: "Send to committee", nocResubmit: "Resubmit to committee", nocSent: "Sent to the committee ✓", nocEdit: "✏️ Edit and resubmit", nocWithdraw: "Withdraw", nocSureW: "Withdraw this NOC application?",
    nocNote: "Committee note", nocValid: "Valid until {d}", nocFee: "Transfer fee ₹{a}", nocApp: "NOC #{n}", nocHist: "History", nocBack: "‹ Back", nocReqd: "Required", nocFix: "Please correct the {n} field(s) marked in red.",
    nocAction: "Action needed: make the changes and resubmit", nocFixNow: "✏️ Edit and resubmit now", nocSentBanner: "{n} NOC application(s) sent back by the committee – please make the changes and resubmit.",
    nocStsubmitted: "Waiting for committee", nocStchanges: "Sent back for changes", nocStapproved: "NOC issued", nocStrejected: "Not granted", nocStwithdrawn: "Withdrawn", nocAcresubmitted: "Resubmitted",
    fNocTxn: "Please choose what the NOC is for.", fNocOther: "Please describe the transaction (at least 3 letters).", fNocName: "Please enter the full name (at least 3 letters).", fNocMob: "Please enter a 10-digit mobile number starting with 6, 7, 8 or 9.",
    fNocEmail: "Please check the email address.", fNocAddr: "Please enter the present address (at least 5 letters).", fNocOcc: "Please enter the occupation.", fNocComing: "Please choose who is coming to stay.",
    fNocComingOther: "Please describe who will stay (at least 3 letters).", fNocAdults: "Please enter the number of adults (1 to 20).", fNocKids: "Please check the number of children (0 to 20).", fNocBiz: "Please write the business (at least 3 letters).",
    fNocFrom: "Please choose the start date.", fNocTo: "Please choose the end date.", fNocOrder: "The end date must be after the start date.", fNocPast: "The start date is more than a month ago – apply before letting out.", fNocLong: "At most 5 years.",
    fNocAsh: "Please answer the Ashant Dhara question.", fNocDoc: "Please attach this document.", fNocDecl: "Please tick to accept the declarations.",
  });
  Object.assign(TX.gu, {
    tNoc: "NOC", nocTitle: "ના-વાંધા પ્રમાણપત્ર (NOC)", nocWhy: "ફ્લેટ કે દુકાન વેચતા, ભાડે આપતા કે તબદીલી કરતા પહેલાં સોસાયટીનું NOC જરૂરી છે (નિયમ 1.3 અને 1.4). લેણાં અને દસ્તાવેજો તપાસ્યા પછી કમિટી NOC આપે છે.",
    nocSteps: "1. ખરીદનાર / ભાડૂઆતની વિગત સાથે ફોર્મ ભરો · 2. દસ્તાવેજો જોડો · 3. ઘોષણાઓ સ્વીકારો · 4. કમિટી લેણાં અને દસ્તાવેજો તપાસશે · 5. જાવક નંબર સાથે NOC મળશે, {n} દિવસ માન્ય.",
    nocApply: "➕ NOC માટે અરજી કરો", nocMine: "મારી NOC અરજીઓ", nocNone: "તમારા ફ્લેટની હજી કોઈ NOC અરજી નથી.", nocOpenOne: "તમારી એક અરજી રાહમાં છે – નવી અરજીને બદલે તેમાં સુધારો કરો.",
    nocForm: "NOC અરજી", nocUnit: "ફ્લેટ / દુકાન", nocTxn: "NOC શા માટે?", tx_sale: "🏷️ વેચાણ", tx_rent: "🔑 ભાડે આપવું", tx_gift: "🎁 તબદીલી – ભેટ / કુટુંબ", tx_other: "✳️ અન્ય", nocTxnOther: "વ્યવહારનું વર્ણન",
    nocDues: "મેઈન્ટેનન્સ લેણાં", nocDuesOk: "✅ કોઈ મેઈન્ટેનન્સ બાકી નથી ({m} ના પત્રક મુજબ).", nocDuesBad: "⚠ મેઈન્ટેનન્સ બાકી: ₹{a} ({m} ના પત્રક મુજબ{d}). લેણાં ચૂકતે થયા પછી જ NOC મળી શકશે – કૃપા કરીને સોસાયટીની બિલિંગ એપ પર ભરો. NOC પહેલાં ટ્રેઝરર ખરાઈ કરશે.",
    nocDuesDays: ", {n} દિવસ મોડું", nocDuesNone: "ℹ છેલ્લા પત્રકમાં તમારું મેઈન્ટેનન્સ રેકોર્ડ મળ્યું નથી – ટ્રેઝરર લેણાંની ખરાઈ કરશે.",
    nocOwner: "માલિક / અરજદાર (હાલના સભ્ય)", nocInc: "ખરીદનાર / ભાડૂઆત (આવનાર પક્ષ)", nocName: "પૂરું નામ", nocMob: "મોબાઈલ નંબર", nocEmail: "ઈ-મેઈલ (જરૂરી નથી)", nocCo: "સહ-માલિકો (જરૂરી નથી)", nocShare: "શેર સર્ટિફિકેટ નંબર (જરૂરી નથી)",
    nocNewAddr: "વેચાણ પછીનું તમારું સરનામું (જરૂરી નથી)", nocAddr: "હાલનું સરનામું", nocOcc: "વ્યવસાય", nocWork: "નોકરીદાતા / ધંધો (જરૂરી નથી)", nocNative: "મૂળ વતન (જરૂરી નથી)",
    nocRel: "ધર્મ (જરૂરી નથી – ફક્ત અશાંત ધારા ચકાસણી માટે)", nocComing: "કયા રૂપે રહેવા આવે છે", ca_family: "👨‍👩‍👧 કુટુંબ", ca_bachelor: "🧑 બેચલર", ca_live_in: "💑 લિવ-ઇન", ca_other: "✳️ અન્ય", nocComingOther: "કોણ રહેશે?",
    nocBachelorRule: "નિયમ 1.4: ફ્લેટ ફક્ત સંયુક્ત કે વિભક્ત કુટુંબને જ ભાડે આપી શકાય – બેચલરને નહીં.", nocAdults: "પુખ્ત", nocKids: "બાળકો", nocMembers: "કુટુંબના સભ્યોના નામ અને સંબંધ (જરૂરી નથી)", nocMembersPh: "દા.ત. રવિ (પોતે), રિયા (પત્ની), કબીર (પુત્ર, 6)",
    nocBiz: "દુકાનમાં ચાલનાર ધંધો", nocBizPh: "દા.ત. મેડિકલ સ્ટોર", nocPeriod: "ભાડાની મુદત", nocFrom: "થી", nocTo: "સુધી", nocDeal: "વેચાણ / તબદીલીની સંભવિત તારીખ (જરૂરી નથી)",
    nocAsh: "અશાંત ધારા (અશાંત વિસ્તાર અધિનિયમ) મંજૂરી", as_na: "લાગુ પડતું નથી", as_obtained: "કલેક્ટર પાસેથી મેળવેલ", as_applied: "અરજી કરેલ", nocAshNote: "અશાંત ધારા સંદર્ભ (જરૂરી નથી)",
    nocAshHelp: "અશાંત ધારા હેઠળ જાહેર થયેલ વિસ્તારમાં તબદીલી માટે કલેક્ટરની મંજૂરી જરૂરી છે. સોસાયટીનું NOC તેનો વિકલ્પ નથી.",
    nocDocs: "દસ્તાવેજો", nocDocsHelp: "ફોટો કે PDF, દરેક 5 MB સુધી. ડ્રાફ્ટ ચાલશે (દા.ત. સહી વગરનો કરાર).", nocAttach: "📎 જોડો", nocMore: "વધુ દસ્તાવેજો (જરૂરી નથી)", nocUploading: "દસ્તાવેજો અપલોડ થાય છે…", nocTooBig: "આ ફાઇલ 5 MB થી મોટી છે.",
    dk_deed: "વેચાણ દસ્તાવેજ / બાનાખત", dk_rent: "ભાડા કરાર", dk_id_owner: "માલિકના ઓળખ અને સરનામાનો પુરાવો", dk_id_in: "ખરીદનાર / ભાડૂઆતના ઓળખ અને સરનામાનો પુરાવો", dk_share: "શેર સર્ટિફિકેટ",
    dk_receipt: "છેલ્લી મેઈન્ટેનન્સ પહોંચ", dk_ashant: "અશાંત ધારા / કલેક્ટર મંજૂરી", dk_police: "પોલીસ વેરીફીકેશન", dk_photo: "ખરીદનાર / ભાડૂઆતનો ફોટો", dk_other: "અન્ય દસ્તાવેજ",
    nocDecl: "ઘોષણાઓ", nocDeclIntro: "અમે, માલિક અને ખરીદનાર / ભાડૂઆત, સંયુક્તપણે ઘોષણા કરીએ છીએ કે:",
    nocD1: "અશાંત ધારો: અધિનિયમ લાગુ પડતો હોય ત્યાં અમે કલેક્ટરની મંજૂરી લઈશું અને તેના નવીનતમ નિયમો અને સુધારાનું પાલન કરીશું.",
    nocD2: "ફ્લેટનો ઉપયોગ ફક્ત રહેવા માટે અને દુકાનનો ફક્ત કાયદેસર ધંધા માટે થશે. પેઇંગ-ગેસ્ટ (પી.જી.), હોસ્ટેલ કે વ્યાવસાયિક લોજિંગ નહીં, અને કોઈ ગેરકાયદેસર, જોખમી કે ખલેલ પહોંચાડતી પ્રવૃત્તિ નહીં.",
    nocD3: "ખરીદનાર / ભાડૂઆત સોસાયટીના પેટા-નિયમો અને નિયમો (સૂચી પત્રક ૧ અને ૨) નું પાલન કરશે અને સમયસર મેઈન્ટેનન્સ ભરશે.",
    nocD4: "યુનિટના તમામ લેણાં ચૂકતે છે / થશે; તે પછી જ NOC મળશે.",
    nocD5: "NOC ફક્ત સોસાયટીની બાબતો પૂરતું છે – ટાઈટલનો પુરાવો નથી. ભાડે આપવાના કિસ્સામાં ભાડા કરાર અને પોલીસ વેરીફીકેશન ૭ દિવસમાં સોસાયટીને આપીશું.",
    nocD6: "બધી માહિતી સાચી છે. કંઈ ખોટું જણાય તો સોસાયટી NOC રદ કરી શકે છે.",
    nocDeclOk: "અમે આ ઘોષણાઓ સ્વીકારીએ છીએ", nocSubmit: "કમિટીને મોકલો", nocResubmit: "ફરી કમિટીને મોકલો", nocSent: "કમિટીને મોકલ્યું ✓", nocEdit: "✏️ સુધારો અને ફરી મોકલો", nocWithdraw: "પાછું ખેંચો", nocSureW: "આ NOC અરજી પાછી ખેંચવી છે?",
    nocNote: "કમિટીની નોંધ", nocValid: "{d} સુધી માન્ય", nocFee: "ટ્રાન્સફર ફી ₹{a}", nocApp: "NOC #{n}", nocHist: "ઇતિહાસ", nocBack: "‹ પાછા", nocReqd: "જરૂરી", nocFix: "કૃપા કરીને લાલ નિશાનવાળા {n} ખાના સુધારો.",
    nocAction: "તમારે કરવાનું: સુધારો કરીને ફરી મોકલો", nocFixNow: "✏️ હમણાં સુધારો અને ફરી મોકલો", nocSentBanner: "કમિટીએ {n} NOC અરજી સુધારા માટે પાછી મોકલી છે – કૃપા કરીને સુધારો કરીને ફરી મોકલો.",
    nocStsubmitted: "કમિટીના નિર્ણયની રાહ", nocStchanges: "સુધારા માટે પાછું મોકલ્યું", nocStapproved: "NOC આપેલ", nocStrejected: "મંજૂર નથી", nocStwithdrawn: "પાછું ખેંચ્યું", nocAcresubmitted: "ફરી મોકલ્યું",
    fNocTxn: "કૃપા કરીને NOC શા માટે છે તે પસંદ કરો.", fNocOther: "કૃપા કરીને વ્યવહારનું વર્ણન લખો (ઓછામાં ઓછા 3 અક્ષર).", fNocName: "કૃપા કરીને પૂરું નામ લખો (ઓછામાં ઓછા 3 અક્ષર).", fNocMob: "કૃપા કરીને 6, 7, 8 કે 9 થી શરૂ થતો 10 અંકનો મોબાઈલ નંબર લખો.",
    fNocEmail: "કૃપા કરીને ઈ-મેઈલ તપાસો.", fNocAddr: "કૃપા કરીને હાલનું સરનામું લખો (ઓછામાં ઓછા 5 અક્ષર).", fNocOcc: "કૃપા કરીને વ્યવસાય લખો.", fNocComing: "કૃપા કરીને કોણ રહેવા આવે છે તે પસંદ કરો.",
    fNocComingOther: "કૃપા કરીને કોણ રહેશે તે લખો (ઓછામાં ઓછા 3 અક્ષર).", fNocAdults: "કૃપા કરીને પુખ્ત સભ્યોની સંખ્યા લખો (1 થી 20).", fNocKids: "કૃપા કરીને બાળકોની સંખ્યા તપાસો (0 થી 20).", fNocBiz: "કૃપા કરીને ધંધો લખો (ઓછામાં ઓછા 3 અક્ષર).",
    fNocFrom: "કૃપા કરીને શરૂઆતની તારીખ પસંદ કરો.", fNocTo: "કૃપા કરીને છેલ્લી તારીખ પસંદ કરો.", fNocOrder: "છેલ્લી તારીખ શરૂઆતની તારીખ પછીની હોવી જોઈએ.", fNocPast: "શરૂઆતની તારીખ એક મહિનાથી વધુ જૂની છે – ભાડે આપતા પહેલાં અરજી કરો.", fNocLong: "વધુમાં વધુ 5 વર્ષ.",
    fNocAsh: "કૃપા કરીને અશાંત ધારાના પ્રશ્નનો જવાબ આપો.", fNocDoc: "કૃપા કરીને આ દસ્તાવેજ જોડો.", fNocDecl: "કૃપા કરીને ઘોષણાઓ સ્વીકારવા ટિક કરો.",
  });
  const TXN = ["sale", "rent", "gift", "other"], CA = ["family", "bachelor", "live_in", "other"], ASH = ["na", "obtained", "applied"];
  const DK = ["deed", "rent", "id_in", "id_owner", "share", "receipt", "ashant", "police", "photo", "other"];
  let D = null, VIEWN = "home", F = null, ERR = {};
  async function load() { try { const r = await sb.rpc("noc_res_home"); D = r.error ? null : r.data; } catch (e) { D = null; } return D; }
  const open = () => D?.pilot_ok === true;
  const sentBack = () => (D?.mine || []).filter((r) => r.status === "changes");
  const openCount = () => (D?.mine || []).filter((r) => ["submitted", "changes"].includes(r.status)).length;
  const isShop = (u) => !/^[A-I]-/.test(String(u || ""));
  const mob = (v) => String(v || "").replace(/^(\+?91)|[^0-9]/g, "");
  const dt = (d) => (d ? new Date(String(d).length === 10 ? d + "T00:00:00Z" : d).toLocaleDateString(L === "gu" ? "gu-IN" : "en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: String(d).length === 10 ? "UTC" : "Asia/Kolkata" }) : "");
  const mon = (d) => (d ? new Date(d + "T00:00:00Z").toLocaleDateString(L === "gu" ? "gu-IN" : "en-IN", { month: "short", year: "numeric", timeZone: "UTC" }) : "");
  const addDays = (iso, n) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const chip = (s) => { const c = { submitted: "#b45309;background:#fef3c7", changes: "#c2410c;background:#ffedd5", approved: "#15803d;background:#dcfce7", rejected: "#b91c1c;background:#fee2e2", withdrawn: "#475569;background:#f1f5f9" }[s];
    return `<span style="display:inline-block;padding:3px 10px;border-radius:99px;font-size:12.5px;font-weight:700;color:${c}">${t("nocSt" + s)}</span>`; };
  const need = (k) => k === "id_in" || (k === "rent" && F.txn_type === "rent") || (k === "deed" && ["sale", "gift"].includes(F.txn_type)) || (k === "ashant" && F.ashant === "obtained");
  const duesOf = (u) => (D.units || []).find((x) => x.unit === u)?.dues || { found: false };
  function duesBox(d, cls = "") {
    if (!d?.found) return `<div class="vbav mid ${cls}">${t("nocDuesNone")}</div>`;
    if (!(Number(d.out) > 0)) return `<div class="vbav ok ${cls}">${t("nocDuesOk", { m: mon(d.month) })}</div>`;
    return `<div class="vbav bad ${cls}">${t("nocDuesBad", { a: Number(d.out).toLocaleString("en-IN"), m: mon(d.month), d: d.days ? t("nocDuesDays", { n: d.days }) : "" })}</div>`;
  }
  function go(v) { VIEWN = v || "home"; APP = "noc"; localStorage.setItem("res_app", "noc"); if (VIEWN !== "form") F = null; render(); window.scrollTo({ top: 0 }); }

  async function render() {
    clearInterval(TICK); setBack();
    if (!D) await load();
    if (!open()) { APP = "home"; localStorage.setItem("res_app", "home"); return CAT?.profile ? openApp("home") : null; }
    document.getElementById("nav").style.display = "none"; app.classList.add("noNav");
    if (VIEWN === "form") return renderForm();
    const sb_ = sentBack(), busy = openCount() > 0;
    app.innerHTML = `<div class="rise">
      <div class="card" data-keep style="background:linear-gradient(135deg,#0e7490,#1e3a8a);color:#fff"><div style="font-size:22px;font-weight:800">📄 ${t("nocTitle")}</div>
        <div style="opacity:.9;font-size:13.5px;margin-top:6px">${t("nocWhy")}</div><div style="opacity:.8;font-size:12.5px;margin-top:6px">${t("nocSteps", { n: D.cfg.validity_days })}</div></div>
      ${sb_.length ? `<div class="vbsent" role="alert">↩️ ${t("nocSentBanner", { n: sb_.length })}</div>` : ""}
      ${(D.units || []).map((u) => `<div class="card"><h2>💳 ${t("nocDues")} · ${esc(u.unit)}</h2>${duesBox(u.dues)}</div>`).join("")}
      <div class="card"><h2>📄 ${t("nocMine")}</h2>${(D.mine || []).length ? D.mine.map(card).join("") : `<p class="muted">${t("nocNone")}</p>`}
        ${busy ? `<p class="muted" style="margin-top:10px">${t("nocOpenOne")}</p>` : `<button class="btn" style="margin-top:10px;width:100%" onclick="Noc.edit()">${t("nocApply")}</button>`}</div></div>`;
  }
  function card(r) {
    const back = r.status === "changes";
    return `<div class="${back ? "vbback" : ""}" style="border:1px solid var(--line,#e7e5e4);border-radius:14px;padding:12px;margin:10px 0">
      ${back ? `<div class="vbact">⚠ ${t("nocAction")}</div>` : ""}
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><b>${t("nocApp", { n: r.app_no })} · ${esc(r.block)}-${esc(r.flat)}</b>${chip(r.status)}</div>
      <div class="apnos">📥 ${t("apIn")} <b>${esc(r.inward_no || "")}</b>${r.outward_no ? ` · 📤 ${t("apOut")} <b>${esc(r.outward_no)}</b>` : ""}</div>
      <div style="margin-top:6px;font-size:15px;font-weight:700">${t("tx_" + r.txn_type)}${r.txn_other ? ` – ${esc(r.txn_other)}` : ""} → ${esc(r.in_name)}</div>
      <div class="muted" style="font-size:13.5px">${r.txn_type === "rent" ? `${dt(r.rent_from)} – ${dt(r.rent_to)}` : r.deal_date ? dt(r.deal_date) : ""}${r.coming_as ? ` · ${t("ca_" + r.coming_as)}` : ""}${r.adults ? ` · ${r.adults}+${r.children || 0} 👥` : ""} · 📎 ${(r.docs || []).length}</div>
      ${r.status === "approved" ? `<div class="vbav ok" style="margin-top:6px">✅ ${t("nocValid", { d: dt(r.valid_until) })}${r.transfer_fee != null ? ` · ${t("nocFee", { a: Number(r.transfer_fee).toLocaleString("en-IN") })}` : ""}</div>` : ""}
      ${r.committee_note ? `<div style="margin-top:8px;background:#fff7ed;border-radius:10px;padding:8px 10px;font-size:14px"><b>${t("nocNote")}:</b> ${esc(r.committee_note)}</div>` : ""}
      <details style="margin-top:6px"><summary class="muted" style="font-size:13px">${t("nocHist")}</summary>${(r.log || []).map((l) => `<div class="muted" style="font-size:12.5px">${dt(l.at)} · ${esc(TX[L]["nocAc" + l.action] || t("nocSt" + l.action) || l.action)}${l.note ? ` – ${esc(l.note)}` : ""}</div>`).join("")}</details>
      ${["submitted", "changes"].includes(r.status) ? `<div style="display:flex;gap:8px;margin-top:8px"><button class="btn ${back ? "" : "s"}" onclick="Noc.edit('${r.id}')">${back ? t("nocFixNow") : t("nocEdit")}</button><button class="btn s" onclick="Noc.withdraw('${r.id}')">${t("nocWithdraw")}</button></div>` : ""}
      ${r.status !== "withdrawn" ? `<button class="btn s apprint" data-nobusy onclick="Noc.print('${r.id}')">🖨️ ${t(r.outward_no ? "apPrintL" : "apPrint")}</button>` : ""}</div>`;
  }

  function edit(id) {
    const r = id ? D.mine.find((x) => x.id === id) : null, u = (D.units || []).map((x) => x.unit), me = D.me || {};
    const s = (v) => (v == null ? "" : String(v));
    F = r ? { id: r.id, unit: `${r.block}-${r.flat}`, txn_type: r.txn_type, txn_other: s(r.txn_other), business: s(r.business), owner_name: s(r.owner_name), owner_mobile: s(r.owner_mobile), owner_email: s(r.owner_email),
              co_owners: s(r.co_owners), share_cert_no: s(r.share_cert_no), owner_new_address: s(r.owner_new_address), in_name: s(r.in_name), in_mobile: s(r.in_mobile), in_email: s(r.in_email), in_address: s(r.in_address),
              in_occupation: s(r.in_occupation), in_workplace: s(r.in_workplace), in_native: s(r.in_native), in_religion: s(r.in_religion), coming_as: s(r.coming_as), coming_other: s(r.coming_other),
              adults: s(r.adults), children: s(r.children), members: s(r.members), rent_from: s(r.rent_from), rent_to: s(r.rent_to), deal_date: s(r.deal_date), ashant: r.ashant, ashant_note: s(r.ashant_note),
              docs: (r.docs || []).map((d) => ({ ...d })), files: [], decl: false, note: r.status === "changes" ? r.committee_note : "" }
          : { unit: u[0] || "", txn_type: "", txn_other: "", business: "", owner_name: s(me.name), owner_mobile: mob(me.mobile), owner_email: "", co_owners: "", share_cert_no: "", owner_new_address: "",
              in_name: "", in_mobile: "", in_email: "", in_address: "", in_occupation: "", in_workplace: "", in_native: "", in_religion: "", coming_as: "", coming_other: "", adults: "", children: "0", members: "",
              rent_from: "", rent_to: "", deal_date: "", ashant: "", ashant_note: "", docs: [], files: [], decl: false };
    ERR = {}; F.tried = false; VIEWN = "form"; APP = "noc"; render(); window.scrollTo({ top: 0 });
  }
  const val = (id) => document.getElementById(id);
  const TXT = ["unit", "txn_other", "business", "owner_name", "owner_mobile", "owner_email", "co_owners", "share_cert_no", "owner_new_address", "in_name", "in_mobile", "in_email", "in_address", "in_occupation",
    "in_workplace", "in_native", "in_religion", "coming_other", "adults", "children", "members", "rent_from", "rent_to", "deal_date", "ashant_note"];
  function grab() { if (!F || !val("nf_owner_name")) return; for (const k of TXT) if (val("nf_" + k)) F[k] = val("nf_" + k).value; if (val("nf_decl")) F.decl = val("nf_decl").checked; }
  function set(k, v) { grab(); F[k] = v; renderForm(); }
  function validate() {
    const e = {}, shop = isShop(F.unit), email = (x) => !x.trim() || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x.trim()), today = D.today;
    if (!TXN.includes(F.txn_type)) e.txn_type = t("fNocTxn");
    if (F.txn_type === "other" && F.txn_other.trim().length < 3) e.txn_other = t("fNocOther");
    if (F.owner_name.trim().length < 3) e.owner_name = t("fNocName");
    if (!/^[6-9][0-9]{9}$/.test(mob(F.owner_mobile))) e.owner_mobile = t("fNocMob");
    if (!email(F.owner_email)) e.owner_email = t("fNocEmail");
    if (F.in_name.trim().length < 3) e.in_name = t("fNocName");
    if (!/^[6-9][0-9]{9}$/.test(mob(F.in_mobile))) e.in_mobile = t("fNocMob");
    if (!email(F.in_email)) e.in_email = t("fNocEmail");
    if (F.in_address.trim().length < 5) e.in_address = t("fNocAddr");
    if (F.in_occupation.trim().length < 2) e.in_occupation = t("fNocOcc");
    if (shop) { if (F.business.trim().length < 3) e.business = t("fNocBiz"); }
    else {
      if (!CA.includes(F.coming_as)) e.coming_as = t("fNocComing");
      else if (F.txn_type === "rent" && F.coming_as === "bachelor") e.coming_as = t("nocBachelorRule");
      if (F.coming_as === "other" && F.coming_other.trim().length < 3) e.coming_other = t("fNocComingOther");
      if (!/^[0-9]+$/.test(F.adults.trim()) || +F.adults < 1 || +F.adults > 20) e.adults = t("fNocAdults");
      if (F.children.trim() && (!/^[0-9]+$/.test(F.children.trim()) || +F.children > 20)) e.children = t("fNocKids");
    }
    if (F.txn_type === "rent") {
      if (!F.rent_from) e.rent_from = t("fNocFrom"); else if (F.rent_from < addDays(today, -31)) e.rent_from = t("fNocPast");
      if (!F.rent_to) e.rent_to = t("fNocTo"); else if (F.rent_from && F.rent_to <= F.rent_from) e.rent_to = t("fNocOrder");
      else if (F.rent_from && F.rent_to > addDays(F.rent_from, 365 * 5 + 1)) e.rent_to = t("fNocLong");
    }
    if (!ASH.includes(F.ashant)) e.ashant = t("fNocAsh");
    for (const k of DK) if (need(k) && !F.docs.some((d) => d.k === k) && !F.files.some((d) => d.k === k)) e["doc_" + k] = t("fNocDoc");
    if (!F.decl) e.decl = t("fNocDecl");
    return e;
  }
  function renderForm() {
    if (!F) return go("home");
    const u = (D.units || []).map((x) => x.unit), shop = isShop(F.unit);
    if (F.tried) ERR = validate();
    const bad = (k) => (ERR[k] ? ` class="inv" aria-invalid="true" aria-describedby="err_${k}"` : "");
    const errL = (k) => (k && ERR[k] ? `<div class="ferr" id="err_${k}" role="alert">⚠ ${ERR[k]}</div>` : "");
    const fld = (l, h, k, req, hint = "") => `<div style="margin:14px 0" id="f_${k || ""}"><label style="display:block;font-weight:700;font-size:14px;margin-bottom:5px">${l}${req ? ` <span class="req" title="${t("nocReqd")}" aria-label="${t("nocReqd")}">*</span>` : ""}</label>${h}${hint ? `<div class="muted" style="font-size:12.5px;margin-top:4px">${hint}</div>` : ""}${errL(k)}</div>`;
    const inp = (k, attrs = "") => `<input id="nf_${k}"${bad(k)} value="${esc(F[k])}" ${attrs}>`;
    const txt = (k, ph = "", n = 300) => `<textarea id="nf_${k}" rows="2" maxlength="${n}"${bad(k)} placeholder="${esc(ph)}">${esc(F[k])}</textarea>`;
    const radio = (k, opts) => `<div style="display:grid;gap:8px">${opts.map(([v, l]) => `<label style="display:flex;gap:10px;align-items:center;border:1.5px solid ${F[k] === v ? "#0e7490" : "var(--line,#e7e5e4)"};border-radius:14px;padding:10px 12px;font-size:15px;${F[k] === v ? "background:rgba(14,116,144,.08)" : ""}">
      <input type="radio" name="nf_${k}" value="${v}" ${F[k] === v ? "checked" : ""} onchange="Noc.set('${k}','${v}')" style="width:18px;height:18px;flex:none"><span style="flex:1">${l}</span></label>`).join("")}</div>`;
    const sec = (x) => `<h3 class="nocsec">${x}</h3>`;
    const docRow = (k) => { const have = [...F.docs.map((d, i) => ({ ...d, i, f: false })), ...F.files.map((d, i) => ({ ...d, i, f: true }))].filter((d) => d.k === k), req = need(k);
      return `<div class="nocdoc ${ERR["doc_" + k] ? "inv" : ""}" id="f_doc_${k}"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><span style="font-weight:700;font-size:14px">${t("dk_" + k)}${req ? ` <span class="req">*</span>` : ""}</span>
        <label class="btn s" style="width:auto;margin:0;padding:6px 12px;font-size:13px">${t("nocAttach")}<input type="file" accept="image/*,application/pdf" style="display:none" onchange="Noc.addDoc('${k}',this.files[0]);this.value=''"></label></div>
        ${have.map((d) => `<div class="nocf">${/\.pdf$/i.test(d.name || d.path || "") ? "📄" : "🖼️"} <span>${esc(d.name || String(d.path).split("/").pop())}</span><button type="button" onclick="Noc.dropDoc(${d.f ? 1 : 0},${d.i})" aria-label="Remove">✕</button></div>`).join("")}
        ${errL("doc_" + k)}</div>`; };
    const reqKinds = DK.filter(need), optKinds = DK.filter((k) => !need(k) && !(k === "rent" && F.txn_type !== "rent") && !(k === "deed" && F.txn_type === "rent"));
    const nErr = Object.keys(ERR).length;
    app.innerHTML = `<div class="rise"><button class="btn s" onclick="Noc.go('home')">${t("nocBack")}</button>
      <div class="card" style="margin-top:10px"><h2>📄 ${t("nocForm")}</h2>
        <p class="muted" style="margin:0 0 8px;font-size:12.5px"><span class="req">*</span> = ${t("nocReqd")}</p>
        ${nErr ? `<div class="vbav bad" role="alert" style="font-weight:700">⚠ ${t("nocFix", { n: nErr })}</div>` : ""}
        ${F.note ? `<div class="vbsent" style="margin:8px 0"><b>↩️ ${t("nocNote")}:</b> ${esc(F.note)}</div>` : ""}
        ${u.length > 1 ? fld(t("nocUnit"), `<select id="nf_unit" onchange="Noc.set('unit',this.value)">${u.map((x) => `<option ${x === F.unit ? "selected" : ""}>${esc(x)}</option>`).join("")}</select>`, "unit", true) : `<input type="hidden" id="nf_unit" value="${esc(F.unit)}"><div style="font-weight:700">${t("nocUnit")}: ${esc(F.unit)}</div>`}
        ${duesBox(duesOf(F.unit))}
        ${fld(t("nocTxn"), radio("txn_type", TXN.map((x) => [x, t("tx_" + x)])), "txn_type", true)}
        ${F.txn_type === "other" ? fld(t("nocTxnOther"), inp("txn_other", 'maxlength="120"'), "txn_other", true) : ""}
        ${sec("👤 " + t("nocOwner"))}
        ${fld(t("nocName"), inp("owner_name", 'maxlength="100" autocomplete="name"'), "owner_name", true)}
        ${fld(t("nocMob"), inp("owner_mobile", 'inputmode="tel" maxlength="16" autocomplete="tel"'), "owner_mobile", true)}
        ${fld(t("nocEmail"), inp("owner_email", 'type="email" maxlength="120"'), "owner_email", false)}
        ${fld(t("nocCo"), inp("co_owners", 'maxlength="200"'), "co_owners", false)}
        ${fld(t("nocShare"), inp("share_cert_no", 'maxlength="40"'), "share_cert_no", false)}
        ${F.txn_type === "rent" ? "" : fld(t("nocNewAddr"), txt("owner_new_address"), "owner_new_address", false)}
        ${sec("🧳 " + t("nocInc"))}
        ${fld(t("nocName"), inp("in_name", 'maxlength="100"'), "in_name", true)}
        ${fld(t("nocMob"), inp("in_mobile", 'inputmode="tel" maxlength="16"'), "in_mobile", true)}
        ${fld(t("nocEmail"), inp("in_email", 'type="email" maxlength="120"'), "in_email", false)}
        ${fld(t("nocAddr"), txt("in_address"), "in_address", true)}
        ${fld(t("nocOcc"), inp("in_occupation", 'maxlength="100"'), "in_occupation", true)}
        ${fld(t("nocWork"), inp("in_workplace", 'maxlength="150"'), "in_workplace", false)}
        ${fld(t("nocNative"), inp("in_native", 'maxlength="100"'), "in_native", false)}
        ${fld(t("nocRel"), inp("in_religion", 'maxlength="40"'), "in_religion", false)}
        ${shop ? fld(t("nocBiz"), inp("business", `maxlength="200" placeholder="${esc(t("nocBizPh"))}"`), "business", true)
          : `${fld(t("nocComing"), radio("coming_as", CA.map((x) => [x, t("ca_" + x)])), "coming_as", true, F.txn_type === "rent" ? t("nocBachelorRule") : "")}
            ${F.coming_as === "other" ? fld(t("nocComingOther"), inp("coming_other", 'maxlength="120"'), "coming_other", true) : ""}
            <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px">${fld(t("nocAdults"), inp("adults", 'type="number" inputmode="numeric" min="1" max="20"'), "adults", true)}${fld(t("nocKids"), inp("children", 'type="number" inputmode="numeric" min="0" max="20"'), "children", false)}</div>
            ${fld(t("nocMembers"), txt("members", t("nocMembersPh"), 500), "members", false)}`}
        ${F.txn_type === "rent" ? `${sec("📅 " + t("nocPeriod"))}<div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px">
            ${fld(t("nocFrom"), inp("rent_from", `type="date" min="${addDays(D.today, -31)}"`), "rent_from", true)}${fld(t("nocTo"), inp("rent_to", `type="date" min="${F.rent_from || D.today}"`), "rent_to", true)}</div>`
          : F.txn_type ? fld(t("nocDeal"), inp("deal_date", `type="date" min="${D.today}"`), "deal_date", false) : ""}
        ${sec("⚖️ " + t("nocAsh"))}<div class="muted" style="font-size:12.5px">${t("nocAshHelp")}</div>
        ${fld("", radio("ashant", ASH.map((x) => [x, t("as_" + x)])), "ashant", false)}
        ${F.ashant && F.ashant !== "na" ? fld(t("nocAshNote"), inp("ashant_note", 'maxlength="200"'), "ashant_note", false) : ""}
        ${sec("📎 " + t("nocDocs"))}<div class="muted" style="font-size:12.5px;margin-bottom:6px">${t("nocDocsHelp")}</div>
        ${reqKinds.map(docRow).join("")}
        <details ${optKinds.some((k) => F.docs.some((d) => d.k === k) || F.files.some((d) => d.k === k)) ? "open" : ""} style="margin:8px 0"><summary style="font-weight:700;font-size:14px">${t("nocMore")}</summary>${optKinds.map(docRow).join("")}</details>
        ${sec("✍️ " + t("nocDecl"))}
        <div id="f_decl" class="nocdecl"><b>${t("nocDeclIntro")}</b><ol>${[1, 2, 3, 4, 5, 6].map((i) => `<li>${t("nocD" + i)}</li>`).join("")}</ol>
          <label style="display:flex;gap:8px;align-items:flex-start;margin-top:8px;font-size:15px;font-weight:700"><input type="checkbox" id="nf_decl" ${F.decl ? "checked" : ""}${bad("decl")} style="width:20px;height:20px;margin-top:2px;flex:none" onchange="Noc.set('decl',this.checked)"> <span>${t("nocDeclOk")}</span></label>${errL("decl")}</div>
        <button class="btn" id="nfGo" style="width:100%;margin-top:12px" onclick="Noc.submit()">${F.id ? t("nocResubmit") : t("nocSubmit")}</button></div></div>`;
  }
  function addDoc(k, f) {
    if (!f) return; grab();
    if (f.size > 5 * 1024 * 1024 && !/^image\//.test(f.type)) return toast(t("nocTooBig"), "err");
    if (F.docs.length + F.files.length >= (D.cfg.max_docs || 10)) return toast(`Max ${D.cfg.max_docs || 10}`, "err");
    F.files.push({ k, file: f, name: f.name.slice(0, 80) }); renderForm(); document.getElementById("f_doc_" + k)?.scrollIntoView({ block: "center" });
  }
  function dropDoc(isFile, i) { grab(); (isFile ? F.files : F.docs).splice(i, 1); renderForm(); }
  async function submit() {
    grab(); F.tried = true; ERR = validate();
    if (Object.keys(ERR).length) {
      renderForm(); toast(t("nocFix", { n: Object.keys(ERR).length }), "err");
      const first = document.querySelector(".ferr")?.closest("[id^=f_]");
      first?.scrollIntoView({ behavior: "smooth", block: "center" });
      setTimeout(() => first?.querySelector("input:not([type=radio]),select,textarea,input[type=radio]")?.focus({ preventScroll: true }), 350);
      return;
    }
    const btn = val("nfGo"); if (btn) btn.disabled = true;
    try {
      if (F.files.length) {
        toast(t("nocUploading"));
        const { data: { user } } = await sb.auth.getUser();
        for (const f of [...F.files]) {
          const pdf = f.file.type === "application/pdf" || /\.pdf$/i.test(f.file.name), blob = pdf ? f.file : await shrink(f.file);
          if (blob.size > 5 * 1024 * 1024) throw new Error(t("nocTooBig"));
          const path = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${pdf ? "pdf" : "jpg"}`;
          const up = await sb.storage.from("noc").upload(path, blob, { contentType: pdf ? "application/pdf" : "image/jpeg", upsert: false });
          if (up.error) throw up.error;
          F.docs.push({ k: f.k, path, name: f.name }); F.files.splice(F.files.indexOf(f), 1);
        }
      }
      const [block, flat] = String(F.unit).split("-"), shop = isShop(F.unit);
      const p = { id: F.id || null, block, flat, docs: F.docs, declared: F.decl, txn_type: F.txn_type, ashant: F.ashant };
      for (const k of TXT) if (k !== "unit") p[k] = String(F[k] || "").trim();
      p.owner_mobile = mob(F.owner_mobile); p.in_mobile = mob(F.in_mobile);
      p.coming_as = shop ? "" : F.coming_as;
      if (shop) { p.adults = ""; p.children = ""; p.coming_other = ""; } else p.business = "";
      if (F.txn_type !== "rent") { p.rent_from = ""; p.rent_to = ""; } else p.deal_date = "";
      const { error } = await sb.rpc("noc_submit", { p });
      if (error) throw error;
      F = null; ERR = {}; await load(); toast(t("nocSent")); go("home");
    } catch (e) { if (btn) btn.disabled = false; toast(E(e), "err"); }
  }
  async function withdraw(id) { if (!confirm(t("nocSureW"))) return; const { error } = await sb.rpc("noc_withdraw", { p_id: id }); if (error) return toast(E(error), "err"); await load(); render(); }
  const print = (id) => { const r = (D?.mine || []).find((x) => x.id === id); if (r) AppPrint.noc(r, { letterhead: D.letterhead, validity: D.cfg.validity_days }); };
  return { load, open, go, render, edit, set, submit, withdraw, addDoc, dropDoc, print, sentBack, openCount };
})();
