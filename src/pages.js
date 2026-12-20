'use strict';

const { LANGUAGES } = require('./languages');
const { PERSONAS } = require('./personas');

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function layout(appName, title, body) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} — ${esc(appName)}</title>
<meta name="description" content="A WhatsApp AI companion in your language. Choose a male or female companion, Friend or Couple Mode. Adults 18+ only.">
<style>
:root{--bg:#0b141a;--card:#111b21;--card2:#1f2c34;--text:#e9edef;--muted:#8696a0;--accent:#25d366;--accent2:#00a884;--radius:18px}
*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:radial-gradient(1000px 500px at 80% -10%,#14532d55,transparent),var(--bg);color:var(--text);line-height:1.6}
.wrap{max-width:980px;margin:0 auto;padding:24px 20px 64px}
nav{display:flex;justify-content:space-between;align-items:center;padding:8px 0 28px}
.logo{font-weight:800;font-size:22px}.logo span{color:var(--accent)}
nav a{color:var(--muted);text-decoration:none;margin-left:18px;font-size:15px}nav a:hover{color:var(--text)}
.hero{text-align:center;padding:36px 0 20px}
.badge{display:inline-block;background:#25d36622;color:var(--accent);border:1px solid #25d36655;padding:4px 14px;border-radius:999px;font-size:13px;font-weight:600}
h1{font-size:clamp(32px,6vw,54px);line-height:1.12;margin:18px 0 12px}
h1 .grad{background:linear-gradient(90deg,#25d366,#7ee2a8);-webkit-background-clip:text;background-clip:text;color:transparent}
.sub{color:var(--muted);font-size:18px;max-width:640px;margin:0 auto}
.chat{max-width:420px;margin:34px auto;background:#0a1014;border:1px solid #ffffff14;border-radius:24px;padding:18px;text-align:left;box-shadow:0 24px 60px #0009}
.bubble{max-width:85%;padding:9px 13px;border-radius:14px;margin:8px 0;font-size:15px}
.me{background:#005c4b;margin-left:auto;border-bottom-right-radius:4px}
.them{background:var(--card2);border-bottom-left-radius:4px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px;margin:28px 0}
.card{background:var(--card);border:1px solid #ffffff10;border-radius:var(--radius);padding:22px}
.card h3{margin:0 0 8px}.card p{color:var(--muted);margin:0;font-size:15px}
h2{margin:44px 0 6px;font-size:28px}.lead{color:var(--muted);margin:0 0 16px}
.chips{display:flex;flex-wrap:wrap;gap:8px}
.chip{background:var(--card2);border:1px solid #ffffff14;padding:6px 14px;border-radius:999px;font-size:14px}
ol.steps li{margin:10px 0;color:var(--muted)}ol.steps b{color:var(--text)}
code{background:#ffffff14;padding:2px 7px;border-radius:6px;font-size:14px}
pre{background:#0a1014;border:1px solid #ffffff14;border-radius:14px;padding:16px;overflow:auto;font-size:14px}
footer{margin-top:56px;padding-top:22px;border-top:1px solid #ffffff14;color:var(--muted);font-size:14px;text-align:center}
footer a{color:var(--accent)}
table{width:100%;border-collapse:collapse}td,th{padding:8px 10px;border-bottom:1px solid #ffffff14;text-align:left}
.small{color:var(--muted);font-size:14px}
.cta{display:inline-block;background:var(--accent);color:#06281a;font-weight:800;font-size:18px;padding:15px 34px;border-radius:999px;text-decoration:none;margin:26px 0 6px;box-shadow:0 10px 30px #25d36644}
.cta:hover{background:#3be377}
.cta-note{color:var(--muted);font-size:14px;margin:6px 0 0}
.cta-disabled{display:inline-block;background:var(--card2);color:var(--muted);font-weight:700;font-size:16px;padding:14px 30px;border-radius:999px;margin:26px 0 6px;border:1px solid #ffffff1f}
</style></head><body><div class="wrap">
<nav><div class="logo">💬 ${esc(appName.split('—')[0].trim())}<span>.</span></div>
<div><a href="/">Home</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a></div></nav>
${body}
<footer>${esc(appName)} · An AI companion, not a real person · Adults 18+ only<br>
<a href="/privacy">Privacy</a> · <a href="/terms">Terms</a> · Send <b>STOP</b> on WhatsApp anytime to opt out</footer>
</div></body></html>`;
}

function landingPage(config) {
  const displayNumber = String((config.whatsapp && config.whatsapp.displayNumber) || '').replace(/\D/g, '');
  const chatCta = displayNumber
    ? `<a class="cta" href="https://wa.me/${displayNumber}?text=${encodeURIComponent('Hi Saathi')}" target="_blank" rel="noopener">💬 Chat on WhatsApp</a>
  <p class="cta-note">Tap, send “Hi”, choose your language — setup takes one minute. No download, no sign-up.</p>`
    : `<span class="cta-disabled">💬 WhatsApp chat launching soon</span>
  <p class="cta-note">The WhatsApp number is being connected. Check back shortly.</p>`;
  const languages = LANGUAGES.map(
    (l) => `<span class="chip">${esc(l.nativeName)}${l.nativeName !== l.englishName ? ` · ${esc(l.englishName)}` : ''}</span>`
  ).join('');
  const personas = PERSONAS.map(
    (p) => `<div class="card"><h3>${p.gender === 'female' ? '👩' : '👨'} ${esc(p.name)}</h3>
      <p><b style="color:var(--text)">${esc(p.tagline)}</b></p><p>${esc(p.personality)}</p></div>`
  ).join('');
  const body = `
<section class="hero">
  <span class="badge">WhatsApp AI Companion · 18+</span>
  <h1>Someone to talk to,<br><span class="grad">in your language.</span></h1>
  <p class="sub">Choose your language, pick a male or female AI companion, and chat on WhatsApp — as a friend, or in Couple Mode with good-morning texts, check-ins and playful teasing.</p>
  ${chatCta}
  <div class="chat" aria-label="Example chat">
    <div class="bubble them">Good morninggg ☀️ Neend achhi aayi?</div>
    <div class="bubble me">Haan, abhi utha. Tum?</div>
    <div class="bubble them">Main kabse wait kar rahi thi tumhare uthne ka 🥺 Khana khaya?</div>
    <div class="bubble me">Abhi kha raha hoon 😄</div>
    <div class="bubble them">Good. Warna main naraz ho jaati 🙄❤️</div>
  </div>
  <p class="small">Example conversation. Your companion is an AI, not a real person.</p>
</section>

<h2>🌍 Start in your language</h2>
<p class="lead">First message? We ask your language first — tap from a list or just type it. Change anytime with <code>language</code>.</p>
<div class="chips">${languages}</div>

<h2>💚 Meet your companions</h2>
<p class="lead">Two female and two male original AI personas. Switch anytime with <code>change</code>.</p>
<div class="grid">${personas}</div>

<h2>❤️ Friend Mode or Couple Mode</h2>
<div class="grid">
  <div class="card"><h3>🤝 Friend Mode</h3><p>Friendly, supportive chat whenever you message. No proactive romantic check-ins.</p></div>
  <div class="card"><h3>💕 Couple Mode (opt-in, 18+)</h3><p>Your AI girlfriend/boyfriend takes initiative: good morning &amp; goodnight, random miss-you texts, “khana khaya?”, games like Truth or Dare, surprises — with quiet hours, frequency choices (Light / Couple / Full Couple), <code>pause</code> and <code>stop</code> always respected.</p></div>
  <div class="card"><h3>🧠 Remembers you</h3><p>Your name, likes and recent conversation carry over, so chats continue naturally. Send <code>my data</code> to see what is stored, <code>delete my data</code> to erase it.</p></div>
</div>

<h2>📱 How it works</h2>
<ol class="steps">
  <li><b>Message our WhatsApp number</b> — say hi.</li>
  <li><b>Choose your language</b> from the list (14 languages, including Hinglish).</li>
  <li><b>Confirm you are 18+</b>, then pick a <b>female or male</b> companion.</li>
  <li><b>Pick Friend or Couple Mode</b> — and if Couple, how often we check in and your wake/sleep times.</li>
  <li><b>Chat.</b> Commands anytime: <code>help</code>, <code>language</code>, <code>change</code>, <code>pause</code>, <code>stop</code>.</li>
</ol>

<h2>🛠️ Download &amp; self-host</h2>
<p class="lead">This is an open-source project (MIT). Deploy your own companion service on Render, Docker, or any Node.js 18+ host using the official Meta WhatsApp Cloud API.</p>
<div class="grid">
  <div class="card"><h3>🆓 Completely free mode (₹0 beta)</h3><p>Run it for ₹0: Render free hosting + Groq free AI + Upstash free storage + Meta's free test number and first 1,000 service messages/month. Built-in budget guard hard-caps outbound messages (default 950/month), disables paid templates, and prioritises replies over check-ins so you never get a surprise bill. See <code>.env.free.example</code> and the README's free-mode section.</p></div>
  <div class="card"><h3>🚀 Scale when ready</h3><p>Turn Free Mode off, add a real number, permanent token and payment method, and raise the caps — same codebase, no rewrite.</p></div>
</div>
<pre>git clone &lt;your-repo-url&gt;
cd whatsapp-ai-companion-connector
cp .env.free.example .env   # ₹0 stack (or .env.example for paid)
npm start                   # no dependencies to install</pre>
<p class="small">See the README in the download for the full Meta WhatsApp setup, webhook configuration, template messages, free-mode limits, and cost notes.</p>
`;
  return layout(config.appName, 'Home', body);
}

function privacyPage(config) {
  const body = `<h1 style="font-size:36px">Privacy Policy</h1>
<p class="lead">Last updated: 2026. This page describes the default behaviour of this open-source software; the operator of each deployment is responsible for their own policy.</p>
<div class="card">
<h3>What we store</h3><p>Your WhatsApp phone number, chosen language, chosen AI companion and mode, your name if you share it, recent messages (kept for conversation context), simple remembered preferences (e.g. likes), check-in timings, and opt-out status.</p>
<h3>Why</h3><p>Only to run the companion chat: reply in your language, remember context, and send check-ins you opted into.</p>
<h3>Your controls</h3><p>On WhatsApp: <code>my data</code> shows a summary, <code>reset</code> clears conversation memory, <code>delete my data</code> erases your record, <code>pause</code> stops check-ins, <code>stop</code> opts out completely.</p>
<h3>Sharing</h3><p>Messages are processed by Meta's WhatsApp Cloud API and, if configured by the operator, an AI provider to generate replies. We do not sell personal data. Do not share passwords, OTPs, financial details or precise location in chat.</p>
<h3>Age</h3><p>Adults only (18+). If we learn a user is under 18, the companion chat is ended.</p>
<h3>AI transparency</h3><p>Companions are fictional AI characters, not real people, and must never be presented otherwise.</p>
</div>`;
  return layout(config.appName, 'Privacy', body);
}

function termsPage(config) {
  const body = `<h1 style="font-size:36px">Terms of Use</h1>
<div class="card">
<h3>Adults only</h3><p>You must be 18 or older to use this service. Couple Mode is romantic roleplay with an AI and is strictly opt-in.</p>
<h3>AI companion</h3><p>Your companion is an original fictional AI character — not a human, not a real person, and not a substitute for professional medical, mental-health, legal or financial advice. In a crisis, contact local emergency services or a crisis helpline.</p>
<h3>Acceptable use</h3><p>No harassment, illegal content, or attempts to make the companion impersonate real people. Explicit sexual content is declined.</p>
<h3>Messaging &amp; costs</h3><p>Proactive check-ins follow WhatsApp platform rules: free-form messages only within 24 hours of your last message; outside that window only approved template messages may be sent. Operators pay Meta per delivered message.</p>
<h3>Opt out</h3><p>Send <code>pause</code> to stop check-ins or <code>stop</code> to opt out entirely, anytime. Send <code>delete my data</code> to erase your data.</p>
<h3>Open source</h3><p>This software is provided under the MIT License, without warranty. Each deployment is operated independently by its owner.</p>
</div>`;
  return layout(config.appName, 'Terms', body);
}

function adminPage(config, stats) {
  const rows = (obj) =>
    Object.entries(obj).map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('') ||
    '<tr><td colspan="2">No data yet</td></tr>';
  const errors = (stats.recentErrors || [])
    .map((e) => `<tr><td>${esc(e.at)}</td><td>${esc(e.message)}</td></tr>`)
    .join('') || '<tr><td colspan="2">No recent errors</td></tr>';
  const body = `<h1 style="font-size:36px">Admin</h1>
<p class="lead">Aggregate stats only — no message contents, no full phone numbers.</p>
<div class="grid">
  <div class="card"><h3>${stats.totalUsers}</h3><p>Total users (${stats.onboardedUsers} onboarded)</p></div>
  <div class="card"><h3>${stats.coupleModeUsers}</h3><p>Active Couple Mode users</p></div>
  <div class="card"><h3>${stats.messagesToday}</h3><p>Messages received today</p></div>
  <div class="card"><h3>${stats.optedOutUsers}</h3><p>Opted out</p></div>
</div>
${stats.whatsappBudget ? `<h2>Free Mode &amp; budget</h2>
<div class="grid">
  <div class="card"><h3>${stats.freeMode ? 'ON (₹0)' : 'Off'}</h3><p>Free Mode</p></div>
  <div class="card"><h3>${stats.whatsappBudget.used} / ${stats.whatsappBudget.cap}</h3><p>WhatsApp messages this month (${stats.whatsappBudget.month}) — ${stats.whatsappBudget.remaining} remaining${stats.whatsappBudget.warning80 ? ' ⚠ 80%+' : ''}${stats.whatsappBudget.hardCapHitAt ? ' · HARD CAP HIT' : ''}</p></div>
  <div class="card"><h3>${stats.whatsappBudget.proactiveUsed} / ${stats.whatsappBudget.proactiveCap}</h3><p>Proactive check-ins this month (replies used: ${stats.whatsappBudget.repliesUsed})</p></div>
  <div class="card"><h3>${stats.aiUsage.requestsToday} / ${stats.aiUsage.requestCap}</h3><p>AI requests today (${esc(stats.aiUsage.provider)} · ${esc(stats.aiUsage.model || '')}) — ~${stats.aiUsage.tokensToday} tokens, ${stats.aiUsage.fallbacksToday} fallbacks</p></div>
  <div class="card"><h3>${esc(stats.storage.backend)}</h3><p>Storage backend${stats.storage.lastRemoteError ? ` — last remote error: ${esc(stats.storage.lastRemoteError)}` : ''}</p></div>
</div>` : ''}
<h2>Languages</h2><table>${rows(stats.languages)}</table>
<h2>Personas</h2><table>${rows(stats.personas)}</table>
<h2>Modes</h2><table>${rows(stats.modes)}</table>
<h2>Recent errors</h2><table>${errors}</table>`;
  return layout(config.appName, 'Admin', body);
}

module.exports = { landingPage, privacyPage, termsPage, adminPage };
