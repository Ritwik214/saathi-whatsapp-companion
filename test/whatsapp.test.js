'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const {
  verifyWebhook, isValidSignature, parseWebhookPayload,
  isWithin24HourWindow, buildButtonsPayload, buildListPayload,
  buildTemplatePayload, createWhatsAppClient,
} = require('../src/whatsapp');
const { loadConfig } = require('../src/config');

test('webhook verification echoes challenge only with correct token', () => {
  const q = { 'hub.mode': 'subscribe', 'hub.verify_token': 'secret', 'hub.challenge': '12345' };
  assert.equal(verifyWebhook(q, 'secret'), '12345');
  assert.equal(verifyWebhook(q, 'wrong'), null);
  assert.equal(verifyWebhook({ ...q, 'hub.mode': 'unsubscribe' }, 'secret'), null);
  assert.equal(verifyWebhook(q, ''), null);
});

test('signature validation accepts valid HMAC and rejects tampering', () => {
  const body = Buffer.from(JSON.stringify({ hello: 'world' }));
  const sig = 'sha256=' + crypto.createHmac('sha256', 'appsecret').update(body).digest('hex');
  assert.equal(isValidSignature(body, sig, 'appsecret'), true);
  assert.equal(isValidSignature(Buffer.from('tampered'), sig, 'appsecret'), false);
  assert.equal(isValidSignature(body, sig, 'wrongsecret'), false);
  assert.equal(isValidSignature(body, null, 'appsecret'), false);
});

test('payload parsing extracts text, interactive replies and statuses', () => {
  const payload = {
    entry: [{ changes: [{ value: {
      contacts: [{ wa_id: '919999999999', profile: { name: 'Test User' } }],
      messages: [
        { id: 'wamid.1', from: '919999999999', timestamp: '1700000000', type: 'text', text: { body: 'hi' } },
        { id: 'wamid.2', from: '919999999999', timestamp: '1700000001', type: 'interactive',
          interactive: { type: 'list_reply', list_reply: { id: 'lang:hi', title: 'हिन्दी' } } },
        { id: 'wamid.3', from: '919999999999', timestamp: '1700000002', type: 'image', image: { id: 'x' } },
      ],
      statuses: [{ id: 'wamid.0', recipient_id: '919999999999', status: 'delivered', timestamp: '1700000003' }],
    } }] }],
  };
  const { messages, statuses } = parseWebhookPayload(payload);
  assert.equal(messages.length, 3);
  assert.equal(messages[0].text, 'hi');
  assert.equal(messages[0].profileName, 'Test User');
  assert.equal(messages[1].buttonId, 'lang:hi');
  assert.equal(messages[2].type, 'image');
  assert.equal(statuses[0].status, 'delivered');
  assert.deepEqual(parseWebhookPayload({}), { messages: [], statuses: [] });
});

test('24-hour window logic', () => {
  const now = Date.now();
  assert.equal(isWithin24HourWindow(new Date(now - 3600e3).toISOString(), now), true);
  assert.equal(isWithin24HourWindow(new Date(now - 25 * 3600e3).toISOString(), now), false);
  assert.equal(isWithin24HourWindow(null, now), false);
});

test('button/list/template payloads respect WhatsApp limits', () => {
  const buttons = buildButtonsPayload('91', 'pick', [
    { id: 'a', title: 'A very long button title here' },
    { id: 'b', title: 'B' }, { id: 'c', title: 'C' }, { id: 'd', title: 'D' },
  ]);
  assert.equal(buttons.interactive.action.buttons.length, 3);
  assert.ok(buttons.interactive.action.buttons[0].reply.title.length <= 20);

  const rows = Array.from({ length: 12 }, (_, i) => ({ id: `r${i}`, title: `Row ${i} with a long title` }));
  const list = buildListPayload('91', 'choose', 'Choose language please now', rows);
  assert.equal(list.interactive.action.sections[0].rows.length, 10);
  assert.ok(list.interactive.action.button.length <= 20);
  assert.ok(list.interactive.action.sections[0].rows[0].title.length <= 24);

  const tpl = buildTemplatePayload('91', 'hello_world', 'en_US');
  assert.equal(tpl.type, 'template');
  assert.equal(tpl.template.name, 'hello_world');
});

test('client skips sends in demo mode and retries transient Graph errors', async () => {
  const demoConfig = loadConfig({ NODE_ENV: 'test' });
  const demo = createWhatsAppClient(demoConfig);
  assert.equal(demo.configured, false);
  assert.equal((await demo.sendText('919999999999', 'hi')).skipped, true);

  let calls = 0;
  const flakyFetch = async () => {
    calls += 1;
    if (calls < 3) return { ok: false, status: 500, statusText: 'err', json: async () => ({}) };
    return { ok: true, status: 200, json: async () => ({ messages: [{ id: 'wamid.x' }] }) };
  };
  const config = loadConfig({
    NODE_ENV: 'test', WHATSAPP_TOKEN: 'tok', WHATSAPP_PHONE_NUMBER_ID: '123',
  });
  const client = createWhatsAppClient(config, flakyFetch, async () => {});
  const res = await client.sendText('919999999999', 'hi');
  assert.equal(calls, 3);
  assert.equal(res.messages[0].id, 'wamid.x');
});
