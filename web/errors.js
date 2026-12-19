// Serenity Space — clear, friendly error messages (English + Gujarati) for residents and the committee.
// SSPERR.msg(error, lang) turns a Supabase / server / network error into a sentence a resident can act on.
// Server errors may carry a code in HINT ("code|arg|arg"); those are shown in the resident's language.
(function () {
  const X = {
    en: {
      login: "Please log in again to register.",
      notAvail: "This event is not open for registration any more.",
      closed: "Registration for this event is closed.",
      addOne: "Please add at least one person.",
      groupSize: "This needs {0} to {1} members. You have added {2}.",
      max6: "Please register at most 6 family members at a time.",
      needName: "Please enter the name of person {0}.",
      needBlock: "Please select the block of {0}.",
      needFlat: "Please select the flat number of {0}.",
      badFlat: "Flat {1} of {0} does not exist in the society. Please check the block and flat number.",
      needAge: "Please enter the age of {0} (in years).",
      needGender: "Please select the gender of {0}.",
      needParentMob: "Please add a 10-digit mobile number of a parent of {0} (below 18 years) to continue.",
      needMob: "Please add the 10-digit mobile number of {0} to continue.",
      notGroup: "{0} cannot enter this category – it is only for {1}.",
      tooYoung: "{0} is {1} years old. This category is for {2} years and above.",
      tooOld: "{0} is {1} years old. This category is only up to {2} years.",
      onlyMale: "{0} cannot enter – this category is only for boys / men.",
      onlyFemale: "{0} cannot enter – this category is only for girls / women.",
      twice: "The same person (same first name in the same flat) is added twice in this form. Please remove one.",
      already: "{0} is already registered in this category. One person can register only once in it.",
      sameGame: "{0} is already registered in {1}. One person can take part only once in each game / event.",
      excl: "{0} is already registered in {1}, so cannot also take part in {2}.",
      maxCulture: "{0} is already in {1} different cultural events ({2}). One person can take part in at most {1}.",
      // generic
      net: "No internet connection. Please check your network and try again.",
      badLogin: "Email or password is wrong. Please check and try again.",
      notConfirmed: "Your email is not confirmed yet. Please open the email we sent you and tap the link, then log in.",
      exists: "An account with this email already exists. Please log in instead (use 'Forgot password?' if needed).",
      rate: "Too many tries. Please wait a minute and try again.",
      weakPass: "Please choose a password of at least 6 letters / numbers.",
      badEmail: "Please enter a valid email address, for example name@gmail.com.",
      session: "Your login has expired. Please log in again.",
      denied: "You are not allowed to do this. Please contact the committee.",
      dup: "This is already saved – it cannot be added twice.",
      tooBig: "This file is too big. Please choose a smaller photo.",
      generic: "Something went wrong: {0}",
    },
    gu: {
      login: "રજીસ્ટર કરવા ફરી લૉગ ઇન કરો.",
      notAvail: "આ કાર્યક્રમનું રજીસ્ટ્રેશન હવે ખુલ્લું નથી.",
      closed: "આ કાર્યક્રમનું રજીસ્ટ્રેશન બંધ થઈ ગયું છે.",
      addOne: "ઓછામાં ઓછી એક વ્યક્તિ ઉમેરો.",
      groupSize: "આમાં {0} થી {1} સભ્યો જોઈએ. તમે {2} ઉમેર્યા છે.",
      max6: "એક વખતે વધુમાં વધુ 6 પરિવારજનો રજીસ્ટર કરો.",
      needName: "વ્યક્તિ {0} નું નામ લખો.",
      needBlock: "{0} નો બ્લોક પસંદ કરો.",
      needFlat: "{0} નો ફ્લેટ નંબર પસંદ કરો.",
      badFlat: "{0} નો ફ્લેટ {1} સોસાયટીમાં નથી. બ્લોક અને ફ્લેટ નંબર તપાસો.",
      needAge: "{0} ની ઉંમર (વર્ષમાં) લખો.",
      needGender: "{0} નું જાતિ (પુરુષ / સ્ત્રી) પસંદ કરો.",
      needParentMob: "આગળ વધવા {0} (18 વર્ષથી નાના) ના માતા-પિતાનો 10 અંકનો મોબાઇલ નંબર લખો.",
      needMob: "આગળ વધવા {0} નો 10 અંકનો મોબાઇલ નંબર લખો.",
      notGroup: "{0} આ કેટેગરીમાં ભાગ લઈ શકે નહીં – આ ફક્ત {1} માટે છે.",
      tooYoung: "{0} ની ઉંમર {1} વર્ષ છે. આ કેટેગરી {2} વર્ષ અને તેથી વધુ માટે છે.",
      tooOld: "{0} ની ઉંમર {1} વર્ષ છે. આ કેટેગરી ફક્ત {2} વર્ષ સુધી માટે છે.",
      onlyMale: "{0} ભાગ લઈ શકે નહીં – આ કેટેગરી ફક્ત છોકરા / પુરુષો માટે છે.",
      onlyFemale: "{0} ભાગ લઈ શકે નહીં – આ કેટેગરી ફક્ત છોકરી / મહિલાઓ માટે છે.",
      twice: "એક જ વ્યક્તિ (એ જ ફ્લેટમાં એ જ પહેલું નામ) આ ફોર્મમાં બે વાર ઉમેરાઈ છે. એક કાઢી નાખો.",
      sameGame: "{0} પહેલેથી {1} માં રજીસ્ટર છે. એક વ્યક્તિ દરેક રમત / કાર્યક્રમમાં એક જ વાર ભાગ લઈ શકે.",
      already: "{0} આ કેટેગરીમાં પહેલેથી રજીસ્ટર છે. એક વ્યક્તિ તેમાં એક જ વાર રજીસ્ટર કરી શકે.",
      excl: "{0} પહેલેથી {1} માં રજીસ્ટર છે, તેથી {2} માં ભાગ લઈ શકે નહીં.",
      maxCulture: "{0} પહેલેથી {1} અલગ સાંસ્કૃતિક કાર્યક્રમોમાં છે ({2}). એક વ્યક્તિ વધુમાં વધુ {1} માં ભાગ લઈ શકે.",
      net: "ઇન્ટરનેટ ચાલુ નથી. નેટવર્ક તપાસીને ફરી પ્રયાસ કરો.",
      badLogin: "ઈમેલ અથવા પાસવર્ડ ખોટો છે. તપાસીને ફરી પ્રયાસ કરો.",
      notConfirmed: "તમારો ઈમેલ હજુ કન્ફર્મ થયો નથી. અમે મોકલેલો ઈમેલ ખોલી લિંક દબાવો, પછી લૉગ ઇન કરો.",
      exists: "આ ઈમેલથી એકાઉન્ટ પહેલેથી છે. લૉગ ઇન કરો (જરૂર હોય તો 'પાસવર્ડ ભૂલી ગયા?').",
      rate: "ઘણા પ્રયાસ થયા. એક મિનિટ રાહ જોઈ ફરી પ્રયાસ કરો.",
      weakPass: "ઓછામાં ઓછા 6 અક્ષર / આંકડાનો પાસવર્ડ રાખો.",
      badEmail: "સાચું ઈમેલ લખો, જેમ કે name@gmail.com.",
      session: "તમારું લૉગ ઇન પૂરું થયું છે. ફરી લૉગ ઇન કરો.",
      denied: "તમને આ કરવાની મંજૂરી નથી. કમિટીનો સંપર્ક કરો.",
      dup: "આ પહેલેથી સેવ છે – બે વાર ઉમેરી શકાય નહીં.",
      tooBig: "ફાઇલ ઘણી મોટી છે. નાનો ફોટો પસંદ કરો.",
      generic: "કંઈક ખોટું થયું: {0}",
    },
  };
  // resident-facing server sentences → Gujarati
  const GU = [
    [/^A payment for these (bookings|entries) is already waiting for confirmation/i, "આ માટેની ચુકવણી પહેલેથી કન્ફર્મેશન માટે રાહ જુએ છે."],
    [/^Already cancelled/i, "આ પહેલેથી રદ થયેલું છે."],
    [/^Booking for this event is not open now/i, "આ કાર્યક્રમનું બુકિંગ હાલ ખુલ્લું નથી."],
    [/^Choose at least one valid session/i, "ઓછામાં ઓછું એક ભોજન સત્ર પસંદ કરો."],
    [/^Enter a valid 10-digit mobile number/i, "સાચો 10 અંકનો મોબાઇલ નંબર લખો."],
    [/^Enter a valid block and flat/i, "સાચો બ્લોક અને ફ્લેટ નંબર પસંદ કરો."],
    [/^Enter the name for the pass/i, "પાસ પર છાપવાનું નામ લખો."],
    [/^Fixtures are already made/i, "મેચ નક્કી થઈ ગઈ છે – નામ પાછું ખેંચવા કમિટીનો સંપર્ક કરો."],
    [/^Food is already given on this pass/i, "આ પાસ પર ભોજન અપાઈ ગયું છે."],
    [/^Maximum 20 adults and 20 children/i, "એક બુકિંગમાં વધુમાં વધુ 20 મોટા અને 20 બાળકો."],
    [/^Paid bookings (for this event )?can(not)? be cancelled/i, "ભરેલું બુકિંગ હવે રદ થઈ શકે નહીં – કમિટીનો સંપર્ક કરો."],
    [/^Please enter the 12-digit UPI reference number|^The UPI reference number must be exactly 12 digits/i, "12 અંકનો UPI રેફરન્સ નંબર લખો (UPI એપમાં 'UTR' / 'Reference no.')."],
    [/^The reference number looks wrong/i, "રેફરન્સ નંબર ખોટો લાગે છે – તપાસીને ફરી લખો."],
    [/^This UPI reference number is already used/i, "આ UPI રેફરન્સ નંબર બીજી ચુકવણી માટે વપરાઈ ગયો છે."],
    [/^Please fill in your details/i, "પહેલાં તમારી વિગત (બ્લોક અને ફ્લેટ) ભરો."],
    [/^Please log in/i, "ફરી લૉગ ઇન કરો."],
    [/^Screenshot upload not found/i, "સ્ક્રીનશૉટ મળ્યો નથી – ફરી જોડો."],
    [/^Sorry, only (\d+) places are left/i, "માફ કરશો, ફક્ત $1 જગ્યા બાકી છે."],
    [/^Too many (bookings|payment submissions) today/i, "આજે ઘણા પ્રયાસ થયા – કમિટીનો સંપર્ક કરો."],
    [/^Your payment is being checked/i, "તમારી ચુકવણી તપાસમાં છે – રદ કરવા કમિટીનો સંપર્ક કરો."],
    [/^Nothing to pay/i, "ભરવાનું કંઈ બાકી નથી."],
    [/^Registration is closed/i, "રજીસ્ટ્રેશન બંધ થઈ ગયું છે."],
    [/^Booking not found|^Registration not found/i, "આ મળ્યું નથી – પેજ રિફ્રેશ કરો."],
    [/^Some of these (bookings|entries) are not yours/i, "આમાંથી કેટલીક એન્ટ્રી તમારી નથી અથવા પહેલેથી ભરેલી / રદ છે – પેજ રિફ્રેશ કરો."],
    [/^Flat .* does not exist in the society/i, "આ ફ્લેટ સોસાયટીમાં નથી – બ્લોક અને ફ્લેટ નંબર તપાસો."],
  ];
  const fill = (s, a) => s.replace(/\{(\d)\}/g, (_, i) => (a[i] ?? ""));
  function msg(e, lang) {
    const L = X[lang] ? lang : "en", T = X[L];
    if (!e) return "";
    const m = String(e.message || e.error_description || e || ""), hint = String(e.hint || "");
    if (hint) { const [code, ...args] = hint.split("|"); if (T[code]) return fill(T[code], args); }
    const r = [
      [/failed to fetch|networkerror|load failed|network request failed|err_internet/i, "net"],
      [/invalid login credentials/i, "badLogin"],
      [/email not confirmed/i, "notConfirmed"],
      [/already registered|user already exists/i, "exists"],
      [/rate limit|too many requests|only request this after|over_email_send/i, "rate"],
      [/password should be at least|weak password/i, "weakPass"],
      [/unable to validate email|invalid email|email address .* is invalid/i, "badEmail"],
      [/jwt expired|invalid jwt|refresh token|session.*(missing|expired)/i, "session"],
      [/permission denied|row-level security|not allowed/i, "denied"],
      [/duplicate key|already exists/i, "dup"],
      [/payload too large|exceeded the maximum allowed size/i, "tooBig"],
    ].find(([re]) => re.test(m));
    if (r) return T[r[1]];
    if (L === "gu") { const g = GU.find(([re]) => re.test(m)); if (g) return g[1].includes("$1") ? m.match(g[0])[0].replace(g[0], g[1]) : g[1]; }
    // a readable server sentence: show as it is (English) – otherwise wrap it
    return /^[A-Z].{6,}[.!?)]?$/.test(m) && !/^(ERROR|PGRST|42|23|22|P0)/.test(m) ? m : fill(T.generic, [m]);
  }
  window.SSPERR = { msg, X };
})();
