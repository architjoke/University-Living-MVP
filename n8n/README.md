# n8n workflows

Optional production helpers. The MVP demo does **not** require n8n — `npm start` with `DEMO_MODE=true` is enough.

Import each JSON file in n8n (**Workflows → Import from file**), then set these environment variables on the n8n instance:

| Variable | Example | Used by |
|---|---|---|
| `STAGE_SIGNAL_URL` | `https://stage-signal.example.com` | W1, W5 |
| `STAGE_SIGNAL_API_KEY` | same value as `INGEST_API_KEY` in `.env` | W1, W5 |
| `CRM_API_URL`, `CRM_API_KEY` | your CRM's REST base URL and key | W6 |

| File | Workflow | Trigger | What it does |
|---|---|---|---|
| `w1-ingest-events.json` | W1 Ingest | Webhook `POST /webhook/stage-signal-events` | Forwards web/app events, call transcripts, CRM changes and advisor actions to Stage Signal; branches when a lead becomes High (add Slack or email there) |
| `w5-scheduler.json` | W5 Scheduler | Every minute | Calls `POST /api/jobs/tick`: time decay, cooling alarms, escalation to the team lead |
| `w6-crm-writeback.json` | CRM mapper | Webhook `POST /webhook/stage-signal-crm` | Receives Stage Signal's write-back (set `CRM_WEBHOOK_URL` to this webhook) and maps it to the CRM's custom fields |

WhatsApp messages go straight to Stage Signal: in the Meta app (or DoubleTick/AiSensy webhook forwarding) set the callback URL to `https://<host>/webhooks/whatsapp` and the verify token to `WHATSAPP_VERIFY_TOKEN`.
