'use strict';

const http = require('http');
const crypto = require('crypto');
const { verifyWebhook, isValidSignature, parseWebhookPayload } = require('./whatsapp');
const { handleMessage } = require('./handler');
const { landingPage, privacyPage, termsPage, adminPage } = require('./pages');
const { maskPhone } = require('./config');

const MAX_BODY_BYTES = 3 * 1024 * 1024; // Meta webhook payloads can reach ~3 MB

function send(res, status, body, contentType = 'text/html; charset=utf-8') {
  res.writeHead(status, {
    'Content-Type': contentType,
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'self'; style-src 'unsafe-inline'; img-src 'self' data:",
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Request body too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function timingSafeEqualString(a, b) {
  const ba = Buffer.from(String(a || ''));
  const bb = Buffer.from(String(b || ''));
  return ba.length === bb.length && ba.length > 0 && crypto.timingSafeEqual(ba, bb);
}

/**
 * Create the HTTP server. deps: { config, store, client }
 * Exported separately from server.js so tests can run it on a random port.
 */
function createApp(deps) {
  const { config, store, client } = deps;
  const rateBuckets = new Map(); // sender -> [timestamps]

  function rateLimited(sender) {
    const now = Date.now();
    const recent = (rateBuckets.get(sender) || []).filter((t) => now - t < 60000);
    recent.push(now);
    rateBuckets.set(sender, recent);
    return recent.length > (config.rateLimitPerMinute || 30);
  }

  async function processPayload(payload) {
    const { messages, statuses } = parseWebhookPayload(payload);
    for (const status of statuses) {
      console.log(`[whatsapp] status ${status.status} for ${maskPhone(status.recipientId)}`);
    }
    for (const msg of messages) {
      if (rateLimited(msg.from)) {
        console.log(`[ratelimit] dropping message from ${maskPhone(msg.from)}`);
        continue;
      }
      try {
        await handleMessage(msg, { store, client, config });
      } catch (err) {
        console.error(`[handler] failed for ${maskPhone(msg.from)}: ${err.message}`);
        await store.recordError(`handler: ${err.message}`);
      }
    }
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const pathName = url.pathname;

      if (req.method === 'GET' && pathName === '/') {
        return send(res, 200, landingPage(config));
      }
      if (req.method === 'GET' && pathName === '/privacy') {
        return send(res, 200, privacyPage(config));
      }
      if (req.method === 'GET' && pathName === '/terms') {
        return send(res, 200, termsPage(config));
      }
      if (req.method === 'GET' && pathName === '/health') {
        return send(
          res,
          200,
          JSON.stringify({
            status: 'ok',
            app: config.appName,
            version: '1.1.0',
            whatsappConfigured: client.configured,
            aiConfigured: Boolean(config.ai.apiKey),
            demoMode: !client.configured || !config.ai.apiKey,
            freeMode: Boolean(config.freeMode),
            aiProvider: config.ai.provider,
            storage: typeof store.storageInfo === 'function' ? store.storageInfo().backend : 'local-json',
            users: store.allUsers().length,
            time: new Date().toISOString(),
          }),
          'application/json'
        );
      }
      if (req.method === 'GET' && (pathName === '/admin' || pathName === '/admin/stats')) {
        if (!config.adminToken) return send(res, 404, 'Not found', 'text/plain');
        const provided =
          req.headers['x-admin-token'] ||
          (req.headers.authorization || '').replace(/^Bearer\s+/i, '') ||
          url.searchParams.get('token');
        if (!timingSafeEqualString(provided, config.adminToken)) {
          return send(res, 401, 'Unauthorized. Provide ADMIN_TOKEN via x-admin-token header.', 'text/plain');
        }
        const stats = store.stats(new Date().toISOString().slice(0, 10), config);
        if (pathName === '/admin/stats') {
          return send(res, 200, JSON.stringify(stats), 'application/json');
        }
        return send(res, 200, adminPage(config, stats));
      }

      if (pathName === '/webhook' && req.method === 'GET') {
        const query = Object.fromEntries(url.searchParams.entries());
        const challenge = verifyWebhook(query, config.whatsapp.verifyToken);
        if (challenge !== null) return send(res, 200, challenge, 'text/plain');
        console.log('[webhook] verification failed (check WHATSAPP_VERIFY_TOKEN)');
        return send(res, 403, 'Forbidden', 'text/plain');
      }

      if (pathName === '/webhook' && req.method === 'POST') {
        const rawBody = await readBody(req);
        if (!config.whatsapp.allowUnsigned) {
          if (!config.whatsapp.appSecret) {
            console.error('[webhook] WHATSAPP_APP_SECRET not set — rejecting POST');
            return send(res, 503, 'Webhook secret not configured', 'text/plain');
          }
          const signature = req.headers['x-hub-signature-256'];
          if (!isValidSignature(rawBody, signature, config.whatsapp.appSecret)) {
            console.log('[webhook] invalid signature — rejecting');
            return send(res, 401, 'Invalid signature', 'text/plain');
          }
        }
        let payload;
        try {
          payload = JSON.parse(rawBody.toString('utf8'));
        } catch {
          return send(res, 400, 'Invalid JSON', 'text/plain');
        }
        // Acknowledge fast; process asynchronously (Meta retries on slow 200s).
        send(res, 200, 'EVENT_RECEIVED', 'text/plain');
        setImmediate(() => {
          processPayload(payload).catch((err) =>
            console.error(`[webhook] processing failed: ${err.message}`)
          );
        });
        return;
      }

      return send(res, 404, 'Not found', 'text/plain');
    } catch (err) {
      console.error(`[server] ${req.method} ${req.url}: ${err.message}`);
      if (!res.headersSent) send(res, err.status || 500, 'Server error', 'text/plain');
    }
  });

  return server;
}

module.exports = { createApp };
