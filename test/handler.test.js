'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { JsonStore } = require('../src/store');
const { handleMessage, parseTimings } = require('../src/handler');
const { loadConfig } = require('../src/config');
const { splitReply } = require('../src/couple');

let seq = 0;
function msg(text, opts = {}) {
  seq += 1;
  return {
    id: `wamid.test.${seq}`,
    from: opts.from || '919999999999',
    type: opts.type || (opts.buttonId ? 'interactive' : 'text'),
    text,
    buttonId: opts.buttonId || null,
    profileName: 'Test User',
    timestamp: Date.now(),
  };
}

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'saathi-test-'));
  const store = new JsonStore(path.join(dir, 'users.json'));
  const sent = { texts: [], buttons: [], lists: [], images: [] };
  const client = {
    configured: false,
    sendText: async (to, body) => { sent.texts.push(body); return {}; },
    sendButtons: async (to, body, buttons) => { sent.buttons.push({ body, buttons }); return {}; },
    sendList: async (to, body, button, rows) => { sent.lists.push({ body, button, rows }); return {}; },
    sendImage: async (to, url, caption) => { sent.images.push({ url, caption }); return {}; },
    sendTemplate: async () => ({}),
  };
  const config = loadConfig({ NODE_ENV: 'test', MESSAGE_SPLIT_DELAY_MS: '0' });
  const deps = { store, client, config, sleep: async () => {} };
  return { store, sent, deps, dir };
}

async function onboardCouple(deps) {
  await handleMessage(msg('hi'), deps);
  await handleMessage(msg('Hinglish', { buttonId: 'lang:hinglish' }), deps);
  await handleMessage(msg('I am 18+', { buttonId: 'age:yes' }), deps);
  await handleMessage(msg('Female companion', { buttonId: 'choose:female' }), deps);
  await handleMessage(msg('Meera', { buttonId: 'persona:meera' }), deps);
  await handleMessage(msg('Couple', { buttonId: 'mode:couple' }), deps);
  await handleMessage(msg('Full Couple', { buttonId: 'freq:full' }), deps);
  await handleMessage(msg('8:00-23:30'), deps);
}

test('full onboarding: language → 18+ → female → persona → couple → frequency → timings', async () => {
  const { store, sent, deps } = setup();
  await onboardCouple(deps);
  const user = store.getUser('919999999999');
  assert.equal(user.language, 'hinglish');
  assert.equal(user.ageConfirmed, true);
  assert.equal(user.personaId, 'meera');
  assert.equal(user.mode, 'couple');
  assert.equal(user.couple.frequency, 'full');
  assert.equal(user.couple.wakeTime, '08:00');
  assert.equal(user.couple.sleepTime, '23:30');
  assert.equal(user.onboardingStage, 'done');
  assert.equal(sent.lists.length, 1);
  assert.equal(sent.lists[0].rows.length, 10);
});

test('random text mid-onboarding re-prompts current step without losing state', async () => {
  const { store, sent, deps } = setup();
  await handleMessage(msg('hi'), deps);
  await handleMessage(msg('banana banana'), deps); // not a language
  assert.equal(sent.lists.length, 2);
  await handleMessage(msg('2'), deps); // typed number → Hinglish
  assert.equal(store.getUser('919999999999').language, 'hinglish');
  await handleMessage(msg('whatever'), deps); // at age step
  assert.equal(store.getUser('919999999999').onboardingStage, 'age');
  await handleMessage(msg('yes'), deps);
  assert.equal(store.getUser('919999999999').onboardingStage, 'gender');
});

test('more-languages flow and typed native-script selection', async () => {
  const { store, sent, deps } = setup();
  await handleMessage(msg('hi'), deps);
  await handleMessage(msg('More languages', { buttonId: 'lang:more' }), deps);
  assert.equal(sent.lists.at(-1).rows.length, 5);
  await handleMessage(msg('ಕನ್ನಡ'), deps);
  assert.equal(store.getUser('919999999999').language, 'kn');
});

test('under-18 is politely blocked', async () => {
  const { store, deps } = setup();
  await handleMessage(msg('hi'), deps);
  await handleMessage(msg('English', { buttonId: 'lang:en' }), deps);
  const res = await handleMessage(msg('Under 18', { buttonId: 'age:no' }), deps);
  assert.equal(res.action, 'under_age');
  assert.equal(store.getUser('919999999999').personaId, null);
});

test('male companion + friend mode onboarding, then demo chat reply', async () => {
  const { store, sent, deps } = setup();
  await handleMessage(msg('hello'), deps);
  await handleMessage(msg('english'), deps);
  await handleMessage(msg('I am 18+', { buttonId: 'age:yes' }), deps);
  await handleMessage(msg('male'), deps);
  await handleMessage(msg('Kabir'), deps);
  await handleMessage(msg('Friend', { buttonId: 'mode:friend' }), deps);
  const user = store.getUser('919999999999');
  assert.equal(user.personaId, 'kabir');
  assert.equal(user.mode, 'friend');
  const res = await handleMessage(msg('hello, my name is Ritwik and I like cricket'), deps);
  assert.equal(res.action, 'replied');
  assert.match(res.text, /Demo mode/);
  assert.equal(store.getUser('919999999999').sharedName, 'Ritwik');
  assert.ok(store.getUser('919999999999').memory.likes.includes('cricket'));
  assert.ok(sent.texts.length > 0);
});

test('dedupe: same message id is processed once', async () => {
  const { sent, deps } = setup();
  const m = msg('hi');
  await handleMessage(m, deps);
  const again = await handleMessage(m, deps);
  assert.equal(again.reason, 'duplicate');
  assert.equal(sent.lists.length, 1);
});

test('opt-out, pause/resume, language change keeps persona and history', async () => {
  const { store, deps } = setup();
  await onboardCouple(deps);
  await handleMessage(msg('hello'), deps);
  const historyLen = store.getUser('919999999999').history.length;
  await handleMessage(msg('language'), deps);
  await handleMessage(msg('Hindi', { buttonId: 'lang:hi' }), deps);
  let user = store.getUser('919999999999');
  assert.equal(user.language, 'hi');
  assert.equal(user.personaId, 'meera');
  assert.equal(user.history.length, historyLen);

  await handleMessage(msg('pause'), deps);
  assert.equal(store.getUser('919999999999').couple.paused, true);
  await handleMessage(msg('resume'), deps);
  assert.equal(store.getUser('919999999999').couple.paused, false);

  await handleMessage(msg('stop'), deps);
  assert.equal(store.getUser('919999999999').optedOut, true);
  const ignored = await handleMessage(msg('hello?'), deps);
  assert.equal(ignored.reason, 'opted_out');
  await handleMessage(msg('start'), deps);
  assert.equal(store.getUser('919999999999').optedOut, false);
});

test('my data and delete my data with confirmation', async () => {
  const { store, sent, deps } = setup();
  await onboardCouple(deps);
  await handleMessage(msg('my data'), deps);
  assert.match(sent.texts.at(-1), /Meera/);
  assert.doesNotMatch(sent.texts.at(-1), /919999999999/); // masked
  await handleMessage(msg('delete my data'), deps);
  assert.ok(store.getUser('919999999999'));
  await handleMessage(msg('confirm delete'), deps);
  assert.equal(store.getUser('919999999999'), null);
});

test('media messages get a graceful acknowledgement; game command works', async () => {
  const { sent, deps } = setup();
  await onboardCouple(deps);
  await handleMessage(msg(null, { type: 'image' }), deps);
  assert.match(sent.texts.at(-1), /can't view photos/);
  await handleMessage(msg('game'), deps);
  assert.match(sent.texts.at(-1), /Truth or Dare|Never Have I Ever|Would You Rather/);
});

test('message splitting into 1-3 bubbles and timings parsing', () => {
  assert.deepEqual(splitReply('short'), ['short']);
  assert.equal(splitReply('One.\n\nTwo.\n\nThree.\n\nFour.').length, 3);
  const long = 'This is a fairly long sentence about your day today. '.repeat(6);
  assert.ok(splitReply(long).length <= 3);
  assert.deepEqual(parseTimings('8:00-23:30'), { wake: '08:00', sleep: '23:30' });
  assert.deepEqual(parseTimings('7am to 11pm'), { wake: '07:00', sleep: '23:00' });
  assert.equal(parseTimings('whenever'), null);
});
