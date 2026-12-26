// Serenity Society Management — printable forms (NOC in English / Hindi / Gujarati, Function booking, EV charging)
// Opens an A4 preview over the app; "Print / Save as PDF" uses the phone's or computer's own print dialog.
// Each form carries its inward number (given when the resident applied) and outward number (the committee's letter).
const AppPrint = (() => {
  const e = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fd = (d) => { if (!d) return ""; const x = new Date(String(d).length === 10 ? d + "T00:00:00Z" : d); const tz = String(d).length === 10 ? "UTC" : "Asia/Kolkata";
    return x.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: tz }).replace(/\//g, "-"); };
  const rs = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;
  const tm = (t) => { if (!t) return ""; const [h, m] = String(t).split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`; };
  const bhk = (b) => (/^[BCDEF]$/.test(b) ? "2 BHK" : /^[AGHI]$/.test(b) ? "3 BHK" : "");
  let LH = null;
  async function letterhead(given) {
    if (given) LH = given;
    if (!LH) { try { const r = await sb.rpc("app_letterhead"); LH = r.data || null; } catch (_) {} }
    return LH || { name: "Serenity Space Co-operative Housing Service Society Ltd.", name_gu: "સેરેનિટી સ્પેસ કો-ઓપરેટિવ હાઉસિંગ સર્વિસ સોસાયટી લિ.", name_hi: "सेरेनिटी स्पेस को-ऑपरेटिव हाउसिंग सर्विस सोसाइटी लि.", reg_no: "REG/AHD/SA(HAA) 12213/2019", address: "Jagatpur, Gota, Ahmedabad" };
  }

  // ---------- page parts ----------
  const box = (on) => `<span class="pbx">${on ? "✓" : ""}</span>`;
  const opts = (list, cur) => list.map(([v, l]) => `<span class="popt">${box(v === cur)} ${l}</span>`).join("");
  const row = (l, v, blank = 1) => `<tr><th>${l}</th><td>${v === undefined || v === null || v === "" ? `<span class="pline" style="min-width:${blank * 60}%"></span>` : v}</td></tr>`;
  const tbl = (rows) => `<table class="pt">${rows.join("")}</table>`;
  const band = (x) => `<div class="pband">${x}</div>`;
  const head = (lh, nm, sub, regTxt, regNo) => `<div class="phd"><div class="pnm">${e(nm)}</div>${sub ? `<div class="pnm2">${e(sub)}</div>` : ""}
    <div class="pad">${e(lh.address)}</div><div class="preg">${regTxt} · ${regNo}: ${e(lh.reg_no)}</div></div>`;
  const nos = (items) => `<table class="pt pnos"><tr>${items.map(([l, v]) => `<td><b>${l}:</b> ${v ? `<span class="pno">${e(v)}</span>` : `<span class="pline" style="min-width:45%"></span>`}</td>`).join("")}</tr></table>`;
  const sigs = (list) => `<div class="psigs">${list.map((x) => `<div><div class="psl"></div>${x}</div>`).join("")}</div>`;
  const foot = (txt) => `<div class="pft">${txt}</div>`;

  // ---------- NOC (three languages) ----------
  const NT = {
    en: { reg: "Registered under the Gujarat Co-operative Societies Act, 1961", regNo: "Reg. No.", title: "NO OBJECTION CERTIFICATE (NOC)", sub: "Application & Certificate for Sale, Letting out or Transfer of a Flat / Shop",
      inw: "Inward No.", out: "Outward No.", recd: "Date received", app: "Application No.", copy: "English copy",
      pA: "PART A — Application (filled by the applicant)", txn: "Nature of transaction", tx_sale: "Sale", tx_rent: "Letting out / Rent", tx_gift: "Transfer – gift / family", tx_other: "Other",
      s1: "1) Owner / Applicant (Existing Member) Details", name: "Full name", unit: "Flat / Shop No. & Block", share: "Share certificate No.", co: "Co-owners", mob: "Mobile No.", email: "Email", newaddr: "Address after sale",
      s2: "2) Incoming Party (Purchaser / Tenant) Details", addr: "Present address", occ: "Occupation", work: "Employer / business", native: "Native place", rel: "Religion (for Ashant Dhara check)",
      coming: "Coming as", ca_family: "Family", ca_bachelor: "Bachelor", ca_live_in: "Live-in", ca_other: "Other", fam: "Family members", adults: "adults", kids: "children", members: "Names & relation",
      s3: "3) Unit & Usage Details", type: "Unit type", shop: "Shop", use: "Intended use", use_res: "Residence only", use_biz: "Business", period: "Tenancy period", deal: "Expected date of sale / transfer",
      fromTo: (a, b) => `${a} to ${b}`, ash: "Ashant Dhara permission", as_na: "Not applicable", as_obtained: "Obtained", as_applied: "Applied for",
      pB: "PART B — Joint Declarations", bIntro: "We, the parties to this transaction, jointly declare and undertake that:",
      c: ["<b>Ashant Dhara:</b> We understand that this transaction is subject to the Gujarat Prohibition of Transfer of Immovable Property and Provision for Protection of Tenants from Eviction from Premises in Disturbed Areas Act, 1991 (“Ashant Dhara”). Where the unit falls within a notified disturbed area, the parties shall obtain the prior sanction of the Competent Authority / Collector, and shall also follow the latest rules, amendments and notifications issued by the Government from time to time under the Act. This Society NOC does not replace that statutory permission.",
        "<b>Use &amp; Activities:</b> The unit shall be used only for its sanctioned purpose — a residential flat for residence only, and a shop only for a lawful business permitted under the Society byelaws and municipal law. No illegal, hazardous, polluting or nuisance-causing activity, or any activity that disturbs other residents, shall be carried out. In particular, no paying-guest (PG), hostel or commercial lodging shall be run in a residential flat.",
        "<b>Compliance with Society Rules:</b> The purchaser / tenant agrees to abide fully by the byelaws, resolutions, rules and regulations of the Society (including Suchi Patrak No. 1 and 2) and by the Gujarat Co-operative Societies Act, 1961, and shall pay the maintenance charges and other dues regularly and on time as applicable.",
        "<b>Clearance of Dues:</b> All maintenance charges, penalties and other dues of this unit have been / shall be fully cleared up to the date of transfer. The NOC will be issued only after any outstanding dues are settled in full.",
        "<b>Responsibility:</b> The purchaser / tenant confirms having inspected the unit. The Society NOC is limited to society-level matters only and is not a certification of title, ownership or legal right to the property. For letting out, the owner shall give the Society a copy of the rent agreement and the police verification within 7 days (rule 1.4).",
        "<b>Truthfulness:</b> All the information given above is true and complete. If any information is found to be false, the Society may cancel this NOC."],
      online: (n, d) => `Declarations accepted online by ${n} on ${d}.`, sOwner: "Signature of Owner / Applicant", sIn: "Signature of Purchaser / Tenant",
      pC: "PART C — Documents attached", docs: { deed: "Sale deed / Agreement to sell", rent: "Rent agreement", id_owner: "ID & address proof of owner", id_in: "ID & address proof of purchaser / tenant", share: "Share certificate",
        receipt: "Latest maintenance receipt", ashant: "Ashant Dhara / Collector permission", police: "Police verification", photo: "Photograph of purchaser / tenant", other: "Other" },
      pD: "PART D — No Objection Certificate (issued by the Managing Committee)", office: "For office use — to be completed by the committee", issued: "Date of issue", valid: "Valid until",
      flat: "Flat", cert: (soc, txn, unit, ow, inn, role) => `This is to certify that <b>${soc}</b> has <b>NO OBJECTION</b> to the ${txn} of <b>${unit}</b> by Shri/Smt <b>${ow}</b> (owner) to Shri/Smt <b>${inn}</b> (${role}), subject to the following conditions:`,
      txw: { sale: "sale", rent: "letting out on rent", gift: "transfer", other: "transfer" }, role: { sale: "purchaser", rent: "tenant", gift: "transferee", other: "transferee" },
      k: ["All dues of this unit stand cleared (verified by the Treasurer).", "Where Ashant Dhara applies, the Collector's permission is to be obtained by the parties.", "The purchaser / tenant shall abide by the Society byelaws and rules.",
        (n, d) => `Valid for this transaction only, for ${n} days from the date of issue (until ${d}).`, "The Society's no-objection is not a certification of title or ownership."],
      kRent: "A copy of the registered rent agreement and the police verification are to be given to the Society within 7 days. No paying-guest (PG) / hostel use.",
      kSale: "The name in the share certificate will be changed after the transfer fee is received.",
      dues: "Dues status (Treasurer)", nil: "Nil dues", pend: "Dues pending", tfee: "Transfer fee", rec: "Receipt / UTR", note: "Committee note", treas: "Treasurer's note",
      chair: "Chairman", sec: "Secretary", tre: "Treasurer", seal: "(Society seal)", comm: "Serenity Space Committee", rej: "NOC NOT GRANTED", reason: "Reason",
      wait: "Status: waiting for the committee's decision.", printed: "Printed on" },
    hi: { reg: "गुजरात सहकारी समिति अधिनियम, 1961 के अंतर्गत पंजीकृत", regNo: "पंजीयन सं.", title: "अनापत्ति प्रमाणपत्र (एन.ओ.सी.)", sub: "फ्लैट / दुकान की बिक्री, किराये या हस्तांतरण हेतु आवेदन एवं प्रमाणपत्र",
      inw: "आवक क्रमांक", out: "जावक क्रमांक", recd: "प्राप्ति दिनांक", app: "आवेदन क्रमांक", copy: "हिंदी प्रति",
      pA: "भाग A — आवेदन (आवेदक द्वारा भरा गया)", txn: "लेन-देन का प्रकार", tx_sale: "बिक्री", tx_rent: "किराये पर देना", tx_gift: "हस्तांतरण – उपहार / परिवार", tx_other: "अन्य",
      s1: "1) मालिक / आवेदक (वर्तमान सदस्य) का विवरण", name: "पूरा नाम", unit: "फ्लैट / दुकान नं. एवं ब्लॉक", share: "शेयर प्रमाणपत्र नं.", co: "सह-मालिक", mob: "मोबाइल नं.", email: "ईमेल", newaddr: "बिक्री के बाद का पता",
      s2: "2) आने वाले पक्ष (क्रेता / किरायेदार) का विवरण", addr: "वर्तमान पता", occ: "व्यवसाय", work: "नियोक्ता / व्यापार", native: "मूल निवास", rel: "धर्म (अशांत धारा जांच हेतु)",
      coming: "किस रूप में", ca_family: "परिवार", ca_bachelor: "अविवाहित (बैचलर)", ca_live_in: "लिव-इन", ca_other: "अन्य", fam: "परिवार के सदस्य", adults: "वयस्क", kids: "बच्चे", members: "नाम एवं संबंध",
      s3: "3) यूनिट एवं उपयोग का विवरण", type: "यूनिट का प्रकार", shop: "दुकान", use: "उपयोग का उद्देश्य", use_res: "केवल निवास", use_biz: "व्यापार", period: "किरायेदारी अवधि", deal: "बिक्री / हस्तांतरण की संभावित तिथि",
      fromTo: (a, b) => `${a} से ${b} तक`, ash: "अशांत धारा अनुमति", as_na: "लागू नहीं", as_obtained: "प्राप्त", as_applied: "आवेदन किया",
      pB: "भाग B — संयुक्त घोषणाएँ", bIntro: "हम, इस लेन-देन के पक्षकार, संयुक्त रूप से घोषणा एवं वचन देते हैं कि:",
      c: ["<b>अशांत धारा:</b> हम समझते हैं कि यह लेन-देन ‘गुजरात अशांत क्षेत्रों में अचल संपत्ति के हस्तांतरण पर प्रतिबंध एवं किरायेदारों के बेदखली से संरक्षण अधिनियम, 1991’ (अशांत धारा) के अधीन है। यदि यूनिट अधिसूचित अशांत क्षेत्र में आती है, तो पक्षकार सक्षम प्राधिकारी / कलेक्टर की पूर्व अनुमति प्राप्त करेंगे, तथा अधिनियम के अंतर्गत सरकार द्वारा समय-समय पर जारी नवीनतम नियमों, संशोधनों और अधिसूचनाओं का भी पालन करेंगे। सोसाइटी का यह अनापत्ति प्रमाणपत्र उस वैधानिक अनुमति का विकल्प नहीं है।",
        "<b>उपयोग एवं गतिविधियाँ:</b> यूनिट का उपयोग केवल उसके स्वीकृत उद्देश्य के लिए होगा — आवासीय फ्लैट केवल निवास के लिए, और दुकान केवल सोसाइटी के उपनियमों तथा नगरपालिका कानून के तहत अनुमत वैध व्यापार के लिए। कोई अवैध, खतरनाक, प्रदूषणकारी या उपद्रव फैलाने वाली, अथवा अन्य निवासियों को परेशान करने वाली गतिविधि नहीं की जाएगी। विशेष रूप से, आवासीय फ्लैट में कोई पेइंग-गेस्ट (पी.जी.), हॉस्टल या व्यावसायिक लॉजिंग नहीं चलाई जाएगी।",
        "<b>सोसाइटी के नियमों का पालन:</b> क्रेता / किरायेदार सोसाइटी के उपनियमों, प्रस्तावों, नियमों एवं विनियमों (सूची पत्रक नं. 1 और 2 सहित) तथा गुजरात सहकारी समिति अधिनियम, 1961 का पूर्ण पालन करने के लिए सहमत है, और लागू रखरखाव शुल्क एवं अन्य देय राशि नियमित रूप से समय पर अदा करेगा।",
        "<b>बकाया का भुगतान:</b> इस यूनिट के सभी रखरखाव शुल्क, दंड एवं अन्य बकाया हस्तांतरण की तारीख तक पूर्ण रूप से चुका दिए गए हैं / चुका दिए जाएंगे। कोई भी बकाया पूर्ण रूप से चुकाने के बाद ही अनापत्ति प्रमाणपत्र जारी किया जाएगा।",
        "<b>जिम्मेदारी:</b> क्रेता / किरायेदार पुष्टि करता है कि उसने यूनिट का निरीक्षण कर लिया है। सोसाइटी का अनापत्ति प्रमाणपत्र केवल सोसाइटी स्तर के विषयों तक सीमित है और यह संपत्ति के स्वामित्व, टाइटल या कानूनी अधिकार का प्रमाण नहीं है। किराये पर देने की स्थिति में मालिक 7 दिनों के भीतर किराया करार की प्रति और पुलिस सत्यापन सोसाइटी को देगा (नियम 1.4)।",
        "<b>सत्यता:</b> ऊपर दी गई सभी जानकारी सत्य एवं पूर्ण है। कोई भी जानकारी गलत पाए जाने पर सोसाइटी यह अनापत्ति प्रमाणपत्र रद्द कर सकती है।"],
      online: (n, d) => `${d} को ${n} द्वारा घोषणाएँ ऑनलाइन स्वीकार की गईं।`, sOwner: "मालिक / आवेदक के हस्ताक्षर", sIn: "क्रेता / किरायेदार के हस्ताक्षर",
      pC: "भाग C — संलग्न दस्तावेज़", docs: { deed: "बिक्री विलेख / बिक्री अनुबंध", rent: "किराया करार", id_owner: "मालिक का पहचान एवं पता प्रमाण", id_in: "क्रेता / किरायेदार का पहचान एवं पता प्रमाण", share: "शेयर प्रमाणपत्र",
        receipt: "नवीनतम रखरखाव रसीद", ashant: "अशांत धारा / कलेक्टर अनुमति", police: "पुलिस सत्यापन", photo: "क्रेता / किरायेदार का फोटो", other: "अन्य" },
      pD: "भाग D — अनापत्ति प्रमाणपत्र (प्रबंध समिति द्वारा जारी)", office: "कार्यालय उपयोग हेतु — समिति द्वारा भरा जाएगा", issued: "जारी करने की तिथि", valid: "वैध तक",
      flat: "फ्लैट", cert: (soc, txn, unit, ow, inn, role) => `प्रमाणित किया जाता है कि <b>${soc}</b> को श्री/श्रीमती <b>${ow}</b> (मालिक) द्वारा <b>${unit}</b> के श्री/श्रीमती <b>${inn}</b> (${role}) को ${txn} पर, निम्नलिखित शर्तों के अधीन, <b>कोई आपत्ति नहीं</b> है:`,
      txw: { sale: "बिक्री", rent: "किराये पर देने", gift: "हस्तांतरण", other: "हस्तांतरण" }, role: { sale: "क्रेता", rent: "किरायेदार", gift: "अंतरिती", other: "अंतरिती" },
      k: ["इस यूनिट का सारा बकाया चुका दिया गया है (कोषाध्यक्ष द्वारा सत्यापित)।", "जहाँ अशांत धारा लागू हो, वहाँ कलेक्टर की अनुमति पक्षकारों को लेनी होगी।", "क्रेता / किरायेदार सोसाइटी के उपनियमों एवं नियमों का पालन करेगा।",
        (n, d) => `केवल इसी लेन-देन के लिए, जारी करने की तिथि से ${n} दिनों तक (${d} तक) मान्य।`, "सोसाइटी की अनापत्ति टाइटल या स्वामित्व का प्रमाण नहीं है।"],
      kRent: "पंजीकृत किराया करार की प्रति एवं पुलिस सत्यापन 7 दिनों में सोसाइटी को देना होगा। पेइंग-गेस्ट (पी.जी.) / हॉस्टल उपयोग वर्जित।",
      kSale: "स्थानांतरण शुल्क प्राप्त होने के बाद शेयर प्रमाणपत्र में नाम बदला जाएगा।",
      dues: "बकाया स्थिति (कोषाध्यक्ष)", nil: "कोई बकाया नहीं", pend: "बकाया", tfee: "स्थानांतरण शुल्क", rec: "रसीद / UTR", note: "समिति की टिप्पणी", treas: "कोषाध्यक्ष की टिप्पणी",
      chair: "अध्यक्ष", sec: "सचिव", tre: "कोषाध्यक्ष", seal: "(सोसाइटी की मुहर)", comm: "सेरेनिटी स्पेस समिति", rej: "अनापत्ति प्रमाणपत्र अस्वीकृत", reason: "कारण",
      wait: "स्थिति: समिति के निर्णय की प्रतीक्षा।", printed: "मुद्रण तिथि" },
    gu: { reg: "ગુજરાત સહકારી મંડળી અધિનિયમ, 1961 હેઠળ નોંધાયેલ", regNo: "રજિ. નં.", title: "ના-વાંધા પ્રમાણપત્ર (NOC)", sub: "ફ્લેટ / દુકાનના વેચાણ, ભાડે આપવા કે તબદીલી માટે અરજી અને પ્રમાણપત્ર",
      inw: "આવક (ઇનવર્ડ) નં.", out: "જાવક (આઉટવર્ડ) નં.", recd: "મળ્યાની તારીખ", app: "અરજી નં.", copy: "ગુજરાતી નકલ",
      pA: "ભાગ A — અરજી (અરજદાર દ્વારા ભરેલ)", txn: "વ્યવહારનો પ્રકાર", tx_sale: "વેચાણ", tx_rent: "ભાડે આપવું", tx_gift: "તબદીલી – ભેટ / કુટુંબ", tx_other: "અન્ય",
      s1: "1) માલિક / અરજદાર (હાલના સભ્ય) ની વિગત", name: "પૂરું નામ", unit: "ફ્લેટ / દુકાન નં. અને બ્લોક", share: "શેર સર્ટિફિકેટ નં.", co: "સહ-માલિકો", mob: "મોબાઈલ નં.", email: "ઈ-મેઈલ", newaddr: "વેચાણ પછીનું સરનામું",
      s2: "2) આવનાર પક્ષ (ખરીદનાર / ભાડૂઆત) ની વિગત", addr: "હાલનું સરનામું", occ: "વ્યવસાય", work: "નોકરીદાતા / ધંધો", native: "મૂળ વતન", rel: "ધર્મ (અશાંત ધારા ચકાસણી માટે)",
      coming: "કયા રૂપે આવે છે", ca_family: "કુટુંબ", ca_bachelor: "બેચલર", ca_live_in: "લિવ-ઇન", ca_other: "અન્ય", fam: "કુટુંબના સભ્યો", adults: "પુખ્ત", kids: "બાળકો", members: "નામ અને સંબંધ",
      s3: "3) યુનિટ અને ઉપયોગની વિગત", type: "યુનિટનો પ્રકાર", shop: "દુકાન", use: "ઉપયોગનો હેતુ", use_res: "ફક્ત રહેઠાણ", use_biz: "વ્યવસાય", period: "ભાડાની મુદત", deal: "વેચાણ / તબદીલીની સંભવિત તારીખ",
      fromTo: (a, b) => `${a} થી ${b} સુધી`, ash: "અશાંત ધારા મંજૂરી", as_na: "લાગુ પડતું નથી", as_obtained: "મેળવેલ", as_applied: "અરજી કરેલ",
      pB: "ભાગ B — સંયુક્ત ઘોષણાઓ", bIntro: "અમે, આ વ્યવહારના પક્ષકારો, સંયુક્તપણે ઘોષણા અને બાંહેધરી આપીએ છીએ કે:",
      c: ["<b>અશાંત ધારો:</b> અમે સમજીએ છીએ કે આ વ્યવહાર ‘ગુજરાત અશાંત વિસ્તારમાં સ્થાવર મિલકતની તબદીલી પર પ્રતિબંધ અને ભાડૂઆતોના રક્ષણ અધિનિયમ, 1991’ (અશાંત ધારો) ને આધીન છે. જો યુનિટ જાહેર થયેલા અશાંત વિસ્તારમાં આવતું હોય, તો પક્ષકારો સક્ષમ અધિકારી / કલેક્ટરની પૂર્વ મંજૂરી મેળવશે, અને અધિનિયમ હેઠળ સરકાર દ્વારા સમયાંતરે બહાર પાડવામાં આવતા નવીનતમ નિયમો, સુધારા અને જાહેરનામાઓનું પાલન પણ કરશે. સોસાયટીનું આ ના-વાંધા પ્રમાણપત્ર તે વૈધાનિક મંજૂરીનો વિકલ્પ નથી.",
        "<b>ઉપયોગ અને પ્રવૃત્તિઓ:</b> યુનિટનો ઉપયોગ ફક્ત તેના મંજૂર હેતુ માટે જ થશે — રહેણાંક ફ્લેટ ફક્ત રહેવા માટે, અને દુકાન ફક્ત સોસાયટીના પેટા-નિયમો તથા મ્યુનિસિપલ કાયદા હેઠળ મંજૂર કાયદેસર વ્યવસાય માટે. કોઈ ગેરકાયદેસર, જોખમી, પ્રદૂષણકારક, ઉપદ્રવ ફેલાવતી કે અન્ય રહેવાસીઓને ખલેલ પહોંચાડતી પ્રવૃત્તિ કરવામાં આવશે નહીં. ખાસ કરીને, રહેણાંક ફ્લેટમાં કોઈ પેઇંગ-ગેસ્ટ (પી.જી.), હોસ્ટેલ કે વ્યાવસાયિક લોજિંગ વ્યવસ્થા ચલાવવામાં આવશે નહીં.",
        "<b>સોસાયટીના નિયમોનું પાલન:</b> ખરીદનાર / ભાડૂઆત સોસાયટીના પેટા-નિયમો, ઠરાવો, નિયમો અને વિનિયમો (સૂચી પત્રક નં. ૧ અને ૨ સહિત) તથા ગુજરાત સહકારી મંડળી અધિનિયમ, 1961 નું સંપૂર્ણ પાલન કરવા સંમત છે, અને લાગુ પડતા મેઈન્ટેનન્સ ચાર્જ અને અન્ય લેણાં નિયમિત અને સમયસર ભરશે.",
        "<b>બાકી લેણાંની ચૂકવણી:</b> આ યુનિટના તમામ મેઈન્ટેનન્સ ચાર્જ, દંડ અને અન્ય લેણાં તબદીલીની તારીખ સુધી સંપૂર્ણપણે ચૂકવી દેવાયાં છે / ચૂકવી દેવાશે. કોઈ પણ બાકી લેણું સંપૂર્ણ ચૂકતે થયા પછી જ ના-વાંધા પ્રમાણપત્ર આપવામાં આવશે.",
        "<b>જવાબદારી:</b> ખરીદનાર / ભાડૂઆત પુષ્ટિ કરે છે કે તેણે યુનિટ તપાસી લીધું છે. સોસાયટીનું ના-વાંધા પ્રમાણપત્ર ફક્ત સોસાયટી સ્તરની બાબતો પૂરતું મર્યાદિત છે અને તે મિલકતના ટાઈટલ, માલિકી કે કાનૂની હકનું પ્રમાણ નથી. ભાડે આપવાના કિસ્સામાં માલિક ૭ દિવસમાં ભાડા કરારની નકલ અને પોલીસ વેરીફીકેશન સોસાયટીને આપશે (નિયમ 1.4).",
        "<b>સત્યતા:</b> ઉપર આપેલી તમામ માહિતી સાચી અને સંપૂર્ણ છે. કોઈ પણ માહિતી ખોટી જણાય તો સોસાયટી આ ના-વાંધા પ્રમાણપત્ર રદ કરી શકે છે."],
      online: (n, d) => `${d} ના રોજ ${n} દ્વારા ઘોષણાઓ ઓનલાઈન સ્વીકારેલ.`, sOwner: "માલિક / અરજદારની સહી", sIn: "ખરીદનાર / ભાડૂઆતની સહી",
      pC: "ભાગ C — સાથે જોડેલા દસ્તાવેજો", docs: { deed: "વેચાણ દસ્તાવેજ / બાનાખત", rent: "ભાડા કરાર", id_owner: "માલિકના ઓળખ અને સરનામાનો પુરાવો", id_in: "ખરીદનાર / ભાડૂઆતના ઓળખ અને સરનામાનો પુરાવો", share: "શેર સર્ટિફિકેટ",
        receipt: "છેલ્લી મેઈન્ટેનન્સ પહોંચ", ashant: "અશાંત ધારા / કલેક્ટર મંજૂરી", police: "પોલીસ વેરીફીકેશન", photo: "ખરીદનાર / ભાડૂઆતનો ફોટો", other: "અન્ય" },
      pD: "ભાગ D — ના-વાંધા પ્રમાણપત્ર (કારોબારી કમિટી દ્વારા)", office: "ઓફિસ ઉપયોગ માટે — કમિટી દ્વારા ભરવાનું", issued: "આપ્યાની તારીખ", valid: "માન્ય તારીખ સુધી",
      flat: "ફ્લેટ", cert: (soc, txn, unit, ow, inn, role) => `આથી પ્રમાણિત કરવામાં આવે છે કે <b>${soc}</b> ને શ્રી/શ્રીમતી <b>${ow}</b> (માલિક) દ્વારા <b>${unit}</b> ના શ્રી/શ્રીમતી <b>${inn}</b> (${role}) ને ${txn} સામે, નીચેની શરતોને આધીન, <b>કોઈ વાંધો નથી</b>:`,
      txw: { sale: "વેચાણ", rent: "ભાડે આપવા", gift: "તબદીલી", other: "તબદીલી" }, role: { sale: "ખરીદનાર", rent: "ભાડૂઆત", gift: "મેળવનાર", other: "મેળવનાર" },
      k: ["આ યુનિટના તમામ લેણાં ચૂકતે થયેલ છે (ટ્રેઝરર દ્વારા ખરાઈ).", "અશાંત ધારો લાગુ પડતો હોય ત્યાં કલેક્ટરની મંજૂરી પક્ષકારોએ મેળવવાની રહેશે.", "ખરીદનાર / ભાડૂઆત સોસાયટીના પેટા-નિયમો અને નિયમોનું પાલન કરશે.",
        (n, d) => `ફક્ત આ વ્યવહાર માટે, આપ્યાની તારીખથી ${n} દિવસ (${d} સુધી) માન્ય.`, "સોસાયટીનો ના-વાંધો ટાઈટલ કે માલિકીનું પ્રમાણ નથી."],
      kRent: "નોંધાયેલ ભાડા કરારની નકલ અને પોલીસ વેરીફીકેશન ૭ દિવસમાં સોસાયટીને આપવાના રહેશે. પેઇંગ-ગેસ્ટ (પી.જી.) / હોસ્ટેલ ઉપયોગની મનાઈ છે.",
      kSale: "ટ્રાન્સફર ફી મળ્યા બાદ શેર સર્ટિફિકેટમાં નામ બદલી આપવામાં આવશે.",
      dues: "લેણાંની સ્થિતિ (ટ્રેઝરર)", nil: "કોઈ લેણું નથી", pend: "બાકી લેણું", tfee: "ટ્રાન્સફર ફી", rec: "પહોંચ / UTR", note: "કમિટીની નોંધ", treas: "ટ્રેઝરરની નોંધ",
      chair: "ચેરમેન", sec: "સેક્રેટરી", tre: "ટ્રેઝરર", seal: "(સોસાયટીની સીલ)", comm: "સેરેનિટી સ્પેસ કમિટી", rej: "ના-વાંધા પ્રમાણપત્ર મંજૂર નથી", reason: "કારણ",
      wait: "સ્થિતિ: કમિટીના નિર્ણયની રાહ.", printed: "છાપ્યાની તારીખ" },
  };
  const DOCK = ["deed", "rent", "id_owner", "id_in", "share", "receipt", "ashant", "police", "photo", "other"];
  function nocPages(r, lh, L, validityDays) {
    const T = NT[L], soc = L === "gu" ? lh.name_gu : L === "hi" ? lh.name_hi : lh.name, shop = r.unit_use === "business";
    const unitTxt = `${shop ? T.shop : T.flat} ${r.block}-${r.flat}`, mails = (x) => (x ? e(x) : "");
    const kinds = new Set((r.docs || []).map((d) => d.k)), names = (k) => (r.docs || []).filter((d) => d.k === k).map((d) => e(d.name || "")).filter(Boolean).join(", ");
    const pA = `${head(lh, soc, L === "en" ? "" : lh.name, T.reg, T.regNo)}
      <div class="ptitle">${T.title}</div><div class="psub">${T.sub}</div>
      ${nos([[T.inw, r.inward_no], [T.recd, fd(r.created_at)], [T.app, `#${r.app_no}`]])}
      ${band(T.pA)}
      <div class="pl"><b>${T.txn}:</b> ${opts([["sale", T.tx_sale], ["rent", T.tx_rent], ["gift", T.tx_gift], ["other", T.tx_other + (r.txn_other ? `: ${e(r.txn_other)}` : "")]], r.txn_type)}</div>
      <div class="ps">${T.s1}</div>
      ${tbl([row(T.name, e(r.owner_name)), row(T.unit, `${e(r.block)}-${e(r.flat)}`), row(T.share, e(r.share_cert_no)), row(T.co, e(r.co_owners)), row(T.mob, e(r.owner_mobile)), row(T.email, mails(r.owner_email)),
             ...(r.txn_type === "rent" ? [] : [row(T.newaddr, e(r.owner_new_address))])])}
      <div class="ps">${T.s2}</div>
      ${tbl([row(T.name, e(r.in_name)), row(T.addr, e(r.in_address)), row(T.mob, e(r.in_mobile)), row(T.email, mails(r.in_email)), row(T.occ, e(r.in_occupation)), row(T.work, e(r.in_workplace)),
             row(T.native, e(r.in_native)), row(T.rel, e(r.in_religion)),
             ...(shop ? [] : [row(T.coming, opts([["family", T.ca_family], ["bachelor", T.ca_bachelor], ["live_in", T.ca_live_in], ["other", T.ca_other + (r.coming_other ? `: ${e(r.coming_other)}` : "")]], r.coming_as)),
               row(T.fam, r.adults ? `${r.adults} ${T.adults} · ${r.children || 0} ${T.kids}` : ""), row(T.members, e(r.members))])])}
      <div class="ps">${T.s3}</div>
      ${tbl([row(T.type, opts([["2 BHK", "2 BHK"], ["3 BHK", "3 BHK"], ["shop", T.shop]], shop ? "shop" : bhk(r.block))),
             row(T.use, shop ? `${box(true)} ${T.use_biz}: ${e(r.business)}` : `${box(true)} ${T.use_res}`),
             r.txn_type === "rent" ? row(T.period, T.fromTo(fd(r.rent_from), fd(r.rent_to))) : row(T.deal, fd(r.deal_date)),
             row(T.ash, opts([["na", T.as_na], ["obtained", T.as_obtained], ["applied", T.as_applied]], r.ashant) + (r.ashant_note ? ` · ${e(r.ashant_note)}` : ""))])}`;
    const pB = `${band(T.pB)}<p class="pp"><b>${T.bIntro}</b></p><ol class="pol">${T.c.map((c) => `<li>${c}</li>`).join("")}</ol>
      <p class="pp pmut">${r.declared_at ? T.online(e(r.owner_name), fd(r.declared_at)) : ""}</p>${sigs([T.sOwner, T.sIn])}
      ${band(T.pC)}<div class="pdocs">${DOCK.map((k) => `<div>${box(kinds.has(k))} ${T.docs[k]}${kinds.has(k) && names(k) ? ` <span class="pmut">(${names(k)})</span>` : ""}</div>`).join("")}</div>`;
    let pD = `${band(T.pD)}`;
    if (r.status === "approved") {
      const days = r.valid_until && r.issued_on ? Math.round((Date.parse(r.valid_until) - Date.parse(r.issued_on)) / 864e5) : validityDays || 90;
      const role = T.role[r.txn_type], conds = [T.k[0], T.k[1], T.k[2], T.k[3](days, fd(r.valid_until)), T.k[4], r.txn_type === "rent" ? T.kRent : T.kSale];
      pD += `${nos([[T.out, r.outward_no], [T.issued, fd(r.issued_on)], [T.valid, fd(r.valid_until)]])}
        <p class="pp">${T.cert(e(soc), T.txw[r.txn_type], unitTxt, e(r.owner_name), e(r.in_name), role)}</p>
        <ul class="pul">${conds.map((c) => `<li>${c}</li>`).join("")}</ul>
        ${tbl([row(T.dues, `${box(!Number(r.dues_at_issue) || !!r.dues_note)} ${T.nil}${Number(r.dues_at_issue) ? ` · ${T.pend} ${rs(r.dues_at_issue)}` : ""}${r.dues_note ? ` · ${T.treas}: ${e(r.dues_note)}` : ""}`),
               row(T.tfee, `${rs(r.transfer_fee)}${r.fee_ref ? ` · ${T.rec}: ${e(r.fee_ref)}` : ""}`), ...(r.committee_note ? [row(T.note, e(r.committee_note))] : [])])}
        ${sigs([T.chair, T.sec, T.tre])}<div class="pseal">${T.seal}</div><div class="pcomm">${T.comm}</div>`;
    } else if (r.status === "rejected") {
      pD += `${nos([[T.out, r.outward_no], [T.issued, fd(r.decided_at)]])}<div class="prej">${T.rej}</div>${tbl([row(T.reason, e(r.committee_note))])}${sigs([T.chair, T.sec, T.tre])}<div class="pcomm">${T.comm}</div>`;
    } else {
      pD += `<p class="pp pmut">${T.office}. ${T.wait}</p>${nos([[T.out, ""], [T.issued, ""], [T.valid, ""]])}
        <p class="pp">${T.cert(e(soc), T.txw[r.txn_type], unitTxt, e(r.owner_name), e(r.in_name), T.role[r.txn_type])}</p>
        ${tbl([row(T.dues, `${box(false)} ${T.nil} &nbsp; ${box(false)} ${T.pend} ₹ <span class="pline" style="min-width:25%"></span>`), row(T.tfee, ""), row(T.note, "", 1)])}
        ${sigs([T.chair, T.sec, T.tre])}<div class="pseal">${T.seal}</div><div class="pcomm">${T.comm}</div>`;
    }
    const ft = foot(`${T.copy} · ${T.inw}: ${e(r.inward_no || "–")}${r.outward_no ? ` · ${T.out}: ${e(r.outward_no)}` : ""} · ${T.printed} ${fd(new Date().toISOString())}`);
    return [`<section class="prt-page" lang="${L}">${pA}${ft}</section>`, `<section class="prt-page" lang="${L}">${pB}${ft}</section>`, `<section class="prt-page" lang="${L}">${pD}${ft}</section>`];
  }

  // ---------- Hall booking (English / Gujarati labels together) ----------
  const bl = (en, gu) => `${en} <span class="pgu">/ ${gu}</span>`;
  const OCC = { birthday: "Birthday / જન્મદિવસ", anniversary: "Anniversary / વર્ષગાંઠ", wedding: "Wedding function / લગ્ન પ્રસંગ", religious: "Katha / puja / satsang / કથા-પૂજા", gettogether: "Get-together / મિલન",
    besnu: "Besnu without food / જમણ વગરનું બેસણું", besnu_food: "Besnu with food / જમણ સાથે બેસણું", meeting: "Meeting / મીટિંગ", other: "Other / અન્ય" };
  const SLOT = { day: "Day / દિવસ", night: "Night / રાત્રિ", full: "Full day & night / આખો દિવસ અને રાત" };
  const FOOD = { none: "No food / જમણ નહીં", packed: "Packed food / પેક ફૂડ", caterer: "Caterer brings cooked food / કેટરર રાંધેલું લાવશે", cook: "Cooking on site (LPG) / સ્થળ પર રસોઈ (LPG)" };
  const SOUND = { none: "No sound / સાઉન્ડ નહીં", speaker: "Speaker / mic / સ્પીકર-માઈક", dj: "DJ / band / ડીજે-બેન્ડ" };
  const placeList = (r) => (r.places && r.places.length ? r.places : [{ venue_name: r.venue_name, venue_key: r.venue_key, venue_other: r.venue_other, area_block: r.area_block }]);
  const pname = (p) => (p.venue_key === "other" ? `Other: ${e(p.venue_other || "")}` : e(p.venue_name || p.venue_key)) + (p.area_block && !String(p.venue_name || "").includes(`${p.area_block} block`) ? ` – ${p.area_block} block` : "");
  function hallPages(r, lh) {
    const tot = Number(r.charge || 0) + Number(r.deposit || 0);
    const p1 = `${head(lh, lh.name, lh.name_gu, "Registered under the Gujarat Co-operative Societies Act, 1961", "Reg. No.")}
      <div class="ptitle">APPLICATION FOR FUNCTION BOOKING (COMMON AREA)</div><div class="psub">પ્રસંગ માટે કોમન જગ્યાના ઉપયોગની અરજી</div>
      ${nos([[bl("Inward No.", "આવક નં."), r.inward_no], [bl("Date received", "તારીખ"), fd(r.created_at)], [bl("Application", "અરજી"), `#${r.app_no}`]])}
      ${band(bl("Applicant", "અરજદાર"))}
      ${tbl([row(bl("Flat", "ફ્લેટ"), `${e(r.block)}-${e(r.flat)}`), row(bl("Name", "નામ"), e(r.applicant_name)), row(bl("Mobile", "મોબાઈલ"), e(r.mobile)),
             row(bl("Applicant is", "અરજદાર"), opts([["owner", "Owner / માલિક"], ["tenant", "Tenant / ભાડૂઆત"]], r.occupant))])}
      ${band(bl("Program", "પ્રસંગ"))}
      ${tbl([row(bl("Program", "પ્રસંગ"), e(OCC[r.occasion] || r.occasion) + (r.occasion_note ? ` – ${e(r.occasion_note)}` : "")), row(bl("Date", "તારીખ"), fd(r.on_date)),
             row(bl("Time", "સમય"), e(SLOT[r.slot] || r.slot)), row(bl("Expected guests", "અંદાજિત મહેમાન"), e(r.guests)),
             row(bl("Place(s)", "જગ્યા"), `<ol class="pol" style="margin:0">${placeList(r).map((p) => `<li>${pname(p)}</li>`).join("")}</ol>`),
             row(bl("Food", "જમણ"), e(FOOD[r.food] || r.food) + (r.cook_area ? `<br><b>Cooking area / રસોઈની જગ્યા:</b> ${e(r.cook_area)}` : "")),
             row(bl("Sound", "સાઉન્ડ"), e(SOUND[r.sound] || r.sound) + (r.sound !== "none" ? ` · ${tm(r.sound_from) ? tm(r.sound_from) + " – " : ""}${tm(r.sound_until)}` : "")),
             row(bl("Own pandal / tent", "પોતાનો મંડપ"), box(r.tent) + (r.tent ? " Yes / હા" : " No / ના")),
             row(bl("Electricity from block's common connection", "બ્લોકના કોમન કનેક્શનમાંથી વીજળી"), box(r.extra_power) + (r.extra_power ? " Yes / હા" : " No / ના"))])}
      ${band(bl("Charges & payment", "ચાર્જ અને ચુકવણી"))}
      ${tbl([row(bl("Charge", "ચાર્જ"), rs(r.charge)), row(bl("Refundable deposit", "પરત મળતી ડીપોઝીટ"), rs(r.deposit)), row(bl("Total paid", "કુલ ચુકવણી"), `<b>${rs(tot)}</b>`),
             row(bl("Paid by", "ચુકવણી"), r.pay_mode === "upi" ? `UPI · UTR ${e(r.pay_ref)}` : r.pay_mode === "office" ? "Society office (cheque) / સોસાયટી ઓફિસ" : "–"),
             row(bl("Payment received (committee)", "ચુકવણી મળી (કમિટી)"), box(r.pay_ok) + (r.pay_ok ? " ✓" : ""))])}
      ${band(bl("Undertaking", "બાંહેધરી"))}
      <p class="pp">I have read the Serenity Space booking rules and agree to follow them. I will keep sound off after 10:00 pm and at a level that does not disturb other residents, hand back the place clean by the time given in the rules, and pay for any damage. The committee may deduct cleaning or damage costs from my deposit. The booking is confirmed only after committee approval.</p>
      <p class="pp pgu">મેં સેરેનિટી સ્પેસના બુકિંગના નિયમો વાંચ્યા છે અને તેનું પાલન કરીશ. રાત્રે 10:00 પછી સાઉન્ડ બંધ રાખીશ અને અન્ય રહેવાસીઓને ખલેલ ન પહોંચે તેટલો જ રાખીશ, નિયમ મુજબના સમયમાં જગ્યા સ્વચ્છ કરીને પાછી સોંપીશ અને કોઈ નુકસાન થાય તો ભરપાઈ કરીશ. સફાઈ કે નુકસાનનો ખર્ચ કમિટી ડીપોઝીટમાંથી કાપી શકે છે. કમિટીની મંજૂરી પછી જ બુકિંગ પાકું ગણાશે.</p>
      <p class="pp pmut">Accepted online on ${fd(r.undertaking_at)} / ${fd(r.undertaking_at)} ના રોજ ઓનલાઈન સ્વીકારેલ.</p>${sigs([bl("Signature of applicant", "અરજદારની સહી")])}`;
    const pages = [p1];
    if (["approved", "completed", "cancelled"].includes(r.status) && r.outward_no) {
      pages.push(`${head(lh, lh.name, lh.name_gu, "Registered under the Gujarat Co-operative Societies Act, 1961", "Reg. No.")}
        <div class="ptitle">PERMISSION LETTER</div><div class="psub">મંજૂરી પત્ર</div>
        ${nos([[bl("Outward No.", "જાવક નં."), r.outward_no], [bl("Date", "તારીખ"), fd(r.decided_at)], [bl("Inward No.", "આવક નં."), r.inward_no]])}
        <p class="pp">To: <b>${e(r.applicant_name || "")}</b>, Flat <b>${e(r.block)}-${e(r.flat)}</b></p>
        <p class="pp">Permission is given to use <b>${placeList(r).map(pname).join(" + ")}</b> on <b>${fd(r.on_date)}</b> (${e(SLOT[r.slot])}) for <b>${e(OCC[r.occasion] || r.occasion)}</b>, for up to ${e(r.guests)} guests, on the following conditions:</p>
        <p class="pp pgu">ઉપર જણાવેલ જગ્યાનો ઉપયોગ નીચેની શરતોને આધીન કરવાની મંજૂરી આપવામાં આવે છે:</p>
        <ol class="pol">
          <li>${r.sound === "none" ? "No sound system is permitted for this booking." : `Sound only from ${tm(r.sound_from) || "–"} to ${tm(r.sound_until)}.`} Sound is not allowed after 10:00 pm (police notification); keep it only as loud as needed. <span class="pgu">રાત્રે 10:00 પછી સાઉન્ડની મંજૂરી નથી.</span></li>
          <li>Hand back the place clean, with decoration, tents and all material removed: a night program by 10:00 am the next morning, a day program the same evening. <span class="pgu">જગ્યા સ્વચ્છ કરીને સમયસર પાછી સોંપવી.</span></li>
          <li>If the place is not clean or a resident complains, the committee will get it cleaned and deduct the cost from the deposit of ${rs(r.deposit)}. <span class="pgu">સફાઈનો ખર્ચ ડીપોઝીટમાંથી કપાશે.</span></li>
          <li>The committee does not provide a pandal, chairs, lights or electricity. Electricity may be taken only from the common connection of the block where the program is held, through an MCB, by an electrician. <span class="pgu">મંડપ અને વીજળીની વ્યવસ્થા અરજદારે કરવાની.</span></li>
          ${r.food === "cook" ? `<li>LPG cooking only at: ${e(r.cook_area)} – away from vehicles, buildings, the lift and meter rooms; keep a fire extinguisher ready. <span class="pgu">LPG રસોઈ ફક્ત જણાવેલ જગ્યાએ.</span></li>` : ""}
          <li>Do not block driveways, fire exits or other residents' parking. <span class="pgu">રસ્તા, ફાયર એક્ઝિટ કે પાર્કિંગ રોકવા નહીં.</span></li>
          <li>The deposit is refunded within 7 days if the place is clean and undamaged and there is no complaint. <span class="pgu">ડીપોઝીટ ૭ દિવસમાં પરત મળશે.</span></li>
        </ol>
        ${r.committee_note ? tbl([row(bl("Committee note", "કમિટીની નોંધ"), e(r.committee_note))]) : ""}
        ${sigs([bl("Chairman", "ચેરમેન"), bl("Secretary", "સેક્રેટરી"), bl("Treasurer", "ટ્રેઝરર")])}<div class="pseal">(Society seal / સોસાયટીની સીલ)</div><div class="pcomm">Serenity Space Committee</div>`);
    } else if (r.status === "rejected" && r.outward_no) {
      pages.push(`${head(lh, lh.name, lh.name_gu, "Registered under the Gujarat Co-operative Societies Act, 1961", "Reg. No.")}
        <div class="ptitle">BOOKING NOT APPROVED</div><div class="psub">બુકિંગ મંજૂર નથી</div>
        ${nos([[bl("Outward No.", "જાવક નં."), r.outward_no], [bl("Date", "તારીખ"), fd(r.decided_at)], [bl("Inward No.", "આવક નં."), r.inward_no]])}
        ${tbl([row(bl("Flat", "ફ્લેટ"), `${e(r.block)}-${e(r.flat)}`), row(bl("Date of program", "પ્રસંગની તારીખ"), fd(r.on_date)), row(bl("Reason", "કારણ"), e(r.committee_note))])}
        <p class="pp">Any amount paid will be refunded in full. / ચૂકવેલ રકમ પૂરેપૂરી પરત મળશે.</p>${sigs([bl("Secretary", "સેક્રેટરી"), bl("Treasurer", "ટ્રેઝરર")])}<div class="pcomm">Serenity Space Committee</div>`);
    }
    const ft = foot(`Function booking · Inward ${e(r.inward_no || "–")}${r.outward_no ? ` · Outward ${e(r.outward_no)}` : ""} · Printed on ${fd(new Date().toISOString())}`);
    return pages.map((p) => `<section class="prt-page pcompact">${p}${ft}</section>`);
  }

  // ---------- EV charging ----------
  function evPages(r, lh) {
    const V = typeof EVCH !== "undefined" ? EVCH : { VT: {}, CT: {}, SUP: {} };
    const p1 = `${head(lh, lh.name, lh.name_gu, "Registered under the Gujarat Co-operative Societies Act, 1961", "Reg. No.")}
      <div class="ptitle">EV CHARGER REGISTRATION</div><div class="psub">EV ચાર્જર નોંધણી ફોર્મ</div>
      ${nos([[bl("Inward No.", "આવક નં."), r.inward_no], [bl("Date received", "તારીખ"), fd(r.created_at)], [bl("Form", "ફોર્મ"), `#${r.app_no}`]])}
      ${band(bl("Applicant", "અરજદાર"))}
      ${tbl([row(bl("Flat", "ફ્લેટ"), `${e(r.block)}-${e(r.flat)}`), row(bl("Name", "નામ"), e(r.applicant_name)), row(bl("Mobile", "મોબાઈલ"), e(r.mobile)),
             row(bl("Applicant is", "અરજદાર"), opts([["owner", "Owner / માલિક"], ["tenant", "Tenant / ભાડૂઆત"]], r.occupant)),
             row(bl("This form is for", "આ ફોર્મ"), opts([["new", "New charger (approval) / નવું ચાર્જર"], ["existing", "Already installed / પહેલેથી લગાવેલ"]], r.request_type))])}
      ${band(bl("Vehicle & charger", "વાહન અને ચાર્જર"))}
      ${tbl([row(bl("Vehicle", "વાહન"), `${e(V.VT[r.vehicle_type] || r.vehicle_type)} · ${e(r.vehicle_model)}${r.vehicle_no ? ` · ${e(r.vehicle_no)}` : ""}`),
             row(bl("Charger type", "ચાર્જરનો પ્રકાર"), e(V.CT[r.charger_type] || r.charger_type)), row(bl("Rating", "ક્ષમતા"), `${Number(r.kw)} kW`),
             row(bl("Power supply", "વીજ પુરવઠો"), e(V.SUP[r.supply] || r.supply)), row(bl("Installer", "ઇન્સ્ટોલર"), e(r.installer)), row(bl("Installed on", "લગાવ્યાની તારીખ"), fd(r.installed_on)),
             row(bl("Usual charging time", "સામાન્ય ચાર્જિંગ સમય"), r.charge_from ? `${tm(r.charge_from)} – ${tm(r.charge_to)}` : ""), row(bl("Estimated units / month", "અંદાજિત યુનિટ / મહિને"), r.est_kwh != null ? `≈ ${Math.round(r.est_kwh)} kWh` : ""),
             row(bl("Safety items", "સલામતી સાધનો"), `${box(r.rccb)} RCCB / RCD 30 mA &nbsp; ${box(r.earthing)} Earthing / અર્થિંગ &nbsp; ${box(r.dedicated_circuit)} Dedicated circuit / અલગ સર્કિટ`),
             row(bl("Photos attached", "ફોટા"), `${(r.photos || []).length}`)])}
      ${band(bl("Undertaking", "બાંહેધરી"))}
      <p class="pp">I confirm the details above are correct. I have read the Serenity Space EV Charging Policy and agree to follow it. I will not draw power from the common supply, will allow inspection by the society electrician, will fix any defect within the notice period, and accept responsibility for damage caused by my charger, wiring or vehicle while charging.</p>
      <p class="pp pgu">હું પુષ્ટિ કરું છું કે ઉપરની વિગતો સાચી છે. મેં EV ચાર્જિંગ નીતિ વાંચી છે અને તેનું પાલન કરીશ. કોમન સપ્લાયમાંથી વીજળી નહીં લઉં, સોસાયટીના ઇલેક્ટ્રિશિયનને તપાસ કરવા દઈશ, નોટિસ સમયમાં ખામી સુધારીશ, અને ચાર્જિંગ દરમિયાન થયેલ નુકસાનની જવાબદારી લઉં છું.</p>
      <p class="pp pmut">Accepted online on ${fd(r.undertaking_at)} (policy v${e(r.policy_version)}).</p>${sigs([bl("Signature of applicant", "અરજદારની સહી")])}`;
    const pages = [p1];
    if (["approved", "rejected"].includes(r.status) && r.outward_no) {
      const okd = r.status === "approved";
      pages.push(`${head(lh, lh.name, lh.name_gu, "Registered under the Gujarat Co-operative Societies Act, 1961", "Reg. No.")}
        <div class="ptitle">${okd ? "EV CHARGER APPROVAL" : "EV CHARGER – NOT APPROVED"}</div><div class="psub">${okd ? "EV ચાર્જર મંજૂરી પત્ર" : "EV ચાર્જર – મંજૂર નથી"}</div>
        ${nos([[bl("Outward No.", "જાવક નં."), r.outward_no], [bl("Date", "તારીખ"), fd(r.decided_at || r.updated_at)], [bl("Inward No.", "આવક નં."), r.inward_no]])}
        <p class="pp">To: <b>${e(r.applicant_name || "")}</b>, Flat <b>${e(r.block)}-${e(r.flat)}</b> – ${e(V.CT[r.charger_type] || r.charger_type)}, ${Number(r.kw)} kW, ${e(r.vehicle_model)}</p>
        ${okd ? `<ol class="pol"><li>Charging only from your own flat meter or the approved sub-meter – never from the society's common supply. <span class="pgu">ફક્ત પોતાના મીટરમાંથી ચાર્જિંગ.</span></li>
          <li>Keep the RCCB / RCD (30 mA), earthing and a dedicated circuit in working order. <span class="pgu">RCCB, અર્થિંગ અને અલગ સર્કિટ ચાલુ હાલતમાં રાખવા.</span></li>
          <li>Allow inspection by the society electrician and fix any defect within the notice period. <span class="pgu">ઇલેક્ટ્રિશિયનને તપાસ કરવા દેવી.</span></li>
          <li>Any change of charger, rating or location needs a fresh approval. <span class="pgu">ચાર્જર બદલવા નવી મંજૂરી લેવી.</span></li></ol>` : ""}
        ${r.committee_note ? tbl([row(bl(okd ? "Committee note" : "Reason", okd ? "કમિટીની નોંધ" : "કારણ"), e(r.committee_note))]) : ""}
        ${sigs([bl("Chairman", "ચેરમેન"), bl("Secretary", "સેક્રેટરી")])}<div class="pseal">(Society seal / સોસાયટીની સીલ)</div><div class="pcomm">Serenity Space Committee</div>`);
    }
    const ft = foot(`EV charging · Inward ${e(r.inward_no || "–")}${r.outward_no ? ` · Outward ${e(r.outward_no)}` : ""} · Printed on ${fd(new Date().toISOString())}`);
    return pages.map((p) => `<section class="prt-page pcompact">${p}${ft}</section>`);
  }

  // ---------- committee notice (one A4 page with an acknowledgement slip) ----------
  const NFAC = { hall: ["Function booking", "પ્રસંગ બુકિંગ"], evc: ["EV charger registration", "EV ચાર્જર નોંધણી"], meal: ["Event meal passes", "કાર્યક્રમના મીલ પાસ"], gym: ["Gym access", "જિમ"] };
  function noticePages(r, lh) {
    const gu = r.lang === "gu", L = (en, g) => (gu ? g : en), sg = r.signatories || [];
    const body = e(r.body).split(/\n{2,}/).map((p) => `<p class="pp">${p.replace(/\n/g, "<br>")}</p>`).join("");
    const unit = `${e(r.block)}-${e(r.flat)}`;
    return [`<section class="prt-page pnotice">${head(lh, gu ? lh.name_gu || lh.name : lh.name, gu ? lh.name : lh.name_gu, L("Registered under the Gujarat Co-operative Societies Act, 1961", "ગુજરાત સહકારી મંડળી અધિનિયમ, 1961 હેઠળ નોંધાયેલ"), L("Reg. No.", "નોંધણી નં."))}
      ${nos([[L("Outward No.", "જાવક નં."), r.out_no], [L("Date", "તારીખ"), fd(r.created_at)], [L("Flat", "ફ્લેટ"), unit]])}
      <div class="pto"><b>${L("To", "પ્રતિ")}:</b> ${e(r.owner_name || "")}${r.to_tenant ? ` <span class="pmut">(${L("and the occupant / tenant", "અને રહેનાર / ભાડૂઆત")})</span>` : ""}<br>${L("Flat", "ફ્લેટ")} ${unit}, ${e(lh.name)}</div>
      <div class="psubj"><b>${L("Subject", "વિષય")}:</b> ${e(r.subject)}</div>
      ${body}
      ${(r.facilities || []).length ? `<div class="pfac"><b>${L("Facilities that may be restricted", "બંધ થઈ શકે તેવી સુવિધાઓ")}:</b> ${r.facilities.map((k) => e((NFAC[k] || [k, k])[gu ? 1 : 0])).join(", ")}.<br><span class="pmut">${L("Essential services – water, electricity, lift, security and garbage collection – are never stopped.", "પાણી, વીજળી, લિફ્ટ, સુરક્ષા અને કચરાનો નિકાલ જેવી આવશ્યક સેવાઓ ક્યારેય બંધ થતી નથી.")}</span></div>` : ""}
      ${r.reply_by ? `<p class="pp"><b>${L("Reply / pay by", "જવાબ / ચુકવણીની છેલ્લી તારીખ")}: ${fd(r.reply_by)}</b></p>` : ""}
      <p class="pp">${L("For the Managing Committee", "મેનેજિંગ કમિટી વતી")}</p>
      ${sigs(sg.map((x) => `${e(x.name)}<br><span class="pmut">${e(gu ? x.role_gu || x.role : x.role)}</span>`))}<div class="pseal">(${L("Society seal", "સોસાયટીની સીલ")})</div>
      <div class="pcut">✂ ${L("cut here and return to the society office", "અહીંથી કાપીને સોસાયટી ઑફિસમાં પરત આપવું")}</div>
      <div class="pack"><div class="packt">${L("ACKNOWLEDGEMENT", "પહોંચ")}</div>
        <p class="pp">${L(`I have received notice <b>${e(r.out_no)}</b> dated ${fd(r.created_at)} for Flat <b>${unit}</b>.`, `ફ્લેટ <b>${unit}</b> માટે તારીખ ${fd(r.created_at)} ની નોટિસ <b>${e(r.out_no)}</b> મને મળી છે.`)}</p>
        ${tbl([row(L("Name", "નામ"), ""), row(L("Relation to the flat (owner / tenant / family)", "ફ્લેટ સાથેનો સંબંધ (માલિક / ભાડૂઆત / પરિવાર)"), ""), row(L("Date & time received", "મળ્યાની તારીખ અને સમય"), ""), row(L("Signature", "સહી"), "")])}
        <div class="pmut">${L("Delivered by", "પહોંચાડનાર")}: <span class="pline" style="min-width:40%"></span></div></div>
      ${foot(`${L("Notice", "નોટિસ")} ${e(r.out_no)} · ${L("Printed on", "છાપ્યા તારીખ")} ${fd(new Date().toISOString())}`)}</section>`];
  }

  // ---------- circular (notice board) ----------
  const CCAT = { general: ["General", "સામાન્ય"], maintenance: ["Maintenance", "જાળવણી"], shutdown: ["Water / power shutdown", "પાણી / વીજળી બંધ"], events: ["Events", "કાર્યક્રમો"], rules: ["Rules", "નિયમો"], emergency: ["EMERGENCY", "કટોકટી"] };
  function circularPages(r, lh) {
    const sg = r.signatories || [], para = (t) => e(t || "").split(/\n{2,}/).map((p) => `<p class="pp">${p.replace(/\n/g, "<br>")}</p>`).join("");
    const c = CCAT[r.category] || CCAT.general;
    return [`<section class="prt-page pnotice">${head(lh, lh.name, lh.name_gu, "Registered under the Gujarat Co-operative Societies Act, 1961", "Reg. No.")}
      <div class="ptitle">CIRCULAR / પરિપત્ર</div><div class="psub">${e(c[0])} · ${e(c[1])}</div>
      ${nos([["Ref. No.", r.out_no || ""], ["Date", fd(r.published_at || r.created_at || new Date().toISOString())], ["To", e(r.target_text || "All members")]])}
      <div class="psubj"><b>Subject:</b> ${e(r.title_en || "")}</div>${para(r.body_en)}
      ${r.title_gu || r.body_gu ? `<div class="pband">ગુજરાતી</div><div class="psubj"><b>વિષય:</b> ${e(r.title_gu || r.title_en || "")}</div>${para(r.body_gu)}` : ""}
      ${r.expires_on ? `<p class="pp pmut">Valid till / માન્ય: ${fd(r.expires_on)}</p>` : ""}
      <p class="pp">For the Managing Committee / મેનેજિંગ કમિટી વતી</p>
      ${sigs(sg.map((x) => `${e(x.name)}<br><span class="pmut">${e(x.role)}${x.role_gu ? " / " + e(x.role_gu) : ""}</span>`))}<div class="pseal">(Society seal)</div>
      ${foot(`Circular${r.out_no ? " " + e(r.out_no) : ""} · Printed on ${fd(new Date().toISOString())}`)}</section>`];
  }

  // ---------- helpdesk job card ----------
  function jobPages(r, lh) {
    const rows = [["Complaint no.", `<span class="pno">${e(r.no)}</span>`], ["Raised", fd(r.created_at) + " · " + e(r.raised_by || "")], ["Flat", e(r.unit)],
      ["Category", `${e(r.cat_name)} – ${e(r.sub_name || "")}${r.safety ? " · SAFETY" : ""}`], ["Place", e(r.kind === "common" ? `${r.area || ""}${r.floor ? ", floor " + r.floor : ""}${r.area_block ? " · Block " + r.area_block : ""}` : r.unit)],
      ["Priority / fix by", `${e(r.priority)} · ${fd(r.due_at)}`], ["Assigned to", e(r.assignee?.name || "–")], ["Best time to visit", e(r.visit_pref || "–")]];
    return [`<section class="prt-page pnotice">${head(lh, lh.name, lh.name_gu, "Registered under the Gujarat Co-operative Societies Act, 1961", "Reg. No.")}
      <div class="ptitle">HELPDESK JOB CARD / કામનું કાર્ડ</div>
      <table class="pt">${rows.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join("")}</table>
      <div class="psubj"><b>Problem:</b> ${e(r.description || "")}</div>
      <div class="ps">Work done (staff / vendor)</div><p class="pl"><span class="pline" style="width:100%"></span></p><p class="pl"><span class="pline" style="width:100%"></span></p>
      <table class="pt"><tr><th>Started (date, time)</th><td></td></tr><tr><th>Finished (date, time)</th><td></td></tr><tr><th>Material used</th><td></td></tr></table>
      ${sigs(["Staff / vendor", "Resident", "Helpdesk manager"])}
      ${foot(`Job card ${e(r.no)} · Printed on ${fd(new Date().toISOString())}`)}</section>`];
  }

  // ---------- maintenance receipt, flat statement, accounts report ----------
  const amtWords = (n) => { n = Math.round(Math.abs(Number(n) || 0)); if (!n) return "Zero";
    const a = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"],
      b = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"], two = (x) => (x < 20 ? a[x] : b[Math.floor(x / 10)] + (x % 10 ? " " + a[x % 10] : "")),
      three = (x) => (x >= 100 ? a[Math.floor(x / 100)] + " Hundred" + (x % 100 ? " " + two(x % 100) : "") : two(x));
    const parts = [[10000000, "Crore"], [100000, "Lakh"], [1000, "Thousand"]]; let out = [];
    for (const [d, w] of parts) { if (n >= d) { out.push(three(Math.floor(n / d)) + " " + w); n %= d; } }
    if (n) out.push(three(n)); return out.join(" "); };
  const MODE = { cash: "Cash", cheque: "Cheque", upi: "UPI", neft: "NEFT / bank transfer", mygate: "As per maintenance statement", gateway: "Online (card / net banking)", adjust: "Adjustment" };
  function receiptPages(r, lh) {
    const rows = [["Receipt no.", `<span class="pno">${e(r.doc_no)}</span>`], ["Date", fd(r.paid_on || r.at)], ["Received from", `${e(r.name || "")} – Flat <b>${e(r.unit)}</b>`],
      ["Amount", `<b>${rs(Math.abs(r.amount))}</b> (Rupees ${amtWords(r.amount)} only)`], ["Mode", `${e(MODE[r.mode] || r.mode || "")}${r.ref ? " · Ref. " + e(r.ref) : ""}`],
      ["Towards", "Maintenance and other dues (oldest bill first, late fee last)"], ["Balance after this receipt", r.balance == null ? "–" : Number(r.balance) > 0 ? `${rs(r.balance)} due` : Number(r.balance) < 0 ? `${rs(-r.balance)} advance` : "Nil"]];
    return [`<section class="prt-page pnotice">${head(lh, lh.name, lh.name_gu, "Registered under the Gujarat Co-operative Societies Act, 1961", "Reg. No.")}
      <div class="ptitle">RECEIPT / રસીદ</div>
      <table class="pt">${rows.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join("")}</table>
      ${r.note ? `<p class="pp pmut">${e(r.note)}</p>` : ""}
      <p class="pp pmut">This is a computer-generated receipt and is valid without a signature. Cheque receipts are subject to realisation.</p>
      ${sigs(["Treasurer / ખજાનચી"])}${foot(`Receipt ${e(r.doc_no)} · Printed on ${fd(new Date().toISOString())}`)}</section>`];
  }
  const KIND = { opening: "Opening balance", bill: "Maintenance bill", penalty: "Late payment fee", payment: "Payment received", credit: "Credit", waiver: "Late fee waived", discount: "Yearly payment discount", reversal: "Reversal", refund: "Refund / returned cheque", amenity: "Amenity charge" };
  function ledgerPages(r, lh) {
    let run = 0;
    const body = (r.entries || []).slice().sort((x, y) => String(x.at || x.created_at).localeCompare(String(y.at || y.created_at))).map((x) => { run += Number(x.amount);
      return `<tr><td>${fd(x.paid_on || x.at || x.created_at)}</td><td>${e(KIND[x.kind] || x.kind)}${x.month ? " – " + new Date(x.month + "T00:00:00Z").toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }) : ""}${x.reversed ? " (reversed)" : ""}<br><span class="pmut">${e(x.doc_no || "")}${x.ref ? " · " + e(x.ref) : ""}</span></td>
        <td style="text-align:right">${x.amount > 0 ? rs(x.amount) : ""}</td><td style="text-align:right">${x.amount < 0 ? rs(-x.amount) : ""}</td><td style="text-align:right">${run >= 0 ? rs(run) + " Dr" : rs(-run) + " Cr"}</td></tr>`; }).join("");
    return [`<section class="prt-page pnotice">${head(lh, lh.name, lh.name_gu, "Registered under the Gujarat Co-operative Societies Act, 1961", "Reg. No.")}
      <div class="ptitle">STATEMENT OF ACCOUNT / ખાતાવહી</div><div class="psub">Flat ${e(r.unit)}${r.name ? " · " + e(r.name) : ""} · as on ${fd(new Date().toISOString())}</div>
      <table class="pt"><tr><th style="width:15%">Date</th><th style="width:41%">Details</th><th style="width:14%;text-align:right">Charged</th><th style="width:14%;text-align:right">Paid</th><th style="width:16%;text-align:right">Balance</th></tr>${body}</table>
      <p class="pp"><b>${Number(r.balance) > 0 ? `Amount due: ${rs(r.balance)}` : Number(r.balance) < 0 ? `Advance with the society: ${rs(-r.balance)}` : "No dues."}</b></p>
      <p class="pp pmut">Dr = you owe the society · Cr = advance. Payments clear the oldest bill first and the late fee last.</p>
      ${foot(`Statement ${e(r.unit)} · Printed on ${fd(new Date().toISOString())}`)}</section>`];
  }
  function reportPages(r, lh) {
    const tb = (t) => `${t.title ? `<div class="ps">${e(t.title)}</div>` : ""}<table class="pt"><tr>${t.cols.map((c, i) => `<th style="${t.w ? `width:${t.w[i]}%;` : ""}${t.num && t.num[i] ? "text-align:right" : ""}">${e(c)}</th>`).join("")}</tr>
      ${t.rows.map((row) => `<tr${row.bold ? ' style="font-weight:800"' : ""}>${(row.c || row).map((v, i) => `<td style="${t.num && t.num[i] ? "text-align:right" : ""}">${e(v)}</td>`).join("")}</tr>`).join("")}</table>`;
    return [`<section class="prt-page pnotice pcompact">${head(lh, lh.name, lh.name_gu, "Registered under the Gujarat Co-operative Societies Act, 1961", "Reg. No.")}
      <div class="ptitle">${e(r.title)}</div><div class="psub">${e(r.sub || "")}</div>${(r.tables || []).map(tb).join("")}
      ${r.note ? `<p class="pp pmut">${e(r.note)}</p>` : ""}${r.sign ? sigs(["Treasurer", "Secretary", "Chairman"]) : ""}${foot(`${e(r.title)} · Printed on ${fd(new Date().toISOString())}`)}</section>`];
  }

  // ---------- preview & print ----------
  const CSS = `#prtOv{position:fixed;inset:0;z-index:9999;background:#e5e7eb;overflow:auto;-webkit-overflow-scrolling:touch;color:#111}
  #prtOv .prt-bar{position:sticky;top:0;z-index:2;display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px 12px;background:#0f172a;color:#fff;font:600 14px system-ui,sans-serif}
  #prtOv .prt-bar b{flex:1;min-width:140px}#prtOv .prt-bar button,#prtOv .prt-bar label{border:0;border-radius:10px;padding:9px 13px;font:700 14px system-ui,sans-serif;cursor:pointer;background:#334155;color:#fff;display:inline-flex;gap:6px;align-items:center}
  #prtOv .prt-bar .go{background:#16a34a}#prtOv .prt-bar input{width:16px;height:16px;margin:0}
  #prtOv .prt-doc{padding:14px 0 40px;transform-origin:top center}
  #prtOv .prt-page{width:210mm;min-height:297mm;box-sizing:border-box;margin:0 auto 14px;padding:13mm 14mm 16mm;background:#fff!important;color:#111!important;box-shadow:0 2px 14px rgba(0,0,0,.18);position:relative;
    font:10.5pt/1.42 "Noto Sans","Noto Sans Gujarati","Noto Sans Devanagari","Shruti","Mangal",system-ui,sans-serif}
  #prtOv .prt-page *{color:inherit;background:transparent;border-color:#9ca3af;text-shadow:none;box-shadow:none}
  #prtOv .phd{text-align:center;border-bottom:2.5px solid #1f3864;padding-bottom:6px;margin-bottom:8px}
  #prtOv .pnm{font-size:15pt;font-weight:800;color:#1f3864!important}#prtOv .pnm2{font-size:11.5pt;font-weight:700;color:#1f3864!important}
  #prtOv .pad,#prtOv .preg{font-size:9pt;color:#374151!important}
  #prtOv .ptitle{text-align:center;font-size:13.5pt;font-weight:800;color:#1f3864!important;margin-top:6px}#prtOv .psub{text-align:center;font-size:9.5pt;color:#374151!important;margin-bottom:8px}
  #prtOv .pband{background:#1f3864!important;color:#fff!important;font-weight:700;padding:4px 9px;margin:10px 0 6px;font-size:10.5pt;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  #prtOv .pband .pgu{color:#dbeafe!important}
  #prtOv .ps{font-weight:800;color:#1f3864!important;margin:9px 0 4px}
  #prtOv table.pt{width:100%;border-collapse:collapse;margin:3px 0;table-layout:fixed}
  #prtOv table.pt th,#prtOv table.pt td{border:1px solid #9ca3af!important;padding:4px 7px;vertical-align:top;text-align:left;font-size:10pt}
  #prtOv table.pt th{width:36%;background:#f3f4f6!important;font-weight:700;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  #prtOv table.pnos td{background:#f8fafc!important;font-size:9.5pt}#prtOv .pno{font-family:ui-monospace,Menlo,monospace;font-weight:800;font-size:10pt}
  #prtOv .pline{display:inline-block;border-bottom:1px dotted #6b7280;height:1em}
  #prtOv .pbx{display:inline-block;width:12px;height:12px;border:1.3px solid #111!important;text-align:center;line-height:11px;font-size:10px;font-weight:900;vertical-align:-1px}
  #prtOv .popt{display:inline-block;margin-right:12px;white-space:nowrap}#prtOv .pl{margin:6px 0}
  #prtOv .pp{margin:5px 0;text-align:justify}#prtOv .pmut{color:#4b5563!important;font-size:9pt}#prtOv .pgu{color:#374151!important;font-weight:400}
  #prtOv .pol,#prtOv .pul{margin:4px 0 4px 18px;padding:0}#prtOv .pol li,#prtOv .pul li{margin:3px 0;text-align:justify}
  #prtOv .pdocs{display:grid;grid-template-columns:1fr 1fr;gap:3px 14px;font-size:10pt}
  #prtOv .psigs{display:flex;gap:18px;margin-top:30px}#prtOv .psigs>div{flex:1;text-align:center;font-weight:700;font-size:9.5pt}#prtOv .psl{border-top:1.3px solid #374151;margin-bottom:3px}
  #prtOv .pseal{text-align:center;color:#6b7280!important;font-size:9pt;margin-top:12px}#prtOv .pcomm{text-align:center;font-weight:800;color:#1f3864!important;margin-top:4px;border-top:2px solid #1f3864;padding-top:4px}
  #prtOv .prej{margin:14px 0;text-align:center;font-size:15pt;font-weight:900;color:#b91c1c!important;border:2.5px solid #b91c1c;padding:8px}
  #prtOv .pnotice{font-size:10.4pt}#prtOv .pto{margin:8px 0 4px}#prtOv .psubj{margin:6px 0 8px;padding:5px 8px;border-left:3px solid #1f3864;background:#f3f4f6!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  #prtOv .pfac{margin:6px 0;padding:6px 8px;border:1px dashed #9ca3af}#prtOv .pcut{margin:16px 0 6px;border-top:1.5px dashed #6b7280;padding-top:3px;text-align:center;font-size:8.5pt;color:#6b7280!important}
  #prtOv .pack{font-size:9.6pt}#prtOv .packt{font-weight:800;text-align:center;color:#1f3864!important;letter-spacing:.5px}#prtOv .pack table.pt td{height:15px}
  #prtOv .pft{position:absolute;left:14mm;right:14mm;bottom:7mm;border-top:1px solid #d1d5db;padding-top:3px;font-size:8pt;color:#6b7280!important;text-align:center}
  #prtOv .pcompact{font-size:9.6pt;line-height:1.32;padding-top:10mm}#prtOv .pcompact table.pt th,#prtOv .pcompact table.pt td{padding:2.5px 6px;font-size:9.3pt}
  #prtOv .pcompact .pband{margin:7px 0 4px;padding:3px 8px;font-size:9.8pt}#prtOv .pcompact .pp{margin:3px 0}#prtOv .pcompact .psigs{margin-top:22px}
  @media print{@page{size:A4;margin:0}html,body{background:#fff!important}body>*:not(#prtOv){display:none!important}
    #prtOv{position:static;overflow:visible;background:#fff}#prtOv .prt-bar{display:none}#prtOv .prt-doc{padding:0;zoom:1!important}
    #prtOv .prt-page{margin:0;box-shadow:none;page-break-after:always;break-after:page;min-height:296mm}#prtOv .prt-page:last-child{page-break-after:auto;break-after:auto}}`;
  let state = null, oldTitle = "";
  function fit() { const d = document.querySelector("#prtOv .prt-doc"); if (!d) return; const w = Math.min(1, (innerWidth - 12) / 794); d.style.zoom = w < 1 ? String(w) : ""; }
  function draw() {
    const s = state; if (!s) return;
    const pages = s.kind === "noc" ? ["en", "hi", "gu"].filter((l) => s.langs[l]).flatMap((l) => nocPages(s.r, s.lh, l, s.validity)) : s.kind === "hall" ? hallPages(s.r, s.lh) : s.kind === "notice" ? (Array.isArray(s.r) ? s.r : [s.r]).flatMap((x) => noticePages(x, s.lh)) : s.kind === "circular" ? circularPages(s.r, s.lh) : s.kind === "job" ? jobPages(s.r, s.lh) : s.kind === "receipt" ? receiptPages(s.r, s.lh) : s.kind === "ledger" ? ledgerPages(s.r, s.lh) : s.kind === "report" ? reportPages(s.r, s.lh) : evPages(s.r, s.lh);
    document.querySelector("#prtOv .prt-doc").innerHTML = pages.join("") || `<p style="text-align:center;padding:40px;font:600 15px system-ui">Choose at least one language.</p>`;
    fit();
  }
  function open(kind, r, lh, extra = {}) {
    close();
    if (!document.getElementById("prtCss")) { const st = document.createElement("style"); st.id = "prtCss"; st.textContent = CSS; document.head.appendChild(st); }
    state = { kind, r: kind === "notice" && r.list ? r.list : r, lh, langs: extra.langs || { en: true, hi: true, gu: true }, validity: extra.validity };
    const ov = document.createElement("div"); ov.id = "prtOv"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", "Print preview");
    const name = kind === "noc" ? "NOC" : kind === "hall" ? "Function booking" : kind === "notice" ? "Notice" : kind === "circular" ? "Circular" : kind === "job" ? "Job card" : kind === "receipt" ? "Receipt" : kind === "ledger" ? "Statement" : kind === "report" ? (r.title || "Report") : "EV charging";
    if (kind === "notice" && Array.isArray(r)) r = { outward_no: r.length === 1 ? r[0].out_no : `${r.length} notices`, list: r };
    ov.innerHTML = `<div class="prt-bar"><b>🖨️ ${name} · ${e(r.outward_no || r.out_no || r.inward_no || r.no || r.doc_no || r.unit || "")}</b>
      ${kind === "noc" ? ["en", "hi", "gu"].map((l) => `<label><input type="checkbox" ${state.langs[l] ? "checked" : ""} onchange="AppPrint.lang('${l}',this.checked)"> ${{ en: "English", hi: "हिंदी", gu: "ગુજરાતી" }[l]}</label>`).join("") : ""}
      <button class="go" onclick="AppPrint.print()">🖨️ Print / Save as PDF</button><button onclick="AppPrint.close()">✕ Close</button></div><div class="prt-doc"></div>`;
    document.body.appendChild(ov); document.body.style.overflow = "hidden";
    oldTitle = document.title; document.title = `${name} ${String(r.outward_no || r.out_no || r.inward_no || "").replace(/\//g, "-")}`.trim();
    addEventListener("resize", fit); draw();
  }
  function close() { const o = document.getElementById("prtOv"); if (o) { o.remove(); document.body.style.overflow = ""; if (oldTitle) document.title = oldTitle; } removeEventListener("resize", fit); state = null; }
  return {
    noc: async (r, extra = {}) => open("noc", r, await letterhead(extra.letterhead), extra),
    hall: async (r, extra = {}) => open("hall", r, await letterhead(extra.letterhead), extra),
    ev: async (r, extra = {}) => open("ev", r, await letterhead(extra.letterhead), extra),
    notice: async (r, extra = {}) => open("notice", r, await letterhead(extra.letterhead), extra),
    circular: async (r, extra = {}) => open("circular", r, await letterhead(extra.letterhead), extra),
    job: async (r, extra = {}) => open("job", r, await letterhead(extra.letterhead), extra),
    receipt: async (r, extra = {}) => open("receipt", r, await letterhead(extra.letterhead), extra),
    ledger: async (r, extra = {}) => open("ledger", r, await letterhead(extra.letterhead), extra),
    report: async (r, extra = {}) => open("report", r, await letterhead(extra.letterhead), extra),
    words: amtWords,
    lang: (l, on) => { if (state) { state.langs[l] = on; draw(); } },
    print: () => { const d = document.querySelector("#prtOv .prt-doc"); if (d) d.style.zoom = ""; setTimeout(() => { window.print(); fit(); }, 50); },
    close, pagesFor: { noc: nocPages, hall: hallPages, ev: evPages, notice: noticePages, circular: circularPages, job: jobPages },
  };
})();
