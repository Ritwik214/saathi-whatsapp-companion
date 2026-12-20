'use strict';

const { PERSONAS, getPersona, personasByGender } = require('./personas');
const { languageListRows, matchTypedLanguage, getLanguage, t } = require('./languages');
const { generateReply, extractMemory } = require('./ai');
const { splitReply, gameMessage } = require('./couple');
const { maskPhone } = require('./config');

const MEDIA_ACK = {
  image: "Got your image — I can't view photos yet in this version, but tell me about it?",
  audio: "Got your voice note — I can't listen to audio yet in this version. Type it for me?",
  voice: "Got your voice note — I can't listen to audio yet in this version. Type it for me?",
  document: "Got your document — I can't open files yet in this version. What's in it?",
  sticker: 'Haha, sticker received. Mood samajh gaya/gayi — ab batao, kya chal raha hai?',
  location: 'Location received. (Please avoid sharing precise location with any chatbot, including me.)',
  video: "Got your video — I can't watch videos yet in this version. Tell me about it?",
  contacts: "Contact card received. I won't message them — that's yours to share.",
};

function normalizeUser(user, config) {
  user.memory = user.memory || { likes: [], facts: [] };
  user.preferences = user.preferences || {};
  user.history = user.history || [];
  user.couple = Object.assign(
    {
      frequency: null, wakeTime: '08:00', sleepTime: '23:30',
      timezone: config.couple.defaultTimezone, paused: false,
      lastProactiveAt: null, lastProactiveType: null, nextProactiveAt: null,
      unansweredCount: 0, proactiveDate: null, proactiveCountToday: 0,
      sentMorningOn: null, sentGoodnightOn: null, followUpSent: false,
    },
    user.couple || {}
  );
  if (!user.couple.timezone) user.couple.timezone = config.couple.defaultTimezone;
  if (!user.onboardingStage) {
    user.onboardingStage = user.personaId ? 'done' : user.language ? 'gender' : 'language';
  }
  return user;
}

function genderButtons(lang) {
  return [
    { id: 'choose:female', title: t(lang, 'female') },
    { id: 'choose:male', title: t(lang, 'male') },
  ];
}

function parseTimings(text) {
  const m = String(text).match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*[-–to]+\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  if (!m) return null;
  const conv = (h, min, ap) => {
    let hour = Number(h);
    if (ap) {
      if (/pm/i.test(ap) && hour < 12) hour += 12;
      if (/am/i.test(ap) && hour === 12) hour = 0;
    }
    if (hour > 23) return null;
    return `${String(hour).padStart(2, '0')}:${String(Number(min || 0)).padStart(2, '0')}`;
  };
  const wake = conv(m[1], m[2], m[3]);
  const sleep = conv(m[4], m[5], m[6]);
  return wake && sleep ? { wake, sleep } : null;
}

/**
 * Handle one normalised incoming message (see parseWebhookPayload).
 * Onboarding state machine:
 *   language → 18+ confirm → male/female → persona → friend/couple
 *   → frequency (couple only) → wake/sleep times (couple only) → done
 * State is persisted per user, so onboarding resumes after restarts and
 * random text mid-onboarding simply re-prompts the current step.
 */
async function handleMessage(msg, deps) {
  const { store, client, config } = deps;
  const now = deps.now ? deps.now() : Date.now();
  const sleep = deps.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
  const from = msg.from;
  if (!from) return { action: 'ignored', reason: 'no_sender' };
  if (store.hasSeenMessage(msg.id)) return { action: 'ignored', reason: 'duplicate' };
  await store.markMessageSeen(msg.id);
  await store.recordMessage(new Date(now).toISOString().slice(0, 10));

  let user = normalizeUser(store.getUser(from) || store.createUser(from, msg.profileName), config);
  if (msg.profileName && !user.profileName) user.profileName = msg.profileName;
  user.lastInteractionAt = new Date(now).toISOString();
  user.lastUserMessageAt = new Date(now).toISOString();
  // Any user reply resets proactive unanswered backoff.
  user.couple.unansweredCount = 0;
  user.couple.followUpSent = false;

  const rawText = (msg.text || '').trim();
  const command = rawText.toLowerCase().replace(/^[!/.]/, '').trim();
  const buttonId = msg.buttonId || '';
  const lang = () => user.language || 'en';
  const save = () => store.saveUser(user);
  const reply = async (text) => {
    await save();
    await client.sendText(from, text);
    return { action: 'replied', text };
  };

  async function sendLanguageList(which, intro) {
    user.pendingLanguageList = which;
    await save();
    await client.sendList(
      from,
      intro ||
        `Welcome to ${config.appName}! 🌍\nChoose your language / अपनी भाषा चुनें — ` +
          'you can also type the language name or number. Send *privacy* for what we store, *stop* to opt out.',
      'Choose language',
      languageListRows(which),
      which === 'more' ? 'More languages' : 'Languages'
    );
    return { action: 'choose_language', list: which };
  }

  async function promptAge(prefix = '') {
    user.onboardingStage = 'age';
    await save();
    await client.sendButtons(
      from,
      prefix + 'One quick check: this AI companion service is for adults only. Are you 18 or older?',
      [
        { id: 'age:yes', title: 'I am 18+' },
        { id: 'age:no', title: 'Under 18' },
      ]
    );
    return { action: 'choose_age' };
  }

  async function promptGender(prefix = '') {
    user.onboardingStage = 'gender';
    await save();
    await client.sendButtons(from, prefix + t(lang(), 'chooseGender'), genderButtons(lang()));
    return { action: 'choose_gender' };
  }

  async function promptPersona(gender) {
    user.pendingGender = gender;
    user.onboardingStage = 'persona';
    await save();
    const list = personasByGender(gender)
      .map((p) => `• *${p.name}* — ${p.tagline}`)
      .join('\n');
    await client.sendButtons(
      from,
      t(lang(), 'choosePersona', { gender, list }),
      personasByGender(gender).map((p) => ({ id: `persona:${p.id}`, title: p.name }))
    );
    return { action: 'choose_persona', gender };
  }

  async function promptMode(persona) {
    user.onboardingStage = 'mode';
    await save();
    await client.sendButtons(from, t(lang(), 'modePrompt', { name: persona.name }), [
      { id: 'mode:friend', title: t(lang(), 'friend') },
      { id: 'mode:couple', title: t(lang(), 'couple') },
    ]);
    return { action: 'choose_mode' };
  }

  async function promptFrequency() {
    user.onboardingStage = 'frequency';
    await save();
    const freeNote = config.freeMode
      ? '\n\n(Free Mode is on to keep this service ₹0, so check-ins are capped — Light is recommended. Replies to your messages always come first.)'
      : '';
    await client.sendButtons(from, t(lang(), 'freqPrompt') + freeNote, [
      { id: 'freq:light', title: 'Light' },
      { id: 'freq:couple', title: 'Couple' },
      { id: 'freq:full', title: 'Full Couple' },
    ]);
    return { action: 'choose_frequency' };
  }

  async function finishOnboarding() {
    user.onboardingStage = 'done';
    const persona = getPersona(user.personaId);
    await save();
    if (config.freeMode) {
      // One combined message instead of two — every send counts in Free Mode.
      return reply(`${persona.greeting}\n\n${t(lang(), 'ready', { name: persona.name })}`);
    }
    await client.sendText(from, persona.greeting);
    return reply(t(lang(), 'ready', { name: persona.name }));
  }

  /* ---- Under-age block ------------------------------------------- */
  if (user.underAge && command !== 'delete my data' && command !== 'confirm delete') {
    await save();
    return { action: 'ignored', reason: 'under_age' };
  }

  /* ---- Opt-out state ---------------------------------------------- */
  if (user.optedOut && !['start', 'resume', 'help', 'delete my data', 'confirm delete'].includes(command)) {
    await save();
    return { action: 'ignored', reason: 'opted_out' };
  }

  /* ---- Global commands -------------------------------------------- */
  if (command === 'stop' || command === 'unsubscribe') {
    user.optedOut = true;
    return reply(t(lang(), 'stopped'));
  }
  if (command === 'help') {
    const freeNote = config.freeMode
      ? '\n\nFree Mode: this service runs at ₹0, so monthly messages and check-ins are capped (Light frequency recommended). If replies pause near month-end, they resume on the 1st.'
      : '';
    return reply(t(lang(), 'help') + freeNote);
  }
  if (command === 'privacy') return reply(t(lang(), 'privacy'));
  if (command === 'my data') {
    const persona = getPersona(user.personaId);
    return reply(
      [
        'Here is what we store about you:',
        `• Number: ${maskPhone(user.id)}`,
        `• Language: ${user.language || 'not chosen'}`,
        `• Companion: ${persona ? persona.name : 'not chosen'} (${user.mode || 'mode not chosen'})`,
        `• Name: ${user.sharedName || user.profileName || 'not shared'}`,
        `• Likes remembered: ${(user.memory.likes || []).join(', ') || 'none'}`,
        `• Recent messages kept: ${(user.history || []).length}`,
        `• Couple check-ins: ${user.couple.frequency || 'off'}, ${user.couple.wakeTime}-${user.couple.sleepTime} ${user.couple.timezone}`,
        'Send *reset* to clear memory, or *delete my data* to erase everything.',
      ].join('\n')
    );
  }
  if (command === 'delete my data') {
    user.pendingDelete = true;
    return reply('This will permanently delete your companion, memory and preferences. Send *confirm delete* to confirm, or anything else to cancel.');
  }
  if (command === 'confirm delete' && user.pendingDelete) {
    await store.deleteUser(from);
    await client.sendText(from, 'Deleted. All your data has been erased. Send *start* if you ever want to begin again. Take care!');
    return { action: 'deleted' };
  }
  if (user.pendingDelete) user.pendingDelete = false;

  if (command === 'reset') {
    const keepLanguage = user.language;
    const fresh = normalizeUser(store.createUser(from, user.profileName), config);
    fresh.language = keepLanguage;
    fresh.ageConfirmed = user.ageConfirmed;
    fresh.onboardingStage = keepLanguage ? (fresh.ageConfirmed ? 'gender' : 'age') : 'language';
    user = fresh;
    await save();
    if (!keepLanguage) return sendLanguageList('main');
    return fresh.ageConfirmed ? promptGender('Memory cleared. ') : promptAge();
  }

  if (command === 'language' || command === 'change language') {
    return sendLanguageList('main', 'Choose your language / अपनी भाषा चुनें:');
  }

  if (command === 'pause') {
    user.couple.paused = true;
    return reply(t(lang(), 'paused'));
  }
  if (command === 'resume' || (command === 'start' && user.optedOut)) {
    user.optedOut = false;
    user.couple.paused = false;
    if (user.onboardingStage !== 'done') return resumeOnboarding();
    return reply(t(lang(), 'resumed'));
  }
  if (command === 'couple mode off' || command === 'couple off') {
    user.mode = 'friend';
    return reply('Couple Mode is off. Friend mode it is — no proactive romantic check-ins.');
  }
  if (command === 'couple mode on' || command === 'couple on') {
    if (!user.ageConfirmed) return promptAge();
    user.mode = 'couple';
    user.couple.paused = false;
    if (!user.couple.frequency) return promptFrequency();
    return reply('Couple Mode is on ❤️ Send *pause* anytime for space, *frequency* to change check-ins.');
  }
  if (command === 'frequency') return promptFrequency();
  if (command.startsWith('frequency ')) {
    const f = command.split(' ')[1];
    if (['light', 'couple', 'full'].includes(f)) {
      user.couple.frequency = f;
      if (user.onboardingStage === 'frequency') {
        user.onboardingStage = 'timings';
        return reply(t(lang(), 'timingsPrompt'));
      }
      return reply(`Check-in frequency set to ${f}.`);
    }
  }
  if (command === 'timings') {
    user.onboardingStage = user.onboardingStage === 'done' ? 'done' : 'timings';
    user.pendingTimings = true;
    return reply(t(lang(), 'timingsPrompt'));
  }
  if (command.startsWith('timezone ')) {
    const tz = rawText.split(/\s+/)[1];
    try {
      new Intl.DateTimeFormat('en', { timeZone: tz });
      user.couple.timezone = tz;
      return reply(`Timezone set to ${tz}.`);
    } catch {
      return reply('That timezone does not look valid. Example: *timezone Asia/Kolkata*');
    }
  }
  if (command === 'game' || command === 'truth or dare') {
    const persona = getPersona(user.personaId) || PERSONAS[0];
    return reply(gameMessage(lang(), persona, now));
  }
  if (command === 'change' || command === 'change companion') {
    if (!user.language) return sendLanguageList('main');
    return promptGender();
  }

  async function resumeOnboarding() {
    switch (user.onboardingStage) {
      case 'language': return sendLanguageList(user.pendingLanguageList || 'main');
      case 'age': return promptAge();
      case 'gender': return promptGender();
      case 'persona': return promptPersona(user.pendingGender || 'female');
      case 'mode': return promptMode(getPersona(user.personaId));
      case 'frequency': return promptFrequency();
      case 'timings': return reply(t(lang(), 'timingsPrompt'));
      default: return reply('Welcome back! Kya chal raha hai — what is up?');
    }
  }
  if (command === 'start') {
    if (user.onboardingStage !== 'done') return resumeOnboarding();
    const persona = getPersona(user.personaId);
    return reply(`Welcome back! ${persona ? persona.name : 'Your companion'} here. What is up?`);
  }

  /* ---- Language selection (any stage) ------------------------------ */
  const langFromButton = buttonId.startsWith('lang:') ? buttonId.slice(5) : null;
  if (langFromButton === 'more') return sendLanguageList('more');
  let chosenLanguage = langFromButton ? getLanguage(langFromButton) : null;
  if (!chosenLanguage && (user.onboardingStage === 'language' || user.pendingLanguageList)) {
    const matched = matchTypedLanguage(rawText, user.pendingLanguageList);
    if (matched === 'more') return sendLanguageList('more');
    chosenLanguage = matched;
  }
  if (chosenLanguage) {
    const wasDone = user.onboardingStage === 'done';
    user.language = chosenLanguage.code;
    user.preferences.language = chosenLanguage.code;
    user.pendingLanguageList = null;
    await save();
    if (wasDone) return reply(t(lang(), 'confirm') + '✓');
    if (!user.ageConfirmed) {
      if (config.freeMode) return promptAge(t(lang(), 'confirm') + '\n\n');
      await client.sendText(from, t(lang(), 'confirm'));
      return promptAge();
    }
    if (!user.personaId) return promptGender(t(lang(), 'confirm'));
    return reply(t(lang(), 'confirm') + '✓');
  }
  if (user.onboardingStage === 'language' || !user.language) {
    return sendLanguageList(user.pendingLanguageList || 'main');
  }

  /* ---- Age confirmation -------------------------------------------- */
  if (user.onboardingStage === 'age' || !user.ageConfirmed) {
    if (buttonId === 'age:no' || /under 18|i am 1[0-7]\b|minor/.test(command)) {
      user.underAge = true;
      await save();
      await client.sendText(
        from,
        'Thanks for telling me. This service is only for adults (18+), so I cannot continue. ' +
          'Please talk to a trusted adult or a friend your age instead. Take care!'
      );
      return { action: 'under_age' };
    }
    if (buttonId === 'age:yes' || /^(yes|yeah|yep|18\+|i am 18|adult|haan)$/.test(command)) {
      user.ageConfirmed = true;
      return promptGender();
    }
    return promptAge();
  }

  /* ---- Gender / persona -------------------------------------------- */
  const genderChoice =
    buttonId === 'choose:female' || command === 'female'
      ? 'female'
      : buttonId === 'choose:male' || command === 'male'
        ? 'male'
        : null;
  if (genderChoice && user.onboardingStage !== 'done') return promptPersona(genderChoice);
  if (genderChoice && user.onboardingStage === 'done') return promptPersona(genderChoice);

  const personaFromButton = buttonId.startsWith('persona:')
    ? getPersona(buttonId.slice('persona:'.length))
    : null;
  const personaFromName = PERSONAS.find((p) => p.name.toLowerCase() === command) || null;
  const chosenPersona = personaFromButton || (user.onboardingStage === 'persona' ? personaFromName : null);
  if (chosenPersona) {
    const changing = user.onboardingStage === 'done';
    user.personaId = chosenPersona.id;
    user.pendingGender = null;
    if (changing) {
      user.onboardingStage = 'done';
      return reply(chosenPersona.greeting);
    }
    return promptMode(chosenPersona);
  }
  if (user.onboardingStage === 'gender') return promptGender();
  if (user.onboardingStage === 'persona') return promptPersona(user.pendingGender || 'female');

  /* ---- Mode --------------------------------------------------------- */
  if (user.onboardingStage === 'mode') {
    if (buttonId === 'mode:friend' || command === 'friend') {
      user.mode = 'friend';
      return finishOnboarding();
    }
    if (buttonId === 'mode:couple' || command === 'couple') {
      user.mode = 'couple';
      return promptFrequency();
    }
    return promptMode(getPersona(user.personaId));
  }

  /* ---- Frequency ------------------------------------------------------ */
  if (user.onboardingStage === 'frequency' || buttonId.startsWith('freq:')) {
    const f = buttonId.startsWith('freq:') ? buttonId.slice(5) : command;
    if (['light', 'couple', 'full'].includes(f)) {
      user.couple.frequency = f;
      if (user.mode !== 'couple') user.mode = 'couple';
      if (user.onboardingStage === 'frequency') {
        user.onboardingStage = 'timings';
        return reply(t(lang(), 'timingsPrompt'));
      }
      return reply(`Check-in frequency set to ${f}.`);
    }
    if (user.onboardingStage === 'frequency') return promptFrequency();
  }

  /* ---- Timings -------------------------------------------------------- */
  if (user.onboardingStage === 'timings' || user.pendingTimings) {
    if (command === 'default' || command === 'skip') {
      user.couple.wakeTime = '08:00';
      user.couple.sleepTime = '23:30';
      user.pendingTimings = false;
      if (user.onboardingStage === 'timings') return finishOnboarding();
      return reply('Timings set to 08:00-23:30.');
    }
    const parsed = parseTimings(rawText);
    if (parsed) {
      user.couple.wakeTime = parsed.wake;
      user.couple.sleepTime = parsed.sleep;
      user.pendingTimings = false;
      if (user.onboardingStage === 'timings') return finishOnboarding();
      return reply(`Timings set to ${parsed.wake}-${parsed.sleep} (${user.couple.timezone}).`);
    }
    if (user.onboardingStage === 'timings') return reply(t(lang(), 'timingsPrompt'));
    user.pendingTimings = false;
  }

  /* ---- Normal chat ---------------------------------------------------- */
  const persona = getPersona(user.personaId);
  if (!persona) return promptGender();

  if (msg.type !== 'text' && msg.type !== 'interactive' && msg.type !== 'button') {
    return reply(MEDIA_ACK[msg.type] || `Got your ${msg.type} message. I can't open that type yet — tell me in text?`);
  }
  if (!rawText) return reply('Hmm, that came through empty. Say that again?');

  const nameMatch = rawText.match(
    /(?:my name is|i am|i'm|mera naam)\s+([A-Za-z]{2,30})(?:\s+hai)?\b/i
  );
  if (nameMatch && !/^(fine|good|okay|ok|sad|happy|tired|here|not|so|very)$/i.test(nameMatch[1])) {
    user.sharedName = nameMatch[1][0].toUpperCase() + nameMatch[1].slice(1);
  }
  extractMemory(user, rawText);

  let replyText;
  try {
    const result = await generateReply({
      persona, user, message: rawText, config, fetchImpl: deps.fetchImpl, store, now,
    });
    replyText = result.text;
  } catch (err) {
    console.error(`[ai] reply failed for ${maskPhone(from)}: ${err.message}`);
    await store.recordError(`ai: ${err.message}`);
    replyText = 'Sorry, my brain glitched for a second. Say that again?';
  }

  user.history = [
    ...(user.history || []),
    { role: 'user', content: rawText.slice(0, 2000), at: new Date(now).toISOString() },
    { role: 'assistant', content: replyText.slice(0, 2000), at: new Date(now).toISOString() },
  ].slice(-40);
  await save();

  // Couple-style texting: 1-3 short bubbles with small delays.
  const bubbles = splitReply(replyText, config.maxBubbles || 3);
  for (let i = 0; i < bubbles.length; i++) {
    if (i > 0 && config.messageSplitDelayMs > 0) await sleep(config.messageSplitDelayMs);
    await client.sendText(from, bubbles[i]);
  }
  return { action: 'replied', text: replyText, bubbles };
}

module.exports = { handleMessage, parseTimings, normalizeUser };
