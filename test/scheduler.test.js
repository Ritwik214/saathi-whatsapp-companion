'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { JsonStore } = require('../src/store');
const { decideProactive, runSchedulerTick, isQuietHours } = require('../src/scheduler');
const { loadConfig } = require('../src/config');

const NOON = Date.UTC(2026, 11, 20, 12, 0, 0); // 2026-12-20 12:00 UTC

function setup(env = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'saathi-sched-'));
  const store = new JsonStore(path.join(dir, 'users.json'));
  const sent = { texts: [], templates: [] };
  const client = {
    configured: true,
    sendText: async (to, body) => { sent.texts.push(body); return {}; },
    sendTemplate: async (to, name) => { sent.templates.push(name); return {}; },
    sendImage: async () => ({}),
    sendAudio: async () => ({}),
    sendVideo: async () => ({}),
  };
  const config = loadConfig({
    NODE_ENV: 'test', DEFAULT_TIMEZONE: 'UTC', MESSAGE_SPLIT_DELAY_MS: '0', ...env,
  });
  return { store, sent, client, config };
}

function coupleUser(store, overrides = {}) {
  const user = store.createUser('919999999999', 'Test');
  Object.assign(user, {
    language: 'hinglish', ageConfirmed: true, personaId: 'meera',
    mode: 'couple', onboardingStage: 'done',
    lastUserMessageAt: new Date(NOON - 3600e3).toISOString(),
  });
  Object.assign(user.couple, {
    frequency: 'couple', wakeTime: '08:00', sleepTime: '23:30', timezone: 'UTC',
  });
  if (overrides.couple) Object.assign(user.couple, overrides.couple);
  delete overrides.couple;
  Object.assign(user, overrides);
  return user;
}

test('due inside waking hours and 24h window → free-form', () => {
  const { store, config } = setup();
  const user = coupleUser(store);
  const d = decideProactive(user, NOON, config);
  assert.equal(d.due, true);
  assert.equal(d.sendMode, 'freeform');
});

test('morning type shortly after wake time', () => {
  const { store, config } = setup();
  const user = coupleUser(store);
  const morning = Date.UTC(2026, 11, 20, 8, 30);
  user.lastUserMessageAt = new Date(morning - 3600e3).toISOString();
  assert.equal(decideProactive(user, morning, config).type, 'morning');
});

test('quiet hours, paused, friend mode and opt-out are never due', () => {
  const { store, config } = setup();
  const user = coupleUser(store);
  const night = Date.UTC(2026, 11, 20, 2, 0);
  assert.equal(isQuietHours(user, night, config), true);
  assert.equal(decideProactive(user, night, config).reason, 'quiet_hours');

  user.couple.paused = true;
  assert.equal(decideProactive(user, NOON, config).reason, 'paused');
  user.couple.paused = false;
  user.mode = 'friend';
  assert.equal(decideProactive(user, NOON, config).reason, 'not_couple_mode');
  user.mode = 'couple';
  user.optedOut = true;
  assert.equal(decideProactive(user, NOON, config).reason, 'opted_out');
});

test('daily cap and minimum interval are enforced', () => {
  const { store, config } = setup();
  const capped = coupleUser(store, {
    couple: { proactiveDate: '2026-12-20', proactiveCountToday: 7, frequency: 'couple' },
  });
  assert.equal(decideProactive(capped, NOON, config).reason, 'daily_cap');

  const recent = coupleUser(store, {
    couple: { lastProactiveAt: new Date(NOON - 10 * 60000).toISOString() },
  });
  assert.equal(decideProactive(recent, NOON, config).reason, 'min_interval');
});

test('unanswered backoff: one follow-up, then pause for the day', () => {
  const { store, config } = setup();
  const oneUnanswered = coupleUser(store, {
    couple: {
      unansweredCount: 1, followUpSent: false,
      lastProactiveAt: new Date(NOON - 3 * 3600e3).toISOString(),
      lastProactiveType: 'missYou',
    },
  });
  const d = decideProactive(oneUnanswered, NOON, config);
  assert.equal(d.due, true);
  assert.equal(d.type, 'followUp');

  const twoUnanswered = coupleUser(store, {
    couple: {
      unansweredCount: 2, followUpSent: true,
      lastProactiveAt: new Date(NOON - 3 * 3600e3).toISOString(),
    },
  });
  assert.equal(decideProactive(twoUnanswered, NOON, config).reason, 'unanswered_backoff');
});

test('outside 24h window: template if configured, otherwise skip', () => {
  const noTpl = setup();
  const user1 = coupleUser(noTpl.store, {
    lastUserMessageAt: new Date(NOON - 30 * 3600e3).toISOString(),
  });
  const d1 = decideProactive(user1, NOON, noTpl.config);
  assert.equal(d1.due, false);
  assert.equal(d1.reason, 'outside_24h_window_no_template');

  const withTpl = setup({ WHATSAPP_PROACTIVE_TEMPLATE: 'good_morning_checkin' });
  const user2 = coupleUser(withTpl.store, {
    lastUserMessageAt: new Date(NOON - 30 * 3600e3).toISOString(),
  });
  const d2 = decideProactive(user2, NOON, withTpl.config);
  assert.equal(d2.due, true);
  assert.equal(d2.sendMode, 'template');
});

test('scheduler tick sends, persists state, and respects next-due', async () => {
  const { store, sent, client, config } = setup();
  const user = coupleUser(store);
  await store.saveUser(user);

  const summary = await runSchedulerTick({ store, client, config, now: () => NOON, random: () => 0.5 });
  assert.equal(summary.sent, 1);
  assert.equal(sent.texts.length, 1);
  const after = store.getUser('919999999999');
  assert.equal(after.couple.proactiveCountToday, 1);
  assert.equal(after.couple.unansweredCount, 1);
  assert.ok(after.couple.nextProactiveAt);

  // Immediate second tick: not due (next-due / min interval).
  const again = await runSchedulerTick({ store, client, config, now: () => NOON, random: () => 0.5 });
  assert.equal(again.sent, 0);
});
