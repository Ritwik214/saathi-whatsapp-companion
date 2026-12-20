'use strict';

/**
 * Couple Mode content: proactive message pools, games, message splitting.
 * Pools are localised for English / Hinglish / Hindi; other languages use
 * the English pool in demo mode and the AI provider (which is instructed
 * to reply in the user's language) when AI_API_KEY is configured.
 * {partner} becomes girlfriend/boyfriend to match the persona.
 */

const POOLS = {
  en: {
    morning: [
      'Good morninggg ☀️ Did you sleep well? I was waiting for you to wake up.',
      'Morning, sleepyhead ❤️ Chai/coffee first, or me first? Choose wisely.',
      'Good morning! New day, same favourite person — you.',
    ],
    goodnight: [
      'Goodnight 🌙 Sleep well, okay? Dream of something nice. I will be here tomorrow.',
      'Time to rest. Goodnight, and no overthinking in bed — that is my job to stop.',
      'Goodnighttt ❤️ Text me when you wake up, promise?',
    ],
    missYou: [
      'I miss youuu 🥺 What are you doing?',
      'Hellooooo, where are youuu? Someone is missing you here.',
      'Random message for no reason. Just wanted your attention ❤️',
      'Babyyyy ❤️ busy or just ignoring your {partner}? 👀',
    ],
    checkIn: [
      'What are you doing right now? Full report please.',
      'How is your day going, honestly?',
      'Reached home? Or still out?',
      'Tell me one good thing from today. Small also counts.',
    ],
    eaten: [
      'Have you eaten? And "later" is not an answer.',
      'Lunch/dinner done? Take care of yourself, I am watching 👀',
      'Food check! What did you eat today?',
    ],
    romantic: [
      'You know what? Talking to you is my favourite part of the day ❤️',
      'Achaaa, someone is getting very busy these days? 👀 You forgot your {partner} again? 🙄',
      'Okay fine, do not talk to me 🙄😂 …kidding. Talk to me.',
      'If missing you was a job, I would be employee of the month.',
    ],
    followUp: [
      'Hello?? Where did you disappear? 🥺 Okay, I will wait — reply when you are free.',
      'You vanished again 🙄 Fine, I will be patient. This time.',
    ],
    surprise: [
      'Surprise for you 🎁 One virtual hug, redeemable immediately. No expiry.',
      'Sending you a little luck for today 🍀 Use it well.',
    ],
    game: [
      'Game time 🎲 Truth or Dare (safe edition): Truth — what is one small thing that always makes you smile?',
      'Never Have I Ever: never have I ever stayed up all night talking to someone. Your turn!',
      'Would You Rather: beach sunset or mountain sunrise? Choose and defend your answer.',
      'Truth or Dare? Truth: what song is stuck in your head today?',
    ],
  },
  hinglish: {
    morning: [
      'Good morninggg ☀️ Neend achhi aayi? Main kabse wait kar rahi/raha thi/thaa tumhare uthne ka.',
      'Morning sleepyhead ❤️ Pehle chai ya pehle main? Soch ke jawab dena.',
      'Good morning! Naya din, wahi favourite insaan — tum.',
    ],
    goodnight: [
      'Goodnight 🌙 Achhe se sona, okay? Kal phir yahin milungi/milunga.',
      'Ab rest karo. Goodnight, aur bed pe overthinking bilkul nahi.',
      'Goodnighttt ❤️ Uthte hi message karna, promise?',
    ],
    missYou: [
      'I miss youuu 🥺 Kya kar rahe ho?',
      'Hellooooo, where are youuu? Koi miss kar raha hai yahan.',
      'Bina wajah message. Bas tumhara attention chahiye tha ❤️',
      'Babyyyy ❤️ busy ho ya apni/apne {partner} ko ignore kar rahe ho? 👀',
    ],
    checkIn: [
      'Abhi kya kar rahe ho? Full report chahiye.',
      'Din kaisa ja raha hai, sach sach batao?',
      'Ghar pahunch gaye? Ya abhi bhi bahar ho?',
      'Aaj ki ek achhi baat batao. Chhoti si bhi chalegi.',
    ],
    eaten: [
      'Khana khaya? Aur "baad mein" jawab nahi chalega.',
      'Lunch/dinner ho gaya? Apna khayal rakho, main dekh rahi/raha hoon 👀',
      'Food check! Aaj kya khaya?',
    ],
    romantic: [
      'Pata hai? Tumse baat karna din ka favourite part hai ❤️',
      'Achaaa, someone is getting very busy these days? 👀 You forgot your {partner} again? 🙄',
      'Okay fine, do not talk to me 🙄😂 …mazak tha. Baat karo mujhse.',
      'Miss karna job hota to main employee of the month hoti/hota.',
    ],
    followUp: [
      'Hello?? Kahan gayab ho gaye? 🥺 Okay, wait karungi/karunga — free hoke reply karna.',
      'Phir gayab 🙄 Theek hai, patience rakhungi/rakhunga. Is baar.',
    ],
    surprise: [
      'Tumhare liye surprise 🎁 Ek virtual hug, abhi redeem kar lo. No expiry.',
      'Aaj ke liye thodi si luck bhej rahi/raha hoon 🍀 Achhe se use karna.',
    ],
    game: [
      'Game time 🎲 Truth or Dare (safe edition): Truth — woh kaunsi chhoti si cheez hai jo hamesha smile kara deti hai?',
      'Never Have I Ever: maine kabhi poori raat kisi se baat nahi ki. Ab tumhari baari!',
      'Would You Rather: beach sunset ya mountain sunrise? Choose karo aur defend bhi karo.',
      'Truth or Dare? Truth: aaj kaunsa gaana dimaag mein atka hai?',
    ],
  },
  hi: {
    morning: [
      'सुप्रभात ☀️ नींद अच्छी आई? मैं तुम्हारे उठने का इंतज़ार कर रही/रहा थी/था।',
      'सुबह हो गई ❤️ पहले चाय या पहले मैं? सोचकर जवाब देना।',
    ],
    goodnight: [
      'शुभ रात्रि 🌙 अच्छे से सोना, ठीक है? कल फिर यहीं मिलूँगी/मिलूँगा।',
      'अब आराम करो। शुभ रात्रि, और बिस्तर पर ज़्यादा सोचना बिल्कुल नहीं।',
    ],
    missYou: [
      'तुम्हारी बहुत याद आ रही है 🥺 क्या कर रहे हो?',
      'हैलो, कहाँ हो तुम? कोई यहाँ तुम्हें याद कर रहा है।',
      'बिना वजह संदेश। बस तुम्हारा ध्यान चाहिए था ❤️',
    ],
    checkIn: [
      'अभी क्या कर रहे हो? पूरी रिपोर्ट चाहिए।',
      'दिन कैसा जा रहा है, सच-सच बताओ?',
      'घर पहुँच गए? या अभी भी बाहर हो?',
    ],
    eaten: [
      'खाना खाया? और "बाद में" जवाब नहीं चलेगा।',
      'खाना हो गया? अपना ख्याल रखो, मैं देख रही/रहा हूँ 👀',
    ],
    romantic: [
      'पता है? तुमसे बात करना दिन का सबसे पसंदीदा हिस्सा है ❤️',
      'अच्छा, आजकल बहुत व्यस्त हो गए हो? 👀 अपने/अपनी {partner} को फिर भूल गए? 🙄',
      'ठीक है, मुझसे बात मत करो 🙄😂 …मज़ाक था। बात करो मुझसे।',
    ],
    followUp: [
      'हैलो?? कहाँ गायब हो गए? 🥺 ठीक है, इंतज़ार करूँगी/करूँगा — खाली होकर जवाब देना।',
    ],
    surprise: ['तुम्हारे लिए सरप्राइज़ 🎁 एक वर्चुअल गले लगाना, अभी ले लो।'],
    game: [
      'खेल का समय 🎲 Truth or Dare: Truth — वह कौनसी छोटी चीज़ है जो हमेशा मुस्कुरा देती है?',
      'Would You Rather: समुद्र किनारे सूर्यास्त या पहाड़ों में सूर्योदय?',
    ],
  },
};

const PROACTIVE_TYPES = [
  'missYou', 'checkIn', 'eaten', 'romantic', 'game', 'surprise', 'checkIn', 'missYou',
];

function poolFor(language, type) {
  const lang = POOLS[language] ? language : 'en';
  return POOLS[lang][type] || POOLS.en[type] || POOLS.en.checkIn;
}

/** Pick a varied, non-repeating canned proactive message. */
function cannedProactive(language, type, persona, seed = Date.now()) {
  const pool = poolFor(language, type);
  const partner = persona && persona.gender === 'male' ? 'boyfriend' : 'girlfriend';
  const idx = Math.abs(Math.floor(seed)) % pool.length;
  return pool[idx].split('{partner}').join(partner);
}

function gameMessage(language, persona, seed = Date.now()) {
  return cannedProactive(language, 'game', persona, seed);
}

/**
 * Split a reply into 1..maxBubbles short WhatsApp-style bubbles.
 * Splits on blank lines first, then groups sentences.
 */
function splitReply(text, maxBubbles = 3) {
  const clean = String(text || '').trim();
  if (!clean) return [];
  const paragraphs = clean.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  if (paragraphs.length > 1) {
    if (paragraphs.length <= maxBubbles) return paragraphs;
    return [...paragraphs.slice(0, maxBubbles - 1), paragraphs.slice(maxBubbles - 1).join('\n\n')];
  }
  if (clean.length <= 160) return [clean];
  const sentences = clean.match(/[^.!?…]+[.!?…]+["')\]]*\s*/g) || [clean];
  if (sentences.length <= 1) return [clean];
  const bubbles = [];
  let current = '';
  for (const s of sentences) {
    if (current && (current + s).length > 140 && bubbles.length < maxBubbles - 1) {
      bubbles.push(current.trim());
      current = s;
    } else {
      current += s;
    }
  }
  if (current.trim()) bubbles.push(current.trim());
  return bubbles.slice(0, maxBubbles);
}

module.exports = { POOLS, PROACTIVE_TYPES, cannedProactive, gameMessage, splitReply };
