/**
 * Lead service: the application layer around the pure engine.
 * ingest() = W1 understand + W2 score + W3/W4 alerts; tick() = W5 escalation + cooling.
 */
import crypto from 'node:crypto';
import { logger } from '../config/logger.js';
import {
  createLeadState, processEvent, advanceClock, viewLead, alarmState, rankQueue,
  CHANNELS, ACTORS, markDone, snooze,
} from '../shared/engine/index.js';
import { extract } from './ai/llmExtractor.js';
import { writeBack } from './integrations/crm.js';
import { notifyAdvisor, notifyTeamLead } from './integrations/notifier.js';
import { config } from '../config/env.js';

export class ValidationError extends Error {
  constructor(message) { super(message); this.status = 400; }
}

export function createLeadService(store) {
  const advisors = () => {
    const names = Object.keys(config.alerts.advisorNumbers);
    return names.length ? names : ['Neha', 'Rahul'];
  };

  /** Capacity-aware assignment: the advisor with the fewest open alarms. */
  async function assignOwner() {
    const load = Object.fromEntries(advisors().map((a) => [a, 0]));
    for (const lead of await store.listLeads()) {
      for (const alarm of lead.alarms) if (alarm.status === 'open' && alarm.owner in load) load[alarm.owner] += 1;
    }
    return Object.entries(load).sort((a, b) => a[1] - b[1])[0][0];
  }

  async function findOrCreate({ phone, name, t }) {
    const existing = phone ? await store.findByPhone(phone) : null;
    if (existing) return existing;
    const seed = { id: `lead-${crypto.randomUUID()}`, name: name ?? 'New student', phone, owner: await assignOwner(), createdAt: t };
    return store.saveLead(createLeadState(seed, t));
  }

  async function ingest(input) {
    const channel = input.channel ?? 'whatsapp';
    const actor = input.actor ?? 'student';
    if (!CHANNELS.includes(channel)) throw new ValidationError(`channel must be one of ${CHANNELS.join(', ')}`);
    if (!ACTORS.includes(actor)) throw new ValidationError(`actor must be one of ${ACTORS.join(', ')}`);
    if (!input.phone && !input.leadId) throw new ValidationError('phone or leadId is required');
    if (!input.text && !input.x) throw new ValidationError('text or x is required');

    const t = Number.isFinite(input.t) ? input.t : Date.now();
    const state = input.leadId ? await store.getLead(input.leadId) : await findOrCreate({ phone: input.phone, name: input.name, t });
    if (!state) throw new ValidationError(`Unknown leadId ${input.leadId}`);

    const ctx = { channel, actor, now: t, openBlockers: Object.entries(state.profile.blockers).filter(([, b]) => b.status !== 'resolved').map(([k]) => k) };
    const x = input.x ?? await extract(input.text, ctx);
    if (input.referral && !state.profile.source) x.facts = { ...(x.facts ?? {}), source: 'Click-to-WhatsApp ad' };

    const event = { id: input.id ?? crypto.randomUUID(), t, channel, actor, text: input.text ?? '', x };
    const before = new Set(state.alarms.map((a) => a.id));
    const { state: next, result } = processEvent(state, event);
    if (!result) return { duplicate: true, lead: viewLead(state) };
    await store.saveLead(next);

    const view = viewLead(next);
    await writeBack(view, next.alarms).catch((e) => logger.error('crm write-back error', { error: e.message }));
    for (const alarm of next.alarms.filter((a) => !before.has(a.id) && ['hot', 'competitor'].includes(a.type))) {
      if (await store.markNotified(`new:${alarm.id}`)) await notifyAdvisor(alarm, next.profile).catch((e) => logger.error('notify error', { error: e.message }));
    }
    logger.info('event processed', { lead: next.profile.id, channel, group: result.after.group, total: result.after.total, engine: x.engine ?? 'provided' });
    return { duplicate: false, result, extraction: x, lead: view, alarms: next.alarms };
  }

  /** Scheduled job (every minute from n8n or cron): decay, cooling, escalation. */
  async function tick(now = Date.now()) {
    let escalations = 0;
    for (const state of await store.listLeads()) {
      const delta = now - state.now;
      const next = delta > 0 ? advanceClock(state, delta).state : state;
      if (delta > 0) await store.saveLead(next);
      for (const alarm of next.alarms) {
        if (alarmState(alarm, now) === 'escalated' && await store.markNotified(`esc:${alarm.id}`)) {
          escalations += 1;
          await notifyTeamLead(alarm, next.profile).catch((e) => logger.error('escalation notify error', { error: e.message }));
        }
      }
    }
    return { leads: (await store.listLeads()).length, escalations };
  }

  async function listQueue(sort = 'intent') {
    const rows = (await store.listLeads()).map((s) => ({ profile: s.profile, score: s.score, now: s.now }));
    return rankQueue(rows, sort === 'arrival' ? 'arrival' : 'intent');
  }

  async function getLead(id) {
    const state = await store.getLead(id);
    return state ? { ...viewLead(state), alarms: state.alarms, history: state.history } : null;
  }

  async function listAlarms({ status } = {}) {
    return (await store.listLeads()).flatMap((s) => s.alarms.map((a) => ({ ...a, state: alarmState(a, s.now), leadName: s.profile.name })))
      .filter((a) => !status || a.state === status || (status === 'open' && a.status === 'open'))
      .sort((a, b) => a.dueAt - b.dueAt);
  }

  async function updateAlarm(id, action) {
    for (const state of await store.listLeads()) {
      if (!state.alarms.some((a) => a.id === id)) continue;
      const alarms = action === 'done' ? markDone(state.alarms, id, state.now) : snooze(state.alarms, id, state.now, 60);
      await store.saveLead({ ...state, alarms });
      return alarms.find((a) => a.id === id);
    }
    return null;
  }

  async function listStates() { return store.listLeads(); }

  async function saveState(state) {
    if (!state?.profile?.id) throw new ValidationError('profile.id is required');
    await store.saveLead(state);
    return state.profile.id;
  }

  return { ingest, tick, listQueue, getLead, listAlarms, updateAlarm, listStates, saveState };
}
