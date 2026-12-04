# Stage Signal: lead intent for University Living (MVP)

A concept MVP for the University Living Product Intern assignment. It reads every signal a student leaves — WhatsApp, website or app, calls, or CRM — and works out **where they are in the study-abroad journey and what is holding them back**. It keeps one short profile per lead and scores intent as **High, Medium, Potential or Low**, with plain-language reasons. Hot leads fire **alerts**; blockers, promises and silence raise **follow-up alarms** with deadlines and escalation.

> Not an official University Living product. Sample students and numbers are fictional.

**Live demo:** [https://universitylivingmvp.vercel.app/](https://universitylivingmvp.vercel.app/)

## Run it

**Option A: no install.** Open `dist/stage-signal-demo.html` in any browser (single-file console).

**Option B: full app** (Node 20.6+, zero runtime dependencies)

```bash
cp .env.example .env        # defaults: DEMO_MODE, rule-based AI
npm start                   # http://localhost:3000
npm test                    # 17 tests: engine + every scenario step
npm run simulate            # second terminal: POST all scenario events
npm run check               # compare .env with .env.example
npm install && npm run build   # rebuild dist/stage-signal-demo.html
```

Optional Claude understanding: set `AI_PROVIDER=anthropic` and `ANTHROPIC_API_KEY`. On failure or timeout the app falls back to the built-in rule reader.

Optional persistence: set `SUPABASE_URL` (https project URL) and `SUPABASE_SERVICE_ROLE_KEY`. Console state and webhooks then persist via PostgREST (`db/schema.sql`).

## Deploy on Vercel (static console)

**Production URL:** [https://universitylivingmvp.vercel.app/](https://universitylivingmvp.vercel.app/)

The advisor console runs in the browser; **`/api/state` on Vercel** saves lead state to Supabase (same as local).

**Vercel project → Settings → Environment Variables** (Production):

| Name | Value |
|---|---|
| `SUPABASE_URL` | `https://<project>.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | service role key (server-only — never expose in the browser) |
| `DEMO_MODE` | `true` |

Then redeploy (`npx vercel --prod` or push to GitHub). Config: `vercel.json` builds `dist` and keeps `/api/*` as serverless.

> Full webhooks / CRM dry-run still use `npm start` locally. The live site covers the console + Supabase persistence.

## What the console shows

| Tab | Purpose |
|---|---|
| **Live intent** | Page-scroll showcase: pick a student, step signals, see a **result strip** (score, journey, next best action), then **Signals \| AI understanding**, then an **insight row** (dimensions, facts, blockers, reasons). Three journeys: Riya (UCL → High), Arjun (parent-led, competitor, cooling), Sneha (hall wait → High). Try your own English/Hinglish message or jump the demo clock. |
| **Alerts** | Hot-lead alerts and follow-ups, grouped escalated / overdue / due soon / upcoming. Done, Snooze, or open the lead. |
| **Advisor queue** | Live + snapshot leads ranked by intent priority or arrival order. Row opens a profile drawer. |
| **Automation** | Six-step Capture → Act story and the live alert / follow-up rules table. |

See `docs/DEMO-SCRIPT.md` for a five-minute walkthrough.

## How it fits University Living's stack

Stage Signal **reads** webhooks (WhatsApp Cloud API via DoubleTick or AiSensy, web/app events, call transcripts, CRM changes) and **writes back** CRM custom fields, tags and tasks. Nothing needs migrating. Outbound WhatsApp/CRM calls are dry-run while `DEMO_MODE=true`. See `docs/ARCHITECTURE.md`.

## Folder structure

```
University Living MVP/
├── .env.example            configuration template (copy to .env)
├── package.json            scripts; zero runtime dependencies
├── dist/                   stage-signal-demo.html (single-file demo)
├── public/                 advisor console (HTML, CSS, ES modules)
│   └── assets/js/views/    live, alerts, queue, automation, profile
├── src/
│   ├── shared/engine/      pure engine used by server and browser
│   │   ├── constants.js    weights, deadlines, prices, city floors
│   │   ├── extractor.js    rule-based Hinglish reader (offline fallback)
│   │   ├── profile.js      merge rules
│   │   ├── scoring.js      Readiness · Fit · Engagement · Urgency → group
│   │   ├── decisions.js    next best action, send check, reasons
│   │   ├── alarms.js       alerts, alarms, deadlines, escalation
│   │   ├── pipeline.js     fixed processing order
│   │   └── queue.js        expected-value ranking
│   ├── shared/data/        sample scenarios and queue snapshot
│   ├── config/             validated env, JSON logger with phone masking
│   ├── services/           AI, WhatsApp, CRM, notifier, store, lead service
│   │   └── store/          memoryStore or supabaseStore
│   └── server/             HTTP server, routes, webhooks, static files
├── tests/                  node:test suites
├── scripts/                simulate, check-env, build-standalone
├── db/schema.sql           Supabase / Postgres schema
├── n8n/workflows/          ingest, scheduler, CRM mapper
└── docs/                   ARCHITECTURE, SCORING, API, DEMO-SCRIPT
```

## Design choices worth noting

- **One engine, two runtimes.** Scoring and alarms are pure JS with no I/O. Browser demo and server import the same files. Every scenario step is asserted in tests.
- **Explainable scores.** Groups come with plain reasons. An open blocker holds a lead at Medium even when the numeric score would be High.
- **Facts with provenance.** Extractions facts carry channel, confidence and an evidence quote. CRM-verified facts beat self-reported ones.
- **Send-safe WhatsApp.** Before any automated send, the engine checks opt-out, ad entry window, 24 h reply window, template category, and quiet hours (see `docs/SCORING.md`).
- **Idempotent and safe.** Deduped by message ID; one open alarm per key; escalations once. Meta signature checks, API keys, body size limit, phone masking in logs.
- **Tunable + durable.** Weights and deadlines live in `constants.js`. Optional Supabase persistence for console and webhook state.
