'use strict';

/**
 * Central configuration, read only from environment variables.
 *
 * FREE_MODE=true switches on the ₹0 beta stack defaults:
 *  - Groq free AI preset (unless AI_PROVIDER/AI_BASE_URL/AI_MODEL are set)
 *  - a hard monthly WhatsApp outbound budget (default 950, under Meta's
 *    1,000 free service messages/month in India) with a proactive
 *    sub-budget and a reserve kept for user replies
 *  - template messages disabled (they cost money)
 *  - tighter Couple Mode frequency caps and fewer reply bubbles
 *  - daily AI request/token guard aligned to Groq's free limits
 * Every default is overridable via its own env var.
 */

const AI_PRESETS = {
  groq: {
    baseUrl: 'https://api.groq.com/openai/v1',
    // Current Groq free-plan model; override with AI_MODEL if Groq renames it.
    model: 'openai/gpt-oss-120b',
  },
  gemini: {
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    // Verify the exact free model name in Google AI Studio; override AI_MODEL.
    model: 'gemini-3.5-flash-lite',
  },
  openai: {
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
  },
};

function loadConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV || 'development';
  const num = (v, d) => (Number.isFinite(Number(v)) && v !== undefined && v !== '' ? Number(v) : d);
  const bool = (v, d = false) => (v === undefined || v === '' ? d : /^(true|1|yes|on)$/i.test(String(v).trim()));

  const freeMode = bool(env.FREE_MODE, false);

  // AI provider preset: explicit AI_PROVIDER wins; in Free Mode the default
  // provider is Groq (free tier, better privacy terms than Gemini free).
  const provider = (env.AI_PROVIDER || (freeMode ? 'groq' : 'openai')).toLowerCase();
  const preset = AI_PRESETS[provider] || null;

  const defaultTimezone = env.DEFAULT_TIMEZONE || 'Asia/Kolkata';

  return {
    nodeEnv,
    isProduction: nodeEnv === 'production',
    port: num(env.PORT, 3000),
    appName: env.APP_NAME || 'Saathi — WhatsApp AI Companion',
    adminToken: env.ADMIN_TOKEN || '',
    freeMode,
    whatsapp: {
      token: env.WHATSAPP_TOKEN || '',
      phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID || '',
      // Public number people message (digits with country code, e.g. 9198...).
      // Used only for the landing-page "Chat on WhatsApp" wa.me button.
      displayNumber: String(env.WHATSAPP_DISPLAY_NUMBER || '').replace(/\D/g, ''),
      verifyToken: env.WHATSAPP_VERIFY_TOKEN || '',
      appSecret: env.WHATSAPP_APP_SECRET || '',
      graphApiVersion: env.GRAPH_API_VERSION || 'v22.0',
      allowUnsigned:
        nodeEnv !== 'production' && env.ALLOW_UNSIGNED_WEBHOOKS === 'true',
      // Approved template for proactive messages outside the 24h window.
      // Ignored in Free Mode: templates cost money, so they are never sent.
      proactiveTemplate: env.WHATSAPP_PROACTIVE_TEMPLATE || '',
      proactiveTemplateLang: env.WHATSAPP_PROACTIVE_TEMPLATE_LANG || 'en_US',
    },
    ai: {
      provider,
      apiKey: env.AI_API_KEY || '',
      baseUrl: (env.AI_BASE_URL || (preset && preset.baseUrl) || 'https://api.openai.com/v1').replace(/\/+$/, ''),
      model: env.AI_MODEL || (preset && preset.model) || 'gpt-4o-mini',
    },
    storePath: env.STORE_PATH || './data/users.json',
    storage: {
      // Optional free persistent storage (Upstash Redis REST). When both are
      // set, state survives Render free spin-down/redeploy. See README.
      upstashUrl: (env.UPSTASH_REDIS_REST_URL || '').replace(/\/+$/, ''),
      upstashToken: env.UPSTASH_REDIS_REST_TOKEN || '',
      upstashKey: env.UPSTASH_STATE_KEY || 'saathi:state:v1',
      remoteDebounceMs: num(env.STORAGE_REMOTE_DEBOUNCE_MS, 500),
    },
    // Free Mode guardrails (enforced when freeMode is on; outbound/AI usage
    // is always counted so enabling Free Mode later stays accurate).
    free: {
      monthlyMessageCap: num(env.FREE_MONTHLY_MESSAGE_CAP, 950),
      proactiveMonthlyCap: num(env.FREE_PROACTIVE_MONTHLY_CAP, 300),
      replyReserve: num(env.FREE_REPLY_RESERVE, 150),
      budgetTimezone: env.FREE_BUDGET_TIMEZONE || defaultTimezone,
      maxBubbles: num(env.FREE_MAX_BUBBLES, 2),
      // Groq free plan is ~1,000 requests/day and ~200k tokens/day per model;
      // default caps sit slightly under so we fall back before a hard 429.
      aiDailyRequestCap: num(env.FREE_AI_DAILY_REQUEST_CAP, 900),
      aiDailyTokenCap: num(env.FREE_AI_DAILY_TOKEN_CAP, 180000),
      aiHistoryMessages: num(env.FREE_AI_HISTORY_MESSAGES, 6),
      aiMaxTokens: num(env.FREE_AI_MAX_TOKENS, 180),
      frequencyCaps: {
        light: {
          maxPerDay: num(env.FREE_LIGHT_MAX_PER_DAY, 2),
          minIntervalMinutes: num(env.FREE_LIGHT_MIN_INTERVAL_MINUTES, 360),
        },
        couple: {
          maxPerDay: num(env.FREE_COUPLE_MAX_PER_DAY, 3),
          minIntervalMinutes: num(env.FREE_COUPLE_MIN_INTERVAL_MINUTES, 240),
        },
        full: {
          maxPerDay: num(env.FREE_FULL_MAX_PER_DAY, 5),
          minIntervalMinutes: num(env.FREE_FULL_MIN_INTERVAL_MINUTES, 180),
        },
      },
    },
    couple: {
      maxPerDayFull: num(env.COUPLE_MAX_PER_DAY_FULL, 24),
      minIntervalMinutesFull: num(env.COUPLE_MIN_INTERVAL_MINUTES_FULL, 45),
      defaultTimezone,
      mediaUrls: (env.COUPLE_MEDIA_URLS || '').split(',').map((s) => s.trim()).filter(Boolean),
      voiceNoteUrl: env.COUPLE_VOICE_NOTE_URL || '',
      videoMessageUrl: env.COUPLE_VIDEO_MESSAGE_URL || '',
    },
    schedulerIntervalMs: num(env.SCHEDULER_INTERVAL_MS, 60000),
    messageSplitDelayMs: num(env.MESSAGE_SPLIT_DELAY_MS, 700),
    // Explicit MESSAGE_MAX_BUBBLES wins; otherwise Free Mode defaults to
    // fewer bubbles (each bubble is a separate billable WhatsApp message).
    maxBubbles: num(env.MESSAGE_MAX_BUBBLES, freeMode ? num(env.FREE_MAX_BUBBLES, 2) : 3),
    rateLimitPerMinute: num(env.RATE_LIMIT_PER_MINUTE, 30),
  };
}

/** Human-readable startup warnings; never prints secret values. */
function configWarnings(config) {
  const warnings = [];
  if (config.freeMode) {
    warnings.push(
      `FREE_MODE on — WhatsApp outbound hard-capped at ${config.free.monthlyMessageCap}/month ` +
        `(proactive max ${config.free.proactiveMonthlyCap}, last ${config.free.replyReserve} reserved for replies), ` +
        `templates disabled, AI provider preset: ${config.ai.provider}.`
    );
    if (config.whatsapp.proactiveTemplate) {
      warnings.push('WHATSAPP_PROACTIVE_TEMPLATE is set but will NOT be sent in Free Mode (templates cost money).');
    }
    if (!config.storage.upstashUrl || !config.storage.upstashToken) {
      warnings.push(
        'Free Mode without Upstash storage — on Render free hosting the local filesystem is wiped on sleep/redeploy, ' +
          'so user memory will reset. Set UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN (free tier) to persist.'
      );
    }
    if (config.ai.provider === 'gemini') {
      warnings.push(
        'AI_PROVIDER=gemini — Gemini free-tier content may be used to improve Google products. ' +
          'Groq (AI_PROVIDER=groq) is recommended for private companion chats.'
      );
    }
  }
  if (!config.whatsapp.token || !config.whatsapp.phoneNumberId) {
    warnings.push('WHATSAPP_TOKEN / WHATSAPP_PHONE_NUMBER_ID missing — WhatsApp sends run in DEMO mode (logged, not delivered).');
  }
  if (!config.whatsapp.verifyToken) {
    warnings.push('WHATSAPP_VERIFY_TOKEN missing — Meta webhook verification will fail until you set it.');
  }
  if (!config.whatsapp.appSecret && !config.whatsapp.allowUnsigned) {
    warnings.push('WHATSAPP_APP_SECRET missing — webhook POSTs will be rejected (set it, or ALLOW_UNSIGNED_WEBHOOKS=true for local dev only).');
  }
  if (config.whatsapp.allowUnsigned) {
    warnings.push('ALLOW_UNSIGNED_WEBHOOKS=true — unsigned webhooks accepted. Local development only!');
  }
  if (!config.ai.apiKey) {
    warnings.push('AI_API_KEY missing — replies run in DEMO mode with canned persona lines.');
  }
  if (!config.freeMode && !config.whatsapp.proactiveTemplate) {
    warnings.push('WHATSAPP_PROACTIVE_TEMPLATE not set — proactive Couple Mode messages outside the 24-hour window will be skipped (free-form is not allowed there).');
  }
  if (!config.adminToken) {
    warnings.push('ADMIN_TOKEN not set — /admin is disabled.');
  }
  return warnings;
}

/** Mask a phone number for logs/admin: keep only the last 2 digits. */
function maskPhone(value) {
  const digits = String(value || '').replace(/\D/g, '');
  return digits.length > 2 ? `***${digits.slice(-2)}` : '***';
}

module.exports = { loadConfig, configWarnings, maskPhone, AI_PRESETS };
