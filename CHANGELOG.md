# Changelog

## 1.1.1
- Landing page now has a big **Chat on WhatsApp** button (wa.me deep link with prefilled "Hi Saathi") when `WHATSAPP_DISPLAY_NUMBER` is set; shows a launching-soon state until then.

## 1.1.0 — 2026-12-20

**Completely free mode (₹0 beta)** — run Saathi for ₹0 on Render free
hosting + Groq free AI + Upstash free storage + Meta's test number / first
1,000 free service messages per month (India).

- `FREE_MODE=true` budget guard (`src/budget.js`): every outbound WhatsApp
  message counts (each bubble/interactive/media/template separately);
  hard monthly cap (default 950) that is never exceeded, proactive
  sub-budget (default 300/month), last 150 messages reserved for user
  replies, 80% usage warning in logs + `/admin`, calendar-month reset in a
  configurable timezone (default Asia/Kolkata). At the cap, sends stop
  silently (no notice that would itself break the cap) and `/admin` flags it.
- Template messages are never sent in Free Mode (they cost money);
  proactive check-ins only inside the 24-hour window. Tighter Couple Mode
  frequency caps (Light 2/day, Couple 3/day, Full 5/day), max 2 reply
  bubbles, merged onboarding messages, Light recommended in onboarding/help.
- Groq free AI preset (`AI_PROVIDER=groq`, default in Free Mode) and Gemini
  preset (with privacy warning: Gemini free-tier content may be used to
  improve Google products). Daily AI request/token guard aligned to Groq
  free limits (~1,000 req/day, ~200k tokens/day) with shorter context;
  on cap or provider 429, replies gracefully fall back to localised canned
  lines instead of erroring.
- Optional Upstash Redis REST storage (built-in `fetch` only): state —
  users, budget counters, dedupe, scheduler — survives Render free
  spin-down/redeploy, with debounced/coalesced writes and retry. If Redis
  is unreachable at startup, the server falls back to local state with
  remote writes disabled so newer remote data can't be overwritten.
- Scheduler catch-up coalescing: check-ins missed while the server slept
  collapse into at most one message per user, never a burst.
- `.env.free.example` with the complete ₹0 stack; `render.yaml` now
  defaults to the free stack (free plan, `FREE_MODE=true`, Groq preset,
  Upstash vars); landing page and README document free mode and its limits;
  `/admin` + `/health` show free mode, budget used/remaining, proactive
  usage, AI requests today, and storage backend.
- 39 automated tests (`npm test`), including budget/reserve/hard-cap,
  template blocking, month reset, AI cap/429 fallback, remote store
  load/save/failure, scheduler coalescing, and free onboarding.

## 1.0.0 — 2026-12-20

First polished release of **Saathi — WhatsApp AI Companion Connector**.

- Official Meta WhatsApp Cloud API connector: signed webhooks, dedupe,
  status handling, Graph API sends with retry/backoff, demo mode without keys.
- Language-first onboarding: 14 languages via interactive list + typed
  selection, localised onboarding/help/opt-out strings, per-user language
  preference driving AI replies.
- Bulletproof onboarding state machine: language → 18+ confirm → male/female
  → persona (2 female, 2 male original personas) → Friend/Couple mode →
  frequency → wake/sleep times; resumes after restart, re-prompts on random
  text, `start`/`reset` supported.
- Couple Mode (explicit opt-in, 18+): proactive scheduler with good
  morning/night, miss-you, eaten/home/day check-ins, playful jealousy,
  games, surprises, optional voice/video/media hooks, 1–3 bubble texting,
  quiet hours, frequency caps (Light/Couple/Full Couple), randomised timing,
  one-follow-up-then-backoff, and strict 24-hour-window/template guardrails.
- Per-user memory (name, likes, facts, recent history), `my data` /
  `delete my data` commands, pause/resume/stop opt-outs.
- Landing page, privacy, terms, `/health`, token-protected `/admin` stats.
- Zero dependencies (Node 18+), Dockerfile, Render blueprint, `.env.example`,
  startup config warnings, graceful shutdown, rate limiting, security headers,
  atomic JSON store with backup/corruption recovery.
- 28 automated tests (`npm test`).
