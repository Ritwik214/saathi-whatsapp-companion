'use strict';

const { maskPhone } = require('./config');

/**
 * Free Mode budget guard.
 *
 * Meta gives each WhatsApp business number 1,000 free service messages a
 * month in India, then charges per delivered message. To stay at ₹0 this
 * module counts EVERY outbound WhatsApp message (each text bubble,
 * interactive list/button message, media message and template counts as
 * one) and, in Free Mode, hard-stops sends before the cap is crossed:
 *
 *  - monthly hard cap (default 950) — never exceeded;
 *  - proactive sub-budget (default 300/month) so check-ins can't eat the
 *    whole allowance;
 *  - the last `replyReserve` messages (default 150) are kept for replies
 *    to users, so proactive sends stop first;
 *  - template messages are blocked entirely in Free Mode (they cost money);
 *  - at the hard cap nothing is sent — not even a "budget exhausted"
 *    notice, because that notice would itself break the cap. The block is
 *    logged and flagged in /admin instead.
 *
 * Counting is conservative: a reserved message counts even if the Graph
 * API call then fails or WhatsApp runs in demo mode. That can only ever
 * under-send, never overspend.
 *
 * Usage is counted even when Free Mode is off, so turning it on mid-month
 * still protects the remainder of that month.
 */

/** Calendar month key 'YYYY-MM' in a timezone. */
function monthKey(now, timeZone) {
  try {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit' })
        .formatToParts(new Date(now)).map((p) => [p.type, p.value])
    );
    return `${parts.year}-${parts.month}`;
  } catch {
    return new Date(now).toISOString().slice(0, 7);
  }
}

/** Calendar day key 'YYYY-MM-DD' in a timezone. */
function dayKey(now, timeZone) {
  try {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat('en-CA', {
        timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
      }).formatToParts(new Date(now)).map((p) => [p.type, p.value])
    );
    return `${parts.year}-${parts.month}-${parts.day}`;
  } catch {
    return new Date(now).toISOString().slice(0, 10);
  }
}

function emptyBudget(month) {
  return {
    month, total: 0, proactive: 0, replies: 0, templates: 0,
    warned80: false, hardCapHitAt: null, lastBlockedAt: null, lastBlockedReason: null,
  };
}

function emptyAiUsage(day) {
  return { day, requests: 0, tokens: 0, fallbacks: 0 };
}

/** Normalise persisted meta (old v1.0 data has no budget fields). */
function ensureMeta(meta) {
  const m = meta && typeof meta === 'object' ? meta : {};
  m.dailyCounts = m.dailyCounts || {};
  m.recentErrors = m.recentErrors || [];
  if (!m.whatsappBudget || typeof m.whatsappBudget !== 'object') {
    m.whatsappBudget = emptyBudget(null);
  }
  if (!m.aiUsage || typeof m.aiUsage !== 'object') {
    m.aiUsage = emptyAiUsage(null);
  }
  return m;
}

/**
 * Check-and-reserve one outbound message against the budget state.
 * Mutates `meta.whatsappBudget` synchronously (so concurrent callers in
 * this single process cannot race past the cap); the caller persists.
 *
 * kind: 'reply' (default) | 'proactive' | 'template'
 * Returns { allowed, reason, state, warning80 }.
 */
function reserveOutbound(meta, config, kind = 'reply', now = Date.now()) {
  ensureMeta(meta);
  const tz = config.free?.budgetTimezone || config.couple?.defaultTimezone || 'Asia/Kolkata';
  const month = monthKey(now, tz);
  if (meta.whatsappBudget.month !== month) {
    meta.whatsappBudget = emptyBudget(month); // calendar-month reset
  }
  const state = meta.whatsappBudget;
  const cap = config.free?.monthlyMessageCap ?? 950;
  const proactiveCap = config.free?.proactiveMonthlyCap ?? 300;
  const replyReserve = config.free?.replyReserve ?? 150;

  const block = (reason) => {
    state.lastBlockedAt = new Date(now).toISOString();
    state.lastBlockedReason = reason;
    if (reason === 'free_budget_exhausted') state.hardCapHitAt = state.lastBlockedAt;
    return { allowed: false, reason, state, warning80: false };
  };

  if (config.freeMode) {
    if (kind === 'template') return block('template_disabled_free_mode');
    if (state.total >= cap) return block('free_budget_exhausted');
    if (kind === 'proactive') {
      if (state.proactive >= proactiveCap) return block('free_proactive_budget_exhausted');
      // Keep the last `replyReserve` messages for answering users.
      if (state.total + 1 > cap - replyReserve) return block('free_reply_reserve');
    }
  }

  state.total += 1;
  if (kind === 'proactive') state.proactive += 1;
  else if (kind === 'template') state.templates += 1;
  else state.replies += 1;

  let warning80 = false;
  if (config.freeMode && !state.warned80 && state.total >= Math.floor(cap * 0.8)) {
    state.warned80 = true;
    warning80 = true;
  }
  return { allowed: true, reason: 'ok', state, warning80 };
}

/** Read-only budget snapshot for /admin (does not mutate persisted state). */
function budgetSnapshot(meta, config, now = Date.now()) {
  ensureMeta(meta);
  const tz = config.free?.budgetTimezone || config.couple?.defaultTimezone || 'Asia/Kolkata';
  const month = monthKey(now, tz);
  const state = meta.whatsappBudget.month === month ? meta.whatsappBudget : emptyBudget(month);
  const cap = config.free?.monthlyMessageCap ?? 950;
  return {
    freeMode: Boolean(config.freeMode),
    month,
    cap,
    used: state.total,
    remaining: Math.max(0, cap - state.total),
    proactiveUsed: state.proactive,
    proactiveCap: config.free?.proactiveMonthlyCap ?? 300,
    repliesUsed: state.replies,
    templatesUsed: state.templates,
    replyReserve: config.free?.replyReserve ?? 150,
    usagePercent: cap > 0 ? Math.round((state.total / cap) * 100) : 0,
    warning80: state.total >= Math.floor(cap * 0.8),
    hardCapHitAt: state.hardCapHitAt || null,
    lastBlockedAt: state.lastBlockedAt || null,
    lastBlockedReason: state.lastBlockedReason || null,
  };
}

/**
 * Check-and-reserve one AI request against the free daily guard.
 * Mutates meta.aiUsage synchronously; caller persists.
 */
function reserveAiRequest(meta, config, estimatedTokens = 0, now = Date.now()) {
  ensureMeta(meta);
  const tz = config.free?.budgetTimezone || config.couple?.defaultTimezone || 'Asia/Kolkata';
  const day = dayKey(now, tz);
  if (meta.aiUsage.day !== day) meta.aiUsage = emptyAiUsage(day);
  const state = meta.aiUsage;
  if (config.freeMode) {
    const reqCap = config.free?.aiDailyRequestCap ?? 900;
    const tokCap = config.free?.aiDailyTokenCap ?? 180000;
    if (state.requests >= reqCap || state.tokens + estimatedTokens > tokCap) {
      state.fallbacks += 1;
      return { allowed: false, reason: 'ai_daily_cap', state };
    }
  }
  state.requests += 1;
  state.tokens += Math.max(0, Math.round(estimatedTokens) || 0);
  return { allowed: true, reason: 'ok', state };
}

/** Adjust token accounting once the provider reports real usage. */
function adjustAiTokens(meta, delta, config, now = Date.now()) {
  ensureMeta(meta);
  const tz = config.free?.budgetTimezone || config.couple?.defaultTimezone || 'Asia/Kolkata';
  if (meta.aiUsage.day !== dayKey(now, tz)) return meta.aiUsage;
  meta.aiUsage.tokens = Math.max(0, meta.aiUsage.tokens + Math.round(delta || 0));
  return meta.aiUsage;
}

function aiUsageSnapshot(meta, config, now = Date.now()) {
  ensureMeta(meta);
  const tz = config.free?.budgetTimezone || config.couple?.defaultTimezone || 'Asia/Kolkata';
  const day = dayKey(now, tz);
  const state = meta.aiUsage.day === day ? meta.aiUsage : emptyAiUsage(day);
  return {
    day,
    requestsToday: state.requests,
    requestCap: config.free?.aiDailyRequestCap ?? 900,
    tokensToday: state.tokens,
    tokenCap: config.free?.aiDailyTokenCap ?? 180000,
    fallbacksToday: state.fallbacks,
    provider: config.ai?.provider || 'openai',
    model: config.ai?.model || null,
  };
}

/**
 * Wrap a WhatsApp client so every outbound send is budget-checked first.
 * Send methods accept an optional trailing options object: { kind } where
 * kind is 'reply' (default, handler) or 'proactive' (scheduler). Blocked
 * sends resolve to { skipped: true, reason } instead of throwing, so the
 * handler/scheduler degrade gracefully and no notice breaks the cap.
 */
function wrapClientWithBudget(client, deps) {
  const { store, config } = deps;
  const nowFn = deps.now || (() => Date.now());

  async function guarded(kind, to, sendFn) {
    const decision = await store.reserveOutbound(kind, config, nowFn());
    if (decision.warning80) {
      console.warn(
        `[free-mode] ⚠ WhatsApp budget at ${decision.state.total}/${config.free.monthlyMessageCap} ` +
          'messages this month (80%+) — proactive check-ins will stop before replies do.'
      );
    }
    if (!decision.allowed) {
      console.warn(
        `[free-mode] outbound ${kind} to ${maskPhone(to)} blocked: ${decision.reason} ` +
          `(used ${decision.state.total}/${config.free.monthlyMessageCap} this month)`
      );
      return { skipped: true, reason: decision.reason };
    }
    return sendFn();
  }

  const kindOf = (opts, fallback = 'reply') =>
    opts && typeof opts === 'object' && opts.kind ? opts.kind : fallback;

  return {
    configured: client.configured,
    sendText: (to, body, opts) => guarded(kindOf(opts), to, () => client.sendText(to, body)),
    sendButtons: (to, body, buttons, opts) =>
      guarded(kindOf(opts), to, () => client.sendButtons(to, body, buttons)),
    sendList: (to, body, buttonText, rows, sectionTitle, opts) =>
      guarded(kindOf(opts), to, () => client.sendList(to, body, buttonText, rows, sectionTitle)),
    sendImage: (to, url, caption, opts) =>
      guarded(kindOf(opts), to, () => client.sendImage(to, url, caption)),
    sendAudio: (to, url, opts) => guarded(kindOf(opts), to, () => client.sendAudio(to, url)),
    sendVideo: (to, url, caption, opts) =>
      guarded(kindOf(opts), to, () => client.sendVideo(to, url, caption)),
    // Templates are always kind 'template' so Free Mode can block them.
    sendTemplate: (to, name, lang, components) =>
      guarded('template', to, () => client.sendTemplate(to, name, lang, components)),
  };
}

module.exports = {
  monthKey,
  dayKey,
  ensureMeta,
  reserveOutbound,
  budgetSnapshot,
  reserveAiRequest,
  adjustAiTokens,
  aiUsageSnapshot,
  wrapClientWithBudget,
};
