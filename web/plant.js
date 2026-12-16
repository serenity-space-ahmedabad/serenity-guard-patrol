// Serenity Space — Water plant round (borewell motors, pressure pumps, underground tank) — guard side
// Flow: 🔧 tile → choose round → scan QR at each place (photo with server time) → each machine:
//   big tiles (running / off / fault), borewell: switched on/off now?, pump: 10-sec sound level, tank: level → finish.

const PT = {
  en: {
    ampStep: "Ampere reading (normal about {x} A)", ampStep0: "Ampere reading", ampPh: "Amps", ampBtn: "Photo of the ampere meter", ampHint: "Point the camera at the ampere meter so the number can be read, then press the camera button",
    needAmps: "Enter the ampere reading", needAmpPhoto: "Take the photo of the ampere meter", ampHigh: "Higher than normal – inform the committee", ampLow: "Lower than normal – inform the committee", ampOk: "Normal",
    fl_AMP_HIGH: "Ampere higher than normal", fl_AMP_LOW: "Ampere lower than normal", fl_NO_AMPS: "Ampere reading missing", fl_NO_AMP_PHOTO: "Ampere meter photo missing",
    photoStep: "Live photo of the panel", photoBtn: "Take panel photo", photoHint: "Point the camera at the panel and press the camera button (QR not needed)", qrBonus: "QR also read", shutter: "Take photo", pumpsTitle: "Pressure pumps", pumpsAsk: "Which pumps are running?", soundStep: "One {s}-second sound recording in the pump room", soundBtn: "Record pump room sound ({s} sec)", soundHint: "Stand in the pump room, point the camera at the pumps and keep still", needPumps: "Mark every pump running or off", savedPhone: "Saved on the phone", offlineMsg: "No network here. The round is saved on this phone and will upload by itself when network comes. Do not log out.", waiting: "{n} round(s) waiting to upload", uploaded: "Uploaded to the office", upErr: "Could not upload: {m}", 
    vidStep: "10-second video with sound (QR on the pump in view)", vidBtn: "Record {s}-sec video + sound", vidHint: "Point the camera at the QR on the pump, hold the phone close and keep still – sound volume is measured", noQrShot: "QR not working – take photo", qrNotSeen: "QR not seen – committee will check", photoOk: "Photo taken", retake: "Take again", optional: "optional", needPhoto: "Take the panel photo first",
    title: "Water plant round", sub: "Borewell motors · pressure pumps · tank", start: "Start round", resume: "Continue round",
    extra: "Extra check (anytime)", rounds: "Today's rounds", s_done: "Done", s_open: "Started", s_due: "Do now", s_late: "Late – do now",
    s_upcoming: "Later", next: "Next round {t}", allDone: "All rounds done today", places: "Places", scanAt: "Scan QR: {p}",
    scanned: "QR scanned", machines: "machines", qrProblem: "QR not working", whyQr: "Why is the QR not working?", takePlacePhoto: "Take a photo of the place",
    st_RUNNING: "Running", st_OFF: "Off", st_OFF_pump: "Resting (off)", st_FAULT: "Fault / problem", st_FULL: "Full", st_OVERFLOW: "Overflowing (water on wall)",
    st_HALF: "Half", st_LOW: "Low", isIt: "What is the condition?", switched: "Did you switch it now?", a_none: "No change",
    a_TURNED_ON: "I turned it ON", a_TURNED_OFF: "I turned it OFF", recSound: "Record pump sound", recHint: "Hold the phone close to the pump (1 hand away) and keep still",
    recording: "Recording… {s}s", level: "Sound level", normalLvl: "Normal level", noBase: "Normal level not learnt yet", soundOk: "Sound normal",
    soundHigh: "LOUDER than normal by {d} dB – inform the committee", yourEar: "What do you hear?", n_NORMAL: "Normal sound", n_SOME: "A little more noise",
    n_LOUD: "Very loud / strange noise", reRec: "Record again", faultWhat: "What is the problem?", f_trip: "Tripped / stopped", f_smell: "Burning smell",
    f_leak: "Water leaking", f_nostart: "Not starting", f_vibr: "Shaking a lot", f_other: "Other", speak: "Speak", listening: "Listening…",
    save: "Save", nextMachine: "Next", back: "Back", finish: "Finish round", finishNote: "Anything else to tell? (optional)",
    doneTitle: "Round complete", flagsTitle: "Please inform the committee:", allGood: "Everything normal", micErr: "Microphone not allowed",
    needState: "Choose the condition", needSound: "Record the sound first", needFault: "Choose what the problem is", home: "Home",
    pumpsRunning: "{n} pumps running", pumpsUsual: "(usually {n})", code: "Code",
    fl_SOUND_HIGH: "Pump sound louder than normal", fl_NOISE_LOUD: "Very loud / strange pump noise", fl_NOISE_SOME: "Pump a little noisy",
    fl_FAULT: "Machine fault", fl_TANK_OVERFLOW: "Tank overflowing", fl_TANK_LOW: "Tank level low", fl_BOREWELL_OFF_DAY: "Borewell off in day time",
    fl_NO_QR: "QR not working", fl_NO_SOUND: "Pump room sound not recorded", fl_WRONG_QR: "QR of another place in the photo", fl_NO_PHOTO: "Photo missing", fl_LATE: "Round done late", fl_PUMPS: "Pumps running: {n} (usually {e})",
  },
  hi: {
    ampStep: "एम्पियर रीडिंग (सामान्य लगभग {x} A)", ampStep0: "एम्पियर रीडिंग", ampPh: "एम्पियर", ampBtn: "एम्पियर मीटर की फोटो", ampHint: "कैमरा एम्पियर मीटर पर रखें ताकि नंबर पढ़ा जा सके, फिर कैमरा बटन दबाएँ",
    needAmps: "एम्पियर रीडिंग लिखें", needAmpPhoto: "एम्पियर मीटर की फोटो लें", ampHigh: "सामान्य से ज़्यादा – कमेटी को बताएँ", ampLow: "सामान्य से कम – कमेटी को बताएँ", ampOk: "सामान्य",
    fl_AMP_HIGH: "एम्पियर सामान्य से ज़्यादा", fl_AMP_LOW: "एम्पियर सामान्य से कम", fl_NO_AMPS: "एम्पियर रीडिंग नहीं", fl_NO_AMP_PHOTO: "एम्पियर मीटर की फोटो नहीं",
    photoStep: "पैनल की लाइव फोटो", photoBtn: "पैनल की फोटो लें", photoHint: "कैमरा पैनल पर रखें और कैमरा बटन दबाएँ (QR ज़रूरी नहीं)", qrBonus: "QR भी पढ़ा गया", shutter: "फोटो लें", pumpsTitle: "प्रेशर पंप", pumpsAsk: "कौन से पंप चालू हैं?", soundStep: "पंप रूम में एक बार {s} सेकंड आवाज़ रिकॉर्ड", soundBtn: "पंप रूम की आवाज़ रिकॉर्ड करें ({s} सेकंड)", soundHint: "पंप रूम में खड़े रहें, कैमरा पंपों पर रखें और हिलें नहीं", needPumps: "हर पंप चालू या बंद चुनें", savedPhone: "फोन में सेव हो गया", offlineMsg: "यहाँ नेटवर्क नहीं है। राउंड इस फोन में सेव है, नेटवर्क आते ही अपने आप अपलोड हो जाएगा। लॉग आउट न करें।", waiting: "{n} राउंड अपलोड होना बाकी", uploaded: "ऑफिस में अपलोड हो गया", upErr: "अपलोड नहीं हुआ: {m}", 
    vidStep: "आवाज़ के साथ 10 सेकंड वीडियो (पंप का QR दिखे)", vidBtn: "{s} सेकंड वीडियो + आवाज़ रिकॉर्ड करें", vidHint: "कैमरा पंप के QR पर रखें, फोन पास रखें और हिलाएँ नहीं – आवाज़ नापी जाएगी", noQrShot: "QR नहीं चल रहा – फोटो लें", qrNotSeen: "QR नहीं दिखा – कमेटी देखेगी", photoOk: "फोटो हो गई", retake: "फिर से लें", optional: "ज़रूरी नहीं", needPhoto: "पहले पैनल की फोटो लें",
    title: "पानी मोटर राउंड", sub: "बोरवेल मोटर · प्रेशर पंप · टंकी", start: "राउंड शुरू करें", resume: "राउंड जारी रखें",
    extra: "अतिरिक्त जाँच (कभी भी)", rounds: "आज के राउंड", s_done: "पूरा", s_open: "शुरू", s_due: "अभी करें", s_late: "देर – अभी करें",
    s_upcoming: "बाद में", next: "अगला राउंड {t}", allDone: "आज के सब राउंड पूरे", places: "जगहें", scanAt: "QR स्कैन करें: {p}",
    scanned: "QR हो गया", machines: "मशीनें", qrProblem: "QR नहीं चल रहा", whyQr: "QR क्यों नहीं चल रहा?", takePlacePhoto: "जगह की फोटो लें",
    st_RUNNING: "चालू", st_OFF: "बंद", st_OFF_pump: "आराम (बंद)", st_FAULT: "खराबी / समस्या", st_FULL: "भरी हुई", st_OVERFLOW: "ओवरफ्लो (दीवार पर पानी)",
    st_HALF: "आधी", st_LOW: "कम", isIt: "हालत क्या है?", switched: "क्या आपने अभी चालू/बंद किया?", a_none: "कोई बदलाव नहीं",
    a_TURNED_ON: "मैंने चालू किया", a_TURNED_OFF: "मैंने बंद किया", recSound: "पंप की आवाज़ रिकॉर्ड करें", recHint: "फोन पंप के पास (एक हाथ दूर) रखें और हिलाएँ नहीं",
    recording: "रिकॉर्ड हो रहा है… {s} सेकंड", level: "आवाज़ का स्तर", normalLvl: "सामान्य स्तर", noBase: "सामान्य स्तर अभी सीखा नहीं", soundOk: "आवाज़ सामान्य",
    soundHigh: "आवाज़ सामान्य से {d} dB ज़्यादा – कमेटी को बताएँ", yourEar: "आपको कैसी आवाज़ आ रही है?", n_NORMAL: "सामान्य आवाज़", n_SOME: "थोड़ी ज़्यादा आवाज़",
    n_LOUD: "बहुत ज़्यादा / अजीब आवाज़", reRec: "फिर से रिकॉर्ड करें", faultWhat: "क्या समस्या है?", f_trip: "ट्रिप / बंद हो गया", f_smell: "जलने की गंध",
    f_leak: "पानी टपक रहा", f_nostart: "चालू नहीं हो रहा", f_vibr: "बहुत हिल रहा", f_other: "कुछ और", speak: "बोलें", listening: "सुन रहा है…",
    save: "सेव करें", nextMachine: "आगे", back: "पीछे", finish: "राउंड पूरा करें", finishNote: "कुछ और बताना है? (ज़रूरी नहीं)",
    doneTitle: "राउंड पूरा", flagsTitle: "कमेटी को बताएँ:", allGood: "सब सामान्य", micErr: "माइक की अनुमति नहीं",
    needState: "हालत चुनें", needSound: "पहले आवाज़ रिकॉर्ड करें", needFault: "समस्या चुनें", home: "होम",
    pumpsRunning: "{n} पंप चालू", pumpsUsual: "(आमतौर पर {n})", code: "कोड",
    fl_SOUND_HIGH: "पंप की आवाज़ सामान्य से ज़्यादा", fl_NOISE_LOUD: "पंप की बहुत ज़्यादा / अजीब आवाज़", fl_NOISE_SOME: "पंप में थोड़ी आवाज़",
    fl_FAULT: "मशीन में खराबी", fl_TANK_OVERFLOW: "टंकी ओवरफ्लो", fl_TANK_LOW: "टंकी में पानी कम", fl_BOREWELL_OFF_DAY: "दिन में बोरवेल बंद",
    fl_NO_QR: "QR नहीं चला", fl_NO_SOUND: "पंप रूम की आवाज़ रिकॉर्ड नहीं", fl_WRONG_QR: "फोटो में दूसरी जगह का QR", fl_NO_PHOTO: "फोटो नहीं", fl_LATE: "राउंड देर से", fl_PUMPS: "चालू पंप: {n} (आमतौर पर {e})",
  },
  gu: {
    ampStep: "એમ્પિયર રીડિંગ (સામાન્ય આશરે {x} A)", ampStep0: "એમ્પિયર રીડિંગ", ampPh: "એમ્પિયર", ampBtn: "એમ્પિયર મીટરનો ફોટો", ampHint: "કેમેરા એમ્પિયર મીટર પર રાખો જેથી આંકડો વંચાય, પછી કેમેરા બટન દબાવો",
    needAmps: "એમ્પિયર રીડિંગ લખો", needAmpPhoto: "એમ્પિયર મીટરનો ફોટો લો", ampHigh: "સામાન્ય કરતાં વધારે – કમિટીને જણાવો", ampLow: "સામાન્ય કરતાં ઓછું – કમિટીને જણાવો", ampOk: "સામાન્ય",
    fl_AMP_HIGH: "એમ્પિયર સામાન્ય કરતાં વધારે", fl_AMP_LOW: "એમ્પિયર સામાન્ય કરતાં ઓછું", fl_NO_AMPS: "એમ્પિયર રીડિંગ નથી", fl_NO_AMP_PHOTO: "એમ્પિયર મીટરનો ફોટો નથી",
    photoStep: "પેનલનો લાઇવ ફોટો", photoBtn: "પેનલનો ફોટો લો", photoHint: "કેમેરા પેનલ પર રાખો અને કેમેરા બટન દબાવો (QR જરૂરી નથી)", qrBonus: "QR પણ વંચાયો", shutter: "ફોટો લો", pumpsTitle: "પ્રેશર પંપ", pumpsAsk: "કયા પંપ ચાલુ છે?", soundStep: "પંપ રૂમમાં એક વાર {s} સેકન્ડ અવાજ રેકોર્ડ", soundBtn: "પંપ રૂમનો અવાજ રેકોર્ડ કરો ({s} સેકન્ડ)", soundHint: "પંપ રૂમમાં ઊભા રહો, કેમેરા પંપ પર રાખો અને હલશો નહીં", needPumps: "દરેક પંપ ચાલુ કે બંધ પસંદ કરો", savedPhone: "ફોનમાં સેવ થઈ ગયું", offlineMsg: "અહીં નેટવર્ક નથી. રાઉન્ડ આ ફોનમાં સેવ છે, નેટવર્ક આવતાં જ આપમેળે અપલોડ થશે. લૉગ આઉટ કરશો નહીં.", waiting: "{n} રાઉન્ડ અપલોડ બાકી", uploaded: "ઑફિસમાં અપલોડ થઈ ગયું", upErr: "અપલોડ ન થયું: {m}", 
    vidStep: "અવાજ સાથે 10 સેકન્ડ વીડિયો (પંપનો QR દેખાય)", vidBtn: "{s} સેકન્ડ વીડિયો + અવાજ રેકોર્ડ કરો", vidHint: "કેમેરા પંપના QR પર રાખો, ફોન નજીક રાખો અને હલાવશો નહીં – અવાજ મપાશે", noQrShot: "QR ચાલતો નથી – ફોટો લો", qrNotSeen: "QR દેખાયો નહીં – કમિટી તપાસશે", photoOk: "ફોટો થઈ ગયો", retake: "ફરી લો", optional: "જરૂરી નથી", needPhoto: "પહેલા પેનલનો ફોટો લો",
    title: "પાણી મોટર રાઉન્ડ", sub: "બોરવેલ મોટર · પ્રેશર પંપ · ટાંકી", start: "રાઉન્ડ શરૂ કરો", resume: "રાઉન્ડ ચાલુ રાખો",
    extra: "વધારાની તપાસ (ગમે ત્યારે)", rounds: "આજના રાઉન્ડ", s_done: "પૂર્ણ", s_open: "શરૂ", s_due: "હમણાં કરો", s_late: "મોડું – હમણાં કરો",
    s_upcoming: "પછી", next: "આગળનો રાઉન્ડ {t}", allDone: "આજના બધા રાઉન્ડ પૂર્ણ", places: "જગ્યાઓ", scanAt: "QR સ્કેન કરો: {p}",
    scanned: "QR થઈ ગયો", machines: "મશીનો", qrProblem: "QR ચાલતો નથી", whyQr: "QR કેમ ચાલતો નથી?", takePlacePhoto: "જગ્યાનો ફોટો લો",
    st_RUNNING: "ચાલુ", st_OFF: "બંધ", st_OFF_pump: "આરામ (બંધ)", st_FAULT: "ખરાબી / સમસ્યા", st_FULL: "ભરેલી", st_OVERFLOW: "ઓવરફ્લો (દીવાલ પર પાણી)",
    st_HALF: "અડધી", st_LOW: "ઓછી", isIt: "સ્થિતિ શું છે?", switched: "શું તમે હમણાં ચાલુ/બંધ કર્યું?", a_none: "કોઈ ફેરફાર નહીં",
    a_TURNED_ON: "મેં ચાલુ કર્યું", a_TURNED_OFF: "મેં બંધ કર્યું", recSound: "પંપનો અવાજ રેકોર્ડ કરો", recHint: "ફોન પંપની નજીક (એક હાથ દૂર) રાખો અને હલાવશો નહીં",
    recording: "રેકોર્ડ થઈ રહ્યું છે… {s} સેકન્ડ", level: "અવાજનું સ્તર", normalLvl: "સામાન્ય સ્તર", noBase: "સામાન્ય સ્તર હજી શીખ્યું નથી", soundOk: "અવાજ સામાન્ય",
    soundHigh: "અવાજ સામાન્ય કરતાં {d} dB વધારે – કમિટીને જણાવો", yourEar: "તમને કેવો અવાજ સંભળાય છે?", n_NORMAL: "સામાન્ય અવાજ", n_SOME: "થોડો વધારે અવાજ",
    n_LOUD: "ખૂબ વધારે / અજીબ અવાજ", reRec: "ફરી રેકોર્ડ કરો", faultWhat: "શું સમસ્યા છે?", f_trip: "ટ્રિપ / બંધ થઈ ગયું", f_smell: "બળવાની ગંધ",
    f_leak: "પાણી ટપકે છે", f_nostart: "ચાલુ થતું નથી", f_vibr: "ખૂબ ધ્રૂજે છે", f_other: "બીજું કંઈક", speak: "બોલો", listening: "સાંભળે છે…",
    save: "સેવ કરો", nextMachine: "આગળ", back: "પાછળ", finish: "રાઉન્ડ પૂર્ણ કરો", finishNote: "બીજું કંઈ કહેવું છે? (જરૂરી નથી)",
    doneTitle: "રાઉન્ડ પૂર્ણ", flagsTitle: "કમિટીને જણાવો:", allGood: "બધું સામાન્ય", micErr: "માઇકની પરવાનગી નથી",
    needState: "સ્થિતિ પસંદ કરો", needSound: "પહેલા અવાજ રેકોર્ડ કરો", needFault: "સમસ્યા પસંદ કરો", home: "હોમ",
    pumpsRunning: "{n} પંપ ચાલુ", pumpsUsual: "(સામાન્ય રીતે {n})", code: "કોડ",
    fl_SOUND_HIGH: "પંપનો અવાજ સામાન્ય કરતાં વધારે", fl_NOISE_LOUD: "પંપનો ખૂબ વધારે / અજીબ અવાજ", fl_NOISE_SOME: "પંપમાં થોડો અવાજ",
    fl_FAULT: "મશીનમાં ખરાબી", fl_TANK_OVERFLOW: "ટાંકી ઓવરફ્લો", fl_TANK_LOW: "ટાંકીમાં પાણી ઓછું", fl_BOREWELL_OFF_DAY: "દિવસે બોરવેલ બંધ",
    fl_NO_QR: "QR ચાલ્યો નહીં", fl_NO_SOUND: "પંપ રૂમનો અવાજ રેકોર્ડ નથી", fl_WRONG_QR: "ફોટામાં બીજી જગ્યાનો QR", fl_NO_PHOTO: "ફોટો નથી", fl_LATE: "રાઉન્ડ મોડો", fl_PUMPS: "ચાલુ પંપ: {n} (સામાન્ય રીતે {e})",
  },
};
const pt = (k, v) => { let s = (PT[lang] && PT[lang][k]) || PT.en[k] || k; if (v) for (const x in v) s = s.replace(`{${x}}`, v[x]); return s; };

Object.assign(SAY.en, {
  plStart: "Water plant round. Check each machine.", plScan: (p) => `Go to ${p}.`, plPumps: "Pressure pumps. Press running or off for each pump, then record the sound once.", plSaved: "Saved on the phone. It will upload by itself when network comes.",
  plMachine: (m) => `${m}. What is the condition? Press a picture.`, plPhoto: "Point the camera at the panel and press the camera button.", plSound: "Point the camera at the pumps and keep still for 10 seconds.",
  plLoud: "This pump is louder than normal. Please inform the committee.", plDone: "Round complete. Thank you.",
  plFlags: "Round complete. There is a problem, please inform the committee.",
});
Object.assign(SAY.hi, {
  plStart: "पानी मोटर राउंड। हर मशीन जाँचिए।", plScan: (p) => `${p} पर जाइए।`, plPumps: "प्रेशर पंप। हर पंप के लिए चालू या बंद दबाइए, फिर एक बार आवाज़ रिकॉर्ड कीजिए।", plSaved: "फोन में सेव हो गया। नेटवर्क आते ही अपने आप अपलोड होगा।",
  plMachine: (m) => `${m}। हालत क्या है? तस्वीर दबाइए।`, plPhoto: "कैमरा पैनल पर रखिए और कैमरा बटन दबाइए।", plSound: "कैमरा पंपों पर रखिए और दस सेकंड तक हिलाइए नहीं।",
  plLoud: "इस पंप की आवाज़ सामान्य से ज़्यादा है। कमेटी को बताइए।", plDone: "राउंड पूरा हो गया। धन्यवाद।",
  plFlags: "राउंड पूरा। कुछ समस्या है, कमेटी को बताइए।",
});
Object.assign(SAY.gu, {
  plStart: "પાણી મોટર રાઉન્ડ. દરેક મશીન તપાસો.", plScan: (p) => `${p} પર જાઓ.`, plPumps: "પ્રેશર પંપ. દરેક પંપ માટે ચાલુ કે બંધ દબાવો, પછી એક વાર અવાજ રેકોર્ડ કરો.", plSaved: "ફોનમાં સેવ થઈ ગયું. નેટવર્ક આવતાં જ આપમેળે અપલોડ થશે.",
  plMachine: (m) => `${m}. સ્થિતિ શું છે? ચિત્ર દબાવો.`, plPhoto: "કેમેરા પેનલ પર રાખો અને કેમેરા બટન દબાવો.", plSound: "કેમેરા પંપ પર રાખો અને દસ સેકન્ડ સુધી હલાવશો નહીં.",
  plLoud: "આ પંપનો અવાજ સામાન્ય કરતાં વધારે છે. કમિટીને જણાવો.", plDone: "રાઉન્ડ પૂર્ણ થયો. આભાર.",
  plFlags: "રાઉન્ડ પૂર્ણ. કંઈક સમસ્યા છે, કમિટીને જણાવો.",
});

const KIND_ICON = { borewell: "⛲", pressure_pump: "⚙️", tank: "🛢️", other: "🔧" };
const FAULTS = [["f_trip", "⚡"], ["f_smell", "🔥"], ["f_leak", "💧"], ["f_nostart", "⛔"], ["f_vibr", "📳"], ["f_other", "❓"]];
let PL = null;   // today's data from server
let PC = null;   // the round being done: { id, code, places:Set, items:{eqId:{...}}, cur:{...} }
const eqName = (e, l) => pickL(e, "name", l);
const plFlagText = (f) => { const m = /^PUMPS_RUNNING_(\d+)$/.exec(f); return m ? pt("fl_PUMPS", { n: m[1], e: PL?.pumps_running ?? 2 }) : pt("fl_" + f); };

// ---------- Home tile ----------
function plantTile() {
  if (!PL || !PL.equipment || !PL.equipment.length) return "";
  const slots = PL.slots || [];
  const todo = slots.find((s) => s.state === "open") || slots.find((s) => s.state === "due") || slots.find((s) => s.state === "late");
  const up = slots.find((s) => s.state === "upcoming");
  const dots = slots.map((s) => `<span class="sb ${s.state === "done" ? "ok" : s.state === "late" ? "bad" : s.state === "due" || s.state === "open" ? "cur" : ""}" title="${esc(s.label)}">${s.state === "done" ? "✓" : s.time.slice(0, 2)}</span>`).join("");
  if (PL.open_check || todo) {
    return `<div class="plantTile ${todo?.state === "late" ? "late" : ""}"><div class="lbl">🔧 ${pt("title")}</div><div class="sgrid">${dots}</div>
      <div class="cnt">${todo ? `${esc(LN(todo.label))} · ${todo.time} · ${pt("s_" + todo.state)}` : ""}</div>
      <button class="big plantBtn" onclick="openPlant()"><span class="i">🔧</span>${PL.open_check ? pt("resume") : pt("start")}</button></div>`;
  }
  return `<div class="solarNote ${slots.length && slots.every((s) => s.state === "done") ? "ok" : ""}" onclick="openPlant()" style="cursor:pointer">🔧 ${slots.length && slots.every((s) => s.state === "done") ? "✅ " + pt("allDone") : up ? pt("next", { t: up.time }) : pt("title")}
    <div class="sgrid" style="margin-top:8px">${dots}</div></div>`;
}
// today's data; kept on the phone so the round also opens where there is no network
async function refreshPlant() {
  try {
    const { data, error } = await sb.rpc("plant_today");
    if (!error && data) { PL = data; SSP.syncServer(data.server_now); localStorage.setItem("ssp_pl", JSON.stringify(data)); return; }
  } catch (e) {}
  if (!PL) { try { PL = JSON.parse(localStorage.getItem("ssp_pl") || "null"); } catch (e) {} }
}
let PL_WAIT = 0;   // rounds saved on this phone, not yet uploaded
async function plCountWaiting() { try { PL_WAIT = (await OUTBOX.pending()).length; } catch (e) { PL_WAIT = 0; } return PL_WAIT; }
const plDoneLocal = () => { try { return JSON.parse(localStorage.getItem("ssp_pl_done") || "{}"); } catch (e) { return {}; } };
// slot state on this phone: a round finished offline counts as done for the guard
function plSlots() {
  const loc = plDoneLocal()[PL?.date] || [];
  return (PL?.slots || []).map((sl) => (loc.includes(sl.schedule_id) && sl.state !== "done" ? { ...sl, state: "done", local: true } : sl));
}

// ---------- Panel ----------
function plantShow(html, keep) {
  hidePanels(); const p = $("plant"); const y = p.scrollTop; p.style.display = "block"; $("plantIn").innerHTML = html; p.scrollTop = keep ? y : 0;
}
function closePlant() { $("plant").style.display = "none"; PC = null; renderHome(); }
const plHead = (title, backFn) => `<div class="shead"><button data-nobusy class="mid" onclick="${backFn || "closePlant()"}">${backFn ? "⬅️ " + pt("back") : "🏠 " + pt("home")}</button>
  <div class="stitle">${title}${PC ? `<small>${pt("code")} ${PC.code}</small>` : ""}</div></div>`;
const plWaitBar = () => PL_WAIT ? `<div class="warn" style="text-align:center">📶 ${pt("waiting", { n: PL_WAIT })}</div>` : "";

// the round in progress is kept on the phone (survives closing the app / no network)
const plSaveDraft = () => { if (PC) localStorage.setItem("ssp_pc", JSON.stringify({ ...PC, cur: undefined })); };
function plLoadDraft() {
  try {
    const d = JSON.parse(localStorage.getItem("ssp_pc") || "null");
    if (d && Date.now() - new Date(d.started_at).getTime() < 6 * 3600e3) return d;
  } catch (e) {}
  localStorage.removeItem("ssp_pc"); return null;
}

async function openPlant() {
  await refreshPlant(); await plCountWaiting();
  if (!PL) return toast(t("netErr") || "No network", "err");
  const d = plLoadDraft();
  if (d) { PC = d; return roundScreen(); }
  const slots = plSlots();
  plantShow(`${plHead("🔧 " + pt("title"))}
    <p class="muted" style="text-align:center;margin-top:-6px">${pt("sub")}</p>
    ${plWaitBar()}
    <h2>${pt("rounds")}</h2>
    ${slots.map((s) => `<button class="slotRow ${s.state}" ${["due", "late", "open"].includes(s.state) ? `onclick="beginCheck('${s.schedule_id}')"` : "disabled"}>
        <span class="st">${s.time}</span><span class="sl">${esc(LN(s.label))}</span><span class="chip2 ${s.state === "done" ? "on" : ""}">${s.state === "done" ? (s.local ? "📶 " : "✓ ") : ""}${s.local ? pt("savedPhone") : pt("s_" + s.state)}</span></button>`).join("")}
    <button class="btn ghost" style="margin-top:16px" onclick="beginCheck(null)">➕ ${pt("extra")}</button>`);
}

function beginCheck(scheduleId) {
  const id = crypto.randomUUID ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
  PC = { client_id: id, schedule_id: scheduleId, code: String(Math.floor(1000 + Math.random() * 9000)),
         started_at: SSP.serverNow().toISOString(), items: {}, pumps: null };
  plSaveDraft();
  roundScreen();
  say("plStart");
}

// ---------- Round overview ----------
const PUMP = "__pumps";
const pumpsOf = () => PL.equipment.filter((e) => e.kind === "pressure_pump");
// steps: each machine except pressure pumps, plus ONE step for all pressure pumps
function plSteps() {
  const steps = [], pumps = pumpsOf();
  for (const e of PL.equipment) {
    if (e.kind === "pressure_pump") { if (e === pumps[0]) steps.push({ id: PUMP, icon: KIND_ICON.pressure_pump, name: () => pt("pumpsTitle"), done: !!PC.pumps }); }
    else steps.push({ id: e.id, icon: KIND_ICON[e.kind], name: (l) => eqName(e, l), done: !!PC.items[e.id], e });
  }
  return steps;
}
const nextStep = () => plSteps().find((x) => !x.done) || null;
const openStep = (id) => (id === PUMP ? pumpScreen() : machineScreen(id));

function roundScreen() {
  const steps = plSteps(), nm = nextStep();
  plantShow(`${plHead("🔧 " + pt("title"))}
    ${navigator.onLine ? "" : `<div class="warn" style="text-align:center">📵 ${pt("offlineMsg").split(".")[0]}. ${pt("savedPhone")} ✓</div>`}
    <div class="dots" style="margin:4px 0 12px">${steps.map((x) => `<span class="dot ${x.done ? "ok" : x === nm ? "cur" : ""}">${x.done ? "✓" : x.icon}</span>`).join("")}</div>
    ${nm ? `<button class="big" onclick="openStep('${nm.id}')"><span class="i">${nm.icon}</span>${esc(nm.name())}</button>` : ""}
    <div class="placeCard"><div class="mlist">${steps.map((x) => {
      const it = x.id === PUMP ? null : PC.items[x.id];
      const info = x.id === PUMP ? (PC.pumps ? `✓ ${pt("pumpsRunning", { n: Object.values(PC.pumps.states).filter((v) => v === "RUNNING").length })}${PC.pumps.sound ? ` · ${PC.pumps.sound.db} dB` : ""}` : "›")
        : it ? `✓ ${pt(stKey(x.e, it.state))}${it.amps != null ? ` · ${it.amps} A` : ""}` : "›";
      return `<button class="mrow ${x.done ? "ok" : ""}" onclick="openStep('${x.id}')"><span>${x.icon} ${esc(x.name())}</span><span>${info}</span></button>`;
    }).join("")}</div></div>
    ${!nm ? `<div class="stepT">📝 ${pt("finishNote")}</div><textarea id="plNote" rows="2" style="width:100%;font-size:18px;border-radius:12px;padding:10px"></textarea>
        <button class="big" onclick="finishPlant()"><span class="i">✅</span>${pt("finish")}</button>` : ""}`);
  if (nm) say("plScan", (l) => nm.name(l));
}
const stKey = (e, s) => (s === "OFF" && e.kind === "pressure_pump" ? "st_OFF_pump" : "st_" + s);
const plDefaultCancel = () => { stopScan(); window.speechSynthesis?.cancel(); };

// ---------- Live camera: photo (QR optional) or 10-sec video with sound (pump room) ----------
// Only the live camera is used – there is no way to pick a photo from the gallery.
async function plantCamera(withSound, amp) {
  const c = PC.cur, secs = Number(PL.sound_seconds) || 10;
  const label = withSound ? pt("pumpsTitle") : `${c.e.code} · ${amp ? "AMPERE" : c.e.name}`;
  const back = () => { stopScan(); $("shutterBtn").style.display = "none"; $("cancelScan").onclick = plDefaultCancel; withSound ? renderPumps() : renderMachine(); };
  $("plant").style.display = "none";
  S = { mode: "plant", stopped: false, phase: "seek", opts: {}, label: label.toUpperCase().slice(0, 40),
        ch: { code: PC.code, guard_code: home.guard.code, expires_at: new Date(Date.now() + 600000).toISOString() }, qr: null };
  scanEl.style.display = "block"; scanEl.className = "";
  $("hint").textContent = pt(withSound ? "soundHint" : amp ? "ampHint" : "photoHint"); $("mode").textContent = withSound ? `🎥 ${secs}s + 🎤` : "📸";
  $("timer").textContent = ""; $("noqrBtn").style.display = "none";
  $("cancelScan").textContent = "✖ " + t("cancel"); $("cancelScan").onclick = back;
  try {
    S.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: withSound ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false } : false });
  } catch (err) { stopScan(); sayText(withSound ? pt("micErr") : t("camErr")); toast(withSound ? pt("micErr") : t("camErr"), "err"); return back(); }
  vid.srcObject = new MediaStream(S.stream.getVideoTracks()); vid.muted = true; await vid.play();
  cv.width = 720; cv.height = Math.round(720 * (vid.videoHeight || 1280) / (vid.videoWidth || 720));
  S.detector = ("BarcodeDetector" in window) ? new BarcodeDetector({ formats: ["qr_code"] }) : null;
  drawLoop();
  const st = S;
  const snap = () => new Promise((res) => cv.toBlob(res, "image/jpeg", 0.75));

  if (!withSound) {
    say("plPhoto");
    // QR is optional: the photo button is there from the start; a QR seen in the camera is noted as a bonus
    const sh = $("shutterBtn"); sh.style.display = "block"; sh.textContent = "📸 " + pt("shutter");
    sh.onclick = async () => { if (!st.photo) st.photo = await snap(); };
    (async () => { while (!st.stopped && !st.photo && !st.qr) {
      const val = await readQr().catch(() => null);
      if (val && val.startsWith("SSP1:")) { st.qr = val; navigator.vibrate?.(60); $("hint").textContent = "✅ QR · " + pt("photoHint"); }
      await new Promise((r) => setTimeout(r, 250));
    } })();
    while (!st.stopped && !st.photo) await new Promise((r) => setTimeout(r, 120));
    sh.style.display = "none";
    if (st.stopped) return;
    stopScan(); $("cancelScan").onclick = plDefaultCancel; navigator.vibrate?.(100);
    if (amp) await setAmpMedia(c, st.photo); else await setMedia(c, "photo", st.photo, { qr: st.qr || null });
    return renderMachine();
  }

  // pump room: one 10-second video with sound; level measured from the microphone
  say("plSound");
  await new Promise((r) => setTimeout(r, 600));
  const mic = S.stream.getAudioTracks()[0];
  const AC = window.AudioContext || window.webkitAudioContext, ac = new AC();
  const an = ac.createAnalyser(); an.fftSize = 2048; ac.createMediaStreamSource(new MediaStream([mic])).connect(an);
  const buf = new Float32Array(an.fftSize);
  const mixed = new MediaStream([...cv.captureStream(15).getVideoTracks(), mic]);
  const types = ["video/webm;codecs=vp8,opus", "video/webm", "video/mp4;codecs=avc1,mp4a", "video/mp4"];
  const mime = types.find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || "";
  const rec = new MediaRecorder(mixed, mime ? { mimeType: mime, videoBitsPerSecond: 400000 } : {});
  const chunks = []; rec.ondataavailable = (ev) => ev.data.size && chunks.push(ev.data);
  st.phase = "rec"; st.recEnd = Date.now() + secs * 1000; scanEl.className = "rec"; rec.start(1000);
  let sumSq = 0, n = 0, peak = 0;
  while (!st.stopped && Date.now() < st.recEnd) {
    an.getFloatTimeDomainData(buf);
    let sq = 0; for (let i = 0; i < buf.length; i++) sq += buf[i] * buf[i];
    const rms = Math.sqrt(sq / buf.length) || 1e-8, db = Math.max(0, 20 * Math.log10(rms) + 100);
    sumSq += rms * rms; n++; if (db > peak) peak = db;
    $("hint").textContent = `🎤 ${Math.round(db)} dB`;
    await new Promise((r) => setTimeout(r, 100));
  }
  if (st.stopped) { try { rec.stop(); } catch (er) {} try { ac.close(); } catch (er) {} return; }
  const blob = await new Promise((res) => { rec.onstop = () => res(new Blob(chunks, { type: (rec.mimeType || mime || "video/webm").split(";")[0] })); rec.stop(); });
  try { ac.close(); } catch (er) {}
  stopScan(); $("cancelScan").onclick = plDefaultCancel;
  navigator.vibrate?.(120);
  const avg = +Math.max(0, 20 * Math.log10(Math.sqrt(sumSq / Math.max(1, n)) || 1e-8) + 100).toFixed(1);
  await setMedia(c, "audio", blob, { sound: { db: avg, peak: +peak.toFixed(1) } });
  renderPumps();
  if (PL.pump_baseline != null && avg - Number(PL.pump_baseline) > Number(PL.alert_db)) say("plLoud");
}
// keep the media on the phone at once (IndexedDB) – nothing is lost if there is no network
async function setMedia(c, kind, blob, extra) {
  const key = `${PC.client_id}_${c.key}_${kind}`;
  try { await OUTBOX.putMedia(key, blob); } catch (e) {}
  if (c.url) URL.revokeObjectURL(c.url);
  c.url = URL.createObjectURL(blob); c.blob = blob; c.mediaKey = key; c.mediaType = blob.type || (kind === "photo" ? "image/jpeg" : "video/webm");
  Object.assign(c, extra);
}

// photo of the ampere meter – kept apart from the panel photo
async function setAmpMedia(c, blob) {
  const key = `${PC.client_id}_${c.key}_amp`;
  try { await OUTBOX.putMedia(key, blob); } catch (e) {}
  if (c.ampUrl) URL.revokeObjectURL(c.ampUrl);
  c.ampUrl = URL.createObjectURL(blob); c.ampKey = key; c.ampType = blob.type || "image/jpeg";
}
const ampCheck = (e, a) => { const x = Number(a), exp = e.amp_expected != null ? Number(e.amp_expected) : null, tol = Number(e.amp_tol_pct ?? 25) / 100;
  if (a === "" || a == null || isNaN(x) || exp == null) return null; return x > exp * (1 + tol) ? "high" : x < exp * (1 - tol) ? "low" : "ok"; };
function ampNote() { const c = PC.cur, el = $("ampNote"); if (!el) return; const r = ampCheck(c.e, c.amps);
  el.innerHTML = r === "high" ? `⚠️ ${pt("ampHigh")}` : r === "low" ? `⚠️ ${pt("ampLow")}` : r === "ok" ? `✅ ${pt("ampOk")}` : ""; el.style.color = r && r !== "ok" ? "#fca5a5" : "var(--green)"; }

// ---------- One machine (borewell, tank, other) ----------
function machineScreen(eqId) {
  const e = PL.equipment.find((x) => x.id === eqId);
  const prev = PC.items[eqId] || {};
  // media is always taken fresh (never reused from earlier)
  PC.cur = { key: e.code, e, state: prev.state || null, action: prev.action || null, fault: null, note: "", amps: prev.amps ?? "", fresh: true };
  renderMachine();
  say("plMachine", (l) => eqName(e, l));
}
function renderMachine(msg) {
  const c = PC.cur, e = c.e;
  const states = e.kind === "tank" ? [["FULL", "🟦"], ["OVERFLOW", "🌊"], ["HALF", "🌗"], ["LOW", "🔻"]] : [["RUNNING", "✅"], ["OFF", "⛔"], ["FAULT", "⚠️"]];
  plantShow(`${plHead(KIND_ICON[e.kind] + " " + esc(eqName(e)), "roundScreen()")}
    ${e.last ? `<p class="muted" style="text-align:center;margin-top:-6px">${pt("st_" + (e.last.state || "OFF")).replace(/\s*\(.*\)/, "")} · ${fmtTime(e.last.at)}</p>` : ""}
    <div class="stepT">${pt("isIt")}</div>
    <div class="grid ${states.length === 4 ? "" : "g3"}">${states.map(([k, i]) => `<button data-nobusy class="choice ${c.state === k ? "sel" : ""} ${k === "FAULT" || k === "OVERFLOW" || k === "LOW" ? "warnc" : ""}"
        onclick="PC.cur.state='${k}';renderMachine()"><span class="i">${i}</span>${pt(stKey(e, k))}</button>`).join("")}</div>
    ${e.kind === "borewell" && c.state && c.state !== "FAULT" ? `<div class="stepT">${pt("switched")}</div>
      <div class="chips">${[[null, "a_none", "➖"], ["TURNED_ON", "a_TURNED_ON", "🔛"], ["TURNED_OFF", "a_TURNED_OFF", "📴"]].map(([v, k, i]) =>
        `<button data-nobusy class="chip2 ${c.action === v ? "on" : ""}" onclick="PC.cur.action=${v ? `'${v}'` : "null"};renderMachine()">${i} ${pt(k)}</button>`).join("")}</div>` : ""}
    ${c.state === "FAULT" ? `<div class="stepT">${pt("faultWhat")}</div>
      <div class="chips">${FAULTS.map(([k, i]) => `<button data-nobusy class="chip2 ${c.fault === k ? "on" : ""}" onclick="PC.cur.fault='${k}';renderMachine()">${i} ${pt(k)}</button>`).join("")}</div>
      <div class="row2" style="margin-top:8px"><textarea id="plFault" rows="2" style="flex:1;font-size:18px;border-radius:12px;padding:8px" oninput="PC.cur.note=this.value">${esc(c.note)}</textarea>
      <button data-nobusy class="mid" id="plMic" onclick="plantMic()">🎤 ${pt("speak")}</button></div>` : ""}
    ${e.amp_check && c.state === "RUNNING" ? `<div class="stepT">⚡ ${e.amp_expected != null ? pt("ampStep", { x: Number(e.amp_expected) }) : pt("ampStep0")}</div>
      <div class="row2" style="align-items:center"><input id="plAmps" type="number" inputmode="decimal" step="0.1" min="0" max="500" placeholder="${pt("ampPh")}" value="${esc(String(c.amps ?? ""))}"
        oninput="PC.cur.amps=this.value;ampNote()" style="flex:1;font-size:30px;font-weight:800;text-align:center;border-radius:12px;padding:10px"><span style="font-size:26px;font-weight:800">A</span></div>
      <div id="ampNote" style="text-align:center;font-weight:800;margin:6px 0"></div>
      ${c.ampKey ? `<div class="phrow"><img src="${c.ampUrl}" class="thumb"><div><div style="font-weight:800;color:var(--green)">✓ ${pt("photoOk")}</div>
          <button class="btn ghost" style="margin-top:8px" onclick="plantCamera(false,true)">🔄 ${pt("retake")}</button></div></div>`
        : `<button class="big" style="background:#fde68a;color:#422006;box-shadow:0 6px 0 #b45309" onclick="plantCamera(false,true)"><span class="i">⚡</span>${pt("ampBtn")}</button>
           <p class="muted" style="text-align:center">${pt("ampHint")}</p>`}` : ""}
    ${c.state ? `<div class="stepT">📷 ${pt("photoStep")}${e.photo_required ? "" : ` <small class="muted">(${pt("optional")})</small>`}</div>
      ${c.mediaKey ? `<div class="phrow"><img src="${c.url}" class="thumb"><div><div style="font-weight:800;color:var(--green)">✓ ${pt("photoOk")}${c.qr ? " · " + pt("qrBonus") : ""}</div>
          <button class="btn ghost" style="margin-top:8px" onclick="plantCamera(false)">🔄 ${pt("retake")}</button></div></div>`
        : `<button class="big" style="background:var(--blue);color:#082f49;box-shadow:0 6px 0 #0369a1" onclick="plantCamera(false)"><span class="i">📷</span>${pt("photoBtn")}</button>
           <p class="muted" style="text-align:center">${pt("photoHint")}</p>`}` : ""}
    <p id="plMsg" style="color:#fca5a5;font-weight:800;text-align:center;font-size:18px">${msg ? esc(msg) : ""}</p>
    <button class="big" onclick="saveMachine()"><span class="i">✅</span>${pt("save")}</button>`, !c.fresh);
  c.fresh = false; ampNote();
  if (msg) $("plMsg").scrollIntoView({ block: "center" });
}

// voice note for a fault
let plRecog = null;
function plantMic() {
  const R = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!R) return toast(pt("micErr"), "err");
  if (plRecog) { try { plRecog.stop(); } catch (e) {} plRecog = null; return; }
  window.speechSynthesis?.cancel();
  plRecog = new R(); plRecog.lang = VLANG[lang]; plRecog.interimResults = false;
  plRecog.onresult = (ev) => { const txt = ev.results[0][0].transcript; PC.cur.note = (PC.cur.note ? PC.cur.note + " " : "") + txt; const ta = $("plFault"); if (ta) ta.value = PC.cur.note; };
  plRecog.onend = () => { plRecog = null; const b = $("plMic"); if (b) b.innerHTML = `🎤 ${pt("speak")}`; };
  $("plMic").innerHTML = `🔴 ${pt("listening")}`;
  try { plRecog.start(); } catch (e) { plRecog = null; }
}

function saveMachine() {
  const c = PC.cur, e = c.e;
  if (!c.state) { sayText(pt("needState")); return renderMachine(pt("needState")); }
  if (c.state === "FAULT" && !c.fault && !(c.note || "").trim()) { sayText(pt("needFault")); return renderMachine(pt("needFault")); }
  const needAmp = e.amp_check && c.state === "RUNNING";
  if (needAmp && !(String(c.amps ?? "").trim() !== "" && Number(c.amps) >= 0 && Number(c.amps) <= 500)) { sayText(pt("needAmps")); return renderMachine(pt("needAmps")); }
  if (needAmp && !c.ampKey) { sayText(pt("needAmpPhoto")); return renderMachine(pt("needAmpPhoto")); }
  if (e.photo_required && !c.mediaKey) { sayText(pt("needPhoto")); return renderMachine(pt("needPhoto")); }
  const note = [c.fault ? PT.en[c.fault] : null, (c.note || "").trim() || null].filter(Boolean).join(": ") || null;
  PC.items[e.id] = { state: c.state, action: e.kind === "borewell" && c.state !== "FAULT" ? c.action : null, note,
                     photo: c.mediaKey ? { key: c.mediaKey, type: c.mediaType } : null, qr: c.qr || null, taken_at: SSP.serverNow().toISOString(),
                     amps: needAmp ? String(Number(c.amps)) : null, amp_photo: needAmp && c.ampKey ? { key: c.ampKey, type: c.ampType } : null };
  PC.cur = null; plSaveDraft(); navigator.vibrate?.(100);
  const m = nextStep(); if (m) openStep(m.id); else roundScreen();
}

// ---------- Pressure pumps: running / off for each + ONE sound recording ----------
function pumpScreen() {
  const prev = PC.pumps || {};
  PC.cur = { key: "PUMPS", states: { ...(prev.states || {}) }, fresh: true };
  renderPumps(); say("plPumps");
}
function renderPumps(msg) {
  const c = PC.cur, pumps = pumpsOf(), base = PL.pump_baseline != null ? Number(PL.pump_baseline) : null;
  const anyRun = pumps.some((p) => c.states[p.id] === "RUNNING");
  const diff = c.sound && base != null ? +(c.sound.db - base).toFixed(1) : null, loud = diff != null && diff > Number(PL.alert_db);
  plantShow(`${plHead(KIND_ICON.pressure_pump + " " + pt("pumpsTitle"), "roundScreen()")}
    <div class="stepT">${pt("pumpsAsk")}</div>
    ${pumps.map((p) => `<div class="pumpRow"><div class="pn">⚙️ ${esc(eqName(p))}</div>
      <button data-nobusy class="pb ${c.states[p.id] === "RUNNING" ? "on" : ""}" onclick="PC.cur.states['${p.id}']='RUNNING';renderPumps()">✅ ${pt("st_RUNNING")}</button>
      <button data-nobusy class="pb off ${c.states[p.id] === "OFF" ? "on" : ""}" onclick="PC.cur.states['${p.id}']='OFF';renderPumps()">😴 ${pt("st_OFF")}</button></div>`).join("")}
    <p class="muted" style="text-align:center">${pt("pumpsRunning", { n: pumps.filter((p) => c.states[p.id] === "RUNNING").length })} ${pt("pumpsUsual", { n: PL.pumps_running })}</p>
    ${anyRun ? `<div class="stepT">🎤 ${pt("soundStep", { s: PL.sound_seconds })}</div>
      ${c.sound ? `<div class="meterBox ${loud ? "bad" : "good"}"><div class="db">${c.sound.db}<small> dB</small></div>
          <div>${base != null ? `${pt("normalLvl")}: ${base} dB` : pt("noBase")}</div>
          <div style="font-weight:800;margin-top:4px">${diff == null ? "" : loud ? "⚠️ " + pt("soundHigh", { d: diff }) : "✅ " + pt("soundOk")}</div></div>
        <button class="btn ghost" onclick="plantCamera(true)">🔄 ${pt("reRec")}</button>`
      : `<button class="big" style="background:var(--blue);color:#082f49;box-shadow:0 6px 0 #0369a1" onclick="plantCamera(true)"><span class="i">🎤</span>${pt("soundBtn", { s: PL.sound_seconds })}</button>
         <p class="muted" style="text-align:center">${pt("soundHint")}</p>`}` : ""}
    <p id="plMsg" style="color:#fca5a5;font-weight:800;text-align:center;font-size:18px">${msg ? esc(msg) : ""}</p>
    <button class="big" onclick="savePumps()"><span class="i">✅</span>${pt("save")}</button>`, !c.fresh);
  c.fresh = false;
  if (msg) $("plMsg").scrollIntoView({ block: "center" });
}
function savePumps() {
  const c = PC.cur, pumps = pumpsOf();
  if (pumps.some((p) => !c.states[p.id])) { sayText(pt("needPumps")); return renderPumps(pt("needPumps")); }
  const anyRun = pumps.some((p) => c.states[p.id] === "RUNNING");
  if (anyRun && !c.sound) { sayText(pt("needSound")); return renderPumps(pt("needSound")); }
  PC.pumps = { states: c.states, sound: anyRun ? c.sound : null, audio: anyRun && c.mediaKey ? { key: c.mediaKey, type: c.mediaType } : null,
               taken_at: SSP.serverNow().toISOString() };
  PC.cur = null; plSaveDraft(); navigator.vibrate?.(100);
  const m = nextStep(); if (m) openStep(m.id); else roundScreen();
}

// ---------- Finish: the round goes to the phone's outbox and uploads by itself ----------
async function finishPlant() {
  const note = $("plNote")?.value || null;
  const files = [], ext = (type) => (/mp4/.test(type) ? "mp4" : /webm/.test(type) ? "webm" : "jpg");
  const items = Object.entries(PC.items).map(([id, it]) => {
    let photo_file = null;
    if (it.photo) { photo_file = `${id.slice(0, 8)}.${ext(it.photo.type)}`; files.push({ key: it.photo.key, name: photo_file, type: it.photo.type }); }
    let amp_photo_file = null;
    if (it.amp_photo) { amp_photo_file = `${id.slice(0, 8)}_amp.${ext(it.amp_photo.type)}`; files.push({ key: it.amp_photo.key, name: amp_photo_file, type: it.amp_photo.type }); }
    return { equipment_id: id, state: it.state, action: it.action, note: it.note, qr: it.qr, taken_at: it.taken_at, photo_file, amps: it.amps ?? null, amp_photo_file };
  });
  let audio_file = null;
  if (PC.pumps?.audio) { audio_file = `pumps.${ext(PC.pumps.audio.type)}`; files.push({ key: PC.pumps.audio.key, name: audio_file, type: PC.pumps.audio.type }); }
  const bundle = { client_id: PC.client_id, schedule_id: PC.schedule_id, code: PC.code, started_at: PC.started_at,
    finished_at: SSP.serverNow().toISOString(), note, items,
    pumps: PC.pumps ? { states: PC.pumps.states, sound_db: PC.pumps.sound?.db ?? null, sound_peak: PC.pumps.sound?.peak ?? null, taken_at: PC.pumps.taken_at, audio_file } : null };
  await OUTBOX.add({ id: PC.client_id, rpc: "plant_submit_round", uid: await OUTBOX.uid(), bundle, files, created: Date.now() });
  // mark this slot as done on the phone; the draft is no longer needed
  if (PC.schedule_id) { const d = plDoneLocal(); (d[PL.date] = d[PL.date] || []).push(PC.schedule_id); localStorage.setItem("ssp_pl_done", JSON.stringify({ [PL.date]: d[PL.date] })); }
  localStorage.removeItem("ssp_pc");
  const cid = PC.client_id; PC = null;
  plantShow(`<div class="status wait" style="margin-top:40px"><div class="ico">⏳</div><h2>${t("up")}</h2></div>`);
  const sent = await OUTBOX.flush();
  const mine = sent.find((x) => x.entry.id === cid);
  await plCountWaiting();
  if (mine) return plResult(mine.reply);
  const left = (await OUTBOX.pending()).find((x) => x.id === cid);
  plantShow(`<div class="status done" style="margin-top:16px"><div class="ico">📶</div><h2>${pt("savedPhone")}</h2>
      <p>${pt("offlineMsg")}</p></div>
    ${left?.error ? `<div class="warn">${esc(pt("upErr", { m: left.error }))}</div>` : ""}
    <button class="big" onclick="closePlant()"><span class="i">🏠</span>${pt("home")}</button>`);
  say("plSaved");
}
function plResult(data) {
  const flags = (data.flags || []).filter((f) => !["LATE"].includes(f));
  const runN = data.running_pumps;
  plantShow(`<div class="status done" style="margin-top:16px"><div class="ico">${flags.length ? "⚠️" : "✅"}</div><h2>${pt("doneTitle")}</h2>
      <p>☁️ ${pt("uploaded")}</p>
      <p>⚙️ ${pt("pumpsRunning", { n: runN })} ${runN !== PL.pumps_running ? pt("pumpsUsual", { n: PL.pumps_running }) : ""}</p></div>
    ${flags.length ? `<div class="warn"><b>${pt("flagsTitle")}</b><ul style="margin:8px 0 0 18px">${flags.map((f) => `<li>${esc(plFlagText(f))}</li>`).join("")}</ul></div>`
      : `<div class="okbar">✅ ${pt("allGood")}</div>`}
    <button class="big" onclick="closePlant()"><span class="i">🏠</span>${pt("home")}</button>`);
  say(flags.length ? "plFlags" : "plDone");
  refreshPlant();
}
// rounds that upload later (network came back) – tell the guard quietly
window.onOutboxSent = (done) => {
  plCountWaiting().then(() => { if (typeof renderHome === "function" && $("plant").style.display !== "block" && (!S || S.stopped)) renderHome(); });
  toast("☁️ " + pt("uploaded") + (done.length > 1 ? ` (${done.length})` : ""));
  refreshPlant();
};

// keep plant screens in the chosen language
const _rerenderPl = rerender;
rerender = function () {
  if ($("plant").style.display === "block" && PL) { if (PC?.cur && $("plMsg")) (PC.cur.key === "PUMPS" ? renderPumps() : renderMachine()); else if (PC) roundScreen(); else openPlant(); return; }
  _rerenderPl();
};
