-- Stage Signal · Postgres / Supabase schema (production persistence).
-- The MVP runs on the in-memory store; this schema mirrors its shape one-to-one.
-- The CRM remains the system of record; these tables hold the intent layer only.

create extension if not exists "pgcrypto";

create table if not exists leads (
  id               text primary key,
  phone_e164       text unique,
  name             text,
  owner            text not null,
  counsellor       text,
  university       text,
  course           text,
  city             text,
  intake           text,
  source           text,
  budget_gbp_week  numeric,
  room             text,
  move_in          date,
  stage            text check (stage in ('exploring','applied','offer','offer_accepted','deposit','cas','visa_applied','visa_granted','booked')),
  stage_confidence numeric check (stage_confidence between 0 and 1),
  decision_maker   text not null default 'Student',
  parent_in_chat   boolean not null default false,
  language         text not null default 'English',
  opted_out        boolean not null default false,
  consent_at       timestamptz,                       -- DPDP: consent captured at first touch
  last_wa_inbound  timestamptz,
  first_wa_inbound timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  engine_state     jsonb                              -- full lead state the local console reads back
);

-- Every inbound signal, raw text kept for audit. Idempotent on the source message id.
create table if not exists events (
  id          text primary key,                       -- e.g. WhatsApp wamid
  lead_id     text not null references leads(id) on delete cascade,
  channel     text not null check (channel in ('whatsapp','call','web','crm','system')),
  actor       text not null check (actor in ('student','parent','advisor','system','counsellor')),
  text        text,
  occurred_at timestamptz not null,
  received_at timestamptz not null default now()
);
create index if not exists events_lead_time on events (lead_id, occurred_at desc);

-- What the AI (or the rule fallback) read from each event.
create table if not exists extractions (
  event_id     text primary key references events(id) on delete cascade,
  engine       text not null check (engine in ('llm','rules','provided')),
  model        text,
  payload      jsonb not null,                        -- matches src/services/ai/extractionSchema.js
  needs_review boolean not null default false,
  created_at   timestamptz not null default now()
);

create table if not exists blockers (
  lead_id  text not null references leads(id) on delete cascade,
  type     text not null check (type in ('competitor','visa_fear','parent','hall','budget')),
  status   text not null check (status in ('open','answered','resolved')),
  evidence text,
  since    timestamptz not null,
  updated  timestamptz not null,
  primary key (lead_id, type)
);

create table if not exists activity (
  lead_id     text not null references leads(id) on delete cascade,
  occurred_at timestamptz not null,
  weight      numeric not null,
  channel     text not null
);
create index if not exists activity_lead_time on activity (lead_id, occurred_at desc);

-- Score history: one row per change, so calibration can compare scores with outcomes.
create table if not exists scores (
  id          bigserial primary key,
  lead_id     text not null references leads(id) on delete cascade,
  readiness   int not null, fit int not null, engagement int not null, urgency int not null,
  total       int not null,
  intent_group text not null check (intent_group in ('High','Medium','Potential','Low')),
  blocked     boolean not null default false,
  scored_at   timestamptz not null default now()
);
create index if not exists scores_lead_time on scores (lead_id, scored_at desc);

create table if not exists alarms (
  id          text primary key,
  key         text not null,
  lead_id     text not null references leads(id) on delete cascade,
  type        text not null check (type in ('hot','competitor','blocker','promise','stage','cooling')),
  title       text not null,
  detail      text,
  owner       text not null,
  created_at  timestamptz not null,
  due_at      timestamptz not null,
  escalate_at timestamptz not null,
  status      text not null default 'open' check (status in ('open','done','closed')),
  closed_at   timestamptz,
  closed_note text
);
-- Only one open alarm per key (the duplicate guard).
create unique index if not exists alarms_one_open_per_key on alarms (key) where status = 'open';
create index if not exists alarms_due on alarms (status, due_at);

-- Booking outcomes: the labels that train the model later.
create table if not exists outcomes (
  lead_id    text primary key references leads(id) on delete cascade,
  outcome    text not null check (outcome in ('booked','lost')),
  reason     text,
  decided_at timestamptz not null default now()
);

-- Tunable weights, so scoring changes without a deploy.
create table if not exists scoring_config (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

-- Added after the first migration. Safe to re-run on an existing database.
alter table leads add column if not exists engine_state jsonb;

-- Idempotency keys for advisor alerts and team-lead escalations.
create table if not exists notifications (
  key        text primary key,
  created_at timestamptz not null default now()
);
