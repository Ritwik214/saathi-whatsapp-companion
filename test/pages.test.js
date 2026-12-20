'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { landingPage } = require('../src/pages');
const { loadConfig } = require('../src/config');

test('landing page shows Chat on WhatsApp button when display number set', () => {
  const config = loadConfig({ WHATSAPP_DISPLAY_NUMBER: '+91 98765 43210' });
  const html = landingPage(config);
  assert.match(html, /Chat on WhatsApp/);
  assert.match(html, /https:\/\/wa\.me\/919876543210\?text=Hi%20Saathi/);
});

test('landing page shows launching-soon state without display number', () => {
  const html = landingPage(loadConfig({}));
  assert.match(html, /WhatsApp chat launching soon/);
  assert.doesNotMatch(html, /wa\.me\//);
});
