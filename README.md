# Saathi — WhatsApp AI Companion Connector

A complete, deployable, downloadable WhatsApp AI companion service built on the
**official Meta WhatsApp Cloud API** (no unofficial personal-WhatsApp automation).
Each user chooses their **language** first, confirms they are **18+**, picks a
**female or male** AI companion persona, then chooses **Friend Mode** or opt-in
**Couple Mode** (affectionate check-ins, good morning/night, miss-you texts,
playful teasing, games and surprises — with quiet hours, frequency caps and
instant pause/opt-out).

- **Zero dependencies** — Node.js 18+ built-ins only. Download, set env vars, run.
- **14 languages**: English, Hinglish (Roman Hindi), Hindi, Bengali, Marathi,
  Tamil, Telugu, Gujarati, Punjabi, Kannada, Malayalam, Odia, Assamese, Urdu.
- **4 original personas** (2 female, 2 male) in editable `src/personas.js`;
  languages in editable `src/languages.js`.
- **Demo mode** runs without any keys (canned replies, sends logged not delivered).
- **Completely free mode (₹0 beta)**: Render free + Groq free AI + Upstash
  free storage + Meta test number, with a built-in budget guard so you
  never cross Meta's free message allowance. See below.
- **Pluggable AI**: any OpenAI-compatible chat-completions API
  (`AI_PROVIDER=groq|gemini|openai` presets).
- Landing page, `/privacy`, `/terms`, `/health`, token-protected `/admin`.
- MIT licensed — self-host it, fork it, make it yours.

> The companion is transparently an AI, never claims to be human, and never
> impersonates a real person. This project is not affiliated with Meta/Muse.

## Architecture

```
WhatsApp user
     │  message
     ▼
Meta WhatsApp Cloud API ──webhook POST (signed)──►  This server (Node.js)
     ▲                                                    │
     │  Graph API send                                    ├─ onboarding state machine
     └────────────────────────────────────────────────────┤  language → 18+ → gender
                                                          │  → persona → mode → frequency
                                                          ├─ per-user memory (JSON / Upstash)
                                                          ├─ Free Mode budget guard (₹0 cap)
                                                          ├─ AI provider (or demo mode)
                                                          └─ Couple Mode scheduler
                                                             (caps, quiet hours, 24h rule)
```

## Quick start (local, demo mode)

```bash
cd whatsapp-ai-companion-connector
npm test          # 39 automated tests
npm start         # http://localhost:3000  (landing), /health
```

No keys needed: startup logs clearly warn what is missing and what runs in
demo mode. To simulate a WhatsApp webhook locally:

```bash
ALLOW_UNSIGNED_WEBHOOKS=true WHATSAPP_VERIFY_TOKEN=devtoken npm start
curl "http://localhost:3000/webhook?hub.mode=subscribe&hub.verify_token=devtoken&hub.challenge=123"
curl -X POST http://localhost:3000/webhook -H 'Content-Type: application/json' -d '{
  "entry":[{"changes":[{"value":{
    "contacts":[{"wa_id":"919999999999","profile":{"name":"Test"}}],
    "messages":[{"id":"wamid.1","from":"919999999999","timestamp":"1700000000",
                 "type":"text","text":{"body":"hi"}}]}}]}]}'
```

## Deploy

### Render (one-click blueprint)
1. Push this folder to a GitHub repo.
2. Render → **New → Blueprint** → select the repo (`render.yaml` is included).
3. Fill the prompted env vars (see below). Deploy. Note your URL, e.g.
   `https://saathi-whatsapp-ai-companion.onrender.com`.
4. The blueprint defaults to the **free stack** (`plan: free`,
   `FREE_MODE=true`, Groq preset). Free-plan disk is ephemeral, so set the
   Upstash vars (below) or user memory resets whenever the service sleeps.

### Docker
```bash
docker build -t saathi .
docker run -p 3000:3000 --env-file .env -v saathi-data:/app/data saathi
```

### Any Node host
`npm start` with the env vars below. Requires public HTTPS for the webhook.

## 🆓 Completely free mode (₹0 beta)

Yes — you can run Saathi for **₹0** as a beta. The stack:

| Layer | Free service | What you create |
|---|---|---|
| Code hosting | GitHub (free) | A repo with this folder |
| Server | Render free web service (`render.yaml` included) | A Render account |
| AI brain | Groq free tier (`AI_PROVIDER=groq`) | A free key at [console.groq.com](https://console.groq.com) → API Keys (no card) |
| Storage | Upstash Redis free tier | A free database at [upstash.com](https://upstash.com) → copy REST URL + token |
| WhatsApp | Meta test number + first 1,000 free service messages/month (India) | A Meta developer app (below) |
| Domain | Render subdomain (`*.onrender.com`) | Nothing |

Copy `.env.free.example` for the complete commented variable list.

### Setup, in order

1. **Groq key** — sign up at console.groq.com, create an API key. That's
   your `AI_API_KEY`. (`AI_PROVIDER=groq` already points at
   `https://api.groq.com/openai/v1` with a free model; override `AI_MODEL`
   if Groq renames models.)
2. **Upstash storage** — sign up at upstash.com → **Create Database**
   (Redis, free plan, pick a region near your users, e.g. Mumbai/Singapore)
   → open the database → **REST API** section → copy the **REST URL** and
   **REST token** into `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`.
   This is what makes memory, budget counters and scheduler state survive
   Render free spin-down (the local disk is wiped on sleep/redeploy).
3. **Deploy** — push to GitHub → Render → **New → Blueprint** → select the
   repo. The blueprint is already on the free plan with `FREE_MODE=true`;
   paste the prompted secrets (WhatsApp vars, Groq key, Upstash vars,
   an `ADMIN_TOKEN` you invent).
4. **Meta WhatsApp** — follow "Meta WhatsApp setup" below using the free
   **test number**: add your own phone as a test recipient, set the webhook
   to `https://YOUR-APP.onrender.com/webhook`, subscribe to `messages`.
5. **Test** — message the test number, complete onboarding, then open
   `/admin` (header `x-admin-token: YOUR_ADMIN_TOKEN`) to watch the monthly
   budget counter move.

### How the ₹0 protection works

- **Hard monthly cap** (`FREE_MONTHLY_MESSAGE_CAP`, default **950** —
  safely under Meta's 1,000 free service messages/month in India). Every
  outbound WhatsApp message counts: each reply bubble, language list,
  buttons, image/voice/video and template is one message. Counting is
  conservative (a failed/demo send still counts), so it can only
  under-send, never overspend.
- **Replies beat check-ins**: proactive Couple Mode messages have their own
  sub-budget (`FREE_PROACTIVE_MONTHLY_CAP`, default 300/month) and stop
  entirely when only the last `FREE_REPLY_RESERVE` (default 150) messages
  remain — those are kept for answering users.
- **Templates are disabled** in Free Mode (template messages cost money,
  ₹0.115–₹0.8631 each in India). Proactive check-ins only go out inside
  WhatsApp's 24-hour window; outside it they're skipped and logged.
- **Tighter check-in caps**: Light 2/day, Couple 3/day, Full 5/day
  (configurable), max 2 reply bubbles, merged onboarding messages.
  Onboarding recommends Light.
- **AI guard**: daily request/token caps just under Groq's free limits
  (~1,000 requests/day, ~200k tokens/day) with shorter context. If the cap
  or a provider 429 is hit, companions gracefully fall back to localised
  canned replies instead of erroring.
- **80% warning** in logs and `/admin`; at the hard cap, outbound stops
  (no "budget exhausted" notice — that would itself break the cap) and
  `/admin` flags it. The budget resets on the 1st of the month
  (`FREE_BUDGET_TIMEZONE`, default Asia/Kolkata).
- **Sleep catch-up**: Render free sleeps after ~15 min idle (~1 min to
  wake, so a first reply can be slow). Check-ins missed while asleep are
  coalesced into at most one message per user — never a burst.

### Honest free limits

- **Render free**: sleeps when idle (slow first reply, check-ins only run
  while awake), 750 instance-hours/month, ephemeral disk (hence Upstash).
  Fine for a beta, not for production.
- **Meta test number**: only messages phone numbers you add as test
  recipients (small limit), temporary tokens expire (~24h). A real public
  number needs business verification and a payment method — after the
  1,000 free service messages, Meta charges ₹0.115/message in India.
  Free Mode's cap protects you either way, but a real number with many
  users will hit the 950 cap and go quiet until month-end.
- **Groq free**: ~1,000 AI requests/day and ~200k tokens/day per model —
  plenty for a few beta users, not for hundreds. (Gemini preset exists via
  `AI_PROVIDER=gemini`, but Gemini free-tier content may be used to improve
  Google products, so Groq is recommended for private chats.)
- **Upstash free**: generous for a beta (state is one small JSON document);
  single server instance per state key — don't run two instances on the
  same key. Supabase/Neon Postgres adapters are a roadmap item.
- **Scale maths**: 10 Full-Couple users would want ~7,200 messages/month.
  Free Mode will cap that at 950. That's the point: ₹0 beta first, pay
  only when real users arrive.

### Upgrading out of free mode

Set `FREE_MODE=false`, upgrade the Render plan (always-on + persistent
disk or keep Upstash), add a real WhatsApp number with business
verification + payment method + permanent system-user token, optionally
configure `WHATSAPP_PROACTIVE_TEMPLATE` for re-engagement after silence,
and raise/remove caps. Same codebase, no rewrite. Usage keeps being
counted in `/admin` either way.

## Meta WhatsApp setup (you do this once)

1. Go to [developers.facebook.com](https://developers.facebook.com) → **My Apps →
   Create App** → type **Business**. Add the **WhatsApp** product.
2. In **WhatsApp → API Setup** you get a **test phone number**,
   a temporary token, and the **Phone Number ID**. Add your own number as a
   test recipient and send yourself a test message from the dashboard.
3. Copy into your host's env vars:
   - `WHATSAPP_DISPLAY_NUMBER` (public number for the landing-page Chat on WhatsApp button) and `WHATSAPP_PHONE_NUMBER_ID` = Phone Number ID from API Setup
   - `WHATSAPP_TOKEN` = token (temporary for testing; for production create a
     **System User** in Business Settings, assign the app + WhatsApp account,
     and generate a permanent token with `whatsapp_business_messaging` and
     `whatsapp_business_management` permissions)
   - `WHATSAPP_APP_SECRET` = App Settings → Basic → App Secret
   - `WHATSAPP_VERIFY_TOKEN` = any long random string **you invent**
4. In **WhatsApp → Configuration → Webhook**: set Callback URL to
   `https://YOUR-DOMAIN/webhook`, Verify Token to the same
   `WHATSAPP_VERIFY_TOKEN`, click **Verify and Save**, then subscribe to the
   **`messages`** webhook field.
5. Message the test number from your phone: you should get the language list.
6. **Going live**: add a real phone number in WhatsApp Manager (a number not
   currently active on the WhatsApp app, or migrate it), complete business
   verification, add a payment method, and switch env vars to the real
   number's ID + permanent token.

## Environment variables

See `.env.example` for the fully commented list. Essentials:

| Variable | Purpose |
|---|---|
| `WHATSAPP_TOKEN` | Cloud API access token (permanent system-user token in prod) |
| `WHATSAPP_PHONE_NUMBER_ID` | Your WhatsApp number's ID |
| `WHATSAPP_VERIFY_TOKEN` | String you invent; must match Meta webhook config |
| `WHATSAPP_APP_SECRET` | Verifies webhook signatures |
| `GRAPH_API_VERSION` | Default `v22.0` |
| `WHATSAPP_PROACTIVE_TEMPLATE` | Approved template for check-ins outside 24h window |
| `FREE_MODE` | `true` = ₹0 guardrails (budget cap, no templates, Groq preset) |
| `AI_PROVIDER` | `groq` / `gemini` / `openai` preset (Free Mode defaults to groq) |
| `AI_API_KEY` / `AI_BASE_URL` / `AI_MODEL` | AI provider; empty key = demo mode |
| `FREE_MONTHLY_MESSAGE_CAP` etc. | Free budget tuning (see `.env.free.example`) |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Free persistent storage (survives Render sleep) |
| `APP_NAME` | Brand shown on landing page (default “Saathi — WhatsApp AI Companion”) |
| `ADMIN_TOKEN` | Enables `/admin` (send as `x-admin-token` header); empty = disabled |
| `STORE_PATH` | JSON data file location |
| `COUPLE_MAX_PER_DAY_FULL`, `COUPLE_MIN_INTERVAL_MINUTES_FULL` | Full Couple caps |
| `COUPLE_MEDIA_URLS`, `COUPLE_VOICE_NOTE_URL`, `COUPLE_VIDEO_MESSAGE_URL` | Optional surprise media hooks |

## How chatting works

**Onboarding:** language list (tap or type name/number, “More languages” for
the second list) → 18+ confirmation → female/male → persona → Friend/Couple →
frequency (Light / Couple / Full Couple) → wake/sleep times.

**Commands:** `language`, `female`/`male`, `change`, `couple mode on/off`,
`pause`, `resume`, `frequency`, `timings`, `timezone Asia/Kolkata`, `game`,
`my data`, `delete my data`, `reset`, `privacy`, `help`, `stop`, `start`.

**Couple Mode** (explicit opt-in, 18+): the companion takes initiative —
good morning/night, random miss-you texts, “khana khaya?”, reached-home and
day check-ins, playful jealousy (“Achaaa, someone is getting very busy these
days? 👀”), games (Truth or Dare safe edition, Never Have I Ever, Would You
Rather), surprises and optional voice/video messages. Replies sometimes arrive
as 1–3 short bubbles like real texting. If you don't reply: **one** playful
follow-up, then it backs off until you reply or the next day. Never spammy,
never controlling. Live WhatsApp calls are not available via the Cloud API;
voice notes/video messages are the substitute.

## ⚠️ The 24-hour window, templates and costs (read this)

WhatsApp platform rules shape Couple Mode:

- After a user messages you, a **24-hour customer service window** opens.
  Inside it, free-form check-ins are allowed.
- **Outside** the window, you may only send a **pre-approved template
  message**. This server enforces that: outside the window it sends your
  configured `WHATSAPP_PROACTIVE_TEMPLATE` or skips and logs — it never
  attempts free-form messages there.
- Create templates in **WhatsApp Manager → Message Templates**, e.g.:
  - `good_morning_checkin` (Utility): “Good morning {{1}}! Your Saathi
    companion is thinking of you. Reply to continue chatting.”
  - `miss_you_reengage` (Marketing): “Hi {{1}}, your companion misses you.
    Reply anytime to pick up your chat. Send STOP to opt out.”
- **Costs** (Meta per-delivered-message pricing; India example at time of
  writing): service replies ₹0.115 after 1,000 free/month per number,
  utility/authentication templates ₹0.115, marketing templates ₹0.8631.
  Check Meta's pricing page for current rates.
  - *Light* (~3/day): ≈ 90 msgs/user/month — mostly within free tier early on.
  - *Couple* (~7/day): ≈ 210/user/month.
  - *Full Couple* (default cap 24/day): up to ≈ 720/user/month — at ₹0.115
    that is ≈ ₹83/user/month in service fees alone, plus template costs when
    users go silent. Frequent messaging costs real money; price accordingly.

## Admin

Set `ADMIN_TOKEN`, then open `/admin` with header `x-admin-token: <token>`
(or `/admin/stats` for JSON). Shows user counts, active Couple Mode users,
messages today, language/persona/mode distribution, recent errors, and —
for Free Mode — budget used/remaining this month, proactive usage, AI
requests today, and storage backend/health.
No message contents, no full phone numbers.

## Customise

- **Personas:** edit `src/personas.js` (names, personalities, greetings).
- **Languages/strings:** edit `src/languages.js`.
- **Couple content:** edit pools in `src/couple.js`.
- **Brand:** `APP_NAME` env var.
- **Storage:** local JSON by default (atomic, backup + corruption recovery);
  set the Upstash vars for free Redis persistence across restarts/sleep.
  For scale, replace `src/store.js` with Postgres/SQLite keeping the same
  interface (Supabase/Neon adapter is roadmap).

## FAQ

**Can I use my personal WhatsApp number?** Not with the official API. Use a
dedicated business number. Unofficial automation risks a ban and is not
supported here.

**Do users need to install anything?** No — just WhatsApp.

**Which AI models work?** Anything OpenAI-compatible (OpenAI, and many
providers via `AI_BASE_URL`). No key = demo mode with canned replies.

**Can it send voice notes / pictures?** Yes via the media hooks
(`COUPLE_VOICE_NOTE_URL`, `COUPLE_VIDEO_MESSAGE_URL`, `COUPLE_MEDIA_URLS`).
Imagery must be original/AI and never impersonate a real person. Incoming
media currently gets a graceful acknowledgement (vision/transcription is a
roadmap item).

**Is proactive messaging spam?** Only explicit Couple Mode opt-ins get
check-ins, with quiet hours, caps, backoff and `pause`/`stop` respected
instantly. Template messages outside the window still need user opt-in under
WhatsApp policy.

## Troubleshooting

| Symptom | Likely cause / fix |
|---|---|
| Webhook verify fails | `WHATSAPP_VERIFY_TOKEN` mismatch between server env and Meta config; or server not reachable over public HTTPS. Check `GET /health`. |
| Webhook POSTs rejected 401 | `WHATSAPP_APP_SECRET` wrong (use App Secret, not token). |
| Messages not arriving | Webhook not subscribed to `messages` field; test number only messages added test recipients. |
| Sends fail “template required” / 131047 | Outside 24h window: configure `WHATSAPP_PROACTIVE_TEMPLATE` or wait for user to message. |
| Sends fail 401/190 | Token expired (temporary tokens last ~24h). Use a permanent system-user token. |
| Replies are canned “Demo mode” | `AI_API_KEY` not set. |
| Sends logged but not delivered | `WHATSAPP_TOKEN`/`WHATSAPP_PHONE_NUMBER_ID` missing (demo mode). |
| Data resets on Render | Free-plan ephemeral disk; set Upstash vars (free) or add a persistent disk. |
| Replies stopped near month-end | Free Mode monthly cap reached — check `/admin`; resumes on the 1st, or raise `FREE_MONTHLY_MESSAGE_CAP` / turn Free Mode off. |
| Check-ins not arriving after silence | Free Mode never sends templates; user must message first to reopen the 24h window. |
| First reply very slow | Render free service was asleep (~1 min wake). Paid plan stays awake. |
| `local-fallback` storage in /admin | Upstash unreachable at startup; fix URL/token and restart (remote writes stay disabled until then, by design). |
| `/admin` 404 | `ADMIN_TOKEN` not set (disabled by design). |

## Tests

```bash
npm test
```

39 tests: webhook verification/signature/parsing, language lists and typed
selection, full onboarding state machine, opt-out/pause/delete-data, dedupe,
demo replies per language, scheduler quiet hours/caps/backoff/24h-template
fallback, message splitting, Graph retry — plus Free Mode budget counting
per bubble/interactive, proactive sub-budget + reply reserve, hard cap,
month reset, template blocking, free frequency caps, Groq preset, AI
daily-cap/429 fallback, Upstash load/save/failure (mocked fetch), scheduler
sleep coalescing, and quota-saving free onboarding.

## License

MIT © Ritwik. See `LICENSE`.
