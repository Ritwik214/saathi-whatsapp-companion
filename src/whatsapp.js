'use strict';

const crypto = require('crypto');
const { maskPhone } = require('./config');

/* ------------------------------------------------------------------ */
/* Webhook verification + signature                                    */
/* ------------------------------------------------------------------ */

/**
 * Meta's GET verification handshake. Returns the challenge string to echo
 * back, or null if the request should be rejected with 403.
 */
function verifyWebhook(query, expectedVerifyToken) {
  if (!expectedVerifyToken) return null;
  if (
    query['hub.mode'] === 'subscribe' &&
    query['hub.verify_token'] === expectedVerifyToken &&
    typeof query['hub.challenge'] === 'string'
  ) {
    return query['hub.challenge'];
  }
  return null;
}

/**
 * Validate X-Hub-Signature-256: "sha256=" + HMAC-SHA256(rawBody, appSecret).
 * Uses a constant-time comparison.
 */
function isValidSignature(rawBody, signatureHeader, appSecret) {
  if (!appSecret || !signatureHeader || typeof signatureHeader !== 'string') {
    return false;
  }
  const expected =
    'sha256=' +
    crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(signatureHeader);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/* ------------------------------------------------------------------ */
/* Payload parsing                                                     */
/* ------------------------------------------------------------------ */

/**
 * Normalise a WhatsApp webhook payload into { messages, statuses }.
 * Each message: { id, from, timestamp, type, text, buttonId, profileName }
 * Statuses (sent/delivered/read/failed) are returned for logging only —
 * never reply to a status.
 */
function parseWebhookPayload(payload) {
  const messages = [];
  const statuses = [];
  const entries = Array.isArray(payload?.entry) ? payload.entry : [];
  for (const entry of entries) {
    const changes = Array.isArray(entry?.changes) ? entry.changes : [];
    for (const change of changes) {
      const value = change?.value || {};
      const contacts = Array.isArray(value.contacts) ? value.contacts : [];
      const profileByWaId = new Map(
        contacts.map((c) => [c.wa_id, c.profile?.name || null])
      );
      for (const msg of value.messages || []) {
        let text = null;
        let buttonId = null;
        if (msg.type === 'text') text = msg.text?.body ?? null;
        if (msg.type === 'interactive') {
          const reply = msg.interactive?.button_reply || msg.interactive?.list_reply;
          buttonId = reply?.id ?? null;
          text = reply?.title ?? null;
        }
        if (msg.type === 'button') {
          buttonId = msg.button?.payload ?? null;
          text = msg.button?.text ?? null;
        }
        messages.push({
          id: msg.id || null,
          from: msg.from || null,
          timestamp: msg.timestamp ? Number(msg.timestamp) * 1000 : Date.now(),
          type: msg.type || 'unknown',
          text,
          buttonId,
          profileName: profileByWaId.get(msg.from) || null,
          raw: msg,
        });
      }
      for (const status of value.statuses || []) {
        statuses.push({
          id: status.id || null,
          recipientId: status.recipient_id || null,
          status: status.status || null,
          timestamp: status.timestamp ? Number(status.timestamp) * 1000 : null,
        });
      }
    }
  }
  return { messages, statuses };
}

/* ------------------------------------------------------------------ */
/* 24-hour customer service window                                     */
/* ------------------------------------------------------------------ */

const WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Free-form replies are only allowed within 24h of the user's last message.
 * Outside the window, only a pre-approved template message may be sent.
 */
function isWithin24HourWindow(lastUserMessageAt, now = Date.now()) {
  if (!lastUserMessageAt) return false;
  const last = new Date(lastUserMessageAt).getTime();
  return Number.isFinite(last) && now - last < WINDOW_MS;
}

/* ------------------------------------------------------------------ */
/* Sending (Graph API)                                                 */
/* ------------------------------------------------------------------ */

function buildTextPayload(to, body) {
  return {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    type: 'text',
    text: { preview_url: false, body: String(body).slice(0, 4096) },
  };
}

function buildButtonsPayload(to, body, buttons) {
  // WhatsApp allows at most 3 reply buttons, titles up to 20 chars.
  return {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    type: 'interactive',
    interactive: {
      type: 'button',
      body: { text: String(body).slice(0, 1024) },
      action: {
        buttons: buttons.slice(0, 3).map((b) => ({
          type: 'reply',
          reply: { id: String(b.id).slice(0, 256), title: String(b.title).slice(0, 20) },
        })),
      },
    },
  };
}

function buildImagePayload(to, imageUrl, caption) {
  return {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    type: 'image',
    image: { link: imageUrl, ...(caption ? { caption: String(caption).slice(0, 1024) } : {}) },
  };
}

function buildListPayload(to, body, buttonText, rows, sectionTitle = 'Options') {
  // WhatsApp lists: up to 10 rows, row titles up to 24 chars.
  return {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    type: 'interactive',
    interactive: {
      type: 'list',
      body: { text: String(body).slice(0, 4096) },
      action: {
        button: String(buttonText).slice(0, 20),
        sections: [{
          title: String(sectionTitle).slice(0, 24),
          rows: rows.slice(0, 10).map((r) => ({
            id: String(r.id).slice(0, 200),
            title: String(r.title).slice(0, 24),
            ...(r.description ? { description: String(r.description).slice(0, 72) } : {}),
          })),
        }],
      },
    },
  };
}

function buildMediaPayload(to, kind, url, caption) {
  // kind: 'image' | 'audio' | 'video' | 'document' (public URL link)
  return {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    type: kind,
    [kind]: { link: url, ...(caption && kind !== 'audio' ? { caption: String(caption).slice(0, 1024) } : {}) },
  };
}

function buildTemplatePayload(to, templateName, languageCode = 'en_US', components = []) {
  return {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    type: 'template',
    template: {
      name: templateName,
      language: { code: languageCode },
      ...(components.length ? { components } : {}),
    },
  };
}

/**
 * Create a sender bound to config. If token/phone id are not configured,
 * sends are logged (masked) and skipped — so the project runs locally in
 * demo mode without any Meta account.
 */
function createWhatsAppClient(config, fetchImpl = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms))) {
  const { token, phoneNumberId, graphApiVersion } = config.whatsapp;
  const configured = Boolean(token && phoneNumberId);

  async function send(payload) {
    if (!configured) {
      console.log(
        `[whatsapp:demo] would send ${payload.type} to ${maskPhone(payload.to)}` +
          (payload.text ? `: ${payload.text.body.slice(0, 120)}` : '')
      );
      return { skipped: true, reason: 'whatsapp_not_configured' };
    }
    const url = `https://graph.facebook.com/${graphApiVersion}/${phoneNumberId}/messages`;
    let lastError;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetchImpl(url, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) return data;
        const detail = data?.error?.message || res.statusText;
        lastError = new Error(`WhatsApp send failed (${res.status}): ${detail}`);
        // Retry only transient failures (rate limit / server errors).
        if (res.status !== 429 && res.status < 500) throw lastError;
      } catch (err) {
        lastError = err;
        if (/WhatsApp send failed \(4/.test(err.message) && !/\(429\)/.test(err.message)) throw err;
      }
      if (attempt < 2) await sleep(250 * 3 ** attempt);
    }
    throw lastError;
  }

  return {
    configured,
    sendText: (to, body) => send(buildTextPayload(to, body)),
    sendButtons: (to, body, buttons) => send(buildButtonsPayload(to, body, buttons)),
    sendList: (to, body, buttonText, rows, sectionTitle) =>
      send(buildListPayload(to, body, buttonText, rows, sectionTitle)),
    sendAudio: (to, url) => send(buildMediaPayload(to, 'audio', url)),
    sendVideo: (to, url, caption) => send(buildMediaPayload(to, 'video', url, caption)),
    sendImage: (to, imageUrl, caption) => send(buildImagePayload(to, imageUrl, caption)),
    /**
     * Send a pre-approved template — the only way to message a user
     * outside the 24-hour window. Use sparingly and only with opt-in.
     * Example:
     *   await client.sendTemplate(userId, 'hello_world', 'en_US');
     */
    sendTemplate: (to, name, lang, components) =>
      send(buildTemplatePayload(to, name, lang, components)),
  };
}

module.exports = {
  verifyWebhook,
  isValidSignature,
  parseWebhookPayload,
  isWithin24HourWindow,
  buildTextPayload,
  buildButtonsPayload,
  buildListPayload,
  buildMediaPayload,
  buildImagePayload,
  buildTemplatePayload,
  createWhatsAppClient,
};
