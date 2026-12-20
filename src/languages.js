'use strict';

/**
 * Editable language configuration. Add a language by adding an entry:
 * code, names, aliases (for typed selection), the script instruction given
 * to the AI, and localized UI strings. Missing strings fall back to English.
 * `main: true` languages appear in the first list; the rest appear under
 * "More languages". WhatsApp lists support at most 10 rows.
 */
const EN = {
  confirm: 'Language set to English. ',
  chooseGender: 'Who would you like to chat with? You can change anytime with *change*.',
  female: 'Female companion',
  male: 'Male companion',
  choosePersona: 'Choose your {gender} companion:\n{list}\nTap a button or type the name.',
  help: 'Commands: *language* (change language), *female*/*male*, *change*, *couple mode on/off*, *pause*, *resume*, *frequency*, *timings*, *reset*, *privacy*, *stop*, *help*.',
  stopped: "You're opted out — I won't message you again. Send *start* anytime to come back. Take care!",
  privacy: 'We store your WhatsApp number, language, chosen companion, name if shared, recent messages and preferences. Send *reset* to clear memory or *stop* to opt out. Full policy: /privacy',
  modePrompt: 'How should {name} chat with you? *Friend* is friendly chat. *Couple* adds affectionate check-ins, good morning/night and playful teasing (18+ only, you can pause or turn it off anytime).',
  friend: 'Friend',
  couple: 'Couple',
  freqPrompt: 'How often should I check in? Light = morning, night + occasional. Couple = a few times a day. Full Couple = frequent through waking hours (with caps and quiet hours).',
  timingsPrompt: 'What are your wake and sleep times? Reply like *8:00-23:30*, or send *default* for 8:00-23:30 (Asia/Kolkata). You can change later with *timings*.',
  ready: "All set! {name} is here. Say hi — and send *help* anytime for commands.",
  paused: 'Paused. I will not send proactive messages until you send *resume*.',
  resumed: 'Resumed. I missed you — where did you disappear? 👀',
  demoGreeting: 'Hey{name}! How are you doing? (Demo mode — add an AI_API_KEY for real AI replies.)',
  demoGeneric: "I'm listening — tell me a little more? (Demo mode reply.)",
  demoSad: "Hey{name}, I'm here. What's weighing on you? (Demo mode reply.)",
  game: 'Game time! Would You Rather: chai on a rainy balcony, or a long drive with your favourite songs? 🎲',
};

const LANGUAGES = [
  { code: 'en', englishName: 'English', nativeName: 'English', main: true,
    aliases: ['english', 'en'],
    instruction: 'Reply in natural English.',
    strings: EN },
  { code: 'hinglish', englishName: 'Hinglish', nativeName: 'Hinglish', main: true,
    aliases: ['hinglish', 'hindi english', 'roman hindi'],
    instruction: 'Reply in Hinglish: Hindi written in Roman script, naturally mixed with English, like informal WhatsApp texting in India.',
    strings: {
      confirm: 'Language Hinglish set ho gayi. ',
      chooseGender: 'Kisse chat karna chahoge? *change* bhejkar kabhi bhi badal sakte ho.',
      female: 'Female companion', male: 'Male companion',
      choosePersona: 'Apna {gender} companion choose karo:\n{list}\nButton tap karo ya naam type karo.',
      help: 'Commands: *language*, *female*/*male*, *change*, *couple mode on/off*, *pause*, *resume*, *frequency*, *timings*, *reset*, *privacy*, *stop*, *help*.',
      stopped: 'Opt out ho gaya — main ab message nahi karungi/karunga. Wapas aana ho to *start* bhejo. Take care!',
      privacy: 'Hum tumhara WhatsApp number, language, chosen companion, naam (agar share karo), recent messages aur preferences store karte hain. *reset* se memory clear, *stop* se opt out.',
      modePrompt: '{name} tumse kaise chat kare? *Friend* matlab friendly chat. *Couple* matlab affectionate check-ins, good morning/night aur playful teasing (sirf 18+, kabhi bhi pause/off kar sakte ho).',
      friend: 'Friend', couple: 'Couple',
      freqPrompt: 'Kitni baar check-in karun? Light = morning, night + kabhi kabhi. Couple = din mein kuch baar. Full Couple = waking hours mein frequently (caps aur quiet hours ke saath).',
      timingsPrompt: 'Tumhare wake aur sleep time kya hain? Aise bhejo *8:00-23:30*, ya *default* bhejo (8:00-23:30, Asia/Kolkata). Baad mein *timings* se badal sakte ho.',
      ready: 'All set! {name} yahin hai. Hi bolo — commands ke liye *help* bhejo.',
      paused: 'Paused. *resume* bhejne tak main proactive messages nahi bhejungi/bhejunga.',
      resumed: 'Resumed. I missed youuu — kahan gayab ho gaye the? 👀',
      demoGreeting: 'Hey{name}! Kaise ho? (Demo mode — real AI replies ke liye AI_API_KEY add karo.)',
      demoGeneric: 'Sun rahi/raha hoon — thoda aur batao? (Demo mode reply.)',
      demoSad: 'Arre{name}, main yahin hoon. Kya hua, batao? (Demo mode reply.)',
      game: 'Game time! Would You Rather: baarish mein balcony par chai, ya favourite songs ke saath long drive? 🎲',
    } },
  { code: 'hi', englishName: 'Hindi', nativeName: 'हिन्दी', main: true,
    aliases: ['hindi', 'हिन्दी', 'हिंदी'],
    instruction: 'Reply in Hindi using Devanagari script.',
    strings: {
      confirm: 'भाषा हिन्दी सेट हो गई। ',
      chooseGender: 'आप किससे बात करना चाहेंगे? *change* भेजकर कभी भी बदल सकते हैं।',
      female: 'महिला साथी', male: 'पुरुष साथी',
      choosePersona: 'अपना {gender} साथी चुनें:\n{list}\nबटन दबाएँ या नाम लिखें।',
      help: 'कमांड: *language*, *female*/*male*, *change*, *couple mode on/off*, *pause*, *resume*, *frequency*, *timings*, *reset*, *privacy*, *stop*, *help*।',
      stopped: 'आप ऑप्ट-आउट हो गए हैं — मैं अब संदेश नहीं भेजूँगा/भेजूँगी। वापस आने के लिए *start* भेजें।',
      privacy: 'हम आपका WhatsApp नंबर, भाषा, चुना हुआ साथी, नाम (यदि साझा करें), हाल के संदेश और पसंद संग्रहीत करते हैं। *reset* से मेमोरी साफ़ करें, *stop* से ऑप्ट-आउट करें।',
      modePrompt: '{name} आपसे कैसे बात करे? *Friend* यानी दोस्ताना बातचीत। *Couple* यानी स्नेह भरे चेक-इन, शुभ प्रभात/रात्रि और मज़ेदार छेड़छाड़ (केवल 18+, कभी भी बंद कर सकते हैं)।',
      friend: 'दोस्त', couple: 'कपल',
      freqPrompt: 'मैं कितनी बार संदेश भेजूँ? Light = सुबह, रात + कभी-कभी। Couple = दिन में कुछ बार। Full Couple = जागने के समय में बार-बार (सीमा और शांत समय के साथ)।',
      timingsPrompt: 'आपके जागने और सोने का समय क्या है? ऐसे भेजें *8:00-23:30*, या *default* भेजें। बाद में *timings* से बदल सकते हैं।',
      ready: 'सब तैयार है! {name} यहीं है। नमस्ते कहें — कमांड के लिए *help* भेजें।',
      paused: 'रोका गया। *resume* भेजने तक मैं अपने आप संदेश नहीं भेजूँगा/भेजूँगी।',
      resumed: 'फिर से शुरू। आपकी याद आई — कहाँ गायब हो गए थे? 👀',
      demoGreeting: 'नमस्ते{name}! आप कैसे हैं? (डेमो मोड — असली AI जवाब के लिए AI_API_KEY जोड़ें।)',
      demoGeneric: 'मैं सुन रहा/रही हूँ — थोड़ा और बताइए? (डेमो मोड जवाब।)',
      demoSad: '{name}, मैं यहीं हूँ। क्या हुआ, बताइए? (डेमो मोड जवाब।)',
      game: 'खेल का समय! आप क्या चुनेंगे: बारिश में बालकनी पर चाय, या पसंदीदा गानों के साथ लंबी ड्राइव? 🎲',
    } },
  { code: 'bn', englishName: 'Bengali', nativeName: 'বাংলা', main: true,
    aliases: ['bengali', 'bangla', 'বাংলা'],
    instruction: 'Reply in Bengali using Bengali script.',
    strings: {
      confirm: 'ভাষা বাংলা সেট হয়েছে। ',
      chooseGender: 'কার সঙ্গে কথা বলতে চান? *change* পাঠিয়ে যেকোনো সময় বদলাতে পারেন।',
      female: 'মহিলা সঙ্গী', male: 'পুরুষ সঙ্গী',
      choosePersona: 'আপনার {gender} সঙ্গী বেছে নিন:\n{list}\nবোতাম চাপুন বা নাম লিখুন।',
      help: 'কমান্ড: *language*, *female*/*male*, *change*, *couple mode on/off*, *pause*, *resume*, *frequency*, *timings*, *reset*, *privacy*, *stop*, *help*।',
      stopped: 'আপনি অপ্ট-আউট করেছেন — আমি আর বার্তা পাঠাব না। ফিরতে *start* পাঠান।',
      privacy: 'আমরা আপনার WhatsApp নম্বর, ভাষা, বেছে নেওয়া সঙ্গী, নাম (শেয়ার করলে), সাম্প্রতিক বার্তা ও পছন্দ সংরক্ষণ করি। *reset* দিয়ে মেমরি মুছুন, *stop* দিয়ে অপ্ট-আউট করুন।',
      modePrompt: '{name} কীভাবে কথা বলবে? *Friend* মানে বন্ধুত্বপূর্ণ চ্যাট। *Couple* মানে স্নেহের খোঁজখবর, সুপ্রভাত/শুভরাত্রি ও মজার খুনসুটি (শুধু 18+)।',
      friend: 'বন্ধু', couple: 'কাপল',
      freqPrompt: 'কতবার খোঁজ নেব? Light = সকাল, রাত + মাঝে মাঝে। Couple = দিনে কয়েকবার। Full Couple = জেগে থাকার সময় ঘন ঘন।',
      timingsPrompt: 'আপনার ঘুম থেকে ওঠা ও ঘুমানোর সময় কখন? এভাবে পাঠান *8:00-23:30*, বা *default* পাঠান।',
      ready: 'সব তৈরি! {name} এখানেই আছে। হাই বলুন — কমান্ডের জন্য *help* পাঠান।',
      paused: 'বিরতি দেওয়া হয়েছে। *resume* না পাঠালে আমি নিজে থেকে বার্তা পাঠাব না।',
      resumed: 'আবার শুরু। তোমাকে মিস করেছি — কোথায় হারিয়ে গিয়েছিলে? 👀',
      demoGreeting: 'হাই{name}! কেমন আছেন? (ডেমো মোড — আসল AI উত্তরের জন্য AI_API_KEY যোগ করুন।)',
      demoGeneric: 'শুনছি — আরেকটু বলুন? (ডেমো মোড উত্তর।)',
      demoSad: '{name}, আমি এখানেই আছি। কী হয়েছে বলুন? (ডেমো মোড উত্তর।)',
      game: 'খেলার সময়! কোনটা বেছে নেবেন: বৃষ্টিতে বারান্দায় চা, নাকি প্রিয় গান নিয়ে লং ড্রাইভ? 🎲',
    } },
  { code: 'mr', englishName: 'Marathi', nativeName: 'मराठी', main: true,
    aliases: ['marathi', 'मराठी'],
    instruction: 'Reply in Marathi using Devanagari script.',
    strings: {
      confirm: 'भाषा मराठी सेट झाली. ',
      chooseGender: 'तुम्हाला कोणाशी बोलायचे आहे? *change* पाठवून कधीही बदलू शकता.',
      female: 'महिला साथी', male: 'पुरुष साथी',
      choosePersona: 'तुमचा {gender} साथी निवडा:\n{list}\nबटण दाबा किंवा नाव लिहा.',
      help: 'कमांड: *language*, *female*/*male*, *change*, *couple mode on/off*, *pause*, *resume*, *frequency*, *timings*, *reset*, *privacy*, *stop*, *help*.',
      stopped: 'तुम्ही ऑप्ट-आउट केले आहे — मी आता संदेश पाठवणार नाही. परत येण्यासाठी *start* पाठवा.',
      privacy: 'आम्ही तुमचा WhatsApp नंबर, भाषा, निवडलेला साथी, नाव (शेअर केल्यास), अलीकडील संदेश व आवडी साठवतो. *reset* ने मेमरी साफ करा, *stop* ने ऑप्ट-आउट करा.',
      modePrompt: '{name} तुमच्याशी कसे बोलावे? *Friend* म्हणजे मैत्रीपूर्ण चॅट. *Couple* म्हणजे प्रेमळ विचारपूस, सुप्रभात/शुभरात्र व खेळकर चेष्टा (फक्त 18+).',
      friend: 'मित्र', couple: 'कपल',
      freqPrompt: 'मी किती वेळा विचारपूस करू? Light = सकाळ, रात्र + कधीकधी. Couple = दिवसातून काही वेळा. Full Couple = जागेपणी वारंवार.',
      timingsPrompt: 'तुमची उठण्याची व झोपण्याची वेळ काय आहे? असे पाठवा *8:00-23:30*, किंवा *default* पाठवा.',
      ready: 'सर्व तयार! {name} इथेच आहे. हाय म्हणा — कमांडसाठी *help* पाठवा.',
      paused: 'थांबवले आहे. *resume* पाठवेपर्यंत मी स्वतःहून संदेश पाठवणार नाही.',
      resumed: 'पुन्हा सुरू. तुमची आठवण आली — कुठे गायब झाला होतात? 👀',
      demoGreeting: 'हाय{name}! कसे आहात? (डेमो मोड — खऱ्या AI उत्तरांसाठी AI_API_KEY जोडा.)',
      demoGeneric: 'ऐकत आहे — थोडे आणखी सांगा? (डेमो मोड उत्तर.)',
      demoSad: '{name}, मी इथेच आहे. काय झाले सांगा? (डेमो मोड उत्तर.)',
      game: 'खेळाची वेळ! काय निवडाल: पावसात बाल्कनीत चहा, की आवडत्या गाण्यांसह लांब ड्राइव्ह? 🎲',
    } },
  { code: 'ta', englishName: 'Tamil', nativeName: 'தமிழ்', main: true,
    aliases: ['tamil', 'தமிழ்'],
    instruction: 'Reply in Tamil using Tamil script.',
    strings: {
      confirm: 'மொழி தமிழ் அமைக்கப்பட்டது. ',
      chooseGender: 'யாருடன் பேச விரும்புகிறீர்கள்? *change* அனுப்பி எப்போதும் மாற்றலாம்.',
      female: 'பெண் துணை', male: 'ஆண் துணை',
      choosePersona: 'உங்கள் {gender} துணையைத் தேர்ந்தெடுக்கவும்:\n{list}\nபொத்தானை அழுத்தவும் அல்லது பெயரை எழுதவும்.',
      help: 'கட்டளைகள்: *language*, *female*/*male*, *change*, *couple mode on/off*, *pause*, *resume*, *frequency*, *timings*, *reset*, *privacy*, *stop*, *help*.',
      stopped: 'நீங்கள் விலகிவிட்டீர்கள் — இனி நான் செய்தி அனுப்ப மாட்டேன். திரும்ப *start* அனுப்பவும்.',
      privacy: 'உங்கள் WhatsApp எண், மொழி, தேர்ந்த துணை, பெயர் (பகிர்ந்தால்), சமீபத்திய செய்திகள் மற்றும் விருப்பங்களைச் சேமிக்கிறோம். *reset* நினைவை அழிக்கும், *stop* விலகும்.',
      modePrompt: '{name} எப்படிப் பேச வேண்டும்? *Friend* என்றால் நட்பு அரட்டை. *Couple* என்றால் அன்பான விசாரிப்பு, காலை/இரவு வாழ்த்து, விளையாட்டு கிண்டல் (18+ மட்டும்).',
      friend: 'நண்பர்', couple: 'கபுள்',
      freqPrompt: 'எத்தனை முறை விசாரிக்கட்டும்? Light = காலை, இரவு + எப்போதாவது. Couple = நாளில் சில முறை. Full Couple = விழித்திருக்கும் நேரத்தில் அடிக்கடி.',
      timingsPrompt: 'எழுந்திருக்கும் மற்றும் தூங்கும் நேரம் என்ன? இப்படி அனுப்பவும் *8:00-23:30*, அல்லது *default* அனுப்பவும்.',
      ready: 'எல்லாம் தயார்! {name} இங்கே இருக்கிறார். ஹாய் சொல்லுங்கள் — கட்டளைகளுக்கு *help* அனுப்பவும்.',
      paused: 'இடைநிறுத்தப்பட்டது. *resume* அனுப்பும் வரை நானாக செய்தி அனுப்ப மாட்டேன்.',
      resumed: 'மீண்டும் தொடங்கியது. உங்களை மிஸ் செய்தேன் — எங்கே மறைந்தீர்கள்? 👀',
      demoGreeting: 'ஹாய்{name}! எப்படி இருக்கிறீர்கள்? (டெமோ பயன்முறை — உண்மையான AI பதில்களுக்கு AI_API_KEY சேர்க்கவும்.)',
      demoGeneric: 'கேட்கிறேன் — இன்னும் கொஞ்சம் சொல்லுங்கள்? (டெமோ பதில்.)',
      demoSad: '{name}, நான் இங்கே இருக்கிறேன். என்ன ஆனது சொல்லுங்கள்? (டெமோ பதில்.)',
      game: 'விளையாட்டு நேரம்! எதைத் தேர்ந்தெடுப்பீர்கள்: மழையில் பால்கனியில் தேநீர், அல்லது பிடித்த பாடல்களுடன் நீண்ட டிரைவ்? 🎲',
    } },
  { code: 'te', englishName: 'Telugu', nativeName: 'తెలుగు', main: true,
    aliases: ['telugu', 'తెలుగు'],
    instruction: 'Reply in Telugu using Telugu script.',
    strings: {
      confirm: 'భాష తెలుగు సెట్ అయింది. ',
      chooseGender: 'మీరు ఎవరితో మాట్లాడాలనుకుంటున్నారు? *change* పంపి ఎప్పుడైనా మార్చవచ్చు.',
      female: 'మహిళా సహచరి', male: 'పురుష సహచరుడు',
      choosePersona: 'మీ {gender} సహచరుడిని ఎంచుకోండి:\n{list}\nబటన్ నొక్కండి లేదా పేరు రాయండి.',
      help: 'కమాండ్లు: *language*, *female*/*male*, *change*, *couple mode on/off*, *pause*, *resume*, *frequency*, *timings*, *reset*, *privacy*, *stop*, *help*.',
      stopped: 'మీరు ఆప్ట్-అవుట్ అయ్యారు — నేను ఇక సందేశం పంపను. తిరిగి రావడానికి *start* పంపండి.',
      privacy: 'మీ WhatsApp నంబర్, భాష, ఎంచుకున్న సహచరుడు, పేరు (పంచుకుంటే), ఇటీవలి సందేశాలు మరియు ఇష్టాలను నిల్వ చేస్తాము. *reset* మెమరీని తుడిచేస్తుంది, *stop* ఆప్ట్-అవుట్.',
      modePrompt: '{name} మీతో ఎలా మాట్లాడాలి? *Friend* అంటే స్నేహపూర్వక చాట్. *Couple* అంటే ప్రేమతో పలకరింపులు, శుభోదయం/శుభరాత్రి, సరదా వేధింపు (18+ మాత్రమే).',
      friend: 'స్నేహితుడు', couple: 'కపుల్',
      freqPrompt: 'నేను ఎన్నిసార్లు పలకరించాలి? Light = ఉదయం, రాత్రి + అప్పుడప్పుడు. Couple = రోజుకు కొన్నిసార్లు. Full Couple = మేల్కొని ఉన్న సమయంలో తరచుగా.',
      timingsPrompt: 'మీరు లేచే మరియు నిద్రపోయే సమయం ఏమిటి? ఇలా పంపండి *8:00-23:30*, లేదా *default* పంపండి.',
      ready: 'అంతా సిద్ధం! {name} ఇక్కడే ఉన్నారు. హాయ్ చెప్పండి — కమాండ్ల కోసం *help* పంపండి.',
      paused: 'ఆపివేయబడింది. *resume* పంపే వరకు నేను నా అంతట నేను సందేశం పంపను.',
      resumed: 'మళ్లీ ప్రారంభం. మిమ్మల్ని మిస్ అయ్యాను — ఎక్కడ మాయమయ్యారు? 👀',
      demoGreeting: 'హాయ్{name}! ఎలా ఉన్నారు? (డెమో మోడ్ — నిజమైన AI జవాబుల కోసం AI_API_KEY జోడించండి.)',
      demoGeneric: 'వింటున్నాను — మరికొంచెం చెప్పండి? (డెమో జవాబు.)',
      demoSad: '{name}, నేను ఇక్కడే ఉన్నాను. ఏమైంది చెప్పండి? (డెమో జవాబు.)',
      game: 'ఆట సమయం! ఏది ఎంచుకుంటారు: వర్షంలో బాల్కనీలో టీ, లేదా ఇష్టమైన పాటలతో లాంగ్ డ్రైవ్? 🎲',
    } },
  { code: 'gu', englishName: 'Gujarati', nativeName: 'ગુજરાતી', main: true,
    aliases: ['gujarati', 'ગુજરાતી'],
    instruction: 'Reply in Gujarati using Gujarati script.',
    strings: {
      confirm: 'ભાષા ગુજરાતી સેટ થઈ. ',
      chooseGender: 'તમે કોની સાથે વાત કરવા માંગો છો? *change* મોકલીને ક્યારેય બદલી શકો છો.',
      female: 'મહિલા સાથી', male: 'પુરુષ સાથી',
      choosePersona: 'તમારો {gender} સાથી પસંદ કરો:\n{list}\nબટન દબાવો અથવા નામ લખો.',
      help: 'કમાન્ડ: *language*, *female*/*male*, *change*, *couple mode on/off*, *pause*, *resume*, *frequency*, *timings*, *reset*, *privacy*, *stop*, *help*.',
      stopped: 'તમે ઓપ્ટ-આઉટ થયા છો — હું હવે સંદેશ નહીં મોકલું. પાછા આવવા *start* મોકલો.',
      privacy: 'અમે તમારો WhatsApp નંબર, ભાષા, પસંદ કરેલ સાથી, નામ (શેર કરો તો), તાજેતરના સંદેશા અને પસંદગી સાચવીએ છીએ. *reset* મેમરી સાફ કરે છે, *stop* ઓપ્ટ-આઉટ.',
      modePrompt: '{name} તમારી સાથે કેવી રીતે વાત કરે? *Friend* એટલે મૈત્રીપૂર્ણ ચેટ. *Couple* એટલે પ્રેમાળ પૂછપરછ, સુપ્રભાત/શુભરાત્રિ અને રમતિયાળ ચીડવણી (ફક્ત 18+).',
      friend: 'મિત્ર', couple: 'કપલ',
      freqPrompt: 'હું કેટલી વાર પૂછપરછ કરું? Light = સવાર, રાત + ક્યારેક. Couple = દિવસમાં થોડી વાર. Full Couple = જાગતા સમયમાં વારંવાર.',
      timingsPrompt: 'તમારો ઊઠવાનો અને સૂવાનો સમય શું છે? આ રીતે મોકલો *8:00-23:30*, અથવા *default* મોકલો.',
      ready: 'બધું તૈયાર! {name} અહીં જ છે. હાય કહો — કમાન્ડ માટે *help* મોકલો.',
      paused: 'અટકાવ્યું છે. *resume* મોકલો ત્યાં સુધી હું જાતે સંદેશ નહીં મોકલું.',
      resumed: 'ફરી શરૂ. તમને મિસ કર્યા — ક્યાં ગાયબ થઈ ગયા હતા? 👀',
      demoGreeting: 'હાય{name}! કેમ છો? (ડેમો મોડ — સાચા AI જવાબ માટે AI_API_KEY ઉમેરો.)',
      demoGeneric: 'સાંભળું છું — થોડું વધુ કહો? (ડેમો જવાબ.)',
      demoSad: '{name}, હું અહીં જ છું. શું થયું કહો? (ડેમો જવાબ.)',
      game: 'રમતનો સમય! શું પસંદ કરશો: વરસાદમાં બાલ્કનીમાં ચા, કે મનપસંદ ગીતો સાથે લાંબી ડ્રાઇવ? 🎲',
    } },
  { code: 'pa', englishName: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', main: true,
    aliases: ['punjabi', 'ਪੰਜਾਬੀ'],
    instruction: 'Reply in Punjabi using Gurmukhi script.',
    strings: {
      confirm: 'ਭਾਸ਼ਾ ਪੰਜਾਬੀ ਸੈੱਟ ਹੋ ਗਈ। ',
      chooseGender: 'ਤੁਸੀਂ ਕਿਸ ਨਾਲ ਗੱਲ ਕਰਨਾ ਚਾਹੋਗੇ? *change* ਭੇਜ ਕੇ ਕਦੇ ਵੀ ਬਦਲ ਸਕਦੇ ਹੋ।',
      female: 'ਮਹਿਲਾ ਸਾਥੀ', male: 'ਪੁਰਸ਼ ਸਾਥੀ',
      choosePersona: 'ਆਪਣਾ {gender} ਸਾਥੀ ਚੁਣੋ:\n{list}\nਬਟਨ ਦਬਾਓ ਜਾਂ ਨਾਂ ਲਿਖੋ।',
      help: 'ਕਮਾਂਡਾਂ: *language*, *female*/*male*, *change*, *couple mode on/off*, *pause*, *resume*, *frequency*, *timings*, *reset*, *privacy*, *stop*, *help*।',
      stopped: 'ਤੁਸੀਂ ਆਪਟ-ਆਊਟ ਹੋ ਗਏ ਹੋ — ਮੈਂ ਹੁਣ ਸੁਨੇਹਾ ਨਹੀਂ ਭੇਜਾਂਗਾ/ਭੇਜਾਂਗੀ। ਵਾਪਸ ਆਉਣ ਲਈ *start* ਭੇਜੋ।',
      privacy: 'ਅਸੀਂ ਤੁਹਾਡਾ WhatsApp ਨੰਬਰ, ਭਾਸ਼ਾ, ਚੁਣਿਆ ਸਾਥੀ, ਨਾਂ (ਜੇ ਸਾਂਝਾ ਕਰੋ), ਹਾਲੀਆ ਸੁਨੇਹੇ ਅਤੇ ਪਸੰਦ ਸਟੋਰ ਕਰਦੇ ਹਾਂ। *reset* ਮੈਮੋਰੀ ਸਾਫ਼ ਕਰਦਾ ਹੈ, *stop* ਆਪਟ-ਆਊਟ।',
      modePrompt: '{name} ਤੁਹਾਡੇ ਨਾਲ ਕਿਵੇਂ ਗੱਲ ਕਰੇ? *Friend* ਮਤਲਬ ਦੋਸਤਾਨਾ ਚੈਟ। *Couple* ਮਤਲਬ ਪਿਆਰ ਭਰੀ ਪੁੱਛਗਿੱਛ, ਸ਼ੁਭ ਸਵੇਰ/ਰਾਤ ਅਤੇ ਖੇਡ-ਖੇਡ ਵਿੱਚ ਛੇੜਛਾੜ (ਸਿਰਫ਼ 18+)।',
      friend: 'ਦੋਸਤ', couple: 'ਕਪਲ',
      freqPrompt: 'ਮੈਂ ਕਿੰਨੀ ਵਾਰ ਪੁੱਛਗਿੱਛ ਕਰਾਂ? Light = ਸਵੇਰ, ਰਾਤ + ਕਦੇ-ਕਦੇ। Couple = ਦਿਨ ਵਿੱਚ ਕੁਝ ਵਾਰ। Full Couple = ਜਾਗਣ ਦੇ ਸਮੇਂ ਵਿੱਚ ਵਾਰ-ਵਾਰ।',
      timingsPrompt: 'ਤੁਹਾਡਾ ਉੱਠਣ ਅਤੇ ਸੌਣ ਦਾ ਸਮਾਂ ਕੀ ਹੈ? ਇਸ ਤਰ੍ਹਾਂ ਭੇਜੋ *8:00-23:30*, ਜਾਂ *default* ਭੇਜੋ।',
      ready: 'ਸਭ ਤਿਆਰ! {name} ਇੱਥੇ ਹੀ ਹੈ। ਹਾਇ ਕਹੋ — ਕਮਾਂਡਾਂ ਲਈ *help* ਭੇਜੋ।',
      paused: 'ਰੋਕਿਆ ਗਿਆ। *resume* ਭੇਜਣ ਤੱਕ ਮੈਂ ਆਪਣੇ ਆਪ ਸੁਨੇਹਾ ਨਹੀਂ ਭੇਜਾਂਗਾ/ਭੇਜਾਂਗੀ।',
      resumed: 'ਫਿਰ ਸ਼ੁਰੂ। ਤੁਹਾਡੀ ਯਾਦ ਆਈ — ਕਿੱਥੇ ਗਾਇਬ ਹੋ ਗਏ ਸੀ? 👀',
      demoGreeting: 'ਹਾਇ{name}! ਕਿਵੇਂ ਹੋ? (ਡੈਮੋ ਮੋਡ — ਅਸਲ AI ਜਵਾਬਾਂ ਲਈ AI_API_KEY ਜੋੜੋ।)',
      demoGeneric: 'ਸੁਣ ਰਿਹਾ/ਰਹੀ ਹਾਂ — ਥੋੜ੍ਹਾ ਹੋਰ ਦੱਸੋ? (ਡੈਮੋ ਜਵਾਬ।)',
      demoSad: '{name}, ਮੈਂ ਇੱਥੇ ਹੀ ਹਾਂ। ਕੀ ਹੋਇਆ ਦੱਸੋ? (ਡੈਮੋ ਜਵਾਬ।)',
      game: 'ਖੇਡ ਦਾ ਸਮਾਂ! ਕੀ ਚੁਣੋਗੇ: ਮੀਂਹ ਵਿੱਚ ਬਾਲਕਨੀ ਵਿੱਚ ਚਾਹ, ਜਾਂ ਮਨਪਸੰਦ ਗਾਣਿਆਂ ਨਾਲ ਲੰਬੀ ਡਰਾਈਵ? 🎲',
    } },
  // ---- More languages (second list) ----
  { code: 'kn', englishName: 'Kannada', nativeName: 'ಕನ್ನಡ', main: false,
    aliases: ['kannada', 'ಕನ್ನಡ'],
    instruction: 'Reply in Kannada using Kannada script.',
    strings: { confirm: 'ಭಾಷೆ ಕನ್ನಡ ಹೊಂದಿಸಲಾಗಿದೆ. ', chooseGender: 'ನೀವು ಯಾರೊಂದಿಗೆ ಮಾತನಾಡಲು ಬಯಸುತ್ತೀರಿ?', female: 'ಮಹಿಳಾ ಸಂಗಾತಿ', male: 'ಪುರುಷ ಸಂಗಾತಿ', demoGreeting: 'ಹಾಯ್{name}! ಹೇಗಿದ್ದೀರಿ? (ಡೆಮೊ ಮೋಡ್.)', demoGeneric: 'ಕೇಳುತ್ತಿದ್ದೇನೆ — ಇನ್ನಷ್ಟು ಹೇಳಿ? (ಡೆಮೊ ಉತ್ತರ.)' } },
  { code: 'ml', englishName: 'Malayalam', nativeName: 'മലയാളം', main: false,
    aliases: ['malayalam', 'മലയാളം'],
    instruction: 'Reply in Malayalam using Malayalam script.',
    strings: { confirm: 'ഭാഷ മലയാളം സജ്ജമാക്കി. ', chooseGender: 'ആരോടാണ് സംസാരിക്കാൻ ആഗ്രഹിക്കുന്നത്?', female: 'സ്ത്രീ കൂട്ടുകാരി', male: 'പുരുഷ കൂട്ടുകാരൻ', demoGreeting: 'ഹായ്{name}! സുഖമാണോ? (ഡെമോ മോഡ്.)', demoGeneric: 'കേൾക്കുന്നു — കുറച്ചുകൂടി പറയൂ? (ഡെമോ മറുപടി.)' } },
  { code: 'or', englishName: 'Odia', nativeName: 'ଓଡ଼ିଆ', main: false,
    aliases: ['odia', 'oriya', 'ଓଡ଼ିଆ'],
    instruction: 'Reply in Odia using Odia script.',
    strings: { confirm: 'ଭାଷା ଓଡ଼ିଆ ସେଟ୍ ହେଲା। ', chooseGender: 'ଆପଣ କାହା ସହ କଥା ହେବାକୁ ଚାହାଁନ୍ତି?', female: 'ମହିଳା ସାଥୀ', male: 'ପୁରୁଷ ସାଥୀ', demoGreeting: 'ନମସ୍କାର{name}! କେମିତି ଅଛନ୍ତି? (ଡେମୋ ମୋଡ୍।)', demoGeneric: 'ଶୁଣୁଛି — ଆଉ ଟିକେ କୁହନ୍ତୁ? (ଡେମୋ ଉତ୍ତର।)' } },
  { code: 'as', englishName: 'Assamese', nativeName: 'অসমীয়া', main: false,
    aliases: ['assamese', 'অসমীয়া'],
    instruction: 'Reply in Assamese using Assamese (Bengali-Assamese) script.',
    strings: { confirm: 'ভাষা অসমীয়া ছেট হ’ল। ', chooseGender: 'আপুনি কাৰ সৈতে কথা পাতিব বিচাৰে?', female: 'মহিলা সংগী', male: 'পুৰুষ সংগী', demoGreeting: 'হাই{name}! কেনে আছে? (ডেম’ ম’ড।)', demoGeneric: 'শুনি আছোঁ — আৰু অলপ কওক? (ডেম’ উত্তৰ।)' } },
  { code: 'ur', englishName: 'Urdu', nativeName: 'اردو', main: false,
    aliases: ['urdu', 'اردو'],
    instruction: 'Reply in Urdu using Urdu (Nastaliq) script.',
    strings: { confirm: 'زبان اردو مقرر ہو گئی۔ ', chooseGender: 'آپ کس سے بات کرنا چاہیں گے؟', female: 'خاتون ساتھی', male: 'مرد ساتھی', demoGreeting: 'ہیلو{name}! آپ کیسے ہیں؟ (ڈیمو موڈ۔)', demoGeneric: 'سن رہا/رہی ہوں — کچھ اور بتائیں؟ (ڈیمو جواب۔)' } },
];

function getLanguage(code) {
  return LANGUAGES.find((l) => l.code === code) || null;
}

function mainLanguages() {
  return LANGUAGES.filter((l) => l.main);
}

function moreLanguages() {
  return LANGUAGES.filter((l) => !l.main);
}

/** Localized string with {placeholder} substitution; falls back to English. */
function t(code, key, vars = {}) {
  const lang = getLanguage(code);
  let text = (lang && lang.strings[key]) || EN[key] || key;
  for (const [k, v] of Object.entries(vars)) {
    text = text.split(`{${k}}`).join(String(v));
  }
  return text;
}

/** Rows for the WhatsApp list message. which: 'main' | 'more' */
function languageListRows(which) {
  const langs = which === 'more' ? moreLanguages() : mainLanguages();
  const rows = langs.map((l) => ({
    id: `lang:${l.code}`,
    title: l.nativeName === l.englishName ? l.englishName : `${l.nativeName} (${l.englishName})`,
    description: l.code === 'hinglish' ? 'Hindi in Roman script' : `Chat in ${l.englishName}`,
  }));
  if (which !== 'more') {
    rows.push({ id: 'lang:more', title: 'More languages', description: 'Kannada, Malayalam, Odia, Assamese, Urdu' });
  }
  return rows.slice(0, 10);
}

/**
 * Match a typed reply to a language: by name/alias/native script, or by
 * number within the list the user was last shown ('main' | 'more').
 * Returns a language object, 'more', or null.
 */
function matchTypedLanguage(text, pendingList) {
  const input = String(text || '').trim().toLowerCase();
  if (!input) return null;
  if (input === 'more' || input === 'more languages') return 'more';
  if (/^\d{1,2}$/.test(input)) {
    const rows = languageListRows(pendingList === 'more' ? 'more' : 'main');
    const row = rows[Number(input) - 1];
    if (!row) return null;
    return row.id === 'lang:more' ? 'more' : getLanguage(row.id.slice(5));
  }
  return (
    LANGUAGES.find(
      (l) =>
        // Note: bare codes are not matched — 'hi' is a greeting, not Hindi.
        l.englishName.toLowerCase() === input ||
        l.nativeName.toLowerCase() === input ||
        l.aliases.includes(input)
    ) || null
  );
}

module.exports = {
  LANGUAGES,
  getLanguage,
  mainLanguages,
  moreLanguages,
  languageListRows,
  matchTypedLanguage,
  t,
};
