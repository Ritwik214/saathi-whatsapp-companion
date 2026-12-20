'use strict';

const fs = require('fs');
const path = require('path');
const {
  ensureMeta, reserveOutbound, budgetSnapshot,
  reserveAiRequest, adjustAiTokens, aiUsageSnapshot,
} = require('./budget');

/**
 * Per-user state store with two backends behind one interface:
 *
 *  1. Local JSON file (default). Atomic writes (temp + rename), .bak
 *     backup, corrupt-file recovery. Perfect locally and on hosts with a
 *     persistent disk — but Render's free filesystem is wiped on
 *     sleep/redeploy, so memory would reset there.
 *  2. Upstash Redis REST (optional, free tier). Set
 *     UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN and call
 *     `await store.init()` at startup: state (users, budget counters,
 *     dedupe IDs, scheduler state) is loaded from Redis and every change
 *     is persisted back with debounced/coalesced writes + retry, using
 *     only built-in fetch. The local file is still written as a same-
 *     instance backup.
 *
 * Failure behaviour (deliberately conservative):
 *  - If Redis is configured but unreachable/corrupt at startup, we log
 *    loudly, run on local state, and DISABLE remote writes for this
 *    process — so a later recovery can never overwrite newer remote
 *    state with stale local state. Fix the credentials and restart.
 *  - If a remote write fails mid-run, it is retried, then logged and
 *    surfaced in /admin (storage.lastRemoteError); the next change
 *    re-sends the full latest state, so writes self-heal.
 *  - Single-instance assumption: run ONE server instance per state key.
 *    Two instances would last-write-wins each other's state. That is
 *    fine for a free beta; use a real database to scale out.
 */
class JsonStore {
  /**
   * options: { remote: { url, token, key, debounceMs }, fetchImpl, sleep }
   */
  constructor(filePath, options = {}) {
    this.filePath = path.resolve(filePath);
    this.data = { users: {}, seenMessageIds: [], meta: ensureMeta({}) };
    this._writeQueue = Promise.resolve();
    this._fetch = options.fetchImpl || fetch;
    this._sleep = options.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
    const remote = options.remote || {};
    this.remote = {
      url: (remote.url || '').replace(/\/+$/, ''),
      token: remote.token || '',
      key: remote.key || 'saathi:state:v1',
      debounceMs: Number.isFinite(remote.debounceMs) ? remote.debounceMs : 500,
    };
    this.remoteConfigured = Boolean(this.remote.url && this.remote.token);
    this.backend = this.remoteConfigured ? 'upstash-pending' : 'local-json';
    this.remoteHealthy = false;
    this.remoteWritesEnabled = false;
    this.lastRemoteError = null;
    this._remoteTimer = null;
    this._remoteQueue = Promise.resolve();
    this._remoteDirty = false;
    this._load();
  }

  /* ---------------- local file ---------------- */

  _readJson(file) {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  }

  _adopt(parsed) {
    this.data.users = parsed.users || {};
    this.data.seenMessageIds = Array.isArray(parsed.seenMessageIds) ? parsed.seenMessageIds : [];
    this.data.meta = ensureMeta(parsed.meta || {});
  }

  _load() {
    for (const candidate of [this.filePath, `${this.filePath}.bak`]) {
      try {
        const parsed = this._readJson(candidate);
        if (parsed && typeof parsed === 'object') {
          this._adopt(parsed);
          if (candidate.endsWith('.bak')) {
            console.error('[store] main data file unreadable — recovered from backup');
          }
          return;
        }
      } catch (err) {
        if (err.code !== 'ENOENT') {
          console.error(`[store] could not read ${candidate}: ${err.message}`);
        }
      }
    }
  }

  _persistLocal() {
    const snapshot = JSON.stringify(this.data, null, 2);
    this._writeQueue = this._writeQueue.then(async () => {
      await fs.promises.mkdir(path.dirname(this.filePath), { recursive: true });
      const tmp = `${this.filePath}.${process.pid}.tmp`;
      await fs.promises.writeFile(tmp, snapshot, 'utf8');
      await fs.promises.rename(tmp, this.filePath);
      await fs.promises.copyFile(this.filePath, `${this.filePath}.bak`).catch(() => {});
    }).catch((err) => {
      console.error(`[store] local write failed: ${err.message}`);
    });
    return this._writeQueue;
  }

  /* ---------------- Upstash Redis REST ---------------- */

  async _redis(command) {
    const res = await this._fetch(this.remote.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.remote.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(command),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.error) {
      throw new Error(`Upstash ${command[0]} failed (${res.status}): ${data.error || res.statusText || 'unknown error'}`);
    }
    return data.result;
  }

  /**
   * Load state from Redis when configured. Safe to call when not
   * configured (no-op). Never throws: on failure we fall back to local
   * state with remote writes disabled (see class docs).
   */
  async init() {
    if (!this.remoteConfigured) {
      this.backend = 'local-json';
      return { backend: this.backend };
    }
    try {
      const raw = await this._redis(['GET', this.remote.key]);
      if (raw === null || raw === undefined) {
        // First run: seed Redis with whatever local state we have.
        await this._redis(['SET', this.remote.key, JSON.stringify(this.data)]);
        console.log('[store] Upstash Redis connected — seeded empty state key');
      } else {
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (!parsed || typeof parsed !== 'object') throw new Error('remote state is not an object');
        this._adopt(parsed);
        console.log(`[store] Upstash Redis connected — loaded ${Object.keys(this.data.users).length} users`);
      }
      this.backend = 'upstash-redis';
      this.remoteHealthy = true;
      this.remoteWritesEnabled = true;
      this.lastRemoteError = null;
    } catch (err) {
      this.backend = 'local-fallback';
      this.remoteHealthy = false;
      this.remoteWritesEnabled = false;
      this.lastRemoteError = err.message;
      console.error(
        `[store] ⚠ Upstash Redis unreachable at startup (${err.message}). ` +
          'Running on LOCAL state with remote writes DISABLED so newer remote data cannot be overwritten. ' +
          'Check UPSTASH_REDIS_REST_URL/TOKEN and restart.'
      );
    }
    return { backend: this.backend, remoteHealthy: this.remoteHealthy };
  }

  _scheduleRemotePersist() {
    if (!this.remoteWritesEnabled) return;
    this._remoteDirty = true;
    if (this._remoteTimer) return; // coalesce bursts into one write
    this._remoteTimer = setTimeout(() => {
      this._remoteTimer = null;
      this._flushRemote().catch(() => {});
    }, this.remote.debounceMs);
    if (this._remoteTimer.unref) this._remoteTimer.unref();
  }

  _flushRemote() {
    if (!this.remoteWritesEnabled || !this._remoteDirty) return this._remoteQueue;
    this._remoteDirty = false;
    const snapshot = JSON.stringify(this.data);
    this._remoteQueue = this._remoteQueue.then(async () => {
      let lastError;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          await this._redis(['SET', this.remote.key, snapshot]);
          this.remoteHealthy = true;
          this.lastRemoteError = null;
          return;
        } catch (err) {
          lastError = err;
          if (attempt < 2) await this._sleep(250 * 3 ** attempt);
        }
      }
      this.remoteHealthy = false;
      this.lastRemoteError = lastError.message;
      this._remoteDirty = true; // next change/flush retries with latest state
      console.error(`[store] Upstash write failed after retries: ${lastError.message}`);
    });
    return this._remoteQueue;
  }

  _persist() {
    const local = this._persistLocal();
    this._scheduleRemotePersist();
    return local;
  }

  /** Flush local queue and any pending debounced remote write. */
  async flush() {
    await this._writeQueue;
    if (this._remoteTimer) {
      clearTimeout(this._remoteTimer);
      this._remoteTimer = null;
    }
    await this._flushRemote();
    await this._remoteQueue;
  }

  storageInfo() {
    return {
      backend: this.backend,
      remoteConfigured: this.remoteConfigured,
      remoteHealthy: this.remoteConfigured ? this.remoteHealthy : null,
      lastRemoteError: this.lastRemoteError,
    };
  }

  /* ---------------- users ---------------- */

  getUser(id) {
    return this.data.users[id] || null;
  }

  allUsers() {
    return Object.values(this.data.users);
  }

  createUser(id, profileName) {
    const now = new Date().toISOString();
    const user = {
      id,
      profileName: profileName || null,
      sharedName: null,
      language: null,
      pendingLanguageList: null,
      ageConfirmed: false,
      underAge: false,
      personaId: null,
      pendingGender: null,
      mode: null, // 'friend' | 'couple'
      onboardingStage: 'language',
      history: [],
      memory: { likes: [], facts: [] },
      preferences: {},
      couple: {
        frequency: null, // 'light' | 'couple' | 'full'
        wakeTime: '08:00',
        sleepTime: '23:30',
        timezone: null,
        paused: false,
        lastProactiveAt: null,
        lastProactiveType: null,
        nextProactiveAt: null,
        unansweredCount: 0,
        proactiveDate: null,
        proactiveCountToday: 0,
        sentMorningOn: null,
        sentGoodnightOn: null,
        followUpSent: false,
      },
      pendingDelete: false,
      optedOut: false,
      createdAt: now,
      lastInteractionAt: now,
      lastUserMessageAt: null,
    };
    this.data.users[id] = user;
    return user;
  }

  async saveUser(user) {
    this.data.users[user.id] = user;
    await this._persist();
    return user;
  }

  async deleteUser(id) {
    delete this.data.users[id];
    await this._persist();
  }

  hasSeenMessage(messageId) {
    return Boolean(messageId) && this.data.seenMessageIds.includes(messageId);
  }

  async markMessageSeen(messageId) {
    if (!messageId || this.hasSeenMessage(messageId)) return;
    this.data.seenMessageIds.push(messageId);
    if (this.data.seenMessageIds.length > 5000) {
      this.data.seenMessageIds = this.data.seenMessageIds.slice(-5000);
    }
    await this._persist();
  }

  async recordMessage(dateKey) {
    this.data.meta.dailyCounts[dateKey] = (this.data.meta.dailyCounts[dateKey] || 0) + 1;
    await this._persist();
  }

  async recordError(message) {
    this.data.meta.recentErrors = [
      { at: new Date().toISOString(), message: String(message).slice(0, 300) },
      ...(this.data.meta.recentErrors || []),
    ].slice(0, 20);
    await this._persist();
  }

  /* ---------------- Free Mode budget / AI usage ---------------- */

  /**
   * Check-and-reserve one outbound WhatsApp message. The mutation happens
   * synchronously before any await, so concurrent sends cannot race past
   * the cap; persistence is awaited before the caller actually sends.
   */
  async reserveOutbound(kind, config, now = Date.now()) {
    const decision = reserveOutbound(this.data.meta, config, kind, now);
    await this._persist();
    if (this.remoteWritesEnabled) await this.flush(); // budget must survive a crash/sleep
    return decision;
  }

  async reserveAiRequest(config, estimatedTokens = 0, now = Date.now()) {
    const decision = reserveAiRequest(this.data.meta, config, estimatedTokens, now);
    await this._persist();
    return decision;
  }

  async adjustAiTokens(delta, config, now = Date.now()) {
    adjustAiTokens(this.data.meta, delta, config, now);
    await this._persist();
  }

  /* ---------------- stats ---------------- */

  stats(todayKey, config = null, now = Date.now()) {
    const users = this.allUsers();
    const countBy = (fn) => {
      const out = {};
      for (const u of users) {
        const k = fn(u) || 'unset';
        out[k] = (out[k] || 0) + 1;
      }
      return out;
    };
    const out = {
      totalUsers: users.length,
      onboardedUsers: users.filter((u) => u.onboardingStage === 'done').length,
      coupleModeUsers: users.filter((u) => u.mode === 'couple' && !u.optedOut && !u.couple?.paused).length,
      optedOutUsers: users.filter((u) => u.optedOut).length,
      messagesToday: this.data.meta.dailyCounts[todayKey] || 0,
      languages: countBy((u) => u.language),
      personas: countBy((u) => u.personaId),
      modes: countBy((u) => u.mode),
      recentErrors: this.data.meta.recentErrors || [],
      storage: this.storageInfo(),
    };
    if (config) {
      out.freeMode = Boolean(config.freeMode);
      out.whatsappBudget = budgetSnapshot(this.data.meta, config, now);
      out.aiUsage = aiUsageSnapshot(this.data.meta, config, now);
    }
    return out;
  }
}

module.exports = { JsonStore };
