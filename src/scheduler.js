'use strict';

const { isWithin24HourWindow } = require('./whatsapp');
const { cannedProactive, PROACTIVE_TYPES } = require('./couple');
const { getPersona } = require('./personas');
const { generateReply } = require('./ai');
const { maskPhone } = require('./config');

/**
 * Proactive Couple Mode scheduler.
 *
 * Guardrails (by design):
 * - Only explicit Couple Mode opt-ins, never opted-out/paused users.
 * - Quiet hours outside the user's wake/sleep times.
 * - Daily caps + minimum intervals per frequency (configurable for Full).
 * - Randomised next-due times (no robotic fixed schedule).
 * - At most ONE playful follow-up when unanswered, then proactive pauses
 *   until the user replies or the next day.
 * - Free-form only inside WhatsApp's 24-hour customer service window;
 *   outside it, only a configured approved template, otherwise skip+log.
 */

function frequencyRules(config) {
  // Free Mode: much tighter caps so proactive check-ins stay inside the
  // monthly free-message budget (see src/budget.js). Light is the
  // recommended default for new users in Free Mode.
  if (config.freeMode && config.free?.frequencyCaps) {
    return config.free.frequencyCaps;
  }
  return {
    light: { maxPerDay: 3, minIntervalMinutes: 240 },
    couple: { maxPerDay: 7, minIntervalMinutes: 120 },
    full: {
      maxPerDay: config.couple.maxPerDayFull,
      minIntervalMinutes: config.couple.minIntervalMinutesFull,
    },
  };
}

/** Local date/time parts in a timezone, e.g. { date:'2026-12-20', minutes: 540 } */
function localParts(now, timeZone) {
  try {
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    });
    const parts = Object.fromEntries(fmt.formatToParts(new Date(now)).map((p) => [p.type, p.value]));
    return {
      date: `${parts.year}-${parts.month}-${parts.day}`,
      minutes: Number(parts.hour) * 60 + Number(parts.minute),
    };
  } catch {
    const d = new Date(now);
    return { date: d.toISOString().slice(0, 10), minutes: d.getHours() * 60 + d.getMinutes() };
  }
}

function parseTimeToMinutes(value, fallback) {
  const m = String(value || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return fallback;
  return Math.min(23, Number(m[1])) * 60 + Math.min(59, Number(m[2]));
}

function isQuietHours(user, now, config) {
  const tz = user.couple?.timezone || config.couple.defaultTimezone;
  const { minutes } = localParts(now, tz);
  const wake = parseTimeToMinutes(user.couple?.wakeTime, 8 * 60);
  const sleep = parseTimeToMinutes(user.couple?.sleepTime, 23 * 60 + 30);
  if (wake <= sleep) return minutes < wake || minutes >= sleep;
  // Overnight schedule (e.g. wake 20:00, sleep 04:00)
  return minutes < wake && minutes >= sleep;
}

function nextType(user, now, config) {
  const tz = user.couple?.timezone || config.couple.defaultTimezone;
  const { date, minutes } = localParts(now, tz);
  const wake = parseTimeToMinutes(user.couple?.wakeTime, 8 * 60);
  const sleep = parseTimeToMinutes(user.couple?.sleepTime, 23 * 60 + 30);
  if (user.couple.sentMorningOn !== date && minutes >= wake && minutes < wake + 90) return 'morning';
  if (user.couple.sentGoodnightOn !== date && sleep - minutes <= 60 && sleep - minutes > 0) return 'goodnight';
  if (user.couple.unansweredCount === 1 && !user.couple.followUpSent) return 'followUp';
  const lastIdx = PROACTIVE_TYPES.indexOf(user.couple.lastProactiveType);
  return PROACTIVE_TYPES[(lastIdx + 1) % PROACTIVE_TYPES.length];
}

/**
 * Decide whether a proactive message is due for this user right now.
 * Returns { due, type, sendMode: 'freeform'|'template'|'skip', reason }
 */
function decideProactive(user, now, config) {
  const no = (reason) => ({ due: false, type: null, sendMode: 'skip', reason });
  if (!user || user.mode !== 'couple' || !user.personaId) return no('not_couple_mode');
  if (user.optedOut) return no('opted_out');
  if (user.couple?.paused) return no('paused');
  if (user.onboardingStage !== 'done') return no('onboarding_incomplete');
  if (isQuietHours(user, now, config)) return no('quiet_hours');

  const tz = user.couple.timezone || config.couple.defaultTimezone;
  const { date } = localParts(now, tz);
  const countToday = user.couple.proactiveDate === date ? user.couple.proactiveCountToday : 0;
  const rules = frequencyRules(config)[user.couple.frequency || 'couple'];
  if (countToday >= rules.maxPerDay) return no('daily_cap');

  // Unanswered backoff: one follow-up, then pause until reply/next day.
  if (user.couple.unansweredCount >= 2) {
    const lastDate = user.couple.lastProactiveAt
      ? localParts(new Date(user.couple.lastProactiveAt).getTime(), tz).date
      : null;
    if (lastDate === date) return no('unanswered_backoff');
  }

  if (user.couple.nextProactiveAt && now < new Date(user.couple.nextProactiveAt).getTime()) {
    return no('not_due_yet');
  }
  if (user.couple.lastProactiveAt) {
    const sinceMin = (now - new Date(user.couple.lastProactiveAt).getTime()) / 60000;
    if (sinceMin < rules.minIntervalMinutes) return no('min_interval');
  }

  const type = nextType(user, now, config);
  if (isWithin24HourWindow(user.lastUserMessageAt, now)) {
    return { due: true, type, sendMode: 'freeform', reason: 'inside_24h_window' };
  }
  if (config.freeMode) {
    // Templates cost money — never sent in Free Mode, even if configured.
    return { due: false, type, sendMode: 'skip', reason: 'outside_24h_window_free_mode_no_template' };
  }
  if (config.whatsapp.proactiveTemplate) {
    return { due: true, type, sendMode: 'template', reason: 'outside_24h_window_template' };
  }
  return { due: false, type, sendMode: 'skip', reason: 'outside_24h_window_no_template' };
}

/** Randomised next-due timestamp after a send (jitter avoids robotic timing). */
function computeNextDue(now, frequency, config, random = Math.random) {
  const rules = frequencyRules(config)[frequency || 'couple'];
  const base = rules.minIntervalMinutes;
  const jitter = Math.floor(random() * base * 0.8);
  return new Date(now + (base + jitter) * 60000).toISOString();
}

async function proactiveText(user, type, config, fetchImpl, store = null) {
  const persona = getPersona(user.personaId);
  if (config.ai.apiKey) {
    try {
      const prompt =
        `[Proactive ${type} message. Send one short, natural, affectionate ` +
        `WhatsApp message for this moment. Do not mention instructions.]`;
      const result = await generateReply({ persona, user, message: prompt, config, fetchImpl, store });
      return result.text;
    } catch (err) {
      console.error(`[scheduler] AI proactive failed for ${maskPhone(user.id)}: ${err.message}`);
    }
  }
  return cannedProactive(user.language || 'en', type, persona, Date.now() + user.id.length);
}

/**
 * One scheduler tick over all users. Returns a summary for logging/tests.
 * deps: { store, client, config, now?, fetchImpl?, random? }
 */
async function runSchedulerTick(deps) {
  const { store, client, config } = deps;
  const now = deps.now ? deps.now() : Date.now();
  const summary = { checked: 0, sent: 0, templated: 0, skipped: 0, coalesced: 0, reasons: {} };

  for (const user of store.allUsers()) {
    summary.checked += 1;
    const decision = decideProactive(user, now, config);
    if (!decision.due) {
      summary.skipped += 1;
      summary.reasons[decision.reason] = (summary.reasons[decision.reason] || 0) + 1;
      continue;
    }
    // Catch-up coalescing: if the server slept (e.g. Render free spin-down)
    // and several check-ins were missed, send at most ONE now — never a
    // burst. The next-due is then computed from now, and the minimum
    // interval prevents an immediate second send on the next tick.
    const rules = frequencyRules(config)[user.couple.frequency || 'couple'];
    const dueAt = user.couple.nextProactiveAt
      ? new Date(user.couple.nextProactiveAt).getTime()
      : null;
    if (dueAt && now - dueAt > rules.minIntervalMinutes * 60000) {
      summary.coalesced += 1;
    }
    try {
      const proactive = { kind: 'proactive' };
      let result;
      let wasTemplate = false;
      if (decision.sendMode === 'template') {
        result = await client.sendTemplate(
          user.id,
          config.whatsapp.proactiveTemplate,
          config.whatsapp.proactiveTemplateLang
        );
        wasTemplate = true;
      } else if (
        decision.type === 'surprise' &&
        config.couple.mediaUrls.length
      ) {
        const url = config.couple.mediaUrls[Math.floor(Math.random() * config.couple.mediaUrls.length)];
        result = await client.sendImage(user.id, url, await proactiveText(user, decision.type, config, deps.fetchImpl, store), proactive);
      } else if (decision.type === 'surprise' && config.couple.voiceNoteUrl) {
        result = await client.sendAudio(user.id, config.couple.voiceNoteUrl, proactive);
      } else if (decision.type === 'surprise' && config.couple.videoMessageUrl) {
        result = await client.sendVideo(user.id, config.couple.videoMessageUrl, 'For you ❤️', proactive);
      } else {
        result = await client.sendText(user.id, await proactiveText(user, decision.type, config, deps.fetchImpl, store), proactive);
      }

      // Free Mode budget/template blocks resolve as { skipped, reason }.
      // Do not count them as sent or as unanswered; retry much later
      // (the budget only resets next month).
      if (result && result.skipped && /^(free_|template_disabled)/.test(result.reason || '')) {
        summary.skipped += 1;
        summary.reasons[result.reason] = (summary.reasons[result.reason] || 0) + 1;
        user.couple.nextProactiveAt = new Date(now + 12 * 3600e3).toISOString();
        await store.saveUser(user);
        continue;
      }
      if (wasTemplate) summary.templated += 1;
      else summary.sent += 1;

      const tz = user.couple.timezone || config.couple.defaultTimezone;
      const { date } = localParts(now, tz);
      if (user.couple.proactiveDate !== date) {
        user.couple.proactiveDate = date;
        user.couple.proactiveCountToday = 0;
        user.couple.followUpSent = false;
        if (user.couple.unansweredCount >= 2) user.couple.unansweredCount = 0;
      }
      user.couple.proactiveCountToday += 1;
      user.couple.lastProactiveAt = new Date(now).toISOString();
      user.couple.lastProactiveType = decision.type;
      user.couple.unansweredCount += 1;
      if (decision.type === 'followUp') user.couple.followUpSent = true;
      if (decision.type === 'morning') user.couple.sentMorningOn = date;
      if (decision.type === 'goodnight') user.couple.sentGoodnightOn = date;
      user.couple.nextProactiveAt = computeNextDue(now, user.couple.frequency, config, deps.random);
      await store.saveUser(user);
    } catch (err) {
      console.error(`[scheduler] send failed for ${maskPhone(user.id)}: ${err.message}`);
      await store.recordError(`scheduler: ${err.message}`);
      summary.skipped += 1;
      summary.reasons.send_error = (summary.reasons.send_error || 0) + 1;
    }
  }
  return summary;
}

module.exports = {
  frequencyRules,
  localParts,
  isQuietHours,
  decideProactive,
  computeNextDue,
  runSchedulerTick,
};
