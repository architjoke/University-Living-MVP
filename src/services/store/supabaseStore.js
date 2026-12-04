/**
 * Supabase store. The engine state is the source of truth (leads.engine_state).
 * The same save also fills the normalised tables so the SQL editor stays readable.
 * Talks to PostgREST over HTTPS; the service role key stays on the server.
 */
import { logger } from '../../config/logger.js';
import { STAGES } from '../../shared/engine/constants.js';
import { normalizePhone } from './memoryStore.js';

const STAGES_OK = new Set(STAGES);
const GROUPS = new Set(['High', 'Medium', 'Potential', 'Low']);
const ENGINES = new Set(['llm', 'rules', 'provided']);
const BLOCKER_TYPES = new Set(['competitor', 'visa_fear', 'parent', 'hall', 'budget']);
const BLOCKER_STATUS = new Set(['open', 'answered', 'resolved']);
const ALARM_TYPES = new Set(['hot', 'competitor', 'blocker', 'promise', 'stage', 'cooling']);
const ALARM_STATUS = new Set(['open', 'done', 'closed']);
const CHANNELS = new Set(['whatsapp', 'call', 'web', 'crm', 'system']);
const ACTORS = new Set(['student', 'parent', 'advisor', 'system', 'counsellor']);

const iso = (ms) => (Number.isFinite(ms) ? new Date(ms).toISOString() : null);
const dateOnly = (value) => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null);

export function createSupabaseRest({ url, serviceRoleKey }) {
  const base = `${url.replace(/\/$/, '')}/rest/v1`;
  return {
    async request(path, { method = 'GET', body, prefer } = {}) {
      const res = await fetch(`${base}/${path}`, {
        method,
        headers: {
          apikey: serviceRoleKey,
          authorization: `Bearer ${serviceRoleKey}`,
          accept: 'application/json',
          ...(body != null ? { 'content-type': 'application/json' } : {}),
          ...(prefer ? { prefer } : {}),
        },
        body: body == null ? undefined : JSON.stringify(body),
      });
      const text = await res.text();
      if (!res.ok) throw new Error(`Supabase ${method} ${path.split('?')[0]} (${res.status}): ${text.slice(0, 280)}`);
      return text ? JSON.parse(text) : null;
    },
  };
}

export class SupabaseStore {
  kind = 'supabase';
  #rest;
  #leads = new Map();
  #byPhone = new Map();
  #notified = new Set();

  constructor({ url, serviceRoleKey }) {
    this.#rest = createSupabaseRest({ url, serviceRoleKey });
  }

  async ready() {
    const leads = await this.#rest.request('leads?select=engine_state&engine_state=not.is.null');
    this.#leads.clear();
    this.#byPhone.clear();
    for (const row of leads ?? []) {
      if (row.engine_state?.profile?.id) this.#remember(row.engine_state);
    }
    const notes = await this.#rest.request('notifications?select=key');
    this.#notified = new Set((notes ?? []).map((row) => row.key));
    logger.info('supabase store loaded', { leads: this.#leads.size });
  }

  #remember(state) {
    this.#leads.set(state.profile.id, state);
    if (state.profile.phone) this.#byPhone.set(normalizePhone(state.profile.phone), state.profile.id);
  }

  async getLead(id) { return this.#leads.get(id) ?? null; }

  async findByPhone(phone) {
    const id = this.#byPhone.get(normalizePhone(phone));
    return id ? this.getLead(id) : null;
  }

  async listLeads() { return [...this.#leads.values()]; }

  async saveLead(state) {
    if (!state?.profile?.id) throw new Error('Cannot save a lead without profile.id');
    this.#remember(state);
    await this.#persist(state);
    return state;
  }

  /** Idempotency guard for side effects such as escalation messages. */
  async markNotified(key) {
    if (this.#notified.has(key)) return false;
    this.#notified.add(key);
    try {
      await this.#rest.request('notifications', {
        method: 'POST',
        prefer: 'return=minimal,resolution=ignore-duplicates',
        body: { key },
      });
    } catch (error) {
      this.#notified.delete(key);
      throw error;
    }
    return true;
  }

  async #persist(state) {
    const id = encodeURIComponent(state.profile.id);
    await this.#rest.request('leads', {
      method: 'POST',
      prefer: 'return=minimal,resolution=merge-duplicates',
      body: leadRow(state),
    });
    for (const table of ['alarms', 'scores', 'activity', 'blockers', 'events']) {
      await this.#rest.request(`${table}?lead_id=eq.${id}`, { method: 'DELETE', prefer: 'return=minimal' });
    }
    const events = eventRows(state);
    if (events.length) {
      await this.#rest.request('events', { method: 'POST', prefer: 'return=minimal', body: events });
      await this.#rest.request('extractions', { method: 'POST', prefer: 'return=minimal', body: extractionRows(state) });
    }
    const blockers = blockerRows(state);
    if (blockers.length) await this.#rest.request('blockers', { method: 'POST', prefer: 'return=minimal', body: blockers });
    const activity = activityRows(state);
    if (activity.length) await this.#rest.request('activity', { method: 'POST', prefer: 'return=minimal', body: activity });
    const score = scoreRow(state);
    if (score) await this.#rest.request('scores', { method: 'POST', prefer: 'return=minimal', body: score });
    const alarms = alarmRows(state);
    if (alarms.length) await this.#rest.request('alarms', { method: 'POST', prefer: 'return=minimal', body: alarms });
  }
}

function leadRow(state) {
  const profile = state.profile;
  const nowIso = new Date().toISOString();
  return {
    id: profile.id,
    phone_e164: profile.phone || null,
    name: profile.name ?? null,
    owner: profile.owner || 'Unassigned',
    counsellor: profile.counsellor ?? null,
    university: profile.university ?? null,
    course: profile.course ?? null,
    city: profile.city ?? null,
    intake: profile.intake ?? null,
    source: profile.source ?? null,
    budget_gbp_week: profile.budget ?? null,
    room: profile.room ?? null,
    move_in: dateOnly(profile.moveIn),
    stage: STAGES_OK.has(profile.stage) ? profile.stage : null,
    stage_confidence: profile.stageConfidence ?? null,
    decision_maker: profile.decisionMaker || 'Student',
    parent_in_chat: Boolean(profile.parentInChat),
    language: profile.language || 'English',
    opted_out: Boolean(profile.optedOut),
    consent_at: iso(profile.createdAt),
    last_wa_inbound: iso(profile.lastWhatsAppInbound),
    first_wa_inbound: iso(profile.firstWhatsAppInbound),
    created_at: iso(profile.createdAt) ?? nowIso,
    updated_at: nowIso,
    engine_state: state,
  };
}

function eventRows(state) {
  return (state.history ?? []).flatMap(({ event }) => {
    if (!event?.id || !CHANNELS.has(event.channel) || !ACTORS.has(event.actor)) return [];
    return [{
      id: event.id,
      lead_id: state.profile.id,
      channel: event.channel,
      actor: event.actor,
      text: event.text ?? null,
      occurred_at: iso(event.t) ?? iso(state.now) ?? new Date().toISOString(),
    }];
  });
}

function extractionRows(state) {
  return eventRows(state).map((event) => {
    const source = state.history.find((item) => item.event?.id === event.id);
    const extracted = source?.event?.x ?? {};
    return {
      event_id: event.id,
      engine: ENGINES.has(extracted.engine) ? extracted.engine : 'provided',
      model: extracted.model ?? null,
      payload: extracted,
      needs_review: Boolean(extracted.needsReview),
    };
  });
}

function blockerRows(state) {
  return Object.entries(state.profile.blockers ?? []).flatMap(([type, blocker]) => {
    if (!BLOCKER_TYPES.has(type) || !BLOCKER_STATUS.has(blocker?.status)) return [];
    const since = iso(blocker.since) ?? iso(state.now) ?? new Date().toISOString();
    return [{
      lead_id: state.profile.id,
      type,
      status: blocker.status,
      evidence: blocker.evidence ?? null,
      since,
      updated: iso(blocker.updated) ?? since,
    }];
  });
}

function activityRows(state) {
  return (state.profile.activity ?? []).flatMap((item) => {
    if (!Number.isFinite(item?.t) || !Number.isFinite(item?.w)) return [];
    return [{
      lead_id: state.profile.id,
      occurred_at: iso(item.t),
      weight: item.w,
      channel: item.channel || 'system',
    }];
  });
}

function scoreRow(state) {
  const score = state.score;
  if (!score || !GROUPS.has(score.group)) return null;
  return {
    lead_id: state.profile.id,
    readiness: Math.round(score.R ?? 0),
    fit: Math.round(score.F ?? 0),
    engagement: Math.round(score.E ?? 0),
    urgency: Math.round(score.U ?? 0),
    total: Math.round(score.total ?? 0),
    intent_group: score.group,
    blocked: Boolean(score.blocked),
    scored_at: iso(state.now) ?? new Date().toISOString(),
  };
}

function alarmRows(state) {
  const fallback = iso(state.now) ?? new Date().toISOString();
  return (state.alarms ?? []).flatMap((alarm) => {
    if (!alarm?.id || !ALARM_TYPES.has(alarm.type) || !ALARM_STATUS.has(alarm.status)) return [];
    return [{
      id: alarm.id,
      key: alarm.key,
      lead_id: alarm.leadId ?? state.profile.id,
      type: alarm.type,
      title: alarm.title,
      detail: alarm.detail ?? null,
      owner: alarm.owner || state.profile.owner || 'Unassigned',
      created_at: iso(alarm.createdAt) ?? fallback,
      due_at: iso(alarm.dueAt) ?? fallback,
      escalate_at: iso(alarm.escalateAt) ?? fallback,
      status: alarm.status,
      closed_at: iso(alarm.closedAt),
      closed_note: alarm.closedNote ?? null,
    }];
  });
}
