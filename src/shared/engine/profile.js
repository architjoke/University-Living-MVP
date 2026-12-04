/**
 * Lead profile: creation and merge rules.
 *
 * Merge rules (in order):
 *  1. A stage never moves backwards.
 *  2. A CRM-verified fact beats a self-reported one; the conflict is recorded, not silently dropped.
 *  3. Otherwise the newer fact wins.
 *  4. Blocker status only moves forward: open -> answered -> resolved.
 */
import { STAGES, ACTIVITY_WEIGHTS, BUYING_SIGNALS, BLOCKERS } from './constants.js';

const FACT_FIELDS = ['university', 'course', 'city', 'intake', 'source', 'budget', 'room', 'moveIn'];
const BLOCKER_STATUS_ORDER = ['open', 'answered', 'resolved'];

export function createProfile(seed = {}) {
  return {
    id: seed.id,
    name: seed.name ?? 'Unknown student',
    phone: seed.phone ?? null,
    owner: seed.owner ?? 'Unassigned',
    counsellor: seed.counsellor ?? null,
    createdAt: seed.createdAt ?? null,
    university: null, course: null, city: null, intake: null, source: null,
    budget: null, room: null, moveIn: null,
    factMeta: {},
    conflicts: [],
    stage: null,
    stageConfidence: null,
    stageHistory: [],
    decisionMaker: 'Student',
    parentInChat: false,
    language: 'English',
    blockers: {},
    buying: [],
    promises: [],
    activity: [],
    lastWhatsAppInbound: null,
    firstWhatsAppInbound: null,
    optedOut: false,
    // Snapshot-only leads (queue samples) may carry fixed values instead of an event history.
    engagementFixed: null,
    lastActivityFixed: null,
    ...seed.profile,
  };
}

export function stageIndex(stage) {
  return stage ? STAGES.indexOf(stage) : -1;
}

export function lastActivityAt(profile) {
  if (profile.lastActivityFixed != null) return profile.lastActivityFixed;
  return profile.activity.reduce((max, a) => Math.max(max, a.t), -Infinity);
}

/**
 * Merge one processed event into a copy of the profile.
 * @returns {{ profile: object, changes: object }}
 */
export function mergeEvent(previous, event) {
  const p = structuredClone(previous);
  const x = event.x ?? {};
  const changes = {
    stageAdvanced: null, newBlockers: [], answered: [], resolved: [],
    newPromises: [], newBuying: [], conflicts: [], facts: [],
  };
  const verified = event.channel === 'crm' || x.verified === true;
  const studentSide = event.actor === 'student' || event.actor === 'parent';

  // 1. Stage
  if (x.stage && STAGES.includes(x.stage)) {
    const advanced = stageIndex(x.stage) > stageIndex(p.stage);
    const sameButStronger = x.stage === p.stage && (x.confidence ?? 0) > (p.stageConfidence ?? 0);
    if (advanced || sameButStronger) {
      p.stage = x.stage;
      p.stageConfidence = x.confidence ?? 0.7;
      p.stageHistory.push({
        stage: x.stage, confidence: p.stageConfidence, channel: event.channel,
        evidence: x.evidence?.stage ?? event.text, t: event.t,
      });
      if (advanced) changes.stageAdvanced = x.stage;
    }
  }

  // 2-3. Facts
  for (const field of FACT_FIELDS) {
    const value = x.facts?.[field];
    if (value == null || value === '') continue;
    const meta = p.factMeta[field];
    if (meta?.verified && !verified && p[field] !== value) {
      const conflict = { field, kept: p[field], rejected: value, channel: event.channel, t: event.t };
      p.conflicts.push(conflict);
      changes.conflicts.push(conflict);
      continue;
    }
    if (p[field] !== value) changes.facts.push(field);
    p[field] = value;
    p.factMeta[field] = { verified, channel: event.channel, t: event.t };
  }

  // 4. Blockers
  for (const type of x.blockers ?? []) {
    if (!BLOCKERS[type]) continue;
    if (!p.blockers[type] || p.blockers[type].status === 'resolved') {
      p.blockers[type] = { status: 'open', since: event.t, updated: event.t, evidence: x.evidence?.[type] ?? event.text };
      changes.newBlockers.push(type);
    }
  }
  const moveBlocker = (type, status, list) => {
    const b = p.blockers[type];
    if (!b) return;
    if (BLOCKER_STATUS_ORDER.indexOf(status) > BLOCKER_STATUS_ORDER.indexOf(b.status)) {
      b.status = status;
      b.updated = event.t;
      list.push(type);
    }
  };
  for (const type of x.answer ?? []) moveBlocker(type, 'answered', changes.answered);
  for (const type of x.resolve ?? []) moveBlocker(type, 'resolved', changes.resolved);

  // Buying signals
  for (const signal of x.buying ?? []) {
    if (BUYING_SIGNALS[signal] && !p.buying.includes(signal)) {
      p.buying.push(signal);
      changes.newBuying.push(signal);
    }
  }

  // Decision dynamics and language
  if (x.decisionMaker) p.decisionMaker = x.decisionMaker;
  if (x.parentInChat != null) p.parentInChat = x.parentInChat;
  if (event.actor === 'parent') { p.parentInChat = true; p.decisionMaker = 'Parent'; }
  if (x.language) p.language = x.language;

  // Promises (commitments found in conversation)
  if (x.promise?.dueAt) {
    const promise = { id: `${event.id}:promise`, label: x.promise.label, dueAt: x.promise.dueAt, t: event.t };
    p.promises.push(promise);
    changes.newPromises.push(promise);
  }

  // Engagement
  const weight = x.weight ?? (x.activity ? ACTIVITY_WEIGHTS[x.activity] : 0);
  if (weight > 0) p.activity.push({ t: event.t, w: weight, channel: event.channel });

  // WhatsApp windows
  if (studentSide && event.channel === 'whatsapp') {
    p.lastWhatsAppInbound = event.t;
    if (p.firstWhatsAppInbound == null) p.firstWhatsAppInbound = event.t;
  }

  if (x.optOut) p.optedOut = true;

  return { profile: p, changes };
}
