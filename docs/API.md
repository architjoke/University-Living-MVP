# API

Base URL `http://localhost:3000`. When `INGEST_API_KEY` is set, send it as `x-api-key` on `/api/*` and `/webhooks/events`.

## Webhooks

### `GET /webhooks/whatsapp`
Meta verification handshake. Returns `hub.challenge` when `hub.verify_token` equals `WHATSAPP_VERIFY_TOKEN`.

### `POST /webhooks/whatsapp`
WhatsApp Cloud API payload (direct from Meta, or forwarded by DoubleTick/AiSensy). Verifies `X-Hub-Signature-256` when `WHATSAPP_APP_SECRET` is set. Replies `200` at once, then processes each text message idempotently by `wamid`.

### `POST /webhooks/events`
Any other signal. One object or an array.

```json
{
  "id": "call-8812",
  "phone": "+91 98201 47210",
  "name": "Riya Sharma",
  "channel": "call",
  "actor": "student",
  "text": "Deposit pay kar diya. Papa pooch rahe the, visa reject hua toh refund milega?",
  "t": 1778762400000
}
```

`channel`: `whatsapp | call | web | crm | system` · `actor`: `student | parent | advisor | system | counsellor`.  
Send `text` to let the AI (or rules) read it, or a ready extraction `x` (see `src/services/ai/extractionSchema.js`) for structured sources such as CRM changes.

Response:

```json
[{
  "duplicate": false,
  "lead": "lead-…",
  "group": "Medium",
  "total": 59,
  "next_best_action": "Address: Visa refusal fear",
  "automations": [
    { "kind": "crm", "text": "Stage moved to Deposit paid" },
    { "kind": "draft", "text": "Reply drafted: …" }
  ]
}]
```

## Read / write API

| Method | Path | Returns |
|---|---|---|
| GET | `/healthz` | `{ ok: true }` |
| GET | `/api/leads?sort=intent\|arrival` | Ranked queue |
| GET | `/api/leads/:id` | Profile, score, next action, send check, reasons, alarms, history |
| GET | `/api/alarms?status=open\|overdue\|escalated\|due_soon\|upcoming\|done\|closed` | Alarms with derived state |
| POST | `/api/alarms/:id/done` | Marks done |
| POST | `/api/alarms/:id/snooze` | Snoozes one hour |
| POST | `/api/jobs/tick` | Decay, cooling, escalation (call every minute) |
| GET | `/api/state` | Console persistence blob (scenarios / UI runs) |
| PUT | `/api/state` | Save console persistence blob |

## CRM write-back payload

Emitted by the CRM integration (logged / dry-run when `DEMO_MODE=true`):

```json
{
  "lead_id": "lead-riya",
  "intent_group": "High",
  "intent_score": 80,
  "intent_dimensions": { "readiness": 80, "fit": 100, "engagement": 70, "urgency": 70 },
  "journey_stage": "cas",
  "stage_confidence": 0.97,
  "decision_maker": "Parent",
  "open_blockers": [],
  "buying_signals": ["price", "terms", "payment", "link", "date"],
  "next_best_action": "Call now and close",
  "follow_up_due": "2027-06-10T13:47:00.000Z",
  "owner": "Neha"
}
```

## Persistence

These routes exist on the **local Node server** (`npm start`). The GitHub Pages demo does not expose them; it saves via Supabase **anon** REST from the browser (see `public/assets/js/persist.js`).

| Config | Behaviour |
|---|---|
| Default | In-memory store; demo seed when `DEMO_MODE=true` |
| `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` | Server `SupabaseStore` via PostgREST; apply `db/schema.sql` first |
| `SUPABASE_URL` + `SUPABASE_ANON_KEY` | Browser / Pages persistence; apply `db/console-rls.sql` once |
| `SUPABASE_URL` | Must be `https://<ref>.supabase.co` — not the Postgres pooler URI |
