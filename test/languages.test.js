'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  LANGUAGES, languageListRows, matchTypedLanguage, getLanguage, t,
} = require('../src/languages');
const { buildSystemPrompt, demoReply } = require('../src/ai');
const { getPersona } = require('../src/personas');

test('main language list has 9 languages + More (10 rows max)', () => {
  const rows = languageListRows('main');
  assert.equal(rows.length, 10);
  assert.equal(rows[9].id, 'lang:more');
  const codes = rows.map((r) => r.id);
  for (const expected of ['lang:en', 'lang:hinglish', 'lang:hi', 'lang:bn', 'lang:mr', 'lang:ta', 'lang:te', 'lang:gu', 'lang:pa']) {
    assert.ok(codes.includes(expected), expected);
  }
});

test('more-languages list has Kannada, Malayalam, Odia, Assamese, Urdu', () => {
  const rows = languageListRows('more');
  assert.deepEqual(rows.map((r) => r.id), ['lang:kn', 'lang:ml', 'lang:or', 'lang:as', 'lang:ur']);
  assert.equal(LANGUAGES.length, 14);
});

test('typed language matching by name, native script, alias and number', () => {
  assert.equal(matchTypedLanguage('Hindi', 'main').code, 'hi');
  assert.equal(matchTypedLanguage('हिन्दी', 'main').code, 'hi');
  assert.equal(matchTypedLanguage('hinglish', 'main').code, 'hinglish');
  assert.equal(matchTypedLanguage('বাংলা', 'main').code, 'bn');
  assert.equal(matchTypedLanguage('more languages', 'main'), 'more');
  assert.equal(matchTypedLanguage('10', 'main'), 'more');
  assert.equal(matchTypedLanguage('2', 'main').code, 'hinglish');
  assert.equal(matchTypedLanguage('1', 'more').code, 'kn');
  assert.equal(matchTypedLanguage('klingon', 'main'), null);
});

test('localized strings exist for main languages and fall back gracefully', () => {
  for (const code of ['en', 'hinglish', 'hi', 'bn', 'mr', 'ta', 'te', 'gu', 'pa']) {
    assert.ok(getLanguage(code).strings.help, code);
    assert.ok(getLanguage(code).strings.stopped, code);
    assert.ok(getLanguage(code).strings.chooseGender, code);
  }
  assert.match(t('hi', 'confirm'), /हिन्दी/);
  assert.ok(t('kn', 'help').startsWith('Commands')); // English fallback
});

test('AI prompt and demo reply use the selected language', () => {
  const persona = getPersona('aarohi');
  const hindiUser = { language: 'hi', mode: 'couple', memory: { likes: [], facts: [] }, history: [] };
  const prompt = buildSystemPrompt(persona, hindiUser);
  assert.match(prompt, /Devanagari/);
  assert.match(prompt, /girlfriend/);
  assert.match(prompt, /Never claim to be human/);

  const hinglishUser = { language: 'hinglish', mode: 'friend', memory: {}, history: [] };
  assert.match(buildSystemPrompt(persona, hinglishUser), /Roman script/);
  assert.match(demoReply(persona, hinglishUser, 'hello'), /Kaise ho/);
  assert.match(demoReply(persona, hindiUser, 'hello'), /नमस्ते/);
  assert.match(demoReply(persona, { language: 'ta', mode: 'friend' }, 'hello'), /ஹாய்/);
});
