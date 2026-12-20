'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { JsonStore } = require('../src/store');
const { loadConfig } = require('../src/config');
const { wrapClientWithBudget, monthKey } = require('../src/budget');
const { generateReply } = require('../src/ai');
const { getPersona } = require('../src/personas');
const { decideProactive, runSchedulerTick, frequencyRules } = require('../src/scheduler');
const { handleMessage } = require('../src/handler');

function tmpStore(options) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'saathi-free-'));
  return new JsonStore(path.join(dir, 'users.json'), options);
}

function mockClient() {
  const sent = [];
  return {
    configured: true,
    sent,
    sendText: async (to, body) => { sent.push(['text', body]); return {}; },
    sendButtons: async (to, body) => { sent.push(['buttons', body]); return {}; },
    sendList: async (to, body) => { sent.push(['list', body]); return {}; },
    sendImage: async () => { sent.push(['image']); return {}; },
    sendAudio: async () => { sent.push(['audio']); return {}; },
    sendVideo: async () => { sent.push(['video']); return {}; },
    sendTemplate: async (to, name) => { sent.push(['template', name]); return {}; },
  };
}

const freeConfig = (env = {}) => loadConfig({ NODE_ENV: 'test', FREE_MODE: 'true', ...env });

test('Groq preset is the Free Mode default; Gemini preset + overrides work', () => {
  const groq = freeConfig();
  assert.equal(groq.freeMode, true);
  assert.equal(groq.ai.provider, 'groq');
  assert.equal(groq.ai.baseUrl, 'https://api.groq.com/openai/v1');
  assert.equal(groq.ai.model, 'openai/gpt-oss-120b');
  assert.equal(groq.maxBubbles, 2);

  const gemini = freeConfig({ AI_PROVIDER: 'gemini' });
  assert.equal(gemini.ai.baseUrl, 'https://generativelanguage.googleapis.com/v1beta/openai');
  assert.ok(gemini.ai.model.length > 0);

  const custom = freeConfig({ AI_PROVIDER: 'groq', AI_MODEL: 'my-model', AI_BASE_URL: 'https://example.com/v1/' });
  assert.equal(custom.ai.model, 'my-model');
  assert.equal(custom.ai.baseUrl, 'https://example.com/v1');

  const paid = loadConfig({ NODE_ENV: 'test' });
  assert.equal(paid.freeMode, false);
  assert.equal(paid.ai.provider, 'openai');
  assert.equal(paid.maxBubbles, 3);
});

test('budget counts every outbound type, each bubble separately', async () => {
  const store = tmpStore();
  const inner = mockClient();
  const client = wrapClientWithBudget(inner, { store, config: freeConfig() });
  await client.sendText('91', 'bubble one');
  await client.sendText('91', 'bubble two');
  await client.sendList('91', 'choose', 'Choose', [{ id: 'a', title: 'A' }]);
  await client.sendButtons('91', 'pick', [{ id: 'a', title: 'A' }]);
  await client.sendImage('91', 'https://example.com/x.jpg');
  assert.equal(inner.sent.length, 5);
  const stats = store.stats('2026-12-20', freeConfig());
  assert.equal(stats.whatsappBudget.used, 5);
  assert.equal(stats.whatsappBudget.repliesUsed, 5);
  assert.equal(stats.whatsappBudget.remaining, 945);
});

test('proactive sub-budget and reply reserve stop check-ins before replies', async () => {
  const store = tmpStore();
  const inner = mockClient();
  const config = freeConfig({
    FREE_MONTHLY_MESSAGE_CAP: '10', FREE_PROACTIVE_MONTHLY_CAP: '3', FREE_REPLY_RESERVE: '4',
  });
  const client = wrapClientWithBudget(inner, { store, config });
  const proactive = { kind: 'proactive' };
  assert.equal((await client.sendText('91', 'p1', proactive)).skipped, undefined);
  await client.sendText('91', 'p2', proactive);
  await client.sendText('91', 'p3', proactive);
  const blocked = await client.sendText('91', 'p4', proactive);
  assert.equal(blocked.skipped, true);
  assert.equal(blocked.reason, 'free_proactive_budget_exhausted');
  // Replies still allowed into the reserve, up to the hard cap.
  for (let i = 0; i < 7; i++) await client.sendText('91', `r${i}`);
  const hard = await client.sendText('91', 'one too many');
  assert.equal(hard.reason, 'free_budget_exhausted');
  assert.equal(inner.sent.length, 10); // never exceeds cap
  const stats = store.stats('2026-12-20', config);
  assert.equal(stats.whatsappBudget.used, 10);
  assert.ok(stats.whatsappBudget.hardCapHitAt);
});

test('reply reserve blocks proactive even under the proactive sub-budget', async () => {
  const store = tmpStore();
  const inner = mockClient();
  const config = freeConfig({
    FREE_MONTHLY_MESSAGE_CAP: '10', FREE_PROACTIVE_MONTHLY_CAP: '100', FREE_REPLY_RESERVE: '4',
  });
  const client = wrapClientWithBudget(inner, { store, config });
  for (let i = 0; i < 6; i++) await client.sendText('91', `r${i}`);
  const blocked = await client.sendText('91', 'check-in', { kind: 'proactive' });
  assert.equal(blocked.reason, 'free_reply_reserve'); // 6 used, reserve last 4
  assert.equal((await client.sendText('91', 'reply still ok')).skipped, undefined);
});

test('templates are blocked in Free Mode even when configured', async () => {
  const store = tmpStore();
  const inner = mockClient();
  const config = freeConfig({ WHATSAPP_PROACTIVE_TEMPLATE: 'good_morning_checkin' });
  const client = wrapClientWithBudget(inner, { store, config });
  const res = await client.sendTemplate('91', 'good_morning_checkin', 'en_US');
  assert.equal(res.skipped, true);
  assert.equal(res.reason, 'template_disabled_free_mode');
  assert.equal(inner.sent.length, 0);
});

test('monthly budget resets on calendar-month change (configured timezone)', async () => {
  const store = tmpStore();
  const config = freeConfig({ FREE_MONTHLY_MESSAGE_CAP: '2', FREE_BUDGET_TIMEZONE: 'Asia/Kolkata' });
  const dec = Date.UTC(2026, 11, 31, 10, 0); // 2026-12-31 15:30 IST
  const jan = Date.UTC(2026, 11, 31, 19, 0); // 2027-01-01 00:30 IST
  assert.equal(monthKey(dec, 'Asia/Kolkata'), '2026-12');
  assert.equal(monthKey(jan, 'Asia/Kolkata'), '2027-01');
  await store.reserveOutbound('reply', config, dec);
  await store.reserveOutbound('reply', config, dec);
  assert.equal((await store.reserveOutbound('reply', config, dec)).allowed, false);
  const fresh = await store.reserveOutbound('reply', config, jan);
  assert.equal(fresh.allowed, true);
  assert.equal(fresh.state.month, '2027-01');
  assert.equal(fresh.state.total, 1);
});

test('free frequency caps are tighter; scheduler never templates in Free Mode', () => {
  const config = freeConfig({ WHATSAPP_PROACTIVE_TEMPLATE: 'good_morning_checkin', DEFAULT_TIMEZONE: 'UTC' });
  const rules = frequencyRules(config);
  assert.equal(rules.light.maxPerDay, 2);
  assert.equal(rules.couple.maxPerDay, 3);
  assert.equal(rules.full.maxPerDay, 5);

  const store = tmpStore();
  const user = store.createUser('919999999999', 'Test');
  Object.assign(user, {
    language: 'en', ageConfirmed: true, personaId: 'meera', mode: 'couple',
    onboardingStage: 'done',
    lastUserMessageAt: new Date(Date.UTC(2026, 11, 19, 12)).toISOString(), // >24h ago
  });
  Object.assign(user.couple, { frequency: 'light', wakeTime: '08:00', sleepTime: '23:30', timezone: 'UTC' });
  const d = decideProactive(user, Date.UTC(2026, 11, 20, 12), config);
  assert.equal(d.due, false);
  assert.equal(d.reason, 'outside_24h_window_free_mode_no_template');
});

test('scheduler coalesces missed check-ins after sleep into at most one', async () => {
  const store = tmpStore();
  const inner = mockClient();
  const config = freeConfig({ DEFAULT_TIMEZONE: 'UTC' });
  const client = wrapClientWithBudget(inner, { store, config });
  const noon = Date.UTC(2026, 11, 20, 12);
  const user = store.createUser('919999999999', 'Test');
  Object.assign(user, {
    language: 'hinglish', ageConfirmed: true, personaId: 'meera', mode: 'couple',
    onboardingStage: 'done', lastUserMessageAt: new Date(noon - 3600e3).toISOString(),
  });
  Object.assign(user.couple, {
    frequency: 'full', wakeTime: '08:00', sleepTime: '23:30', timezone: 'UTC',
    // Server slept for days: many check-ins were "missed".
    nextProactiveAt: new Date(noon - 3 * 24 * 3600e3).toISOString(),
    lastProactiveAt: new Date(noon - 3 * 24 * 3600e3).toISOString(),
  });
  await store.saveUser(user);
  const first = await runSchedulerTick({ store, client, config, now: () => noon, random: () => 0.5 });
  assert.equal(first.sent, 1);
  assert.equal(first.coalesced, 1);
  assert.equal(inner.sent.length, 1); // no burst
  const second = await runSchedulerTick({ store, client, config, now: () => noon, random: () => 0.5 });
  assert.equal(second.sent, 0);
  assert.equal(inner.sent.length, 1);
  // And it counted against the proactive sub-budget.
  assert.equal(store.stats('2026-12-20', config).whatsappBudget.proactiveUsed, 1);
});

test('AI daily cap falls back to canned replies; 429 also falls back', async () => {
  const store = tmpStore();
  const persona = getPersona('meera');
  const user = { language: 'hinglish', mode: 'couple', memory: {}, history: [] };
  const config = freeConfig({ AI_API_KEY: 'test-key', FREE_AI_DAILY_REQUEST_CAP: '1' });
  let calls = 0;
  const okFetch = async () => {
    calls += 1;
    return {
      ok: true, status: 200,
      json: async () => ({ choices: [{ message: { content: 'real AI reply' } }], usage: { total_tokens: 42 } }),
    };
  };
  const first = await generateReply({ persona, user, message: 'hello', config, fetchImpl: okFetch, store });
  assert.equal(first.text, 'real AI reply');
  assert.equal(calls, 1);
  const capped = await generateReply({ persona, user, message: 'hello again', config, fetchImpl: okFetch, store });
  assert.equal(capped.fallback, 'ai_daily_cap');
  assert.equal(calls, 1); // provider not called again
  assert.doesNotMatch(capped.text, /Demo mode/);

  const store2 = tmpStore();
  const rateLimited = async () => ({ ok: false, status: 429, statusText: 'Too Many', json: async () => ({}) });
  const res = await generateReply({ persona, user, message: 'hi', config, fetchImpl: rateLimited, store: store2 });
  assert.equal(res.fallback, 'ai_rate_limited');
  assert.ok(res.text.length > 0);
});

test('Upstash remote store: load, debounced save, seed, and safe failure fallback', async () => {
  // In-memory fake Upstash REST endpoint.
  const kv = new Map();
  const calls = [];
  const fakeFetch = async (url, opts) => {
    const [cmd, key, value] = JSON.parse(opts.body);
    calls.push(cmd);
    if (cmd === 'GET') return { ok: true, status: 200, json: async () => ({ result: kv.get(key) ?? null }) };
    if (cmd === 'SET') { kv.set(key, value); return { ok: true, status: 200, json: async () => ({ result: 'OK' }) }; }
    return { ok: false, status: 400, json: async () => ({ error: 'bad command' }) };
  };
  const remote = { url: 'https://fake.upstash.io', token: 'tok', key: 'saathi:test', debounceMs: 5 };

  const store = tmpStore({ remote, fetchImpl: fakeFetch });
  await store.init(); // seeds empty state
  assert.equal(store.backend, 'upstash-redis');
  const user = store.createUser('919999999999', 'Test');
  user.language = 'hinglish';
  await store.saveUser(user);
  await store.flush();
  assert.ok(kv.get('saathi:test').includes('hinglish'));

  // A fresh instance (e.g. after Render sleep) loads the same state.
  const revived = tmpStore({ remote, fetchImpl: fakeFetch });
  await revived.init();
  assert.equal(revived.getUser('919999999999').language, 'hinglish');
  assert.equal(revived.storageInfo().backend, 'upstash-redis');

  // Unreachable at startup: local fallback, remote writes disabled so
  // newer remote state can never be overwritten by stale local state.
  const downFetch = async () => { throw new Error('network down'); };
  const fallback = tmpStore({ remote, fetchImpl: downFetch });
  await fallback.init();
  assert.equal(fallback.backend, 'local-fallback');
  assert.equal(fallback.remoteWritesEnabled, false);
  assert.match(fallback.storageInfo().lastRemoteError, /network down/);
  const before = kv.get('saathi:test');
  fallback.createUser('911111111111', 'Local Only');
  await fallback.saveUser(fallback.getUser('911111111111'));
  await fallback.flush();
  assert.equal(kv.get('saathi:test'), before); // remote untouched
});

test('free onboarding merges messages to save quota and explains caps', async () => {
  const store = tmpStore();
  const inner = mockClient();
  const config = freeConfig({ MESSAGE_SPLIT_DELAY_MS: '0' });
  const client = wrapClientWithBudget(inner, { store, config });
  const deps = { store, client, config, sleep: async () => {} };
  let seq = 0;
  const msg = (text, buttonId) => ({
    id: `wamid.free.${++seq}`, from: '919999999999',
    type: buttonId ? 'interactive' : 'text', text, buttonId: buttonId || null,
    profileName: 'Test', timestamp: Date.now(),
  });
  await handleMessage(msg('hi'), deps); // language list (1)
  await handleMessage(msg('Hinglish', 'lang:hinglish'), deps); // confirm+age merged (1)
  await handleMessage(msg('I am 18+', 'age:yes'), deps); // gender (1)
  await handleMessage(msg('Female', 'choose:female'), deps); // persona (1)
  await handleMessage(msg('Meera', 'persona:meera'), deps); // mode (1)
  await handleMessage(msg('Couple', 'mode:couple'), deps); // frequency (1)
  const freqPrompt = inner.sent.at(-1)[1];
  assert.match(freqPrompt, /Free Mode/);
  assert.match(freqPrompt, /Light is recommended/);
  await handleMessage(msg('Light', 'freq:light'), deps); // timings (1)
  await handleMessage(msg('8:00-23:30'), deps); // greeting+ready merged (1)
  assert.equal(store.getUser('919999999999').onboardingStage, 'done');
  assert.equal(inner.sent.length, 8);
  assert.equal(store.stats('2026-12-20', config).whatsappBudget.used, 8);
});
