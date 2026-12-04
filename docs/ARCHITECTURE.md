# Architecture

Stage Signal is a thin intent layer beside University Living's existing WhatsApp Business setup and CRM.
It **reads** webhooks and **writes back** custom fields, tags and tasks. Nothing is migrated or replaced.

```
 SOURCES (existing)             STAGE SIGNAL                                              OUTPUTS (existing tools)
 WhatsApp Cloud API ─┐   1 INGEST      webhooks → one event shape, dedupe by message id    CRM: stage, group, score,
 (DoubleTick/AiSensy)│   2 MATCH       phone (E.164) → email → CRM id → one profile         reasons, next action, due
 Web & app events ───┼─► 3 UNDERSTAND  Claude (JSON schema) or rules: facts + confidence ─► WhatsApp: tags, held sends
 Call transcripts ───┤                 + evidence quote, Hinglish aware                     Advisor: hot-lead alert
 CRM changes ────────┘   4 PROFILE     merge rules (stage never backwards, CRM wins)        Team lead: escalation
                         5 SCORE       Readiness · Fit · Engagement · Urgency + decay       Counsellor: status update
                         6 DECIDE      next action · send check · alerts · alarms
                         7 LEARN       outcomes + advisor feedback → reweight  ◄── Advisor console
```

## Code layout

| Path | Responsibility |
|---|---|
| `src/shared/engine/` | **Pure, isomorphic engine** (no I/O). Runs in Node and in the browser. |
| `src/shared/engine/constants.js` | Tunables: stage points, weights, deadlines, prices, city floors |
| `src/shared/engine/profile.js` | Profile creation and merge rules |
| `src/shared/engine/scoring.js` | R, F, E, U, total, group |
| `src/shared/engine/decisions.js` | Next best action, WhatsApp send check, reasons |
| `src/shared/engine/alarms.js` | Alert and alarm rules, deadline state, snooze/done |
| `src/shared/engine/pipeline.js` | Fixed processing order; `processEvent`, `advanceClock`, `viewLead` |
| `src/shared/engine/extractor.js` | Rule-based Hinglish reader (offline fallback for the LLM) |
| `src/shared/engine/queue.js` | Expected-value ranking for the advisor queue |
| `src/services/ai/` | Claude extractor with forced tool call, schema, prompt, fallback |
| `src/services/integrations/` | WhatsApp Cloud API, CRM write-back, notifier (dry-run in `DEMO_MODE`) |
| `src/services/store/` | `MemoryStore` or `SupabaseStore` (PostgREST + service role) |
| `src/services/leadService.js` | Application layer: ingest, tick, queue, alarms |
| `src/server/` | Zero-dependency HTTP server: routes, static files, security headers |
| `public/` | Advisor console (ES modules; imports shared engine from `/shared`) |
| `dist/` | Single-file static build for GitHub Pages (`npm run build`) |
| `.github/workflows/pages.yml` | Builds `dist/` and deploys to GitHub Pages |
| `tests/` | `node:test` suites; every scenario step is asserted |

## Advisor console (UI)

Top navigation: **Live intent** · **Alerts** · **Advisor queue** · **Automation**.

**Live intent** is a page-scroll showcase (not three nested scroll panels):

1. Lead picker + demo controls  
2. **Result strip** — identity, score, journey track, next best action  
3. **Work row** — Signals | AI understanding (shared card, page scroll)  
4. **Insight row** — dimensions, facts, blockers / buying signals, reasons / follow-ups  

**Hosting:** live demo on GitHub Pages (`dist/index.html`). Local full stack: `npm start`.

**Persistence:**

| Host | How state is saved |
|---|---|
| GitHub Pages / static `dist/` | Browser → Supabase REST with **anon** key (`window.__SS_CONFIG__` inlined at build). Run `db/console-rls.sql` once. |
| Local Node (`npm start`) | Console → `GET`/`PUT /api/state` → `SupabaseStore` with **service role** when configured |

## Processing order (every event)

1. **Ingest**: skip if the message id was already processed.
2. **Understand**: Claude with a forced tool call returns the extraction schema; any error, timeout or low confidence falls back to rules or is flagged for review.
3. **Merge**: stage never moves backwards; a CRM-verified fact beats a self-reported one; newer beats older; blocker status only moves open → answered → resolved.
4. **Score**: R, F, E, U, total, group (see `SCORING.md`).
5. **Compare**: group change, new blockers, stage advance, promises.
6. **Decide**: alarms (duplicate guard + automatic closing), next best action, WhatsApp send check.
7. **Act**: CRM write-back (dry-run in demo), advisor alert for new hot/competitor alarms, automation log.

A clock tick (`POST /api/jobs/tick`, every minute from n8n) re-scores for time decay, raises cooling alarms and sends escalations once.

## Workflows

| # | Workflow | Trigger | Output |
|---|---|---|---|
| W1 | Understand | Any new event | Updated profile |
| W2 | Score | Profile updated, or tick | Group change, new blocker |
| W3 | Hot-lead alert | Group becomes High | Advisor alert (5 min), call-permission request, CRM, counsellor |
| W4 | Follow-up alarms | Blocker, promise, stage change, 72 h silence | Alarm with due time and drafted reply |
| W5 | Escalation | Every minute | Team-lead message when a deadline passes its escalation time |
| W6 | Send check | Before any automated message | Send now, template, or hold |

## Production path

| MVP | Production |
|---|---|
| GitHub Pages static console + optional Supabase | Same console; CRM stays system of record |
| Memory store / Supabase (`db/schema.sql`) | Supabase with service role on a Node host for webhooks |
| Rule-based extraction by default | `AI_PROVIDER=anthropic`, rules as fallback |
| Sample call transcripts | Transcripts from voice agent, or speech-to-text |
| Dry-run WhatsApp and CRM | `DEMO_MODE=false` with real credentials |
| Starting weights | Weekly calibration from booking outcomes |

## Non-functional

- **Latency**: scoring is in-process; the LLM call is the only network hop (15 s timeout, then rules).
- **Idempotency**: events keyed by source message id; one open alarm per key; escalation once per alarm.
- **Security**: Meta signature check (`X-Hub-Signature-256`), `x-api-key` on API and generic webhooks, 1 MB body limit, path-traversal guard, security headers.
- **Privacy (India DPDP Act)**: consent timestamp per lead, phones masked in logs, AI limited to the housing conversation.
