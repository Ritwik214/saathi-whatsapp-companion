'use strict';

const { loadConfig, configWarnings } = require('./config');
const { JsonStore } = require('./store');
const { createWhatsAppClient } = require('./whatsapp');
const { createApp } = require('./app');
const { runSchedulerTick } = require('./scheduler');
const { wrapClientWithBudget } = require('./budget');

async function main() {
  const config = loadConfig();
  console.log(`[startup] ${config.appName} v1.1.0 (${config.nodeEnv})${config.freeMode ? ' [FREE_MODE]' : ''}`);
  for (const warning of configWarnings(config)) {
    console.log(`[startup] ⚠ ${warning}`);
  }

  const store = new JsonStore(config.storePath, {
    remote: {
      url: config.storage.upstashUrl,
      token: config.storage.upstashToken,
      key: config.storage.upstashKey,
      debounceMs: config.storage.remoteDebounceMs,
    },
  });
  await store.init(); // loads Upstash state when configured; safe local fallback otherwise
  // Every outbound WhatsApp message passes the budget guard (enforced in
  // Free Mode, counted always). Scheduler sends are marked proactive.
  const client = wrapClientWithBudget(createWhatsAppClient(config), { store, config });
  const server = createApp({ config, store, client });

  server.listen(config.port, () => {
    console.log(`[startup] listening on port ${config.port}`);
    console.log(`[startup] landing: /  health: /health  webhook: /webhook`);
  });

  // Proactive Couple Mode scheduler (opt-in users only; see scheduler.js).
  const timer = setInterval(() => {
    runSchedulerTick({ store, client, config })
      .then((s) => {
        if (s.sent || s.templated) {
          console.log(`[scheduler] sent=${s.sent} templated=${s.templated} skipped=${s.skipped}`);
        }
      })
      .catch((err) => console.error(`[scheduler] tick failed: ${err.message}`));
  }, config.schedulerIntervalMs);
  timer.unref();

  let shuttingDown = false;
  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[shutdown] ${signal} received, closing…`);
    clearInterval(timer);
    server.close(async () => {
      await store.flush();
      console.log('[shutdown] done');
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 8000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

if (require.main === module) {
  main().catch((err) => {
    console.error(`[startup] fatal: ${err.message}`);
    process.exit(1);
  });
}

module.exports = { main };
