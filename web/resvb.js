// Serenity Society Management — hall & common-area booking for residents (pilot: committee-verified flats only)
// See which dates are free, read the rules, apply with payment, follow the committee's decision, deposit and refund.
const Vb = (() => {
  Object.assign(TX.en, {
    tVb: "Hall & area booking", tVbSub: "Book the hall or a common place", vbFcfs: "Places are given first come, first served (complete applications with payment). Approval is by the committee only.",
    vbRates: "Day ₹{d} · Night ₹{n} · Full day & night ₹{f} · Besnu without food free · Deposit ₹{dep} (refundable)",
    vbRules: "Booking rules", vbRulesRead: "📖 Read the rules", vbRulesFirst: "Please read the booking rules before you apply.", vbRulesOk: "I have read the rules",
    vbBook: "➕ Book a place", vbAvail: "Check free dates", vbPlace: "Place", vbOtherPlace: "Other place (describe)", vbOtherPh: "e.g. lawn near the temple",
    vbFree: "Free", vbBooked: "Booked", vbReq: "Requested", vbTapDate: "Tap a free date to apply for it.", vbMine: "My bookings", vbNone: "No bookings for your flat yet.",
    vbForm: "Booking application", vbFlat: "Flat", vbOcc: "You are", vbOwner: "Owner", vbTenant: "Tenant", vbDate: "Date of the program", vbDateHint: "Apply at least {n} days before (besnu any time).",
    vbSlot: "Time", vbSday: "Day program", vbSnight: "Night program", vbSfull: "Full day and night", vbProg: "Program", vbProgNote: "About the program", vbProgNotePh: "e.g. son's 5th birthday",
    oc_birthday: "🎂 Birthday", oc_anniversary: "💐 Anniversary", oc_wedding: "💍 Wedding function (haldi, mehendi, sangeet…)", oc_religious: "🪔 Katha / puja / satsang", oc_gettogether: "🎉 Get-together",
    oc_besnu: "🕯️ Besnu without food (free)", oc_besnu_food: "🕯️ Besnu with food", oc_meeting: "👥 Meeting", oc_other: "✳️ Other",
    vbGuests: "Expected guests", vbGuestsMax: "Up to {n} people", vbFood: "Food", fd_none: "No food", fd_packed: "Packed food / snacks only", fd_caterer: "Caterer brings cooked food", fd_cook: "Cooking on site (caterer, LPG)",
    vbSound: "Sound", sd_none: "No sound", sd_speaker: "Speaker / mic", sd_dj: "DJ / band", vbSoundTill: "Sound until", vbSoundRule: "As per the police notification, sound is not allowed after 10:00 pm. Keep the volume only as loud as needed for your guests.",
    vbTent: "We need a tent / pandal", vbPower: "We need extra electricity or a generator", vbExtra: "Tell the committee",
    vbCharge: "Charge", vbDeposit: "Refundable deposit", vbTotal: "Total to pay now", vbFreeBesnu: "Besnu without food is free – nothing to pay.",
    vbPay: "Payment", vbPayUpi: "I paid by UPI", vbPayOffice: "I will pay / paid at the society office (cheque)", vbPayOfficeNote: "The committee approves only after the money reaches the society account.",
    vbUtr: "12-digit UPI reference (UTR)", vbUtrHelp: "Find it in your UPI app under the payment details.",
    vbUnd: "Undertaking", vbUndText: "I have read the Serenity Space booking rules and agree to follow them. I will keep sound off after 10:00 pm and at a level that does not disturb other residents, hand back the place clean by the time given in the rules, and pay for any damage. I understand that the committee may deduct cleaning or damage costs from my deposit, and that the booking is confirmed only after committee approval.",
    vbUndOk: "I accept this undertaking", vbSubmit: "Apply with payment", vbResubmit: "Resubmit to committee", vbSent: "Sent to the committee ✓", vbEdit: "✏️ Edit and resubmit", vbWithdraw: "Withdraw",
    vbCancel: "Cancel booking", vbSureW: "Withdraw this application?", vbSureC: "Cancel this approved booking? See the refund rule in the booking rules.",
    vbAhead: "{n} earlier application(s) for the same place and time – first come, first served.", vbFirst: "You are first in the queue for this place and time.", vbTaken: "This place is already booked at that time. Please choose another date, time or place.",
    vbAvailNow: "Free at this time.", vbAvailReq: "{n} other application(s) already waiting for this place and time.", vbNote: "Committee note", vbApp: "Application #{n}", vbHist: "History", vbBack: "‹ Back",
    vbDep: "Deposit", vbDepBack: "Deposit refund: ₹{a}", vbDeduct: "Deducted ₹{a}: {n}", vbRefund: "Refund due: ₹{a}", vbRefunded: "Refunded ₹{a} ✓", vbPaidChk: "Payment received ✓",
    vbStsubmitted: "Waiting for committee", vbStchanges: "Sent back for changes", vbStapproved: "Approved", vbStrejected: "Not approved", vbStwithdrawn: "Withdrawn", vbStcancelled: "Cancelled", vbStcompleted: "Completed",
    vbAcresubmitted: "Resubmitted", vbAcrefunded: "Refund paid",
    eVbPlace: "Please choose a place.", eVbOther: "Please describe the place.", eVbDate: "Please choose the date.", eVbGuests: "Please enter the expected number of guests.", eVbSound: "Please tell until what time the sound will be used.",
    eVbUtr: "Please enter the 12-digit UPI reference.", eVbUnd: "Please accept the undertaking.", eVbRules: "Please read the rules first.", eVbOcc: "Please write what the program is.",
    vbMonPrev: "‹", vbMonNext: "›",
    vbHeld: "This place and time are held for your application until the committee decides.",
    vbNoTitle: "Not available – please choose another option", vbNoBooked: "{p} is already booked for the {s} on {d}.", vbNoReq: "{p} is already applied for by another flat for the {s} on {d}. It stays held for them while the committee decides.",
    vbNoWhy: "Places are given first come, first served, so only one application is taken for a place and time.", vbNoDo: "What you can do:",
    vbNoSlot: "Choose a free time at this place on the same date:", vbNoPlace: "Choose a free place at the same time:", vbNoDate: "Or pick another date in the calendar on the previous screen – red and amber marks are not free.",
    vbNoNone: "Nothing else is free on this date.", vbSlotTaken: "not free", vbSlotT: "the {s}",
    vbBlock: "Block", vbBlockPick: "Choose the block", vbBlockOf: "{b} block", vbCook: "Kitchen / cooking area", vbCookPh: "e.g. corner of back parking near E block gate, away from cars",
    vbCookHint: "Where will the caterer cook with LPG? Keep it away from vehicles, buildings and the lift / meter room.",
    vbTent: "We will put up our own pandal / tent", vbPower: "We will take electricity from our block's common connection", vbExtra: "Pandal and electricity",
    vbExtraNote: "The committee does not provide a pandal, tent, chairs, lights or electricity – you arrange them. Electricity can be taken from the common connection of the block where the program is held (through the block board with an MCB, by an electrician).",
    vbReqd: "Required", vbFix: "Please correct the {n} field(s) marked in red.",
    fOccNote: "Please write what the program is (at least 3 letters).", fVenue: "Please choose a place.", fOther: "Please describe the place (at least 3 letters).", fBlock: "Please choose the block.",
    fDate: "Please choose the date of the program.", fDatePast: "This date has already passed.", fDateSoon: "Please apply at least {n} days before the program. Choose {d} or later.", fDateFar: "Bookings open only {n} days ahead (up to {d}).",
    fSlot: "Please choose the time.", fSlotHeld: "This time is not free at this place – see the box below.", fGuests: "Please enter the number of guests (a whole number).", fGuestsMax: "At most {n} people are allowed for this place.",
    fFood: "Please choose the food arrangement.", fCook: "Please write where the caterer will cook (at least 3 letters).", fSound: "Please choose whether you will use sound.", fTill: "Please choose until what time the sound will be used.",
    fTillLate: "Sound must stop by {t} as per the police notification.", fTillEarly: "Please check the time – sound can be used from 6:00 am.", fPayMode: "Please choose how you paid.", fUtr: "Please enter the 12-digit UPI reference (numbers only).",
    fUnd: "Please tick to accept the undertaking.",
  });
  Object.assign(TX.gu, {
    tVb: "હોલ અને જગ્યા બુકિંગ", tVbSub: "હોલ કે કોમન જગ્યા બુક કરો", vbFcfs: "જગ્યા પહેલા આવો, પહેલા પામો ધોરણે ફાળવાશે (ચુકવણી સાથેની પૂરી અરજી). મંજૂરી ફક્ત કમિટી જ આપશે.",
    vbRates: "દિવસ ₹{d} · રાત્રિ ₹{n} · આખો દિવસ અને રાત ₹{f} · જમણ વગરનું બેસણું નિઃશુલ્ક · ડીપોઝીટ ₹{dep} (પરત મળશે)",
    vbRules: "બુકિંગના નિયમો", vbRulesRead: "📖 નિયમો વાંચો", vbRulesFirst: "અરજી કરતા પહેલાં કૃપા કરીને બુકિંગના નિયમો વાંચો.", vbRulesOk: "મેં નિયમો વાંચ્યા છે",
    vbBook: "➕ જગ્યા બુક કરો", vbAvail: "ખાલી તારીખો જુઓ", vbPlace: "જગ્યા", vbOtherPlace: "બીજી જગ્યા (વર્ણન લખો)", vbOtherPh: "દા.ત. મંદિર પાસેનું લૉન",
    vbFree: "ખાલી", vbBooked: "બુક", vbReq: "અરજી આવેલ", vbTapDate: "અરજી કરવા ખાલી તારીખ પર ટેપ કરો.", vbMine: "મારા બુકિંગ", vbNone: "તમારા ફ્લેટનું હજી કોઈ બુકિંગ નથી.",
    vbForm: "બુકિંગ અરજી", vbFlat: "ફ્લેટ", vbOcc: "તમે", vbOwner: "માલિક", vbTenant: "ભાડૂઆત", vbDate: "પ્રસંગની તારીખ", vbDateHint: "ઓછામાં ઓછા {n} દિવસ પહેલાં અરજી કરો (બેસણું ગમે ત્યારે).",
    vbSlot: "સમય", vbSday: "દિવસનો પ્રોગ્રામ", vbSnight: "રાત્રિનો પ્રોગ્રામ", vbSfull: "આખો દિવસ અને રાત", vbProg: "પ્રસંગ", vbProgNote: "પ્રસંગ વિશે", vbProgNotePh: "દા.ત. દીકરાનો 5મો જન્મદિવસ",
    oc_birthday: "🎂 જન્મદિવસ", oc_anniversary: "💐 લગ્નતિથિ", oc_wedding: "💍 લગ્ન પ્રસંગ (હલદી, મહેંદી, સંગીત…)", oc_religious: "🪔 કથા / પૂજા / સત્સંગ", oc_gettogether: "🎉 મિલન સમારંભ",
    oc_besnu: "🕯️ જમણ વગરનું બેસણું (નિઃશુલ્ક)", oc_besnu_food: "🕯️ જમણ સાથેનું બેસણું", oc_meeting: "👥 મીટિંગ", oc_other: "✳️ અન્ય",
    vbGuests: "અંદાજિત મહેમાનો", vbGuestsMax: "વધુમાં વધુ {n} વ્યક્તિ", vbFood: "જમણ", fd_none: "જમણ નથી", fd_packed: "ફક્ત પેક્ડ ફૂડ / નાસ્તો", fd_caterer: "કેટરર રાંધેલું જમણ લાવશે", fd_cook: "સ્થળ પર રસોઈ (કેટરર, LPG)",
    vbSound: "સાઉન્ડ", sd_none: "સાઉન્ડ નથી", sd_speaker: "સ્પીકર / માઈક", sd_dj: "DJ / બેન્ડ", vbSoundTill: "સાઉન્ડ ક્યાં સુધી", vbSoundRule: "પોલીસ જાહેરનામા મુજબ રાત્રે 10:00 પછી સાઉન્ડની મંજૂરી નથી. અવાજ ફક્ત મહેમાનોને સંભળાય તેટલો જ રાખવો.",
    vbTent: "અમને મંડપ / ટેન્ટ જોઈએ છે", vbPower: "અમને વધારાની વીજળી કે જનરેટર જોઈએ છે", vbExtra: "કમિટીને જણાવો",
    vbCharge: "ચાર્જ", vbDeposit: "રીફંડેબલ ડીપોઝીટ", vbTotal: "હમણાં ભરવાની કુલ રકમ", vbFreeBesnu: "જમણ વગરનું બેસણું નિઃશુલ્ક છે – કંઈ ભરવાનું નથી.",
    vbPay: "ચુકવણી", vbPayUpi: "મેં UPI થી ચુકવણી કરી છે", vbPayOffice: "હું સોસાયટી ઓફિસમાં ચેકથી ભરીશ / ભર્યું છે", vbPayOfficeNote: "રકમ સોસાયટીના ખાતામાં જમા થયા પછી જ કમિટી મંજૂરી આપશે.",
    vbUtr: "12 અંકનો UPI રેફરન્સ (UTR)", vbUtrHelp: "તમારી UPI એપમાં ચુકવણીની વિગતોમાં મળશે.",
    vbUnd: "બાંહેધરી", vbUndText: "મેં સેરેનિટી સ્પેસના બુકિંગના નિયમો વાંચ્યા છે અને તેનું પાલન કરીશ. રાત્રે 10:00 પછી સાઉન્ડ બંધ રાખીશ અને અન્ય સભ્યોને તકલીફ ન થાય તેટલો જ અવાજ રાખીશ, નિયમમાં જણાવેલ સમયમાં જગ્યા સ્વચ્છ કરીને સોંપીશ અને કોઈ નુકસાન થાય તો તેનો ખર્ચ ભોગવીશ. સફાઈ કે નુકસાનનો ખર્ચ કમિટી મારી ડીપોઝીટમાંથી કાપી શકે છે અને કમિટીની મંજૂરી પછી જ બુકિંગ પાકું ગણાશે તે હું સમજું છું.",
    vbUndOk: "હું આ બાંહેધરી સ્વીકારું છું", vbSubmit: "ચુકવણી સાથે અરજી મોકલો", vbResubmit: "ફરી કમિટીને મોકલો", vbSent: "કમિટીને મોકલ્યું ✓", vbEdit: "✏️ સુધારો અને ફરી મોકલો", vbWithdraw: "પાછું ખેંચો",
    vbCancel: "બુકિંગ રદ કરો", vbSureW: "આ અરજી પાછી ખેંચવી છે?", vbSureC: "આ મંજૂર બુકિંગ રદ કરવું છે? રીફંડનો નિયમ બુકિંગના નિયમોમાં જુઓ.",
    vbAhead: "આ જગ્યા અને સમય માટે {n} અરજી તમારા પહેલાં આવેલ છે – પહેલા આવો, પહેલા પામો.", vbFirst: "આ જગ્યા અને સમય માટે તમે કતારમાં પહેલા છો.", vbTaken: "આ સમયે આ જગ્યા બુક થઈ ગઈ છે. કૃપા કરીને બીજી તારીખ, સમય કે જગ્યા પસંદ કરો.",
    vbAvailNow: "આ સમયે ખાલી છે.", vbAvailReq: "આ જગ્યા અને સમય માટે {n} બીજી અરજી પહેલેથી આવેલ છે.", vbNote: "કમિટીની નોંધ", vbApp: "અરજી #{n}", vbHist: "ઇતિહાસ", vbBack: "‹ પાછા",
    vbDep: "ડીપોઝીટ", vbDepBack: "ડીપોઝીટ પરત: ₹{a}", vbDeduct: "કાપેલ ₹{a}: {n}", vbRefund: "પરત આપવાની રકમ: ₹{a}", vbRefunded: "₹{a} પરત આપ્યા ✓", vbPaidChk: "ચુકવણી મળી ✓",
    vbStsubmitted: "કમિટીના નિર્ણયની રાહ", vbStchanges: "સુધારા માટે પાછું મોકલ્યું", vbStapproved: "મંજૂર", vbStrejected: "મંજૂર નથી", vbStwithdrawn: "પાછું ખેંચ્યું", vbStcancelled: "રદ", vbStcompleted: "પૂર્ણ",
    vbAcresubmitted: "ફરી મોકલ્યું", vbAcrefunded: "રકમ પરત આપી",
    eVbPlace: "કૃપા કરીને જગ્યા પસંદ કરો.", eVbOther: "કૃપા કરીને જગ્યાનું વર્ણન લખો.", eVbDate: "કૃપા કરીને તારીખ પસંદ કરો.", eVbGuests: "કૃપા કરીને અંદાજિત મહેમાનોની સંખ્યા લખો.", eVbSound: "કૃપા કરીને સાઉન્ડ ક્યાં સુધી વાપરશો તે લખો.",
    eVbUtr: "કૃપા કરીને 12 અંકનો UPI રેફરન્સ લખો.", eVbUnd: "કૃપા કરીને બાંહેધરી સ્વીકારો.", eVbRules: "કૃપા કરીને પહેલાં નિયમો વાંચો.", eVbOcc: "કૃપા કરીને પ્રસંગ શું છે તે લખો.",
    vbMonPrev: "‹", vbMonNext: "›",
    vbHeld: "કમિટી નિર્ણય ન લે ત્યાં સુધી આ જગ્યા અને સમય તમારી અરજી માટે રાખેલ છે.",
    vbNoTitle: "ઉપલબ્ધ નથી – કૃપા કરીને બીજો વિકલ્પ પસંદ કરો", vbNoBooked: "{d} ના રોજ {s} માટે {p} પહેલેથી બુક છે.", vbNoReq: "{d} ના રોજ {s} માટે {p} માટે બીજા ફ્લેટની અરજી આવી ગઈ છે. કમિટી નિર્ણય ન લે ત્યાં સુધી તે તેમના માટે રાખેલ છે.",
    vbNoWhy: "જગ્યા પહેલા આવો, પહેલા પામો ધોરણે ફાળવાય છે, એટલે એક જગ્યા અને સમય માટે એક જ અરજી લેવાય છે.", vbNoDo: "તમે આ કરી શકો:",
    vbNoSlot: "આ જ તારીખે આ જગ્યાએ ખાલી સમય પસંદ કરો:", vbNoPlace: "આ જ સમયે ખાલી જગ્યા પસંદ કરો:", vbNoDate: "અથવા પાછલી સ્ક્રીન પરના કેલેન્ડરમાંથી બીજી તારીખ પસંદ કરો – લાલ અને પીળા નિશાન ખાલી નથી.",
    vbNoNone: "આ તારીખે બીજું કંઈ ખાલી નથી.", vbSlotTaken: "ખાલી નથી", vbSlotT: "{s}",
    vbBlock: "બ્લોક", vbBlockPick: "બ્લોક પસંદ કરો", vbBlockOf: "{b} બ્લોક", vbCook: "રસોડું / રસોઈની જગ્યા", vbCookPh: "દા.ત. E બ્લોક ગેટ પાસે પાછળના પાર્કિંગનો ખૂણો, વાહનોથી દૂર",
    vbCookHint: "કેટરર LPG થી ક્યાં રસોઈ કરશે? વાહનો, બિલ્ડિંગ અને લિફ્ટ / મીટર રૂમથી દૂર રાખો.",
    vbTent: "અમે અમારો પોતાનો મંડપ / ટેન્ટ લગાવીશું", vbPower: "અમે અમારા બ્લોકના કોમન કનેક્શનમાંથી વીજળી લઈશું", vbExtra: "મંડપ અને વીજળી",
    vbExtraNote: "કમિટી મંડપ, ટેન્ટ, ખુરશી, લાઈટ કે વીજળી આપશે નહીં – તમારે વ્યવસ્થા કરવાની છે. વીજળી જે બ્લોકમાં પ્રસંગ હોય તે બ્લોકના કોમન કનેક્શનમાંથી (બ્લોક બોર્ડ અને MCB દ્વારા, ઇલેક્ટ્રિશિયન પાસે) લઈ શકાશે.",
    vbReqd: "જરૂરી", vbFix: "લાલ રંગે દર્શાવેલ {n} વિગત સુધારો.",
    fOccNote: "કૃપા કરીને પ્રસંગ શું છે તે લખો (ઓછામાં ઓછા 3 અક્ષર).", fVenue: "કૃપા કરીને જગ્યા પસંદ કરો.", fOther: "કૃપા કરીને જગ્યાનું વર્ણન લખો (ઓછામાં ઓછા 3 અક્ષર).", fBlock: "કૃપા કરીને બ્લોક પસંદ કરો.",
    fDate: "કૃપા કરીને પ્રસંગની તારીખ પસંદ કરો.", fDatePast: "આ તારીખ વીતી ગઈ છે.", fDateSoon: "કૃપા કરીને પ્રસંગના ઓછામાં ઓછા {n} દિવસ પહેલાં અરજી કરો. {d} કે પછીની તારીખ પસંદ કરો.", fDateFar: "બુકિંગ ફક્ત {n} દિવસ આગળ સુધી ખુલ્લું છે ({d} સુધી).",
    fSlot: "કૃપા કરીને સમય પસંદ કરો.", fSlotHeld: "આ જગ્યાએ આ સમય ખાલી નથી – નીચેનું બોક્સ જુઓ.", fGuests: "કૃપા કરીને મહેમાનોની સંખ્યા લખો (પૂર્ણ સંખ્યા).", fGuestsMax: "આ જગ્યા માટે વધુમાં વધુ {n} વ્યક્તિની મંજૂરી છે.",
    fFood: "કૃપા કરીને જમણની વ્યવસ્થા પસંદ કરો.", fCook: "કૃપા કરીને કેટરર ક્યાં રસોઈ કરશે તે લખો (ઓછામાં ઓછા 3 અક્ષર).", fSound: "કૃપા કરીને સાઉન્ડ વાપરશો કે નહીં તે પસંદ કરો.", fTill: "કૃપા કરીને સાઉન્ડ ક્યાં સુધી વાપરશો તે પસંદ કરો.",
    fTillLate: "પોલીસ જાહેરનામા મુજબ સાઉન્ડ {t} સુધીમાં બંધ કરવો પડશે.", fTillEarly: "કૃપા કરીને સમય તપાસો – સાઉન્ડ સવારે 6:00 પછી વાપરી શકાય.", fPayMode: "કૃપા કરીને ચુકવણી કેવી રીતે કરી તે પસંદ કરો.", fUtr: "કૃપા કરીને 12 અંકનો UPI રેફરન્સ લખો (ફક્ત આંકડા).",
    fUnd: "બાંહેધરી સ્વીકારવા ટિક કરો.",
  });
  const OCC = ["birthday", "anniversary", "wedding", "religious", "gettogether", "besnu", "besnu_food", "meeting", "other"], FOOD = ["none", "packed", "caterer", "cook"], SOUND = ["none", "speaker", "dj"];
  let D = null, VIEWN = "home", F = null, CAL = { venue: "", block: "", month: "" }, ERR = {};
  const seenKey = () => `vb_rules_seen_${D?.cfg?.policy_version}`;
  const seen = () => { try { return localStorage.getItem(seenKey()) === "1"; } catch (e) { return false; } };
  async function load() { try { const r = await sb.rpc("vb_res_home"); D = r.error ? null : r.data; } catch (e) { D = null; } return D; }
  const open = () => D?.pilot_ok === true;
  const rs = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;
  const clash = (a, b) => a === "full" || b === "full" || a === b;
  const venue = (k) => D.cfg.venues.find((v) => v.k === k);
  const vblocks = (k) => (Array.isArray(venue(k)?.blocks) ? venue(k).blocks : []);
  const myBlock = () => String(F?.unit || (D.units || [])[0] || "").split("-")[0];
  const defBlock = (k) => { const b = vblocks(k); return b.includes(myBlock()) ? myBlock() : ""; };
  const vname = (k, other, blk) => k === "other" ? (other || t("vbOtherPlace")) : `${(L === "gu" && venue(k)?.gu) || venue(k)?.name || k}${blk ? ` – ${t("vbBlockOf", { b: blk })}` : ""}`;
  const slotTime = (s) => D.cfg["slot_" + s];
  const price = (slot, occ) => occ === "besnu" && D.cfg.besnu_free ? [0, 0] : [Number(D.cfg["rate_" + slot]), Number(D.cfg.deposit)];
  const addDays = (iso, n) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const dt = (d) => new Date(String(d).length === 10 ? d + "T00:00:00Z" : d).toLocaleDateString(L === "gu" ? "gu-IN" : "en-IN", { weekday: String(d).length === 10 ? "short" : undefined, day: "numeric", month: "short", year: "numeric", timeZone: String(d).length === 10 ? "UTC" : "Asia/Kolkata" });
  const busyAt = (vk, blk, date, slot, skipMine) => (D.busy || []).filter((b) => b.venue_key === vk && (b.area_block || "") === (blk || "") && b.on_date === date && (!slot || clash(b.slot, slot)) && !(skipMine && b.mine));
  const held = (vk, blk, date, slot) => vk !== "other" && !!date && !(vblocks(vk).length && !blk) && busyAt(vk, blk, date, slot, !!F?.id).length > 0;
  function go(v) { VIEWN = v || "home"; APP = "vb"; localStorage.setItem("res_app", "vb"); if (VIEWN !== "form" && VIEWN !== "rules") F = null; render(); window.scrollTo({ top: 0 }); }
  const chip = (s) => { const c = { submitted: "#b45309;background:#fef3c7", changes: "#c2410c;background:#ffedd5", approved: "#15803d;background:#dcfce7", rejected: "#b91c1c;background:#fee2e2",
    withdrawn: "#475569;background:#f1f5f9", cancelled: "#475569;background:#f1f5f9", completed: "#1d4ed8;background:#dbeafe" }[s];
    return `<span style="display:inline-block;padding:3px 10px;border-radius:99px;font-size:12.5px;font-weight:700;color:${c}">${t("vbSt" + s)}</span>`; };

  async function render() {
    clearInterval(TICK); setBack();
    if (!D) await load();
    if (!open()) { APP = "home"; localStorage.setItem("res_app", "home"); return CAT?.profile ? openApp("home") : null; }
    document.getElementById("nav").style.display = "none"; app.classList.add("noNav");
    if (VIEWN === "rules") return renderRules();
    if (VIEWN === "form") return renderForm();
    const c = D.cfg;
    if (!CAL.venue) { CAL.venue = c.venues[0]?.k || ""; }
    if (vblocks(CAL.venue).length && !vblocks(CAL.venue).includes(CAL.block)) CAL.block = vblocks(CAL.venue).includes(myBlock()) ? myBlock() : vblocks(CAL.venue)[0];
    if (!CAL.month) CAL.month = D.today.slice(0, 7);
    app.innerHTML = `<div class="rise">
      <div class="card" data-keep style="background:linear-gradient(135deg,#4c1d95,#9d174d);color:#fff"><div style="font-size:22px;font-weight:800">🏛️ ${t("tVb")}</div>
        <div style="opacity:.92;font-size:14px;margin-top:6px;font-weight:600">${t("vbFcfs")}</div>
        <div style="opacity:.85;font-size:13px;margin-top:8px">${t("vbRates", { d: Number(c.rate_day).toLocaleString("en-IN"), n: Number(c.rate_night).toLocaleString("en-IN"), f: Number(c.rate_full).toLocaleString("en-IN"), dep: Number(c.deposit).toLocaleString("en-IN") })}</div></div>
      <div class="card"><h2>📖 ${t("vbRules")}</h2><p class="muted" style="margin:0 0 10px">${t("vbRulesFirst")}</p>
        <button class="btn ${seen() ? "s" : ""}" onclick="Vb.go('rules')">${t("vbRulesRead")}</button>${seen() ? ` <span class="muted">✓ ${t("vbRulesOk")}</span>` : ""}</div>
      <button class="btn" style="width:100%;margin:0 0 14px" onclick="Vb.edit()">${t("vbBook")}</button>
      <div class="card" id="vbCal">${calHtml()}</div>
      <div class="card"><h2>🗓️ ${t("vbMine")}</h2>${(D.mine || []).length ? D.mine.map(card).join("") : `<p class="muted">${t("vbNone")}</p>`}</div></div>`;
  }
  // month calendar of one place: D = day, N = night; red booked, amber requested
  function calHtml() {
    const c = D.cfg, [y, m] = CAL.month.split("-").map(Number), first = new Date(Date.UTC(y, m - 1, 1)), days = new Date(Date.UTC(y, m, 0)).getUTCDate(), lead = (first.getUTCDay() + 6) % 7;
    const minM = D.today.slice(0, 7), maxM = addDays(D.today, c.max_days).slice(0, 7);
    const mon = first.toLocaleDateString(L === "gu" ? "gu-IN" : "en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
    const wk = [1, 2, 3, 4, 5, 6, 0].map((d) => new Date(Date.UTC(2024, 0, d === 0 ? 7 : d)).toLocaleDateString(L === "gu" ? "gu-IN" : "en-IN", { weekday: "narrow", timeZone: "UTC" }));
    let cells = "";
    for (let i = 0; i < lead; i++) cells += "<span></span>";
    for (let d = 1; d <= days; d++) {
      const iso = `${CAL.month}-${String(d).padStart(2, "0")}`, past = iso < D.today, b = busyAt(CAL.venue, vblocks(CAL.venue).length ? CAL.block : "", iso);
      const st = (s) => { const x = b.filter((r) => clash(r.slot, s)); return x.some((r) => r.state === "booked") ? "bk" : x.length ? "rq" : ""; };
      const ds = st("day"), ns = st("night"), full = ds === "bk" && ns === "bk";
      cells += `<button class="vbd ${past ? "past" : ""} ${full ? "full" : ""} ${iso === D.today ? "today" : ""}" ${past || full ? "disabled" : `onclick="Vb.pick('${iso}')"`} aria-label="${iso}">
        <b>${d}</b><i class="${ds}" title="${t("vbSday")}"></i><i class="${ns}" title="${t("vbSnight")}"></i></button>`;
    }
    return `<h2>📅 ${t("vbAvail")}</h2>
      <div style="display:flex;gap:8px"><select style="flex:2" onchange="Vb.cal('venue',this.value)" aria-label="${t("vbPlace")}">${c.venues.map((v) => `<option value="${esc(v.k)}" ${CAL.venue === v.k ? "selected" : ""}>${esc(L === "gu" && v.gu ? v.gu : v.name)}</option>`).join("")}</select>
        ${vblocks(CAL.venue).length ? `<select style="flex:1" onchange="Vb.cal('block',this.value)" aria-label="${t("vbBlock")}">${vblocks(CAL.venue).map((b) => `<option value="${b}" ${CAL.block === b ? "selected" : ""}>${esc(t("vbBlockOf", { b }))}</option>`).join("")}</select>` : ""}</div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin:12px 0 6px"><button class="btn s" style="width:auto;padding:6px 14px" ${CAL.month <= minM ? "disabled" : ""} onclick="Vb.cal('month',-1)">${t("vbMonPrev")}</button>
        <b>${esc(mon)}</b><button class="btn s" style="width:auto;padding:6px 14px" ${CAL.month >= maxM ? "disabled" : ""} onclick="Vb.cal('month',1)">${t("vbMonNext")}</button></div>
      <div class="vbcal">${wk.map((w) => `<span class="wk">${w}</span>`).join("")}${cells}</div>
      <div class="vbleg"><span><i></i> ${t("vbFree")}</span><span><i class="rq"></i> ${t("vbReq")}</span><span><i class="bk"></i> ${t("vbBooked")}</span><span class="muted">${t("vbSday")} · ${t("vbSnight")}</span></div>
      <p class="muted" style="font-size:12.5px;margin:6px 0 0">${t("vbTapDate")}</p>`;
  }
  function cal(k, v) {
    if (k === "venue") { CAL.venue = v; CAL.block = ""; if (vblocks(v).length) CAL.block = vblocks(v).includes(myBlock()) ? myBlock() : vblocks(v)[0]; }
    else if (k === "block") CAL.block = v;
    else { const [y, m] = CAL.month.split("-").map(Number), d = new Date(Date.UTC(y, m - 1 + v, 1)); CAL.month = d.toISOString().slice(0, 7); }
    const el = document.getElementById("vbCal"); if (el) el.innerHTML = calHtml();
  }
  function pick(iso) { const blk = vblocks(CAL.venue).length ? CAL.block : "", free = ["night", "day", "full"].find((s) => !busyAt(CAL.venue, blk, iso, s).length) || "night"; edit(null, { venue_key: CAL.venue, area_block: blk, on_date: iso, slot: free }); }

  function card(r) {
    const tot = Number(r.total), money = [];
    if (r.pay_ok && tot > 0) money.push(`<span style="color:#15803d">${t("vbPaidChk")}</span>`);
    if (r.status === "completed") money.push(Number(r.dep_deduct) > 0 ? t("vbDeduct", { a: Number(r.dep_deduct).toLocaleString("en-IN"), n: esc(r.dep_note || "") }) : t("vbDepBack", { a: Number(r.deposit).toLocaleString("en-IN") }));
    if (["withdrawn", "rejected", "cancelled", "completed"].includes(r.status) && Number(r.refund_due) > 0) money.push(r.refund_done ? t("vbRefunded", { a: Number(r.refund_due).toLocaleString("en-IN") }) : t("vbRefund", { a: Number(r.refund_due).toLocaleString("en-IN") }));
    const future = r.on_date >= D.today;
    return `<div style="border:1px solid var(--line,#e7e5e4);border-radius:14px;padding:12px;margin:10px 0">
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><b>${t("vbApp", { n: r.app_no })} · ${esc(r.block)}-${esc(r.flat)}</b>${chip(r.status)}</div>
      <div style="margin-top:6px;font-size:15px;font-weight:700">${esc(vname(r.venue_key, r.venue_other, r.area_block))}</div>
      <div style="font-size:14px">${dt(r.on_date)} · ${t("vbS" + r.slot)} <span class="muted">(${esc(slotTime(r.slot))})</span></div>
      <div class="muted" style="font-size:13.5px">${t("oc_" + r.occasion)}${r.occasion_note ? ` – ${esc(r.occasion_note)}` : ""} · ${r.guests} 👥${r.food === "cook" && r.cook_area ? ` · 🍳 ${esc(r.cook_area)}` : ""}${r.sound !== "none" ? ` · 🔊 ${t("sd_" + r.sound)} → ${String(r.sound_until).slice(0, 5)}` : ""}</div>
      <div style="font-size:13.5px;margin-top:4px">${tot > 0 ? `${t("vbCharge")} ${rs(r.charge)} + ${t("vbDep")} ${rs(r.deposit)} = <b>${rs(tot)}</b>` : t("vbFreeBesnu")}</div>
      ${money.length ? `<div style="font-size:13.5px;margin-top:4px">${money.join(" · ")}</div>` : ""}
      ${["submitted", "changes"].includes(r.status) && future ? `<div class="vbav ${r.taken ? "bad" : "ok"}">${r.taken ? t("vbTaken") : r.ahead ? t("vbAhead", { n: r.ahead }) : t("vbHeld")}</div>` : ""}
      ${r.committee_note ? `<div style="margin-top:8px;background:#fff7ed;border-radius:10px;padding:8px 10px;font-size:14px"><b>${t("vbNote")}:</b> ${esc(r.committee_note)}</div>` : ""}
      <details style="margin-top:6px"><summary class="muted" style="font-size:13px">${t("vbHist")}</summary>${(r.log || []).map((l) => `<div class="muted" style="font-size:12.5px">${dt(l.at)} · ${esc(TX[L]["vbAc" + l.action] || t("vbSt" + l.action) || l.action)}${l.note ? ` – ${esc(l.note)}` : ""}</div>`).join("")}</details>
      ${["submitted", "changes"].includes(r.status) ? `<div style="display:flex;gap:8px;margin-top:8px"><button class="btn s" onclick="Vb.edit('${r.id}')">${t("vbEdit")}</button><button class="btn s" onclick="Vb.withdraw('${r.id}')">${t("vbWithdraw")}</button></div>` : ""}
      ${r.status === "approved" && future ? `<div style="margin-top:8px"><button class="btn s" onclick="Vb.withdraw('${r.id}',1)">${t("vbCancel")}</button></div>` : ""}</div>`;
  }
  function renderRules() {
    const c = D.cfg, toc = EVCH.toc(c.policy_md);
    app.innerHTML = `<div class="rise"><button class="btn s" onclick="Vb.back()">${t("vbBack")}</button>
      <div class="card" style="margin-top:10px"><div class="muted" style="font-size:12.5px">v${c.policy_version} · ${dt(c.policy_updated_at)}</div>
        ${toc.length ? `<details style="margin:6px 0 10px"><summary><b>Contents</b></summary>${toc.map((h, i) => `<div style="margin:3px 0"><a href="#" onclick="document.getElementById('evc-s${i}')?.scrollIntoView({behavior:'smooth'});return false">${esc(h)}</a></div>`).join("")}</details>` : ""}
        <div class="evc-doc">${EVCH.md(c.policy_md)}</div></div>
      <button class="btn" style="width:100%;margin:6px 0 20px" onclick="Vb.rulesDone()">✓ ${t("vbRulesOk")}</button></div>`;
  }
  function rulesDone() { try { localStorage.setItem(seenKey(), "1"); } catch (e) {} if (F) { F.rules = true; VIEWN = "form"; render(); window.scrollTo({ top: 0 }); } else go("home"); }
  function back() { if (F) { VIEWN = "form"; render(); window.scrollTo({ top: 0 }); } else go("home"); }

  function edit(id, pre) {
    const r = id ? D.mine.find((x) => x.id === id) : null, u = D.units || [];
    F = r ? { id: r.id, unit: `${r.block}-${r.flat}`, occupant: r.occupant, venue_key: r.venue_key, venue_other: r.venue_other || "", on_date: r.on_date, slot: r.slot, occasion: r.occasion,
              occasion_note: r.occasion_note || "", guests: String(r.guests), food: r.food, area_block: r.area_block || "", cook_area: r.cook_area || "", sound: r.sound, sound_until: (r.sound_until || "").slice(0, 5), tent: r.tent, extra_power: r.extra_power,
              pay_mode: r.pay_mode === "none" ? "upi" : r.pay_mode, pay_ref: r.pay_ref || "", und: false, note: r.committee_note }
          : { unit: u[0] || "", occupant: "owner", venue_key: D.cfg.venues[0]?.k || "", venue_other: "", on_date: "", slot: "night", occasion: "birthday", occasion_note: "", guests: "",
              food: "caterer", cook_area: "", area_block: "", sound: "none", sound_until: "", tent: false, extra_power: false, pay_mode: "upi", pay_ref: "", und: false, ...(pre || {}) };
    if (!r && !pre?.area_block) F.area_block = defBlock(F.venue_key);
    ERR = {}; F.tried = false;
    VIEWN = "form"; APP = "vb"; render(); window.scrollTo({ top: 0 });
  }
  const val = (id) => document.getElementById(id);
  function grab() {
    if (!F || !val("vbfOcc")) return;
    for (const [k, id] of [["unit", "vbfUnit"], ["venue_key", "vbfVenue"], ["venue_other", "vbfOther"], ["area_block", "vbfBlock"], ["cook_area", "vbfCook"], ["on_date", "vbfDate"], ["occasion", "vbfOcc"], ["occasion_note", "vbfNote"], ["guests", "vbfGuests"],
                           ["food", "vbfFood"], ["sound", "vbfSound"], ["sound_until", "vbfTill"], ["pay_ref", "vbfRef"]]) if (val(id)) F[k] = val(id).value;
    for (const [k, id] of [["tent", "vbfTent"], ["extra_power", "vbfPower"], ["und", "vbfUnd"]]) if (val(id)) F[k] = val(id).checked;
    F.occupant = document.querySelector("input[name=vbfOccu]:checked")?.value || F.occupant;
    F.slot = document.querySelector("input[name=vbfSlot]:checked")?.value || F.slot;
    F.pay_mode = document.querySelector("input[name=vbfPay]:checked")?.value || F.pay_mode;
  }
  function set(k, v) { grab(); F[k] = v; if (k === "occasion" && v === "besnu") { F.food = "none"; F.sound = "none"; F.slot = "day"; } if (k === "venue_key") F.area_block = defBlock(v); renderForm(); }
  // every rule the server checks, field by field, with a message the resident can act on
  function validate() {
    const c = D.cfg, e = {}, [chg, dep] = price(F.slot, F.occasion), tot = chg + dep, vmax = Math.min(c.max_guests, Number(venue(F.venue_key)?.max_guests) || c.max_guests);
    const minD = F.occasion === "besnu" ? D.today : addDays(D.today, c.min_days), maxD = addDays(D.today, c.max_days);
    if (F.occasion === "other" && (F.occasion_note || "").trim().length < 3) e.occasion_note = t("fOccNote");
    if (!F.venue_key) e.venue_key = t("fVenue");
    if (F.venue_key === "other" && (F.venue_other || "").trim().length < 3) e.venue_other = t("fOther");
    if (vblocks(F.venue_key).length && !vblocks(F.venue_key).includes(F.area_block)) e.area_block = t("fBlock");
    if (!F.on_date) e.on_date = t("fDate");
    else if (F.on_date < D.today) e.on_date = t("fDatePast");
    else if (F.on_date < minD) e.on_date = t("fDateSoon", { n: c.min_days, d: dt(minD) });
    else if (F.on_date > maxD) e.on_date = t("fDateFar", { n: c.max_days, d: dt(maxD) });
    if (!F.slot) e.slot = t("fSlot"); else if (!e.on_date && !e.area_block && held(F.venue_key, F.area_block, F.on_date, F.slot)) e.slot = t("fSlotHeld");
    const g = String(F.guests || "").trim();
    if (!/^[0-9]+$/.test(g) || Number(g) < 1) e.guests = t("fGuests"); else if (Number(g) > vmax) e.guests = t("fGuestsMax", { n: vmax });
    if (F.occasion !== "besnu" && !FOOD.includes(F.food)) e.food = t("fFood");
    if (F.occasion !== "besnu" && F.food === "cook" && (F.cook_area || "").trim().length < 3) e.cook_area = t("fCook");
    if (!SOUND.includes(F.sound)) e.sound = t("fSound");
    else if (F.sound !== "none") {
      if (!F.sound_until) e.sound_until = t("fTill");
      else if (F.sound_until > c.sound_end) e.sound_until = t("fTillLate", { t: c.sound_end === "22:00" ? "10:00 pm" : c.sound_end });
      else if (F.sound_until < "06:00") e.sound_until = t("fTillEarly");
    }
    if (tot > 0) {
      if (!["upi", "office"].includes(F.pay_mode)) e.pay_mode = t("fPayMode");
      else if (F.pay_mode === "upi" && !/^[0-9]{12}$/.test(String(F.pay_ref || "").replace(/\s/g, ""))) e.pay_ref = t("fUtr");
    }
    if (!F.und) e.und = t("fUnd");
    return e;
  }
  function renderForm() {
    if (!F) return go("home");
    const c = D.cfg, u = D.units || [], rules = F.rules || seen();
    if (F.tried) ERR = validate();
    const bad = (k) => (ERR[k] ? ` class="inv" aria-invalid="true" aria-describedby="err_${k}"` : "");
    const sel = (id, k, opts, on = "", ph = "") => `<select id="${id}"${bad(k)} ${on}>${ph ? `<option value="" ${F[k] ? "" : "selected"} disabled>${esc(ph)}</option>` : ""}${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(F[k]) === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
    const box = (id, k, l) => `<label style="display:flex;gap:8px;align-items:flex-start;margin:6px 0;font-size:15px"><input type="checkbox" id="${id}" ${F[k] ? "checked" : ""}${bad(k)} style="width:20px;height:20px;margin-top:2px;flex:none" onchange="Vb.set('${k}',this.checked)"> <span>${l}</span></label>`;
    const fld = (l, h, k, req) => `<div style="margin:14px 0" id="f_${k || ""}"><label style="display:block;font-weight:700;font-size:14px;margin-bottom:5px">${l}${req ? ` <span class="req" title="${t("vbReqd")}" aria-label="${t("vbReqd")}">*</span>` : ""}</label>${h}${k && ERR[k] ? `<div class="ferr" id="err_${k}" role="alert">⚠ ${ERR[k]}</div>` : ""}</div>`;
    const radio = (n, k, opts) => `<div style="display:grid;gap:8px">${opts.map(([v, l, sub]) => `<label style="display:flex;gap:10px;align-items:center;border:1.5px solid ${F[k] === v ? "#7c3aed" : "var(--line,#e7e5e4)"};border-radius:14px;padding:10px 12px;font-size:15px;${F[k] === v ? "background:rgba(139,92,246,.08)" : ""}">
      <input type="radio" name="${n}" value="${v}" ${F[k] === v ? "checked" : ""} onchange="Vb.set('${k}','${v}')" style="width:18px;height:18px;flex:none"><span style="flex:1">${l}${sub ? `<br><small class="muted">${sub}</small>` : ""}</span></label>`).join("")}</div>`;
    const minD = F.occasion === "besnu" ? D.today : addDays(D.today, c.min_days), maxD = addDays(D.today, c.max_days);
    const [chg, dep] = price(F.slot, F.occasion), tot = chg + dep, vmax = Math.min(c.max_guests, Number(venue(F.venue_key)?.max_guests) || c.max_guests), blks = vblocks(F.venue_key);
    const blocked = held(F.venue_key, F.area_block, F.on_date, F.slot);
    const avail = F.venue_key === "other" || !F.on_date || (blks.length && !F.area_block) ? "" : blocked ? noBox() : `<div class="vbav ok">✅ ${t("vbAvailNow")}</div>`;
    const pc = PAYCFG(), upi = UPI_OK(pc.pay_upi) && tot > 0 ? `upi://pay?pa=${pc.pay_upi}&pn=${encodeURIComponent(pc.pay_name || "")}&am=${tot.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Booking ${F.unit} ${F.on_date}`.slice(0, 40))}` : "";
    let qr = ""; if (upi) { try { const q = qrcode(0, "M"); q.addData(upi); q.make(); qr = q.createSvgTag({ cellSize: 5, margin: 2, scalable: true }); } catch (_) {} }
    const nErr = Object.keys(ERR).length;
    app.innerHTML = `<div class="rise"><button class="btn s" onclick="Vb.go('home')">${t("vbBack")}</button>
      <div class="card" style="margin-top:10px"><h2>🏛️ ${t("vbForm")}</h2>
        <p style="margin:0 0 8px;font-size:13.5px;font-weight:600">${t("vbFcfs")}</p>
        <p class="muted" style="margin:0 0 8px;font-size:12.5px"><span class="req">*</span> = ${t("vbReqd")}</p>
        ${nErr ? `<div class="vbav bad" role="alert" style="font-weight:700">⚠ ${t("vbFix", { n: nErr })}</div>` : ""}
        ${F.note ? `<div style="background:#fff7ed;border-radius:10px;padding:8px 10px;font-size:14px;margin-bottom:8px"><b>${t("vbNote")}:</b> ${esc(F.note)}</div>` : ""}
        ${rules ? "" : `<div style="background:#fef3c7;border-radius:10px;padding:10px;font-size:14px">${t("vbRulesFirst")} <button class="btn s" onclick="Vb.readFromForm()">${t("vbRulesRead")}</button></div>`}
        ${u.length > 1 ? fld(t("vbFlat"), sel("vbfUnit", "unit", u.map((x) => [x, x])), "unit", true) : `<input type="hidden" id="vbfUnit" value="${esc(F.unit)}">`}
        ${fld(t("vbOcc"), `<div style="display:flex;gap:16px">${[["owner", t("vbOwner")], ["tenant", t("vbTenant")]].map(([v, l]) => `<label style="display:flex;gap:6px;align-items:center;font-size:15px"><input type="radio" name="vbfOccu" value="${v}" ${F.occupant === v ? "checked" : ""} style="width:18px;height:18px;flex:none"> ${l}</label>`).join("")}</div>`, "occupant", true)}
        ${fld(t("vbProg"), sel("vbfOcc", "occasion", OCC.map((o) => [o, t("oc_" + o)]), `onchange="Vb.set('occasion',this.value)"`), "occasion", true)}
        ${["other", "religious", "wedding", "gettogether", "meeting"].includes(F.occasion) || F.occasion_note ? fld(t("vbProgNote"), `<input id="vbfNote" maxlength="300"${bad("occasion_note")} placeholder="${esc(t("vbProgNotePh"))}" value="${esc(F.occasion_note)}">`, "occasion_note", F.occasion === "other") : ""}
        ${fld(t("vbPlace"), sel("vbfVenue", "venue_key", [...c.venues.map((v) => [v.k, L === "gu" && v.gu ? v.gu : v.name]), ["other", t("vbOtherPlace")]], `onchange="Vb.set('venue_key',this.value)"`), "venue_key", true)}
        ${F.venue_key === "other" ? fld(t("vbOtherPlace"), `<input id="vbfOther" maxlength="120"${bad("venue_other")} placeholder="${esc(t("vbOtherPh"))}" value="${esc(F.venue_other)}">`, "venue_other", true) : ""}
        ${blks.length ? fld(t("vbBlock"), sel("vbfBlock", "area_block", blks.map((b) => [b, t("vbBlockOf", { b })]), `onchange="Vb.set('area_block',this.value)"`, t("vbBlockPick")), "area_block", true) : ""}
        ${fld(t("vbDate"), `<input id="vbfDate" type="date"${bad("on_date")} min="${minD}" max="${maxD}" value="${esc(F.on_date)}" onchange="Vb.set('on_date',this.value)"><div class="muted" style="font-size:12.5px;margin-top:4px">${t("vbDateHint", { n: c.min_days })}</div>`, "on_date", true)}
        ${fld(t("vbSlot"), radio("vbfSlot", "slot", ["day", "night", "full"].map((x) => { const [a, b] = price(x, F.occasion), h = held(F.venue_key, F.area_block, F.on_date, x); return [x, `<b>${t("vbS" + x)}</b> · ${a + b ? rs(a) : t("vbFree")}${h ? ` · <span style="color:#dc2626;font-weight:700">⛔ ${t("vbSlotTaken")}</span>` : ""}`, esc(slotTime(x))]; })) + avail, "slot", true)}
        ${fld(t("vbGuests"), `<input id="vbfGuests" type="number" inputmode="numeric"${bad("guests")} min="1" max="${vmax}" step="1" value="${esc(F.guests)}"><div class="muted" style="font-size:12.5px;margin-top:4px">${t("vbGuestsMax", { n: vmax })}</div>`, "guests", true)}
        ${F.occasion === "besnu" ? "" : fld(t("vbFood"), sel("vbfFood", "food", FOOD.map((o) => [o, t("fd_" + o)]), `onchange="Vb.set('food',this.value)"`), "food", true)}
        ${F.occasion !== "besnu" && F.food === "cook" ? fld(`🍳 ${t("vbCook")}`, `<textarea id="vbfCook" rows="2" maxlength="200"${bad("cook_area")} placeholder="${esc(t("vbCookPh"))}">${esc(F.cook_area)}</textarea><div class="muted" style="font-size:12.5px;margin-top:4px">${t("vbCookHint")}</div>`, "cook_area", true) : ""}
        ${fld(t("vbSound"), sel("vbfSound", "sound", SOUND.map((o) => [o, t("sd_" + o)]), `onchange="Vb.set('sound',this.value)"`), "sound", true)}
        ${F.sound !== "none" ? fld(t("vbSoundTill"), `<input id="vbfTill" type="time"${bad("sound_until")} min="06:00" max="${c.sound_end}" value="${esc(F.sound_until || c.sound_end)}" style="width:auto">`, "sound_until", true) : ""}
        <div class="vbav mid" style="margin-top:-4px">🔊 ${t("vbSoundRule")}</div>
        ${fld(t("vbExtra"), `<div class="vbav mid" style="margin:0 0 8px">${t("vbExtraNote")}</div>` + box("vbfTent", "tent", t("vbTent")) + box("vbfPower", "extra_power", t("vbPower")), "extra", false)}
        <div class="vbsum">${tot > 0 ? `<div><span>${t("vbCharge")} · ${t("vbS" + F.slot)}</span><b>${rs(chg)}</b></div><div><span>${t("vbDeposit")}</span><b>${rs(dep)}</b></div>
          <div class="tot"><span>${t("vbTotal")}</span><b class="dig">${rs(tot)}</b></div>` : `<div><span>${t("vbFreeBesnu")}</span><b>₹0</b></div>`}</div>
        ${tot > 0 ? fld(t("vbPay"), `<div style="display:grid;gap:8px">${[["upi", t("vbPayUpi")], ["office", t("vbPayOffice")]].map(([v, l]) => `<label style="display:flex;gap:8px;align-items:center;font-size:15px"><input type="radio" name="vbfPay" value="${v}" ${F.pay_mode === v ? "checked" : ""} onchange="Vb.set('pay_mode','${v}')" style="width:18px;height:18px;flex:none"> <span style="flex:1">${l}</span></label>`).join("")}</div>
          ${F.pay_mode === "upi" ? `${qr ? `<div class="qrbox" style="margin-top:10px"><div class="qr">${qr}</div><div class="payee"><b>${esc(pc.pay_name || "")}</b><span>${esc(pc.pay_upi)}</span><b class="dig" style="font-size:22px">${rs(tot)}</b></div></div>
              <p class="info" style="margin:10px 0 0;font-size:13.5px">🛡️ ${t("checkName", { n: esc(pc.pay_name || pc.pay_upi) })}</p>
              <a class="btn g" href="${esc(upi)}" rel="noopener" style="text-align:center;text-decoration:none;margin-top:8px">📲 ${t("payApp", { a: tot })}</a>
              <button class="btn s" data-nobusy data-upi="${esc(pc.pay_upi)}" onclick="copyUpi(this.dataset.upi)">📋 ${t("copyUpi")}</button>` : ""}` : `<div class="vbav mid" style="margin-top:8px">${t("vbPayOfficeNote")}</div>`}`, "pay_mode", true) : ""}
        ${tot > 0 && F.pay_mode === "upi" ? fld(t("vbUtr"), `<input id="vbfRef" inputmode="numeric" maxlength="12"${bad("pay_ref")} autocomplete="off" placeholder="e.g. 412345678901" value="${esc(F.pay_ref)}"><div class="muted" style="font-size:12.5px;margin-top:4px">${t("vbUtrHelp")}</div>`, "pay_ref", true) : ""}
        ${fld(t("vbUnd"), `<div style="background:var(--sbg,#f8fafc);border-radius:10px;padding:10px;font-size:13.5px">${t("vbUndText")}</div>${box("vbfUnd", "und", t("vbUndOk"))}`, "und", true)}
        <button class="btn" id="vbfGo" style="width:100%" onclick="Vb.submit()" ${rules && !blocked ? "" : "disabled"}>${F.id ? t("vbResubmit") : t("vbSubmit")}</button></div></div>`;
  }
  // detailed "not available" box: what is taken, why, and the free choices on the same date
  function noBox() {
    const b = busyAt(F.venue_key, F.area_block, F.on_date, F.slot, !!F.id), booked = b.some((x) => x.state === "booked"), sl = b[0]?.slot || F.slot;
    const msg = t(booked ? "vbNoBooked" : "vbNoReq", { p: `<b>${esc(vname(F.venue_key, "", F.area_block))}</b>`, s: `<b>${t("vbS" + sl).toLowerCase()}</b>`, d: `<b>${dt(F.on_date)}</b>` });
    const slots = ["day", "night", "full"].filter((x) => x !== F.slot && !held(F.venue_key, F.area_block, F.on_date, x));
    const places = [];
    for (const v of D.cfg.venues) {
      const bl = vblocks(v.k);
      if (!bl.length) { if (v.k !== F.venue_key && !held(v.k, "", F.on_date, F.slot)) places.push([v.k, "", vname(v.k)]); continue; }
      const order = [F.area_block, myBlock(), ...bl].filter((x, i, a) => x && bl.includes(x) && a.indexOf(x) === i);
      for (const x of order) if (!(v.k === F.venue_key && x === F.area_block) && !held(v.k, x, F.on_date, F.slot)) places.push([v.k, x, vname(v.k, "", x)]);
    }
    const chipB = (on, l) => `<button type="button" class="btn s" style="width:auto;display:inline-block;margin:4px 6px 0 0;padding:7px 12px;font-size:13.5px" onclick="${on}">${l}</button>`;
    return `<div class="vbav bad" role="alert" style="padding:12px 13px"><div style="font-weight:800;font-size:15px;margin-bottom:4px">⛔ ${t("vbNoTitle")}</div>
      <div>${msg}</div><div class="muted" style="font-size:12.5px;margin-top:4px">${t("vbNoWhy")}</div>
      <div style="font-weight:700;margin-top:10px">${t("vbNoDo")}</div>
      ${slots.length ? `<div style="margin-top:4px">${t("vbNoSlot")}<br>${slots.map((x) => chipB(`Vb.set('slot','${x}')`, `🕒 ${t("vbS" + x)}`)).join("")}</div>` : ""}
      ${places.length ? `<div style="margin-top:8px">${t("vbNoPlace")}<br>${places.slice(0, 10).map(([k, bl, l]) => chipB(`Vb.place('${esc(k)}','${bl}')`, `📍 ${esc(l)}`)).join("")}</div>` : ""}
      ${!slots.length && !places.length ? `<div style="margin-top:4px">${t("vbNoNone")}</div>` : ""}
      <div style="margin-top:8px">${t("vbNoDate")}</div></div>`;
  }
  function place(k, bl) { grab(); F.venue_key = k; F.area_block = bl; renderForm(); }
  function readFromForm() { grab(); VIEWN = "rules"; render(); window.scrollTo({ top: 0 }); }
  async function submit() {
    grab();
    const c = D.cfg, [chg, dep] = price(F.slot, F.occasion), tot = chg + dep;
    if (!(F.rules || seen())) return toast(t("eVbRules"), "err");
    F.tried = true; ERR = validate();
    if (Object.keys(ERR).length) {
      renderForm(); toast(t("vbFix", { n: Object.keys(ERR).length }), "err");
      const first = document.querySelector(".ferr")?.closest("[id^=f_]"); first?.scrollIntoView({ behavior: "smooth", block: "center" });
      setTimeout(() => first?.querySelector("input:not([type=radio]),select,textarea")?.focus({ preventScroll: true }), 350);
      return;
    }
    const btn = val("vbfGo"); if (btn) btn.disabled = true;
    try {
      const [block, flat] = String(F.unit).split("-");
      const { error } = await sb.rpc("vb_submit", { p: { id: F.id || null, block, flat, occupant: F.occupant, venue_key: F.venue_key, venue_other: F.venue_key === "other" ? F.venue_other.trim() : "",
        area_block: vblocks(F.venue_key).length ? F.area_block : "", on_date: F.on_date, slot: F.slot, occasion: F.occasion, occasion_note: (F.occasion_note || "").trim(), guests: String(Number(F.guests)),
        food: F.occasion === "besnu" ? "none" : F.food, cook_area: F.occasion !== "besnu" && F.food === "cook" ? F.cook_area.trim() : "", sound: F.sound, sound_until: F.sound === "none" ? "" : F.sound_until,
        tent: F.tent, extra_power: F.extra_power, pay_mode: tot > 0 ? F.pay_mode : "none", pay_ref: tot > 0 && F.pay_mode === "upi" ? String(F.pay_ref || "").replace(/\s/g, "") : "", undertaking: F.und, policy_version: c.policy_version } });
      if (error) throw error;
      F = null; ERR = {}; await load(); toast(t("vbSent")); go("home");
    } catch (e) {
      if (btn) btn.disabled = false; toast(E(e), "err");
      if (e?.hint === "vbTaken") { const keep = F; await load(); F = keep; renderForm(); document.querySelector(".vbav.bad")?.scrollIntoView({ behavior: "smooth", block: "center" }); }
    }
  }
  async function withdraw(id, cancel) {
    if (!confirm(t(cancel ? "vbSureC" : "vbSureW"))) return;
    const { error } = await sb.rpc("vb_withdraw", { p_id: id }); if (error) return toast(E(error), "err"); await load(); render();
  }
  return { load, open, go, render, edit, set, submit, withdraw, rulesDone, readFromForm, back, cal, pick, place };
})();
