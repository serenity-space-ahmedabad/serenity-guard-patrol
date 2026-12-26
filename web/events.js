// Serenity Space — resident registration for sports day & cultural events
const { sb, esc } = SSP;
// never run inside someone else's page (clickjacking / fake overlay on the payment QR)
if (window.top !== window.self) { document.documentElement.innerHTML = ""; try { window.top.location = window.self.location.href; } catch (_) {} throw new Error("framed"); }
const UPI_OK = (v) => typeof v === "string" && /^[A-Za-z0-9._-]{2,64}@[A-Za-z]{2,32}$/.test(v);
const app = document.getElementById("app");
let FLATS = null;
let L = localStorage.getItem("ev_lang") || "en";
const TX = {
  en: {
    byWho: "Booked by {n}",
    grpHome: "My home", grpDaily: "Daily", grpPay: "Payments & requests", grpFun: "Community",
    needEmailReset: "Type your email above first, then tap 'Forgot password?'.", eProfName: "Please enter your full name.", eProfMob: "Please enter your 10-digit mobile number (for example 98250 12345).", eProfFlat: "Please select your flat number.",
    pName: "Please enter the name of person {k}.", pAge: "Please enter the age of {n} (in years, 2 to 110).", pGender: "Please select the gender of {n}.",
    pMob: "Please add the 10-digit mobile number of {n} to continue.", pParent: "Please add a 10-digit mobile number of a parent of {n} (below 18 years) to continue.", pFlat: "Please select the flat number of {n}.",
    preTitle: "Please check before you register", preAlready: "{n} is already registered in this category.", preExcl: "{n} is already in {x}, so cannot also take part in this.",
    preMax: "{n} is already in {c} different cultural events ({x}). One person can take part in at most {m}.",
    remTitle: "Before you register, please make sure:", remOnce: "Nobody in this form is already registered in this category (one entry per person).",
    remExcl: "Nobody in this form is already in {x} – a person can be in only one of them.", remMax: "Each person is in at most {m} different cultural events in total (count other family registrations too).",
    remSame: "A person is matched by first name + block + flat (titles like Dr / Mr / Mrs and middle names are ignored). The same name in a different flat is a different person.",
    login: "Log in", signup: "Create account", email: "Email", pass: "Password (min 6 letters)", forgot: "Forgot password?", haveAcc: "Already have an account? Log in", newAcc: "New here? Create account",
    resetSent: "Password reset link sent to your email", confirmMail: "Account created. Please open the email we sent and confirm, then log in.",
    profile: "Your details", profHelp: "Used as the contact for all your registrations.", name: "Full name", mobile: "Mobile", block: "Block", flat: "Flat no.", save: "Save",
    sports: "🏅 Sports", culture: "🎭 Culture", mine: "📋 My entries", sched: "📅 Schedule", left: "{n} places left", full: "Full – waitlist", free: "Free", fee: "₹{f} per {p}",
    person: "person", entry: "entry", age: "Age", gender: "Gender", male: "Male", female: "Female", other: "Other", parentMob: "Parent's mobile (under 18)",
    captain: "I want to be captain (considered in the draw)", addPerson: "➕ Add another family member", addMember: "➕ Add member", remove: "Remove", groupName: "Group / team name (optional now)",
    register: "Register", rules: "Rules & format",
    rrTitle: "Registration rules", rrWho: "Who can enter: {w}.", rrFee: "Fee ₹{f} per {p}. Pay in this app by UPI and enter the 12-digit UPI reference no. The committee confirms payment within 48 hours.",
    rrFree: "No fee – entry is free.", rrCash: "Fee ₹{f} per player – not paid in the app. Once your team is decided, your team captain will collect ₹{f} from every player and submit it to the committee.", cashFee: "₹{f} per player · paid to your captain", rrDraw: "Register each player separately. Teams of {n} are made by the committee by draw. You may offer to be captain.", rrPair: "Register each player separately. Pairs are made by the committee by draw.",
    rrGroup: "One registration per group of {a}–{b} members. Add every member with name, age and mobile.", rrSolo: "Solo entry – one person performs alone.", rrSoloSport: "Each player registers separately.",
    rrOnce: "One person can register only once in this category.", rrMulti: "One person may be in more than one entry of this category.",
    waitHint: "Don't hesitate – register for what you love! If an event fills up you join the waiting list. When other events have fewer entries, the committee opens more places in the busy ones and waiting entries are confirmed automatically, in order of registration.",
    waitFull: "This category is full right now, but please still register – you will be on the waiting list. If other events have fewer entries, the committee will open more places here and you will be confirmed automatically, in order of registration.",
    rrWait: "If this category is full you can still register on the waiting list – you are confirmed automatically, in order, if more places are opened.",
    rrGame: "One person can take part in only one category of {g}.", remGame: "Nobody in this form is already in another category of {g} (one category per game).",
    preGame: "{n} is already in {x}. One person can take part only once in each game / event.",
    rrExcl: "People in {x} cannot enter this category (and the other way round).", rrMax: "One person can take part in at most {n} different cultural events.",
    rrMinor: "For anyone under 18, a parent's mobile number is needed.", rrPlaces: "Places: {m}. After that, new entries go on a waiting list.", rrClose: "Registration closes on {d}.",
    rrTeams: "Match timings and team details will be announced by the committee by {d}.", rrSlots: "Performance order and timings will be announced by the committee by {d}.", rrTimes: "Timings will be announced by the committee by {d}.", teamsByDraw: "Teams are made by the committee by draw.", pairsByDraw: "Pairs are made by the committee by draw.",
    members: "{a}–{b} members", solo: "Solo", closed: "Registration is closed", back: "⬅ Back", done: "Registered!", doneOk: "Registration successful!", doneT: "Registration successful", doneWaitT: "Added to the waiting list",
    doneWho: "{n} – {g}.", doneSee: "You can see it any time in the 'My entries' tab.", donePay: "Please pay the fee of ₹{f} from 'My entries'.", doneMore: "Register another person", wait: "Added to the waitlist – you get a place if someone cancels.",
    myNone: "You have not registered yet.", status_confirmed: "Confirmed", status_waitlist: "Waitlist", status_cancelled: "Cancelled", feeDue: "Fee ₹{f}", paid: "paid ✓", unpaid: "to pay",
    details: "Performance details", saveDetails: "Save details", cancel: "Cancel registration", cancelS: "Cancel", edit: "Edit", saveChanges: "Save changes", edited: "Changes saved.",
    editing: "You are editing your registration. Change the details and tap 'Save changes'. All rules are checked again.",
    lockedNote: "Teams / match times are already made – please contact the committee to change this entry.", tapTile: "Tap a game to see full details.",
    nCancelled: "{n} cancelled", details2: "Details", sure: "Cancel this registration?", team: "Your team: {t}",
    yourTimes: "Your time", noSched: "Schedule will appear here after registrations close.", who: "For", ages: "{a}–{b} years", agesFrom: "{a}+ years", agesTo: "up to {b} years", everyone: "everyone", boys: "boys / men", girls: "girls / women",
    brand: "Serenity Society Management", install: "Install the app on this phone", installSub: "Opens like an app from your home screen", installOutA: "Tap to open in Chrome, then install from there", installOutI: "Link copied – open it in Safari → Share → Add to Home Screen", linkCopied: "Link copied", me: "Me", child: "child", logout: "Log out", rulesShort: "Rules", hi: "Hello {n}",
    nSport: "Sports", nCult: "Culture", nDates: "Dates", nMine: "My entries", nSched: "Schedule", dTitle: "Important dates", dSub: "Everything you need to remember, in one place.",
    inDays: "in {n} days", today: "Today", tomorrow: "Tomorrow", doneD: "Done", nextD: "Next", addCal: "＋ Add to calendar", days: "days", hrs: "hrs", mins: "min",
    upNext: "Coming up", live: "Happening now 🎉", noDates: "Dates will be announced soon.", tapGame: "Tap a category to register", edit: "Edit", jump: "Jump to",
    welcome: "Sports Day & Cultural Night", welcomeSub: "Register your family in a minute.",
    payTitle: "Pay your fee", payTotal: "Total to pay", payStep1: "Scan this QR with any UPI app, or tap the button", payApp: "Pay ₹{a} with UPI app", copyUpi: "Copy UPI ID", copied: "UPI ID copied",
    payStep2: "After paying, tell us the payment", refNo: "UPI reference / UTR number – 12 digits (required)", refHelp: "Find it in your UPI app under the payment details.", shot: "📷 Attach payment screenshot (optional)",
    shotChange: "📷 Change screenshot", orBoth: "The screenshot is optional, but it helps the committee confirm faster.", refReq: "Please enter the 12-digit UPI reference number",
    checkName: "Before you pay, check that your UPI app shows the receiver as <b>{n}</b>. If it shows any other name, do not pay – tell the committee.", submitPay: "Submit payment details", payWait: "Payment of ₹{a} sent for checking on {d}. The committee will confirm within 48 hours.",
    payOk: "Payment details sent ✓ The committee will confirm within 48 hours.", payRej: "Your payment of ₹{a} could not be confirmed: {n}. Please check and send again.",
    tHome: "Residents' app", tEvents: "Sports & Events", tEventsSub: "Sports Day · Cultural Night", tMeal: "Meal Pass", tMealSub: "Book food passes", tDatesSub: "Don't miss a date",
    tScore: "Scoreboard", tScoreSub: "Live scores", soon: "Coming soon", dueBar: "{n} payment(s) pending – pay now", toPay: "To pay", duePend: "{n} payment(s) pending", payNow: "Pay now", home: "Home",
    st_paid: "Paid ✓", st_review: "Payment being checked", st_topay: "To pay", payFor: "{n} item(s)", uploading: "Uploading…", payNote: "Note in UPI app: {n}" },
  gu: {
    byWho: "{n} એ બુક કર્યું",
    grpHome: "મારું ઘર", grpDaily: "રોજિંદું", grpPay: "ચુકવણી અને અરજીઓ", grpFun: "સમુદાય",
    needEmailReset: "પહેલાં ઉપર તમારું ઈમેલ લખો, પછી 'પાસવર્ડ ભૂલી ગયા?' દબાવો.", eProfName: "તમારું પૂરું નામ લખો.", eProfMob: "તમારો 10 અંકનો મોબાઇલ નંબર લખો (જેમ કે 98250 12345).", eProfFlat: "તમારો ફ્લેટ નંબર પસંદ કરો.",
    pName: "વ્યક્તિ {k} નું નામ લખો.", pAge: "{n} ની ઉંમર લખો (વર્ષમાં, 2 થી 110).", pGender: "{n} નું જાતિ (પુરુષ / સ્ત્રી) પસંદ કરો.",
    pMob: "આગળ વધવા {n} નો 10 અંકનો મોબાઇલ નંબર લખો.", pParent: "આગળ વધવા {n} (18 વર્ષથી નાના) ના માતા-પિતાનો 10 અંકનો મોબાઇલ નંબર લખો.", pFlat: "{n} નો ફ્લેટ નંબર પસંદ કરો.",
    preTitle: "રજીસ્ટર કરતાં પહેલાં તપાસો", preAlready: "{n} આ કેટેગરીમાં પહેલેથી રજીસ્ટર છે.", preExcl: "{n} પહેલેથી {x} માં છે, તેથી આમાં ભાગ લઈ શકે નહીં.",
    preMax: "{n} પહેલેથી {c} અલગ સાંસ્કૃતિક કાર્યક્રમોમાં છે ({x}). એક વ્યક્તિ વધુમાં વધુ {m} માં ભાગ લઈ શકે.",
    remTitle: "રજીસ્ટર કરતાં પહેલાં ખાતરી કરો:", remOnce: "આ ફોર્મમાંની કોઈ વ્યક્તિ આ કેટેગરીમાં પહેલેથી રજીસ્ટર નથી (એક વ્યક્તિ – એક એન્ટ્રી).",
    remExcl: "આ ફોર્મમાંની કોઈ વ્યક્તિ પહેલેથી {x} માં નથી – એક વ્યક્તિ તેમાંથી ફક્ત એકમાં ભાગ લઈ શકે.", remMax: "દરેક વ્યક્તિ કુલ વધુમાં વધુ {m} અલગ સાંસ્કૃતિક કાર્યક્રમોમાં હોય (પરિવારના બીજા રજીસ્ટ્રેશન પણ ગણો).",
    remSame: "વ્યક્તિ પહેલું નામ + બ્લોક + ફ્લેટથી ઓળખાય છે (Dr / શ્રી / શ્રીમતી જેવા શબ્દો અને વચલું નામ ગણાતા નથી). બીજા ફ્લેટમાં એ જ નામ હોય તો તે અલગ વ્યક્તિ છે.",
    login: "લૉગ ઇન", signup: "એકાઉન્ટ બનાવો", email: "ઈમેલ", pass: "પાસવર્ડ (ઓછામાં ઓછા 6 અક્ષર)", forgot: "પાસવર્ડ ભૂલી ગયા?", haveAcc: "એકાઉન્ટ છે? લૉગ ઇન કરો", newAcc: "નવા છો? એકાઉન્ટ બનાવો",
    resetSent: "પાસવર્ડ બદલવાની લિંક ઈમેલ પર મોકલી છે", confirmMail: "એકાઉન્ટ બન્યું. ઈમેલ ખોલીને કન્ફર્મ કરો, પછી લૉગ ઇન કરો.",
    profile: "તમારી વિગત", profHelp: "તમારા બધા રજીસ્ટ્રેશન માટે સંપર્ક તરીકે વપરાશે.", name: "પૂરું નામ", mobile: "મોબાઇલ", block: "બ્લોક", flat: "ફ્લેટ નં.", save: "સેવ કરો",
    sports: "🏅 રમતો", culture: "🎭 સાંસ્કૃતિક", mine: "📋 મારા નામ", sched: "📅 સમયપત્રક", left: "{n} જગ્યા બાકી", full: "ભરાઈ ગયું – વેઇટિંગ", free: "ફ્રી", fee: "₹{f} પ્રતિ {p}",
    person: "વ્યક્તિ", entry: "એન્ટ્રી", age: "ઉંમર", gender: "લિંગ", male: "પુરુષ", female: "સ્ત્રી", other: "અન્ય", parentMob: "માતા-પિતાનો મોબાઇલ (18 થી નાના)",
    captain: "હું કેપ્ટન બનવા માંગું છું (ડ્રો વખતે ધ્યાનમાં લેવાશે)", addPerson: "➕ પરિવારના બીજા સભ્ય ઉમેરો", addMember: "➕ સભ્ય ઉમેરો", remove: "કાઢો", groupName: "ગ્રુપ / ટીમનું નામ (પછી પણ આપી શકો)",
    rrTitle: "રજીસ્ટ્રેશનના નિયમો", rrWho: "કોણ ભાગ લઈ શકે: {w}.", rrFee: "ફી ₹{f} પ્રતિ {p}. આ એપમાં UPI થી ચૂકવો અને 12 અંકનો UPI રેફરન્સ નંબર લખો. કમિટી 48 કલાકમાં ચુકવણી કન્ફર્મ કરશે.",
    rrFree: "કોઈ ફી નથી – પ્રવેશ મફત છે.", rrCash: "ફી ₹{f} પ્રતિ ખેલાડી – એપમાં ભરવાની નથી. ટીમ નક્કી થયા પછી તમારી ટીમના કેપ્ટન દરેક ખેલાડી પાસેથી ₹{f} ઉઘરાવીને કમિટીને જમા કરાવશે.", cashFee: "₹{f} પ્રતિ ખેલાડી · કેપ્ટનને ચૂકવવાના", rrDraw: "દરેક ખેલાડી અલગ રજીસ્ટર કરે. {n} ખેલાડીની ટીમો કમિટી ડ્રો દ્વારા બનાવશે. તમે કેપ્ટન બનવાની ઇચ્છા જણાવી શકો.", rrPair: "દરેક ખેલાડી અલગ રજીસ્ટર કરે. જોડીઓ કમિટી ડ્રો દ્વારા બનાવશે.",
    rrGroup: "{a}–{b} સભ્યોના ગ્રુપ માટે એક જ રજીસ્ટ્રેશન. દરેક સભ્યનું નામ, ઉંમર અને મોબાઇલ ઉમેરો.", rrSolo: "સોલો – એક વ્યક્તિ એકલા રજૂઆત કરશે.", rrSoloSport: "દરેક ખેલાડી અલગ રજીસ્ટર કરે.",
    rrOnce: "એક વ્યક્તિ આ કેટેગરીમાં માત્ર એક જ વાર રજીસ્ટર કરી શકે.", rrMulti: "એક વ્યક્તિ આ કેટેગરીમાં એકથી વધુ એન્ટ્રીમાં ભાગ લઈ શકે.",
    waitHint: "અચકાશો નહીં – તમને ગમતા કાર્યક્રમમાં જરૂર રજીસ્ટર કરો! કાર્યક્રમ ભરાઈ જાય તો તમારું નામ વેઇટિંગ લિસ્ટમાં આવશે. બીજા કાર્યક્રમમાં ઓછા નામ હશે તો કમિટી વધુ નામવાળા કાર્યક્રમમાં જગ્યા વધારશે અને વેઇટિંગ લિસ્ટના નામ રજીસ્ટ્રેશનના ક્રમમાં આપોઆપ કન્ફર્મ થશે.",
    waitFull: "આ કેટેગરી અત્યારે ભરાઈ ગઈ છે, છતાં રજીસ્ટર કરો – તમારું નામ વેઇટિંગ લિસ્ટમાં આવશે. બીજા કાર્યક્રમમાં ઓછા નામ હશે તો કમિટી અહીં જગ્યા વધારશે અને તમારું નામ ક્રમ મુજબ આપોઆપ કન્ફર્મ થશે.",
    rrWait: "આ કેટેગરી ભરાઈ ગઈ હોય તો પણ વેઇટિંગ લિસ્ટમાં રજીસ્ટર કરી શકો – વધુ જગ્યા ખુલે તો ક્રમ મુજબ આપોઆપ કન્ફર્મ થશો.",
    rrGame: "એક વ્યક્તિ {g} ની માત્ર એક જ કેટેગરીમાં ભાગ લઈ શકે.", remGame: "આ ફોર્મમાંની કોઈ વ્યક્તિ {g} ની બીજી કેટેગરીમાં પહેલેથી નથી (એક રમતમાં એક જ કેટેગરી).",
    preGame: "{n} પહેલેથી {x} માં છે. એક વ્યક્તિ દરેક રમત / કાર્યક્રમમાં એક જ વાર ભાગ લઈ શકે.",
    rrExcl: "{x} માં ભાગ લેનાર આ કેટેગરીમાં ભાગ લઈ શકે નહીં (અને આનાથી ઊલટું પણ).", rrMax: "એક વ્યક્તિ વધુમાં વધુ {n} અલગ સાંસ્કૃતિક કાર્યક્રમોમાં ભાગ લઈ શકે.",
    rrMinor: "18 વર્ષથી નાના માટે માતા-પિતાનો મોબાઇલ નંબર જરૂરી છે.", rrPlaces: "જગ્યા: {m}. ત્યાર પછીની એન્ટ્રી વેઇટિંગ લિસ્ટમાં જશે.", rrClose: "રજીસ્ટ્રેશન {d} ના રોજ બંધ થશે.",
    rrTeams: "મેચનો સમય અને ટીમની વિગતો કમિટી {d} સુધીમાં જાહેર કરશે.", rrSlots: "રજૂઆતનો ક્રમ અને સમય કમિટી {d} સુધીમાં જાહેર કરશે.", rrTimes: "સમય કમિટી {d} સુધીમાં જાહેર કરશે.",
    register: "રજીસ્ટર કરો", rules: "નિયમો અને ફોર્મેટ", teamsByDraw: "ટીમો કમિટી ડ્રો દ્વારા બનાવશે.", pairsByDraw: "જોડીઓ કમિટી ડ્રો દ્વારા બનાવશે.",
    members: "{a}–{b} સભ્યો", solo: "એકલા", closed: "રજીસ્ટ્રેશન બંધ છે", back: "⬅ પાછળ", done: "રજીસ્ટર થઈ ગયું!", doneOk: "રજીસ્ટ્રેશન સફળ થયું!", doneT: "રજીસ્ટ્રેશન સફળ થયું", doneWaitT: "વેઇટિંગ લિસ્ટમાં ઉમેરાયું",
    doneWho: "{n} – {g}.", doneSee: "તમે તેને ક્યારેય પણ 'મારા નામ' ટેબમાં જોઈ શકો છો.", donePay: "₹{f} ની ફી 'મારા નામ' માંથી ભરો.", doneMore: "બીજી વ્યક્તિ રજીસ્ટર કરો", wait: "વેઇટિંગમાં ઉમેર્યું – કોઈ રદ કરશે તો જગ્યા મળશે.",
    myNone: "તમે હજી રજીસ્ટર કર્યું નથી.", status_confirmed: "કન્ફર્મ", status_waitlist: "વેઇટિંગ", status_cancelled: "રદ", feeDue: "ફી ₹{f}", paid: "ભરી ✓", unpaid: "ભરવાની બાકી",
    details: "પ્રસ્તુતિની વિગત", saveDetails: "વિગત સેવ કરો", cancel: "રજીસ્ટ્રેશન રદ કરો", cancelS: "રદ કરો", edit: "ફેરફાર", saveChanges: "ફેરફાર સેવ કરો", edited: "ફેરફાર સેવ થઈ ગયા.",
    editing: "તમે તમારું રજીસ્ટ્રેશન બદલી રહ્યા છો. વિગત બદલી 'ફેરફાર સેવ કરો' દબાવો. બધા નિયમો ફરી તપાસાશે.",
    lockedNote: "ટીમ / મેચનો સમય નક્કી થઈ ગયો છે – આ એન્ટ્રી બદલવા કમિટીનો સંપર્ક કરો.", tapTile: "પૂરી વિગત જોવા રમત પર ટેપ કરો.",
    nCancelled: "{n} રદ થયેલ", details2: "વિગત", sure: "આ રજીસ્ટ્રેશન રદ કરવું છે?", team: "તમારી ટીમ: {t}",
    yourTimes: "તમારો સમય", noSched: "રજીસ્ટ્રેશન બંધ થયા પછી સમયપત્રક અહીં દેખાશે.", who: "કોના માટે", ages: "{a}–{b} વર્ષ", agesFrom: "{a}+ વર્ષ", agesTo: "{b} વર્ષ સુધી", everyone: "બધા", boys: "છોકરા / પુરુષ", girls: "છોકરી / સ્ત્રી",
    brand: "સેરેનિટી સોસાયટી મેનેજમેન્ટ", install: "આ ફોનમાં એપ ઇન્સ્ટોલ કરો", installSub: "હોમ સ્ક્રીનથી એપની જેમ ખૂલશે", installOutA: "Chrome માં ખોલવા ટૅપ કરો, પછી ત્યાંથી ઇન્સ્ટોલ કરો", installOutI: "લિંક કૉપી થઈ – Safari માં ખોલો → Share → Add to Home Screen", linkCopied: "લિંક કૉપી થઈ", me: "હું", child: "બાળક", logout: "લૉગ આઉટ", rulesShort: "નિયમો", hi: "નમસ્તે {n}",
    nSport: "રમતો", nCult: "સાંસ્કૃતિક", nDates: "તારીખો", nMine: "મારા નામ", nSched: "સમયપત્રક", dTitle: "મહત્વની તારીખો", dSub: "યાદ રાખવાની બધી તારીખો એક જ જગ્યાએ.",
    inDays: "{n} દિવસ બાકી", today: "આજે", tomorrow: "આવતીકાલે", doneD: "પૂર્ણ", nextD: "હવે પછી", addCal: "＋ કૅલેન્ડરમાં ઉમેરો", days: "દિવસ", hrs: "કલાક", mins: "મિનિટ",
    upNext: "આવી રહ્યું છે", live: "હાલ ચાલુ છે 🎉", noDates: "તારીખો ટૂંક સમયમાં જાહેર થશે.", tapGame: "રજીસ્ટર કરવા કેટેગરી પર ટૅપ કરો", edit: "બદલો", jump: "સીધા જાઓ",
    welcome: "સ્પોર્ટ્સ ડે અને સાંસ્કૃતિક સંધ્યા", welcomeSub: "એક મિનિટમાં પરિવારનું રજીસ્ટ્રેશન કરો.",
    payTitle: "ફી ભરો", payTotal: "કુલ ભરવાની રકમ", payStep1: "કોઈ પણ UPI એપથી આ QR સ્કૅન કરો, અથવા બટન દબાવો", payApp: "UPI એપથી ₹{a} ભરો", copyUpi: "UPI ID કૉપી કરો", copied: "UPI ID કૉપી થયું",
    payStep2: "ચુકવણી પછી અમને વિગત આપો", refNo: "UPI રેફરન્સ / UTR નંબર – 12 આંકડા (ફરજિયાત)", refHelp: "UPI એપમાં ચુકવણીની વિગતમાં મળશે.", shot: "📷 ચુકવણીનો સ્ક્રીનશોટ જોડો (મરજિયાત)",
    shotChange: "📷 સ્ક્રીનશોટ બદલો", orBoth: "સ્ક્રીનશોટ મરજિયાત છે, પણ તેનાથી કમિટી ઝડપથી કન્ફર્મ કરી શકે છે.", refReq: "કૃપા કરી 12 આંકડાનો UPI રેફરન્સ નંબર લખો",
    checkName: "ચુકવણી પહેલા તપાસો કે તમારી UPI એપમાં મેળવનારનું નામ <b>{n}</b> દેખાય છે. બીજું કોઈ નામ દેખાય તો ચુકવણી ન કરો – કમિટીને જણાવો.", submitPay: "ચુકવણીની વિગત મોકલો", payWait: "₹{a} ની ચુકવણી {d} ના રોજ તપાસ માટે મોકલી છે. કમિટી 48 કલાકમાં કન્ફર્મ કરશે.",
    payOk: "ચુકવણીની વિગત મોકલાઈ ✓ કમિટી 48 કલાકમાં કન્ફર્મ કરશે.", payRej: "તમારી ₹{a} ની ચુકવણી કન્ફર્મ થઈ શકી નથી: {n}. કૃપા કરી તપાસીને ફરી મોકલો.",
    tHome: "રહેવાસીઓની એપ", tEvents: "રમતો અને કાર્યક્રમો", tEventsSub: "સ્પોર્ટ્સ ડે · સાંસ્કૃતિક સંધ્યા", tMeal: "ભોજન પાસ", tMealSub: "ભોજનના પાસ બુક કરો", tDatesSub: "કોઈ તારીખ ચૂકશો નહીં",
    tScore: "સ્કોરબોર્ડ", tScoreSub: "લાઇવ સ્કોર", soon: "ટૂંક સમયમાં", dueBar: "{n} ચુકવણી બાકી – હમણાં ભરો", toPay: "ભરવાનું બાકી", duePend: "{n} ચુકવણી બાકી", payNow: "હમણાં ભરો", home: "હોમ",
    st_paid: "ભરી ✓", st_review: "ચુકવણી તપાસમાં", st_topay: "ભરવાની બાકી", payFor: "{n} એન્ટ્રી માટે", uploading: "અપલોડ થાય છે…", payNote: "UPI એપમાં નોંધ: {n}" },
};
const t = (k, v) => { let s = (TX[L] && TX[L][k]) || TX.en[k] || k; if (v) for (const x in v) s = s.split(`{${x}}`).join(v[x]); return s; };
function toggleLang() { L = L === "en" ? "gu" : "en"; localStorage.setItem("ev_lang", L); try { localStorage.setItem("ssp_lang", L); } catch (_) {} setBrand(); CAT && CAT.profile ? (APP === "events" && VIEW && FORM ? (drawNav(), drawForm()) : render()) : boot(); }
document.getElementById("langBtn").textContent = L === "en" ? "ગુજ" : "EN";
// friendly error text; in Gujarati also turn English game / category names into Gujarati ones
const E = (e) => { let m = SSPERR.msg(e, L);
  if (L === "gu" && CAT) for (const s of CAT.seasons) for (const i of s.items) { const en = `${i.game} – ${i.name}`, gu = `${gGame(i)} – ${gName(i)}`; if (en !== gu) m = m.split(en).join(gu); }
  return m; };
const MOB_OK = (v) => /^(\+?91[\s-]?)?[6-9]\d{9}$/.test(String(v || "").replace(/[\s-]/g, "").replace(/^\+?91(?=\d{10}$)/, ""));
// show a clear message under one field, mark it red and bring it into view
function fieldErr(id, text) {
  document.querySelectorAll(".ferr").forEach((x) => x.remove()); document.querySelectorAll(".bad").forEach((x) => x.classList.remove("bad"));
  const el = document.getElementById(id);
  if (el) { el.classList.add("bad"); const m = document.createElement("div"); m.className = "ferr"; m.textContent = "⚠️ " + text; (el.closest(".seg") || el).insertAdjacentElement("afterend", m);
    el.scrollIntoView({ behavior: "smooth", block: "center" }); if (el.focus && el.tagName !== "DIV") setTimeout(() => el.focus({ preventScroll: true }), 350); }
  toast(text, "err"); return false;
}
// same rule as ev_pkey on the server: first name only, titles and punctuation ignored
const NAME_TITLES = /^((dr|mr|mrs|ms|miss|shri|shree|smt|kumari|kum|master|er|adv|prof|ca) )+/;
const pkey = (p) => `${String(p.name || "").replace(/'/g, "").toLowerCase().replace(/[!-@\[-`{-~\s]+/g, " ").trim().replace(NAME_TITLES, "").split(" ")[0]}|${String(p.block || "").trim().toUpperCase()}|${String(p.flat || "").trim()}`;
function toast(m, kind) { const x = document.getElementById("toast"); x.textContent = m; x.className = (kind || "") + " show"; clearTimeout(x._t); x._t = setTimeout(() => (x.className = kind || ""), Math.min(9000, Math.max(3200, String(m).length * 70))); }
// tactile feedback: ripple on every button / card tap, and a tiny vibration where supported
document.addEventListener("pointerdown", (e) => {
  const el = e.target.closest(".btn, .item, nav.bn button, .seg button, .gchip, .mini, .ib"); if (!el) return;
  const r = el.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2, sp = document.createElement("span");
  sp.className = "rip"; sp.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
  if (getComputedStyle(el).position === "static") el.style.position = "relative"; el.style.overflow = "hidden";
  el.appendChild(sp); setTimeout(() => sp.remove(), 520);
  if (navigator.vibrate && el.matches(".btn, nav.bn button")) try { navigator.vibrate(8); } catch (_) {}
}, { passive: true });
const BLOCKS = "ABCDEFGHI".split("");
let CAT = null, MY = [], DATES = [], PAYC = null, TAB = localStorage.getItem("ev_tab") || "dates", VIEW = null, SCH = null, TICK = null;
const APP_Q = ((q) => (q === "residents" ? "myflat" : q))(new URLSearchParams(location.search).get("app"));
const BOARD_Q = new URLSearchParams(location.search).get("board");
let APP = (BOARD_Q && "board") || (new URLSearchParams(location.search).get("hd") && "helpdesk") || (["notices", "staff", "myflat", "board", "docs", "helpdesk", "pay", "mpay", "amen", "gov", "park", "groups", "ads", "pets", "svc"].includes(APP_Q) && APP_Q) || "home";   // always opens on the home screen (a link from a notification still opens its page)   // home | events | meal

// ---------------- Auth ----------------
let authMode = "login";
async function boot() {
  if (!sb) return (app.innerHTML = `<div class="card">Setup pending.</div>`);
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return renderAuth();
  document.getElementById("outBtn").style.display = "";
  await loadAll();
  if (!CAT.profile) return renderProfile();
  if (typeof Gate !== "undefined" && (await Gate.fromLink())) return;
  if (typeof Gate !== "undefined") Gate.alerts(false);
  render();
}
sb?.auth.onAuthStateChange((ev) => { if (ev === "PASSWORD_RECOVERY") renderNewPass(); });
function hideNav() { document.getElementById("nav").style.display = "none"; app.classList.add("noNav"); }
function renderAuth(msg) {
  document.getElementById("outBtn").style.display = "none"; hideNav(); setBrand();
  app.innerHTML = `<div class="rise"><div class="auth-hero"><div class="big">🏆</div><h1>${t("welcome")}</h1><p>${t("welcomeSub")}</p>
    <div class="pills"><span class="chip br">🏅 23–24 Jan</span><span class="chip br">🎭 26 Jan</span></div>${installRow()}</div><div class="card"><h2>${authMode === "login" ? t("login") : t("signup")}</h2>
    <label>${t("email")}</label><input id="em" type="email" autocomplete="email" inputmode="email">
    <label>${t("pass")}</label><input id="pw" type="password" autocomplete="${authMode === "login" ? "current-password" : "new-password"}">
    <button class="btn" onclick="doAuth()">${authMode === "login" ? t("login") : t("signup")}</button>
    ${msg ? `<p class="${/sent|created|મોકલી|બન્યું/.test(msg) ? "info" : "err"}">${esc(msg)}</p>` : ""}
    <p class="center"><a href="#" onclick="authMode='${authMode === "login" ? "signup" : "login"}';renderAuth();return false">${authMode === "login" ? t("newAcc") : t("haveAcc")}</a></p>
    ${authMode === "login" ? `<p class="center"><a href="#" onclick="forgot();return false">${t("forgot")}</a></p>` : ""}</div></div>`;
}
async function doAuth() {
  const email = document.getElementById("em").value.trim().toLowerCase(), password = document.getElementById("pw").value;
  if (!/^\S+@\S+\.\S+$/.test(email)) return renderAuth(SSPERR.X[L].badEmail);
  if (password.length < 6) return renderAuth(SSPERR.X[L].weakPass);
  if (authMode === "login") {
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) return renderAuth(E(error));
  } else {
    const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.href.split("#")[0] } });
    if (error) return renderAuth(E(error));
    if (!data.session) { authMode = "login"; return renderAuth(t("confirmMail")); }
  }
  boot();
}
async function forgot() {
  const email = document.getElementById("em").value.trim(); if (!/^\S+@\S+\.\S+$/.test(email)) return renderAuth(t("needEmailReset"));
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.href.split("#")[0] });
  renderAuth(error ? E(error) : t("resetSent"));
}
function renderNewPass() {
  hideNav(); app.innerHTML = `<div class="card"><h2>${t("pass")}</h2><input id="np" type="password" autocomplete="new-password"><button class="btn" onclick="setNewPass()">${t("save")}</button></div>`;
}
async function setNewPass() { const np = document.getElementById("np").value; if (np.length < 6) return toast(SSPERR.X[L].weakPass, "err"); const { error } = await sb.auth.updateUser({ password: np }); if (error) return toast(E(error), "err"); toast("✓"); boot(); }
async function logout() { await sb.auth.signOut(); CAT = null; clearInterval(TICK); renderAuth(); }

// ---------------- Data ----------------
async function loadAll() {
  const [c, m, d, pc] = await Promise.all([sb.rpc("ev_catalog"), sb.rpc("ev_my"), sb.from("ev_dates").select("*").order("on_date").order("sort"),
    sb.from("pay_config").select("pay_upi, pay_name, pay_note").maybeSingle(), typeof Meal !== "undefined" ? Meal.load() : null, typeof Gate !== "undefined" ? Gate.load() : null, typeof AccRes !== "undefined" ? AccRes.load() : null, typeof Evc !== "undefined" ? Evc.load() : null, typeof Vb !== "undefined" ? Vb.load() : null, typeof Noc !== "undefined" ? Noc.load() : null, typeof Staff !== "undefined" ? Staff.load() : null, typeof Notices !== "undefined" ? Notices.load() : null, typeof Board !== "undefined" ? Board.load() : null, typeof Docs !== "undefined" ? Docs.load() : null, typeof Hd !== "undefined" ? Hd.load() : null, typeof Mp !== "undefined" ? Mp.load() : null, typeof Am !== "undefined" ? Am.load() : null, typeof Gov !== "undefined" ? Gov.load() : null, typeof Cm !== "undefined" ? Cm.load() : null, typeof MyFlat !== "undefined" ? MyFlat.load() : null, typeof Shell !== "undefined" ? Shell.load() : null,
    FLATS ? null : sb.from("society_flats").select("block, flat").limit(5000).then((f) => { FLATS = f.data || []; }, () => { FLATS = []; })]);   // all at once: one round trip
  if (c.error) toast(E(c.error), "err");
  CAT = c.data || { seasons: [] }; MY = m.data || []; DATES = d.data || []; PAYC = pc?.data || null;
}
const allItems = () => CAT.seasons.flatMap((s) => s.items.map((i) => ({ ...i, season: s })));
const itemById = (id) => allItems().find((i) => i.id === id);

// ---------------- Profile ----------------
// FLATS: the society's real flat list (society_flats); empty = free text (declared near the top)
const flatsOf = (blk) => (FLATS || []).filter((f) => f.block === blk).map((f) => f.flat).sort((a, b) => a - b);
const flatSel = (blk, cur, id = "pf", on = "") => { const fl = flatsOf(blk);
  return fl.length ? `<select id="${id}" ${on}><option value="">– ${t("flat")} –</option>${fl.map((f) => `<option ${f === cur ? "selected" : ""}>${f}</option>`).join("")}</select>` : `<input id="${id}" ${on} value="${esc(cur || "")}" inputmode="numeric">`; };
async function renderProfile() {
  const p = CAT.profile || {}; if (!CAT.profile) hideNav();
  app.innerHTML = `<div class="rise"><div class="card"><h2>👤 ${t("profile")}</h2><p class="muted">${t("profHelp")}</p>
    <label>${t("name")}</label><input id="pn" value="${esc(p.name || "")}" autocomplete="name">
    <label>${t("mobile")}</label><input id="pm" value="${esc(p.mobile || "")}" inputmode="tel" autocomplete="tel">
    <div class="g2"><div><label>${t("block")}</label><select id="pb" onchange="document.getElementById('pfw').innerHTML=flatSel(this.value,'')">${BLOCKS.map((b) => `<option ${p.block === b ? "selected" : ""}>${b}</option>`).join("")}</select></div>
      <div><label>${t("flat")}</label><span id="pfw">${flatSel(p.block || BLOCKS[0], p.flat)}</span></div></div>
    <button class="btn" onclick="saveProfile()">${t("save")}</button>${CAT.profile ? `<button class="btn s" onclick="render()">${t("back")}</button>` : ""}</div></div>`;
}
async function saveProfile() {
  const v = (k) => document.getElementById(k).value.trim();
  if (!v("pn")) return fieldErr("pn", t("eProfName"));
  if (!MOB_OK(v("pm"))) return fieldErr("pm", t("eProfMob"));
  if (!v("pf")) return fieldErr("pf", t("eProfFlat"));
  const { error } = await sb.rpc("ev_profile_save", { p_name: v("pn"), p_mobile: v("pm"), p_block: v("pb"), p_flat: v("pf") });
  if (error) { if (["pn", "pm", "pf"].includes(error.hint)) return fieldErr(error.hint, E(error)); return toast(E(error), "err"); }
  await loadAll(); render();
}

// ---------------- Main ----------------
const NAV = [["home", "🏠", "home"], ["sport", "🏅", "nSport"], ["culture", "🎭", "nCult"], ["dates", "🗓️", "nDates"], ["mine", "📋", "nMine"], ["sched", "⏱️", "nSched"]];
function drawNav() {
  const n = document.getElementById("nav"); n.style.display = ""; app.classList.remove("noNav");
  const mine = MY.filter((r) => r.status !== "cancelled").length;
  document.getElementById("navIn").innerHTML = NAV.map(([k, e, l]) => `<button class="${TAB === k ? "on" : ""}" data-nobusy onclick="${k === "home" ? "openApp('home')" : `go('${k}')`}"><span class="e">${e}</span>${t(l)}${k === "mine" && mine ? `<span class="dot">${mine}</span>` : ""}</button>`).join("");
}
function go(k) { TAB = k; MINE_G = null; render(); window.scrollTo({ top: 0, behavior: "smooth" }); }
function setBrand() {
  const el = document.getElementById("brand"); if (el) el.textContent = t("brand");
  document.getElementById("langBtn").textContent = L === "en" ? "ગુજ" : "EN"; document.documentElement.lang = L === "gu" ? "gu" : "en";
}
function setBack() {
  setBrand();
  const b = document.getElementById("homeBtn"); if (b) b.style.display = APP === "home" ? "none" : "";
  document.getElementById("hsub").textContent = APP === "meal" ? t("tMeal") : APP === "gate" ? t("tGate") : APP === "acc" ? t("tAcc") : APP === "evc" ? t("tEvc") : APP === "vb" ? t("tVb") : APP === "notices" ? t("tNotices") : APP === "board" ? t("tBoard") : APP === "docs" ? t("tDocs") : APP === "helpdesk" ? t("tHd") : APP === "mpay" ? t("tMp") : APP === "amen" ? t("tAm") : APP === "gov" ? t("tGov") : APP === "park" ? t("tPark") : APP === "groups" ? t("tGroups") : APP === "ads" ? t("tAds") : APP === "pets" ? t("tPets") : APP === "svc" ? t("tSvc") : APP === "myflat" ? t("tMyFlat") : APP === "pay" ? t("shPay") : APP === "bookings" ? t("shBook") : APP === "more" ? t("shMore") : APP === "inbox" ? t("shInbox") : APP === "profile" ? t("shProfile") : APP === "staff" ? t("tStaff") : APP === "noc" ? t("tNoc") : APP === "apps" ? t("tApps") : APP === "events" ? t("tEvents") : APP === "score" ? t("tScore") : t("tHome");
}
// phone back swipe: an in-page "‹ Back" first, else the header ‹ (home / all apps)
AppBack.add(() => {
  const ib = [...document.querySelectorAll("button")].find((b) => b.id !== "homeBtn" && !b.closest(".modal") && /^\s*(‹|⬅|←)/u.test(b.textContent || "") && AppBack.vis(b));
  if (ib) { ib.click(); return true; }
  const hb = document.getElementById("homeBtn"); if (APP !== "home" && AppBack.vis(hb)) { hb.click(); return true; }
  return false;
});
function openApp(a, tab) { APP = a; localStorage.setItem("res_app", a); if (a === "events" && tab) TAB = tab; if (a === "gate") return Gate.go(tab); if (a === "acc") return AccRes.go(); if (a === "evc") return Evc.go(tab); if (a === "vb") return Vb.go(tab); if (a === "noc") return Noc.go(tab); if (a === "staff") return Staff.go(tab); if (a === "notices") return Notices.go(); if (a === "board") return Board.go(tab); if (a === "docs") return Docs.go(tab); if (a === "helpdesk") return Hd.go(tab); if (a === "mpay") return Mp.go(tab); if (a === "amen") return Am.go(tab); if (a === "gov") return Gov.go(tab); if (["park", "groups", "ads", "pets", "svc"].includes(a)) return Cm.go(a, tab); if (a === "myflat") return MyFlat.go(tab); if (["pay", "bookings", "more", "inbox", "profile"].includes(a)) return Shell.go(a, tab); if (a === "apps") return Apps.go(); if (a === "meal") return Meal.go(tab || Meal.tab()); if (a === "score") return Score.go(tab); render(); window.scrollTo({ top: 0 }); }
function render() {
  localStorage.setItem("res_app", APP); setBack();
  if (APP === "home") return renderHome();
  if (APP === "meal") return Meal.render();
  if (APP === "gate") return Gate.render();
  if (APP === "acc") return AccRes.render();
  if (APP === "evc") return typeof Evc !== "undefined" ? Evc.render() : renderHome();
  if (APP === "vb") return typeof Vb !== "undefined" ? Vb.render() : renderHome();
  if (APP === "noc") return typeof Noc !== "undefined" ? Noc.render() : renderHome();
  if (APP === "staff") return typeof Staff !== "undefined" ? Staff.render() : renderHome();
  if (APP === "notices") return typeof Notices !== "undefined" ? Notices.render() : renderHome();
  if (APP === "board") { if (BOARD_Q && typeof Board !== "undefined" && Board.open()) { const id = BOARD_Q; history.replaceState(null, "", location.pathname); return Board.go(id); } return typeof Board !== "undefined" ? Board.render() : renderHome(); }
  if (APP === "docs") return typeof Docs !== "undefined" ? Docs.render() : renderHome();
  if (APP === "helpdesk") return typeof Hd !== "undefined" ? Hd.render() : renderHome();
  if (APP === "gov") return typeof Gov !== "undefined" && Gov.open() ? Gov.render() : renderHome();
  if (["park", "groups", "ads", "pets", "svc"].includes(APP)) return typeof Cm !== "undefined" && Cm.has(APP) ? Cm.go(APP) : renderHome();
  if (APP === "amen") return typeof Am !== "undefined" && Am.open() ? Am.render() : renderHome();
  if (APP === "mpay") return typeof Mp !== "undefined" && Mp.open() ? Mp.render() : typeof Shell !== "undefined" && Shell.on() ? Shell.render("pay") : renderHome();
  if (APP === "myflat") return typeof MyFlat !== "undefined" ? MyFlat.render() : renderHome();
  if (["pay", "bookings", "more", "inbox", "profile"].includes(APP)) return typeof Shell !== "undefined" && Shell.on() ? Shell.render(APP) : renderHome();
  if (APP === "apps") return typeof Apps !== "undefined" ? Apps.render() : renderHome();
  if (APP === "score") return Score.render(true);
  VIEW = null; localStorage.setItem("ev_tab", TAB); clearInterval(TICK);
  const p = CAT.profile; drawNav();
  app.innerHTML = `<div class="hello"><span>${t("hi", { n: `<b style="color:var(--text)">${esc(p.name.split(" ")[0])}</b>` })} · ${esc(p.block)}-${esc(p.flat)}</span><a href="#" onclick="renderProfile();return false">✏️ ${t("edit")}</a></div>
    <div id="body" class="rise"></div>`;
  if (TAB === "mine") return renderMine();
  if (TAB === "sched") return renderSched();
  if (TAB === "dates") return renderDates();
  const seasons = CAT.seasons.filter((s) => s.items.some((i) => i.kind === TAB));
  const allGames = seasons.flatMap((s) => [...new Set(s.items.filter((i) => i.kind === TAB).map((i) => i.game))].map((g) => [g, s.items.find((i) => i.game === g).icon, gameGu(s, g)]));
  document.getElementById("body").innerHTML = heroHtml(TAB) + (allGames.length > 3 ? `<div class="gchips">${allGames.map(([g, ic, gl]) => `<button class="gchip" data-nobusy onclick="document.getElementById('g_${slug(g)}').scrollIntoView({behavior:'smooth'})">${ic} ${esc(gl)}</button>`).join("")}</div>` : "") +
  (seasons.map((s) => {
    const games = [...new Set(s.items.filter((i) => i.kind === TAB).map((i) => i.game))];
    const info = (L === "gu" && s.info_gu) || s.info;
    return `<div>${info ? `<div class="info">ℹ️ ${esc(info)}</div>` : ""}${TAB === "culture" && s.open ? `<div class="info" style="background:#ecfdf5;color:#065f46">🙌 ${t("waitHint")}</div>` : ""}${!s.open ? `<div class="info" style="background:var(--rbg);color:var(--red)">🔒 ${t("closed")}</div>` : ""}
      ${games.map((g) => { const its = s.items.filter((i) => i.kind === TAB && i.game === g);
        return `<div class="game" id="g_${slug(g)}"><div class="gh"><span class="gi">${its[0].icon}</span>${esc(gGame(its[0]))}</div>${its.map((i) => { const left = Math.max(0, i.max_entries - i.taken), mine = MY.filter((r) => r.item_id === i.id && r.status !== "cancelled").length;
          const pct = Math.min(100, Math.round((i.taken / Math.max(1, i.max_entries)) * 100));
          return `<div class="item" onclick="openItem('${i.id}')"><div class="body"><div style="display:flex;gap:8px;align-items:center;justify-content:space-between"><div class="nm">${esc(gName(i))}</div>${mine ? `<span class="chip ok">✓ ${mine}</span>` : ""}</div>
            <div class="meta">${whoText(i)}</div><div class="bar"><i style="width:${Math.max(pct, 3)}%"></i></div>
            <div class="seats"><span class="${left ? "left" : "full"}">${left ? t("left", { n: left }) : t("full")}</span><span class="muted">${feeText(i)}</span></div></div><div class="chev">›</div></div>`; }).join("")}</div>`; }).join("")}</div>`;
  }).join("") || `<div class="card empty"><div class="big">🗓️</div>–</div>`);
  startTick();
}
// ---------------- Resident home: one tile per service ----------------
const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
try { if (/[?&]app=res\b/.test(location.search)) sessionStorage.setItem("res_pwa", "1"); } catch (_) {}
const inResApp = () => standalone() && (() => { try { return sessionStorage.getItem("res_pwa") === "1"; } catch (_) { return false; } })();
const RES_URL = () => location.href.split(/[?#]/)[0];
// Opened inside the guards' app (same website): it cannot install a second app from there, so open it in Chrome / Safari
function openOutside() {
  const ua = navigator.userAgent;
  if (/android/i.test(ua)) location.href = `intent://${RES_URL().replace(/^https?:\/\//, "")}#Intent;scheme=https;package=com.android.chrome;end`;
  else { (navigator.clipboard ? navigator.clipboard.writeText(RES_URL()) : Promise.reject()).then(() => toast(t("linkCopied")), () => prompt("", RES_URL())); }
}
const installRow = () => {
  if (inResApp()) return "";
  const sub = (txt) => `<br><small style="font-weight:500;color:var(--muted)">${txt}</small>`;
  if (standalone()) return `<button class="instrow" data-nobusy onclick="openOutside()"><span class="ic"></span><span>📲 ${t("install")}${sub(/android/i.test(navigator.userAgent) ? t("installOutA") : t("installOutI"))}</span></button>`;
  return window.sspInstall ? `<button class="instrow" data-nobusy onclick="sspInstall()"><span class="ic"></span><span>📲 ${t("install")}${sub(t("installSub"))}</span></button>` : "";
};
// total still to pay (event fees + meal passes), for the big number on home
const dueTotal = () => dueRegs().reduce((a, r) => a + (Number(r.fee_due) || 0), 0) + (typeof Meal !== "undefined" ? Meal.due().reduce((a, x) => a + (Number(x.amount) || 0), 0) : 0);
// the service tiles (each module decides on the server whether this flat may see it)
function homeTiles() {
  const evMine = MY.filter((r) => r.status !== "cancelled").length, evDue = dueRegs().length, mpDue = typeof Meal !== "undefined" ? Meal.due().length : 0, mpPass = typeof Meal !== "undefined" ? Meal.paidCount() : 0;
  // small icons with short labels, grouped and sorted A–Z inside each group (easy to find)
  const tile = (o) => `<button class="tile ic ${o.off ? "off" : ""}" ${o.off ? "disabled" : `onclick="${o.go}"`} style="--g1:${o.c1};--g2:${o.c2}" title="${esc(o.sub)}" aria-label="${esc(o.name)}${o.badge ? " – " + esc(String(o.badge).replace(/<[^>]+>/g, "")) : ""}">
      <span class="ti" aria-hidden="true">${o.icon}</span><span class="tn">${o.name}</span><span class="ts">${o.sub}</span>${o.badge ? `<span class="tb ${o.bad ? "due" : ""}">${o.badge}</span>` : ""}${o.off ? `<span class="tb">${t("soon")}</span>` : ""}</button>`;
  const T = [];
  const add = (grp, o) => T.push({ grp, ...o });
  if (typeof MyFlat !== "undefined" && MyFlat.open()) add("home", { icon: "🏠", name: t("tMyFlat"), sub: t("tMyFlatSub"), go: "openApp('myflat')", c1: "#0f766e", c2: "#1e3a8a", badge: MyFlat.needs() ? `🔔 ${MyFlat.needs()}` : "", bad: MyFlat.needs() > 0 });
  if (typeof Board !== "undefined" && Board.open()) add("home", { icon: "📌", name: t("tBoard"), sub: t("tBoardSub"), go: "openApp('board')", c1: "#1d4ed8", c2: "#0f766e", badge: Board.unread() ? t("bdUnread", { n: Board.unread() }) : "", bad: Board.unread() > 0 });
  if (typeof Notices !== "undefined" && Notices.open()) add("home", { icon: "📨", name: t("tNotices"), sub: t("tNoticesSub"), go: "openApp('notices')", c1: "#6d28d9", c2: "#1e3a8a", badge: Notices.unread() ? t("ntUnread", { n: Notices.unread() }) : "", bad: Notices.unread() > 0 });
  if (typeof Hd !== "undefined" && Hd.open()) add("home", { icon: "🛠️", name: t("tHd"), sub: t("tHdSub"), go: "openApp('helpdesk')", c1: "#b45309", c2: "#7c2d12", badge: Hd.toConfirm() ? `✅ ${Hd.toConfirm()}` : Hd.openCount() ? t("hdOpenN", { n: Hd.openCount() }) : "", bad: Hd.toConfirm() > 0 });
  if (typeof Cm !== "undefined") {
    if (Cm.has("park")) add("home", { icon: "🅿️", name: t("tPark"), sub: t("tParkSub"), go: "openApp('park')", c1: "#0f766e", c2: "#1d4ed8", badge: Cm.todo() ? `🏷️ ${Cm.todo()}` : "" });
    if (Cm.has("groups")) add("home", { icon: "👥", name: t("tGroups"), sub: t("tGroupsSub"), go: "openApp('groups')", c1: "#9333ea", c2: "#db2777" });
    if (Cm.has("ads")) add("home", { icon: "🛍️", name: t("tAds"), sub: t("tAdsSub"), go: "openApp('ads')", c1: "#ea580c", c2: "#db2777" });
    if (Cm.has("pets")) add("home", { icon: "🐾", name: t("tPets"), sub: t("tPetsSub"), go: "openApp('pets')", c1: "#a16207", c2: "#ea580c" });
    if (Cm.has("svc")) add("home", { icon: "🧑‍🔧", name: t("tSvc"), sub: t("tSvcSub"), go: "openApp('svc')", c1: "#0369a1", c2: "#0f766e" });
  }
  if (typeof Gov !== "undefined" && Gov.open()) add("home", { icon: "🗳️", name: t("tGov"), sub: t("tGovSub"), go: "openApp('gov')", c1: "#7c3aed", c2: "#1d4ed8", badge: Gov.todo() ? `🔔 ${Gov.todo()}` : "", bad: Gov.todo() > 0 });
  if (typeof Docs !== "undefined" && Docs.open()) add("home", { icon: "📁", name: t("tDocs"), sub: t("tDocsSub"), go: "openApp('docs')", c1: "#0f766e", c2: "#1e3a8a" });
  if (typeof Gate !== "undefined" && Gate.open()) add("daily", { icon: "🚪", name: t("tGate"), sub: t("tGateSub"), go: "openApp('gate')", c1: "#0f766e", c2: "#134e4a", badge: Gate.waiting() ? `🔔 ${Gate.waiting()}` : "", bad: Gate.waiting() > 0 });
  if (typeof Staff !== "undefined" && Staff.open()) add("daily", { icon: "🧹", name: t("tStaff"), sub: t("tStaffSub"), go: "openApp('staff')", c1: "#0f766e", c2: "#155e75" });
  if (typeof AccRes !== "undefined" && AccRes.open()) add("pay", { icon: "📊", name: t("tAcc"), sub: t("tAccSub"), go: "openApp('acc')", c1: "#4f46e5", c2: "#1e3a8a" });
  if (typeof Apps !== "undefined" && Apps.open()) add("pay", { icon: "📝", name: t("tApps"), sub: t("tAppsSub"), go: "openApp('apps')", c1: "#0f172a", c2: "#1e3a8a", badge: Apps.sentBack() ? `↩️ ${Apps.sentBack()}` : "", bad: Apps.sentBack() > 0 });
  if (typeof Am !== "undefined" && Am.open()) add("fun", { icon: "🏸", name: t("tAm"), sub: t("tAmSub"), go: "openApp('amen')", c1: "#0ea5e9", c2: "#4f46e5", badge: Am.upcomingN() ? `📅 ${Am.upcomingN()}` : "" });
  add("fun", { icon: "🏆", name: t("tEvents"), sub: t("tEventsSub"), go: "openApp('events','sport')", c1: "#ea580c", c2: "#9a3412", badge: evDue ? `💳 ${evDue}` : evMine ? `✓ ${evMine}` : "", bad: evDue });
  add("fun", { icon: "🍽️", name: t("tMeal"), sub: t("tMealSub"), go: "openApp('meal')", c1: "#16a34a", c2: "#166534", badge: mpDue ? `💳 ${mpDue}` : mpPass ? `🎫 ${mpPass}` : "", bad: mpDue });
  add("fun", { icon: "🗓️", name: t("nDates"), sub: t("tDatesSub"), go: "openApp('events','dates')", c1: "#2563eb", c2: "#1e3a8a" });
  add("fun", { icon: "🥇", name: t("tScore"), sub: t("tScoreSub"), go: "openApp('score','live')", c1: "#7c3aed", c2: "#4c1d95" });
  const GRP = [["home", t("grpHome")], ["daily", t("grpDaily")], ["pay", t("grpPay")], ["fun", t("grpFun")]];
  const used = GRP.filter(([k]) => T.some((x) => x.grp === k));
  return `<div class="icgroups">${used.map(([k, label]) => `<div class="icgrp">${used.length > 1 ? `<div class="icgh">${label}</div>` : ""}<div class="tiles icons">${T.filter((x) => x.grp === k)
      .sort((a, b) => String(a.name).localeCompare(String(b.name), L === "gu" ? "gu" : "en")).map(tile).join("")}</div></div>`).join("")}</div>`;
}
function renderHome() {
  if (typeof Shell !== "undefined" && Shell.on()) return Shell.render("home");
  clearInterval(TICK); const p = CAT.profile; document.getElementById("nav").style.display = "none"; app.classList.add("noNav");
  const evMine = MY.filter((r) => r.status !== "cancelled").length, evDue = dueRegs().length, mpDue = typeof Meal !== "undefined" ? Meal.due().length : 0, mpPass = typeof Meal !== "undefined" ? Meal.paidCount() : 0;
  app.innerHTML = `<div class="hello"><span>${t("hi", { n: `<b style="color:var(--text)">${esc(p.name.split(" ")[0])}</b>` })} · ${esc(p.block)}-${esc(p.flat)}</span><a href="#" onclick="renderProfile();return false">✏️ ${t("edit")}</a></div>
    <div class="rise">${typeof MyFlat !== "undefined" ? MyFlat.banner() : ""}${heroHtml(null)}
    ${evDue || mpDue ? `<button class="bignum" onclick="openApp('${evDue ? "events" : "meal"}','${evDue ? "mine" : "passes"}')"><span class="l">💳 ${t("toPay")}</span>
      <span class="v">₹${dueTotal().toLocaleString("en-IN")}</span><span class="r"><span>${t("duePend", { n: evDue + mpDue })}</span><span class="go">${t("payNow")} ›</span></span></button>` : ""}
    ${homeTiles()}${installRow()}</div>`;
  startTick();
}
const slug = (g) => g.toLowerCase().replace(/[^a-z0-9]+/g, "-");
// ---------------- Countdown + important dates ----------------
// show clock texts like "7:00 am – 12:00 noon" in Gujarati
const tTime = (x) => (L === "gu" ? String(x || "").replace(/\bnoon\b/gi, "બપોરે").replace(/\bmidnight\b/gi, "મધરાત").replace(/(\d)\s*am\b/gi, "$1 સવારે").replace(/(\d)\s*pm\b/gi, "$1 સાંજે").replace(/\bonwards\b/gi, "થી") : x || "");
const IST = (d, hm) => new Date(`${d}T${hm || "00:00"}:00+05:30`);
function startOf(x) {   // first clock time in time_text ("7:00 am – 12:00 noon", "6:00 – 9:00 pm")
  const m = /(\d{1,2}):(\d{2})/.exec(x.time_text || ""); if (!m) return IST(x.on_date);
  let h = +m[1]; const ap = /(am|pm|noon)/i.exec((x.time_text || "").slice(m.index)); if (ap && /pm/i.test(ap[1]) && h < 12) h += 12; if (ap && /am/i.test(ap[1]) && h === 12) h = 0;
  return IST(x.on_date, `${String(h).padStart(2, "0")}:${m[2]}`);
}
const endOf = (x) => IST(x.end_date || x.on_date, "23:59");
function nextBig(kind) {
  const now = new Date(), big = DATES.filter((x) => x.highlight && endOf(x) > now);
  const want = kind === "culture" ? big.find((x) => /cultur|સાંસ્ક|night|સંધ્યા/i.test(x.title + (x.title_gu || ""))) : kind === "sport" ? big.find((x) => /sport|રમત|સ્પોર્ટ/i.test(x.title + (x.title_gu || ""))) : null;
  return want || big[0];
}
const dTitle = (x) => (L === "gu" && x.title_gu) || x.title, dNote = (x) => (L === "gu" && x.note_gu) || x.note || "";
function heroHtml(kind) {
  const x = nextBig(kind); if (!x) return "";
  const live = startOf(x) <= new Date();
  return `<div class="hero"><div class="k">${live ? t("live") : t("upNext")}</div><div class="h">${x.icon} ${esc(dTitle(x))}</div>
    <div class="d">${fmtRange(x)}${x.time_text ? ` · ${esc(tTime(x.time_text))}` : ""}</div>${live ? "" : `<div class="cd" data-at="${startOf(x).toISOString()}"></div>`}</div>`;
}
function tick() {
  document.querySelectorAll(".cd[data-at]").forEach((el) => {
    let ms = Math.max(0, new Date(el.dataset.at) - new Date()); const d = Math.floor(ms / 864e5); ms -= d * 864e5; const h = Math.floor(ms / 36e5); ms -= h * 36e5; const m = Math.floor(ms / 6e4);
    el.innerHTML = [[d, t("days")], [h, t("hrs")], [m, t("mins")]].map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join("");
  });
}
function startTick() { tick(); clearInterval(TICK); TICK = setInterval(tick, 20000); }
const LOC = () => (L === "gu" ? "gu-IN" : "en-IN");
function fmtRange(x) {
  const o = { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }, a = IST(x.on_date, "12:00");
  if (!x.end_date || x.end_date === x.on_date) return a.toLocaleDateString(LOC(), { weekday: "short", ...o });
  return `${a.toLocaleDateString(LOC(), { weekday: "short", ...o })} – ${IST(x.end_date, "12:00").toLocaleDateString(LOC(), { weekday: "short", ...o })}`;
}
function rel(x) {
  const today = new Date(new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) + "T00:00:00+05:30");
  const n = Math.round((IST(x.on_date) - today) / 864e5);
  if (endOf(x) < new Date()) return ["past", `✓ ${t("doneD")}`];
  if (n <= 0) return ["now", t("today")]; if (n === 1) return ["soon", t("tomorrow")]; return ["", t("inDays", { n })];
}
function renderDates() {
  const b = document.getElementById("body");
  if (!DATES.length) return (b.innerHTML = `<div class="card empty"><div class="big">🗓️</div>${t("noDates")}</div>`);
  const now = new Date(), nxt = DATES.find((x) => endOf(x) >= now);
  let month = "";
  b.innerHTML = heroHtml(null) + `<div class="card"><h2>🗓️ ${t("dTitle")}</h2><p class="muted" style="margin:-6px 0 6px;font-size:14px">${t("dSub")}</p><div class="tl">` + DATES.map((x) => {
    const d = IST(x.on_date, "12:00"), mLabel = d.toLocaleDateString(LOC(), { month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
    const head = mLabel !== month ? `<div class="tl-m">${(month = mLabel)}</div>` : "";
    const [st, rl] = rel(x), isNext = nxt && nxt.id === x.id;
    return `${head}<div class="tl-i ${st === "past" ? "past" : ""} ${isNext ? "next" : ""} ${x.highlight ? "big" : ""}"><div class="tl-card">
      <div class="tl-date"><b>${d.toLocaleDateString("en-IN", { day: "numeric", timeZone: "Asia/Kolkata" })}${x.end_date && x.end_date !== x.on_date ? `<small style="font-size:12px">–${IST(x.end_date, "12:00").toLocaleDateString("en-IN", { day: "numeric", timeZone: "Asia/Kolkata" })}</small>` : ""}</b><span>${d.toLocaleDateString(LOC(), { weekday: "short", timeZone: "Asia/Kolkata" })}</span></div>
      <div style="flex:1;min-width:0"><div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start"><div class="tt">${x.icon} ${esc(dTitle(x))}</div>
        <span class="chip ${isNext ? "br" : st === "now" ? "ok" : st === "soon" ? "due" : ""}">${isNext && st === "" ? `${t("nextD")} · ${rl}` : rl}</span></div>
        ${x.time_text ? `<div class="tm">🕒 ${esc(tTime(x.time_text))}</div>` : ""}${dNote(x) ? `<div class="nt">${esc(dNote(x))}</div>` : ""}
        ${st !== "past" ? `<button class="mini" data-nobusy onclick="addCal('${x.id}')">${t("addCal")}</button>` : ""}</div></div></div>`;
  }).join("") + `</div></div>`;
  startTick();
}
function addCal(id) {   // .ics file – opens the phone's calendar app
  const x = DATES.find((d) => d.id === id), z = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const st = startOf(x), timed = /\d:\d\d/.test(x.time_text || ""), en = timed ? new Date(st.getTime() + 3 * 36e5) : null;
  const ymd = (s) => s.replace(/-/g, ""), nextDay = (s) => { const d = new Date(s + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10).replace(/-/g, ""); };
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Serenity Society Management//Events//EN", "BEGIN:VEVENT", `UID:${x.id}@serenity`, `DTSTAMP:${z(new Date())}`,
    timed && !x.end_date ? `DTSTART:${z(st)}` : `DTSTART;VALUE=DATE:${ymd(x.on_date)}`, timed && !x.end_date ? `DTEND:${z(en)}` : `DTEND;VALUE=DATE:${nextDay(x.end_date || x.on_date)}`,
    `SUMMARY:${dTitle(x)} – Serenity Space`, `DESCRIPTION:${[x.time_text, dNote(x)].filter(Boolean).join(" · ").replace(/[,;]/g, "\\$&")}`, "BEGIN:VALARM", "TRIGGER:-PT12H", "ACTION:DISPLAY", "DESCRIPTION:Reminder", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" })); a.download = `${x.title.replace(/\W+/g, "-")}.ics`; document.body.appendChild(a); a.click(); a.remove();
}
const gGame = (i) => (L === "gu" && i.game_gu) || i.game, gName = (i) => (L === "gu" && i.name_gu) || i.name, gRules = (i) => (L === "gu" && i.rules_gu) || i.rules;
const gameGu = (s, g) => { const i = s.items.find((x) => x.game === g); return i ? gGame(i) : g; };
function whoText(i) {
  const grp = (i.group_ids || []).length ? (CAT.seasons.find((s) => s.items.includes(i))?.groups || []).filter((g) => i.group_ids.includes(g.id)) : [];
  if (grp.length) { const m = i.team_mode === "group_self" ? (i.group_max === 1 ? t("solo") : t("members", { a: i.group_min, b: i.group_max })) : "";
    return [grp.map((g) => esc((L === "gu" && g.name_gu) || g.name)).join(" / "), m].filter(Boolean).join(" · "); }
  const g = i.gender === "male" ? t("boys") : i.gender === "female" ? t("girls") : t("everyone");
  const a = i.age_min && i.age_max ? t("ages", { a: i.age_min, b: i.age_max }) : i.age_min ? t("agesFrom", { a: i.age_min }) : i.age_max ? t("agesTo", { b: i.age_max }) : "";
  const m = i.team_mode === "group_self" ? (i.group_max === 1 ? t("solo") : t("members", { a: i.group_min, b: i.group_max })) : "";
  return [g, a, m].filter(Boolean).join(" · ");
}
const longDate = (d) => new Date(d).toLocaleDateString(LOC(), { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
function regRules(i) {
  const s = i.season, out = [], grp = i.team_mode === "group_self", lines = (txt) => (txt || "").split("\n").map((x) => x.trim().replace(/^[-•*]\s*/, "")).filter(Boolean);
  out.push(t("rrWho", { w: whoText(i) }));
  if (i.team_mode === "team_draw") out.push(t("rrDraw", { n: i.team_size })); else if (i.team_mode === "pair_draw") out.push(t("rrPair"));
  else if (grp) out.push(i.group_max > 1 ? t("rrGroup", { a: i.group_min, b: i.group_max }) : t("rrSolo")); else out.push(t("rrSoloSport"));
  out.push(Number(i.fee) ? t("rrFee", { f: Number(i.fee), p: t(i.fee_per) }) : Number(i.cash_fee) ? t("rrCash", { f: Number(i.cash_fee) }) : t("rrFree"));
  out.push(i.multi_entry ? t("rrMulti") : t("rrOnce"));
  if (sameGameOn(i)) out.push(t("rrGame", { g: gGame(i) }));
  if (i.kind === "culture") out.push(t("rrWait"));
  const ex = (i.exclusive_ids || []).map((x) => s.items.find((o) => o.id === x)).concat(s.items.filter((o) => (o.exclusive_ids || []).includes(i.id))).filter(Boolean);
  const exN = [...new Set(ex.map((o) => `${gGame(o)} – ${gName(o)}`))];
  if (exN.length) out.push(t("rrExcl", { x: exN.join(", ") }));
  if (i.kind === "culture" && s.max_culture_items) out.push(t("rrMax", { n: s.max_culture_items }));
  out.push(t("rrMinor"));
  out.push(t("rrPlaces", { m: i.max_entries }));
  if (s.close_at) out.push(t("rrClose", { d: longDate(s.close_at) }));
  const own = lines((L === "gu" && i.reg_rules_gu) || i.reg_rules).concat(lines((L === "gu" && s.reg_rules_gu) || s.reg_rules));
  out.push(...own);
  if (s.details_by) out.push(t(i.team_mode.endsWith("draw") ? "rrTeams" : i.format === "slots" ? "rrSlots" : "rrTimes", { d: longDate(s.details_by + "T12:00:00+05:30") }));
  return out;
}
const feeText = (i) => (Number(i.fee) ? t("fee", { f: Number(i.fee), p: t(i.fee_per) }) : Number(i.cash_fee) ? t("cashFee", { f: Number(i.cash_fee) }) : t("free"));

// ---------------- Register ----------------
let FORM = null;
function blankPerson(me) { const p = CAT.profile; return me ? { name: p.name, mobile: p.mobile, age: "", gender: "", block: p.block, flat: p.flat, parent_mobile: "", captain: false } : { name: "", mobile: "", age: "", gender: "", block: p.block, flat: p.flat, parent_mobile: p.mobile, captain: false }; }
function openItem(id) {
  const i = itemById(id); VIEW = id; window.scrollTo({ top: 0 });
  const group = i.team_mode === "group_self";
  FORM = { item: i, entry: "", people: group ? Array.from({ length: Math.max(1, i.group_min) }, (_, k) => blankPerson(k === 0)) : [blankPerson(true)] };
  drawForm();
}
let DRAWING = false;
function drawForm(msg) {
  if (DRAWING) return;   // a field losing focus while the form is being redrawn must not redraw it again
  DRAWING = true; try { drawForm0(msg); } finally { DRAWING = false; }
}
function drawForm0(msg) {
  const i = FORM.item, s = i.season, group = i.team_mode === "group_self", n = FORM.people.length;
  const left = Math.max(0, i.max_entries - i.taken);
  const b = document.getElementById("body"); b.classList.remove("rise"); void b.offsetWidth; if (!msg) b.classList.add("rise");
  const D = FORM.editId ? null : FORM.done;
  b.innerHTML = `${D ? `<div class="okbox"><div class="okt">${D.wait ? "⏳" : "✅"} ${D.wait ? t("doneWaitT") : t("doneT")}</div>
      <div>${t("doneWho", { n: esc(D.who), g: esc(`${gGame(i)} – ${gName(i)}`) })}</div>
      <div style="margin-top:4px">${D.wait ? t("wait") : t("doneSee")}${D.fee ? " " + t("donePay", { f: D.fee }) : ""}</div>
      <div class="okb"><button class="btn sm" data-nobusy onclick="go('mine')">📋 ${t("nMine")}</button><button class="btn s sm" data-nobusy onclick="FORM.done=null;drawForm()">➕ ${t("doneMore")}</button></div></div>` : ""}
    ${FORM.editId ? `<p class="info" style="margin:0 0 12px">✏️ ${t("editing")}</p>` : ""}
    <div class="card"><button class="btn s sm" data-nobusy onclick="${FORM.editId ? "FORM=null;TAB='mine';render()" : "render()"}">${t("back")}</button>
    <div style="display:flex;gap:12px;align-items:center;margin:14px 0 4px"><span class="logo" style="width:46px;height:46px;font-size:24px">${i.icon}</span><div><div class="muted" style="font-size:13px;font-weight:700">${esc(gGame(i))}</div><h2 style="margin:0">${esc(gName(i))}</h2></div></div>
    <p class="muted" style="margin:0">${whoText(i)} · ${feeText(i)} · <span class="${left ? "left" : "full"}">${left ? t("left", { n: left }) : t("full")}</span></p>
    ${!left && i.season.open ? `<p class="info" style="margin-top:10px;background:#ecfdf5;color:#065f46">🙌 ${t("waitFull")}</p>` : ""}
    ${i.team_mode === "team_draw" ? `<p class="info" style="margin-top:10px">👥 ${t("teamsByDraw")}</p>` : i.team_mode === "pair_draw" ? `<p class="info" style="margin-top:10px">👥 ${t("pairsByDraw")}</p>` : ""}
    <details class="rr" style="margin-top:12px"><summary class="sum">📝 ${t("rrTitle")}</summary><ol class="rules rrl">${regRules(i).map((x) => `<li>${esc(x)}</li>`).join("")}</ol></details>
    ${gRules(i) ? `<details style="margin-top:12px"><summary class="sum">📖 ${t("rules")}</summary><div class="rules">${esc(gRules(i))}</div></details>` : ""}
    ${!s.open ? `<p class="err">🔒 ${t("closed")}</p>` : `
    ${group && i.group_max > 1 ? `<label>${t("groupName")}</label><input value="${esc(FORM.entry)}" oninput="FORM.entry=this.value">` : ""}
    ${FORM.people.map((p, k) => personHtml(p, k, i)).join("")}
    ${(group ? n < i.group_max : n < 6) ? `<button class="btn s" data-nobusy onclick="FORM.people.push(blankPerson(false));drawForm()">${group ? t("addMember") : t("addPerson")}</button>` : ""}
    ${remindHtml(i)}<div id="preBox"></div>
    ${msg ? `<p class="err">⚠️ ${esc(msg)}</p>` : ""}
    <div class="stick"><button class="btn" onclick="submitReg()">${FORM.editId ? `💾 ${t("saveChanges")}` : `✅ ${t("register")}`}${Number(i.fee) && !FORM.editId ? ` · ₹${i.fee_per === "entry" ? Number(i.fee) : Number(i.fee) * n}` : ""}</button></div>`}</div>`;
  if (s.open) preCheck();
}
function exclNames(i) { const s = i.season;
  return [...new Set((i.exclusive_ids || []).map((x) => s.items.find((o) => o.id === x)).concat(s.items.filter((o) => (o.exclusive_ids || []).includes(i.id))).filter(Boolean).map((o) => `${gGame(o)} – ${gName(o)}`))]; }
// one category per game (season switch); only counts when the game has more than one category
const sameGame = (a, b) => b && String(a.game).toLowerCase() === String(b.game).toLowerCase();
const sameGameOn = (i) => i.season.one_per_game !== false && !i.multi_entry && i.season.items.some((o) => o.id !== i.id && sameGame(i, o));
function remindHtml(i) {
  const s = i.season, ex = exclNames(i), li = [];
  if (!i.multi_entry) li.push(t("remOnce"));
  if (sameGameOn(i)) li.push(t("remGame", { g: gGame(i) }));
  if (ex.length) li.push(t("remExcl", { x: ex.join(", ") }));
  if (i.kind === "culture" && s.max_culture_items) li.push(t("remMax", { m: s.max_culture_items }));
  if (!li.length) return "";
  li.push(t("remSame"));
  return `<div class="warnbox"><b>⚠️ ${t("remTitle")}</b><ul>${li.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>`;
}
// ask the server what the typed people are already registered in, and warn before submitting
let PRE_T = null;
function preCheck() {
  clearTimeout(PRE_T);
  PRE_T = setTimeout(async () => {
    if (!FORM) return; const i = FORM.item, s = i.season, box = document.getElementById("preBox"); if (!box) return;
    const ppl = FORM.people.filter((p) => p.name.trim() && String(p.flat || "").trim());
    if (!ppl.length) return (box.innerHTML = "");
    const { data } = await sb.rpc("ev_precheck", { p_item: i.id, p_people: ppl.map((p) => ({ name: p.name, block: p.block, flat: p.flat })) });
    if (!data || FORM?.item !== i) return;
    const has = Object.fromEntries(data.map((x) => [x.k, x.items])), nm = (id) => { const o = s.items.find((x) => x.id === id); return o ? `${gGame(o)} – ${gName(o)}` : ""; }, w = [];
    for (const p of ppl) {
      const items = has[pkey(p)] || [], who = `${p.name.trim()} (${p.block}-${p.flat})`;
      if (!i.multi_entry && !FORM.editId && items.includes(i.id)) w.push(t("preAlready", { n: who }));
      const ex = items.filter((x) => (i.exclusive_ids || []).includes(x) || (s.items.find((o) => o.id === x)?.exclusive_ids || []).includes(i.id));
      if (ex.length) w.push(t("preExcl", { n: who, x: ex.map(nm).join(", ") }));
      const sg = sameGameOn(i) ? items.filter((x) => x !== i.id && !ex.includes(x) && sameGame(i, s.items.find((o) => o.id === x))) : [];
      if (sg.length) w.push(t("preGame", { n: who, x: sg.map(nm).join(", ") }));
      const cult = items.filter((x) => s.items.find((o) => o.id === x)?.kind === "culture");
      if (i.kind === "culture" && s.max_culture_items && !cult.includes(i.id) && cult.length >= s.max_culture_items)
        w.push(t("preMax", { n: who, c: cult.length, x: cult.map(nm).join(", "), m: s.max_culture_items }));
    }
    box.innerHTML = w.length ? `<div class="warnbox red"><b>⛔ ${t("preTitle")}</b><ul>${w.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : "";
  }, 400);
}
function personHtml(p, k, i) {
  const minor = p.age !== "" && Number(p.age) < 18, group = i.team_mode === "group_self";
  const canRemove = group ? FORM.people.length > i.group_min : FORM.people.length > 1;
  return `<div class="person"><div class="ph"><span><span class="av">${k + 1}</span>${k === 0 ? t("me") : esc(p.name || "")}</span>${canRemove ? `<button class="btn s sm" data-nobusy onclick="FORM.people.splice(${k},1);drawForm()">${t("remove")}</button>` : ""}</div>
    <label>${t("name")}</label><input id="p${k}_name" value="${esc(p.name)}" autocomplete="off" oninput="FORM.people[${k}].name=this.value" onchange="preCheck()">
    <label>${t("age")}</label><input id="p${k}_age" type="number" inputmode="numeric" min="2" max="110" value="${p.age}" style="max-width:140px" oninput="setAge(${k},this.value)">
    <label>${t("gender")}</label><div class="seg" id="p${k}_gender">${[["M", t("male")], ["F", t("female")], ["O", t("other")]].map(([g, l]) => `<button type="button" class="${p.gender === g ? "on" : ""}" data-nobusy onclick="setGender(${k},'${g}',this)">${l}</button>`).join("")}</div>
    <div class="g2"><div><label>${t("block")}</label><select id="p${k}_block" onchange="setBlock(${k},this.value)">${BLOCKS.map((b) => `<option ${p.block === b ? "selected" : ""}>${b}</option>`).join("")}</select></div>
      <div><label>${t("flat")}</label><span id="p${k}_flatw">${flatSel(p.block, p.flat, `p${k}_flat`, `onchange="FORM.people[${k}].flat=this.value;preCheck()"`)}</span></div></div>
    <label id="p${k}_mobl">${minor ? t("parentMob") : t("mobile")}</label><input id="p${k}_mob" type="tel" inputmode="tel" maxlength="14" placeholder="98250 12345" value="${esc(minor ? p.parent_mobile : p.mobile)}" oninput="setMob(${k},this.value)">
    ${i.team_mode === "team_draw" ? `<label class="cap"><input type="checkbox" ${p.captain ? "checked" : ""} onchange="FORM.people[${k}].captain=this.checked"> ⭐ ${t("captain")}</label>` : ""}</div>`;
}
// change one field without redrawing the whole form (a redraw while a field has focus swallowed the next tap)
const isMinor = (p) => p.age !== "" && Number(p.age) < 18;
function setAge(k, v) {
  const p = FORM.people[k], was = isMinor(p); p.age = v;
  if (isMinor(p) !== was) { const l = document.getElementById(`p${k}_mobl`), m = document.getElementById(`p${k}_mob`);
    if (l) l.textContent = isMinor(p) ? t("parentMob") : t("mobile"); if (m) m.value = (isMinor(p) ? p.parent_mobile : p.mobile) || ""; }
}
function setMob(k, v) { const p = FORM.people[k]; if (isMinor(p)) p.parent_mobile = v; else p.mobile = v; }
function setGender(k, g, btn) {
  FORM.people[k].gender = g;
  btn.parentElement.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b === btn));
  btn.parentElement.classList.remove("bad"); btn.parentElement.nextElementSibling?.classList.contains("ferr") && btn.parentElement.nextElementSibling.remove();
}
function setBlock(k, b) {
  const p = FORM.people[k]; p.block = b; p.flat = "";
  const w = document.getElementById(`p${k}_flatw`); if (w) w.innerHTML = flatSel(b, "", `p${k}_flat`, `onchange="FORM.people[${k}].flat=this.value;preCheck()"`);
}
async function submitReg() {
  const i = FORM.item;
  for (const [k, p] of FORM.people.entries()) {
    const n = p.name.trim() || `${k + 1}`, age = Number(p.age);
    if (!p.name.trim()) return fieldErr(`p${k}_name`, t("pName", { k: k + 1 }));
    if (p.age === "" || !(age >= 2 && age <= 110)) return fieldErr(`p${k}_age`, t("pAge", { n }));
    if (!p.gender) return fieldErr(`p${k}_gender`, t("pGender", { n }));
    if (!String(p.flat || "").trim()) return fieldErr(`p${k}_flat`, t("pFlat", { n }));
    if (age < 18 && !MOB_OK(p.parent_mobile)) return fieldErr(`p${k}_mob`, t("pParent", { n }));
    if (age >= 18 && !MOB_OK(p.mobile)) return fieldErr(`p${k}_mob`, t("pMob", { n }));
  }
  const people = FORM.people.map((p) => ({ ...p, age: Number(p.age), mobile: Number(p.age) >= 18 ? p.mobile : "", parent_mobile: Number(p.age) < 18 ? p.parent_mobile : "" }));
  const { data, error } = FORM.editId ? await sb.rpc("ev_edit", { p_reg: FORM.editId, p_entry_name: FORM.entry || null, p_people: people })
                                      : await sb.rpc("ev_register", { p_item: i.id, p_entry_name: FORM.entry || null, p_people: people });
  if (error) {
    // point at the field the server is talking about, when it names one
    const [code, who] = String(error.hint || "").split("|"), k = FORM.people.findIndex((p) => p.name.trim() === who || String(FORM.people.indexOf(p) + 1) === who);
    const fld = { needName: "name", needAge: "age", needGender: "gender", needFlat: "flat", badFlat: "flat", needBlock: "block", needMob: "mob", needParentMob: "mob" }[code];
    if (fld && k >= 0) return fieldErr(`p${k}_${fld}`, E(error));
    return drawForm(E(error));
  }
  if (FORM.editId) { const id = FORM.editId; await loadAll(); FORM = null; TAB = "mine"; MINE_G = mineKey(MY.find((x) => x.id === id) || { item_id: i.id }); render(); window.scrollTo({ top: 0 }); return toast("✓ " + t("edited")); }
  const who = FORM.people.map((p) => p.name.trim()).join(", ");
  await loadAll();
  openItem(i.id);                      // stay on this game, with a fresh empty form for the next person
  FORM.done = { who, wait: data.status === "waitlist", fee: Number(data.fee) || 0 };
  drawForm(); window.scrollTo({ top: 0, behavior: "smooth" });
  toast(data.status === "waitlist" ? t("wait") : t("doneOk"));
}

// ---------------- My entries ----------------
// one tile per game; tap a tile for full details. Edit / cancel are on the tile too.
let MINE_G = null;
const mineKey = (r) => { const i = itemById(r.item_id); return i ? `${r.season_id}|${String(i.game).toLowerCase()}` : "?|" + r.item_id; };
const canEdit = (r) => r.status !== "cancelled" && !r.locked && itemById(r.item_id)?.season?.open;
function mineCard(r) { const i = itemById(r.item_id) || { game: "?", name: "", perf_fields: [] };
    const st = { confirmed: "ok", waitlist: "due", cancelled: "missed" }[r.status];
    return `<div class="card" style="${r.status === "cancelled" ? "opacity:.55" : ""}"><div style="display:flex;justify-content:space-between;gap:8px"><h3>${i.icon || ""} ${esc(gGame(i))} – ${esc(gName(i))}</h3><span class="chip ${st}">${t("status_" + r.status)}</span></div>
      ${r.mine === false && r.by_name ? `<div class="muted" style="font-size:12px">👤 ${t("byWho", { n: esc(r.by_name) })}</div>` : ""}${r.entry_name ? `<b>${esc(r.entry_name)}</b><br>` : ""}<span class="muted">${(r.people || []).map((p) => `${esc(p.name)} (${p.age}${p.gender}, ${esc(p.block)}${p.flat ? "-" + esc(p.flat) : ""})${p.captain ? " ⭐" : ""}`).join(", ")}</span>
      ${Number(r.fee_due) && r.status === "confirmed" ? `<p style="margin:8px 0 0;display:flex;gap:8px;align-items:center">${t("feeDue", { f: Number(r.fee_due) })} ${r.paid ? `<span class="chip ok">${t("st_paid")}</span>` : r.pay?.status === "submitted" ? `<span class="chip due">⏳ ${t("st_review")}</span>` : `<span class="chip missed">${t("st_topay")}</span>`}</p>` : ""}
      ${r.team ? `<p style="margin:6px 0 0">👥 ${t("team", { t: esc(r.team) })}</p>` : ""}
      ${(r.slots || []).length ? `<div style="margin-top:8px"><b>${t("yourTimes")}</b>${r.slots.map((s) => `<div class="sched">🕒 ${SSP.fmtDate(s.starts_at)} ${SSP.fmtTime(s.starts_at).slice(0, 5)} · ${esc(s.label || "")}</div>`).join("")}</div>` : ""}
      ${r.status !== "cancelled" && (i.perf_fields || []).length ? `<details style="margin-top:12px"><summary class="sum">🎵 ${t("details")} ${(i.perf_fields || []).every((k) => (r.perf || {})[k]) ? "✓" : "…"}</summary>
        ${i.team_mode === "group_self" && (i.group_max > 1) ? `<label>${t("groupName")}</label><input id="en_${r.id}" value="${esc(r.entry_name || "")}">` : ""}
        ${(i.perf_fields || []).map((k, x) => `<label>${esc(k)}</label><input id="pf_${r.id}_${x}" value="${esc((r.perf || {})[k] || "")}">`).join("")}
        <button class="btn" onclick="savePerf('${r.id}')">${t("saveDetails")}</button></details>` : ""}
      ${r.status !== "cancelled" ? `<div class="okb" style="margin-top:12px">${canEdit(r) ? `<button class="btn sm" data-nobusy onclick="openEdit('${r.id}')">✏️ ${t("edit")}</button>` : ""}<button class="btn s sm" style="color:var(--red)" onclick="cancelReg('${r.id}')">✖ ${t("cancel")}</button></div>${r.locked ? `<p class="muted" style="margin:8px 0 0">🔒 ${t("lockedNote")}</p>` : ""}` : ""}</div>`; }
function renderMine() {
  const b = document.getElementById("body");
  if (!MY.length) return (b.innerHTML = `<div class="card empty"><div class="big">📋</div>${t("myNone")}<button class="btn" style="margin-top:16px" onclick="go('sport')">🏅 ${t("nSport")}</button></div>`);
  const groups = {}; for (const r of MY) (groups[mineKey(r)] ||= []).push(r);
  if (MINE_G && groups[MINE_G]) {
    const rs = groups[MINE_G].slice().sort((x, z) => (x.status === "cancelled") - (z.status === "cancelled")), i = itemById(rs[0].item_id) || {};
    return (b.innerHTML = `<button class="btn s sm" data-nobusy style="margin-bottom:12px" onclick="MINE_G=null;renderMine();scrollTo({top:0})">⬅ ${t("nMine")}</button>
      <h2 style="margin:0 0 10px">${i.icon || ""} ${esc(gGame(i))}</h2>` + rs.map(mineCard).join(""));
  }
  MINE_G = null;
  const keys = Object.keys(groups).sort((x, z) => groups[z].some((r) => r.status !== "cancelled") - groups[x].some((r) => r.status !== "cancelled"));
  b.innerHTML = payHtml() + `<p class="muted" style="margin:0 0 10px">${t("tapTile")}</p><div class="mgrid">${keys.map((k) => {
    const rs = groups[k], live = rs.filter((r) => r.status !== "cancelled"), i = itemById(rs[0].item_id) || { game: "?" }, nc = rs.length - live.length;
    return `<div class="mtile ${live.length ? "" : "off"}" onclick="MINE_G='${k}';renderMine();scrollTo({top:0})">
      <div class="mt-h"><span class="mt-i">${i.icon || "🏅"}</span><b>${esc(gGame(i))}</b></div>
      ${live.map((r) => { const it = itemById(r.item_id) || {}, st = { confirmed: "ok", waitlist: "due" }[r.status];
        return `<div class="mt-r"><div class="mt-c">${esc(gName(it))} <span class="chip ${st}">${t("status_" + r.status)}</span></div>
          <div class="mt-p">${r.entry_name ? `<b>${esc(r.entry_name)}</b> · ` : ""}${(r.people || []).map((p) => esc(p.name)).join(", ")}</div>
          <div class="mt-b" onclick="event.stopPropagation()">${canEdit(r) ? `<button class="btn sm" data-nobusy onclick="openEdit('${r.id}')">✏️ ${t("edit")}</button>` : r.locked ? `<span class="muted">🔒</span>` : ""}<button class="btn s sm" style="color:var(--red)" onclick="cancelReg('${r.id}')">✖ ${t("cancelS")}</button></div></div>`; }).join("")}
      ${nc ? `<div class="muted" style="font-size:12px;margin-top:6px">${t("nCancelled", { n: nc })}</div>` : ""}
      <div class="mt-more">${t("details2")} ›</div></div>`; }).join("")}</div>`;
}
// edit an existing registration with the same form (all rules are checked again on the server)
function openEdit(id) {
  const r = MY.find((x) => x.id === id), i = itemById(r.item_id); if (!i) return;
  VIEW = i.id; window.scrollTo({ top: 0 });
  FORM = { item: i, editId: id, entry: r.entry_name || "", people: (r.people || []).map((p) => ({ name: p.name || "", age: String(p.age ?? ""), gender: p.gender || "", block: p.block, flat: p.flat || "",
    mobile: p.mobile || "", parent_mobile: p.parent_mobile || "", captain: !!p.captain })) };
  drawForm();
}
// ---------------- UPI payment ----------------
let PAY = { ref: "", file: null, url: null };
const dueRegs = () => MY.filter((r) => r.status === "confirmed" && !r.paid && Number(r.fee_due) > 0 && r.pay?.status !== "submitted");
const PAYCFG = () => (UPI_OK(PAYC?.pay_upi) ? PAYC : CAT.seasons.find((x) => UPI_OK(x.pay_upi))) || {};
function waitingHtml(list, amtOf) {   // payments sent and being checked
  return [...new Map(list.filter((r) => r.pay?.status === "submitted").map((r) => [r.pay.id, r])).values()].map((r) => {
    const amt = list.filter((x) => x.pay?.id === r.pay.id).reduce((a, x) => a + amtOf(x), 0);
    return `<div class="card" style="border-color:#fcd34d;background:linear-gradient(#fffbeb,#fff)"><h3>⏳ ${t("st_review")}</h3><p style="margin:0">${t("payWait", { a: amt, d: SSP.fmtDate(r.pay.submitted_at) })}</p>${r.pay.ref ? `<p class="muted" style="margin:6px 0 0;font-size:13px">Ref: ${esc(r.pay.ref)}</p>` : ""}</div>`; }).join("");
}
// kind: "ev" (sports & culture fees) or "mp" (meal passes); due = [{ id, amt, pay }]
function payCardHtml(kind, due, notePrefix) {
  const c = PAYCFG(); if (!due.length || !UPI_OK(c.pay_upi)) return "";
  const amt = due.reduce((a, r) => a + r.amt, 0), rej = due.find((r) => r.pay?.status === "rejected");
  const p = CAT.profile, note = `${notePrefix} ${p.block}-${p.flat} ${p.name}`.slice(0, 40);
  const upi = `upi://pay?pa=${c.pay_upi}&pn=${encodeURIComponent(c.pay_name || "")}&am=${amt.toFixed(2)}&cu=INR&tn=${encodeURIComponent(note)}`;
  let qr = ""; try { const q = qrcode(0, "M"); q.addData(upi); q.make(); qr = q.createSvgTag({ cellSize: 5, margin: 2, scalable: true }); } catch (_) {}
  return `<div class="card pay" id="payCard"><div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px"><div><h2 style="margin:0">💳 ${t("payTitle")}</h2><div class="muted" style="font-size:13px">${t("payFor", { n: due.length })}</div></div>
      <div style="text-align:right"><div class="muted" style="font-size:12px;font-weight:700">${t("payTotal")}</div><div class="amt">₹${amt}</div></div></div>
    ${rej ? `<p class="err" style="animation:none">${t("payRej", { a: amt, n: esc(rej.pay.note || "") })}</p>` : ""}
    <div class="step"><span class="sn">1</span>${t("payStep1")}</div>
    <div class="qrbox"><div class="qr">${qr}</div><div class="payee"><b>${esc(c.pay_name || "")}</b><span>${esc(c.pay_upi)}</span>${c.pay_note ? `<small>${esc(c.pay_note)}</small>` : ""}</div></div>
    <p class="info" style="margin:12px 0 0;font-size:13.5px">🛡️ ${t("checkName", { n: esc(c.pay_name || c.pay_upi) })}</p>
    <a class="btn g" href="${esc(upi)}" rel="noopener" style="text-align:center;text-decoration:none">📲 ${t("payApp", { a: amt })}</a>
    <button class="btn s" data-nobusy data-upi="${esc(c.pay_upi)}" onclick="copyUpi(this.dataset.upi)">📋 ${t("copyUpi")}</button>
    <p class="muted" style="font-size:12.5px;margin:8px 2px 0">${t("payNote", { n: esc(note) })}</p>
    <div class="step" style="margin-top:18px"><span class="sn">2</span>${t("payStep2")}</div>
    <label>${t("refNo")}</label><input id="payRef" inputmode="numeric" maxlength="12" pattern="[0-9]{12}" autocomplete="off" required value="${esc(PAY.ref)}" oninput="PAY.ref=this.value" placeholder="e.g. 412345678901">
    <div class="muted" style="font-size:12.5px;margin-top:4px">${t("refHelp")}</div>
    <input type="file" id="payFile" accept="image/*" style="display:none" onchange="pickShot(this.files[0])">
    <button class="btn s" data-nobusy onclick="document.getElementById('payFile').click()">${PAY.url ? t("shotChange") : t("shot")}</button>
    ${PAY.url ? `<img src="${PAY.url}" class="shot" alt="">` : ""}
    <p class="muted" style="font-size:12.5px;margin:8px 2px 0">${t("orBoth")}</p>
    <button class="btn" onclick="submitPay('${kind}')">✅ ${t("submitPay")}</button></div>`;
}
function payHtml() {
  const amtOf = (r) => Number(r.fee_due), conf = MY.filter((r) => r.status === "confirmed" && !r.paid && Number(r.fee_due) > 0);
  return payCardHtml("ev", dueRegs().map((r) => ({ id: r.id, amt: amtOf(r), pay: r.pay })), "Events") + waitingHtml(conf, amtOf);
}
function copyUpi(v) { (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(() => toast(t("copied")), () => prompt("UPI ID", v)); }
function pickShot(f) {
  if (!f) return; PAY.file = f; if (PAY.url) URL.revokeObjectURL(PAY.url); PAY.url = URL.createObjectURL(f);
  PAY.ref = document.getElementById("payRef")?.value || PAY.ref; APP === "meal" ? Meal.render() : renderMine(); document.getElementById("payCard")?.scrollIntoView({ block: "end", behavior: "smooth" });
}
async function shrink(file) {   // phone screenshots can be large: resize to max 1600 px JPEG
  try {
    const img = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement("canvas");
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((res) => c.toBlob((b) => res(b || file), "image/jpeg", 0.82));
  } catch (_) { return file; }
}
async function submitPay(kind) {
  const ref = (document.getElementById("payRef")?.value || "").replace(/\s/g, ""); PAY.ref = ref;
  if (!/^[0-9]{12}$/.test(ref)) { document.getElementById("payRef")?.focus(); return toast(t("refReq"), "err"); }
  let path = null;
  if (PAY.file) {
    toast(t("uploading"));
    const { data: { user } } = await sb.auth.getUser(), blob = await shrink(PAY.file);
    path = `${user.id}/${Date.now()}.jpg`;
    const up = await sb.storage.from("ev-pay").upload(path, blob, { contentType: "image/jpeg", upsert: false });
    if (up.error) return toast(E(up.error), "err");
  }
  const { error } = kind === "mp" ? await sb.rpc("mp_pay_submit", { p_bookings: Meal.due().map((r) => r.id), p_ref: ref, p_proof: path })
    : await sb.rpc("ev_pay_submit", { p_regs: dueRegs().map((r) => r.id), p_ref: ref, p_proof: path });
  if (error) return toast(E(error), "err");
  if (PAY.url) URL.revokeObjectURL(PAY.url); PAY = { ref: "", file: null, url: null };
  await loadAll(); toast(t("payOk")); kind === "mp" ? Meal.go("passes") : go("mine");
}
async function savePerf(id) {
  const r = MY.find((x) => x.id === id), i = itemById(r.item_id), perf = {};
  (i.perf_fields || []).forEach((k, x) => (perf[k] = document.getElementById(`pf_${id}_${x}`).value.trim()));
  const en = document.getElementById("en_" + id);
  const { error } = await sb.rpc("ev_save_perf", { p_reg: id, p_perf: perf, p_entry_name: en ? en.value : null });
  if (error) return toast(E(error), "err");
  await loadAll(); toast("✓"); render();
}
async function cancelReg(id) {
  if (!confirm(t("sure"))) return;
  const { error } = await sb.rpc("ev_cancel", { p_reg: id });
  if (error) return toast(E(error), "err");
  await loadAll(); render();
}

// ---------------- Schedule ----------------
async function renderSched() {
  const b = document.getElementById("body"); b.innerHTML = `<div class="sk"></div><div class="sk"></div>`;
  const { data, error } = await sb.rpc("ev_schedule");
  if (error) return (b.innerHTML = `<div class="card err">${esc(E(error))}</div>`);
  if (!data.length) return (b.innerHTML = `<div class="card empty"><div class="big">⏱️</div>${t("noSched")}</div>`);
  const mineNames = new Set(MY.flatMap((r) => (r.people || []).map((p) => p.name.toLowerCase())));
  const day = (d) => new Date(d).toLocaleDateString(L === "gu" ? "gu-IN" : "en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "short" });
  const days = [...new Set(data.map((f) => day(f.starts_at)))];
  b.innerHTML = days.map((d) => `<div class="card"><h2>📅 ${d}</h2>${data.filter((f) => day(f.starts_at) === d).map((f) => {
    const me = [f.a, f.b].some((x) => x && [...mineNames].some((n) => x.toLowerCase().includes(n)));
    return `<div class="sched ${me ? "me" : ""}"><b>${SSP.fmtTime(f.starts_at).slice(0, 5)}</b> · ${f.icon} ${esc(f.item)} <span class="muted">· ${esc(f.venue || "")}</span><br>
      ${esc(f.a || "")}${f.b ? ` <span class="muted">vs</span> ${esc(f.b)}` : ""}${f.winner ? ` · 🏆 ${esc(f.winner === "A" ? f.a : f.winner === "B" ? f.b : "draw")}` : ""}</div>`; }).join("")}</div>`).join("");
}
document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", boot) : boot();
