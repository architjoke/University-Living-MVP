/**
 * Pipeline: the fixed processing order for every event.
 *   1 ingest (dedupe) -> 2 understand (x already attached) -> 3 merge -> 4 score
 *   -> 5 compare -> 6 decide (alarms, NBA, send check) -> 7 log automations
 * Pure: takes a lead state and returns a new one. Shared by the browser demo and the server.
 */
import { mergeEvent, createProfile, lastActivityAt } from './profile.js';
import { scoreProfile } from './scoring.js';
import { nextBestAction, sendDecision, reasons } from './decisions.js';
import { applyAlarmRules, applyCoolingRule } from './alarms.js';
import { STAGE_LABEL, BLOCKERS } from './constants.js';

export function createLeadState(seed, now = seed.createdAt ?? Date.now()) {
  const profile = createProfile(seed);
  return { profile, now, score: scoreProfile(profile, now), alarms: [], history: [], seen: [] };
}

function automationsFor({ profile, before, after, changes, alarmLog, nba }) {
  const out = [];
  if (changes.stageAdvanced) {
    out.push({ kind: 'crm', text: `Stage moved to ${STAGE_LABEL[changes.stageAdvanced] ?? changes.stageAdvanced}` });
  }
  if (before.group !== after.group) {
    out.push({ kind: 'tag', text: `Intent tagged ${after.group}` });
  } else if (before.total !== after.total) {
    out.push({ kind: 'crm', text: `Intent score updated to ${after.total}` });
  }
  if (after.group === 'High' && before.group !== 'High') {
    out.push({ kind: 'alert', text: `Hot-lead alert sent to ${profile.owner}` });
    out.push({ kind: 'whatsapp', text: `Call-permission request queued` });
    if (profile.counsellor) out.push({ kind: 'counsellor', text: `Counsellor ${profile.counsellor} notified — ready to book` });
  }
  for (const type of changes.newBlockers) out.push({ kind: 'draft', text: `Reply drafted: ${BLOCKERS[type].play}` });
  out.push(...alarmLog);
  if (!out.length) out.push({ kind: 'none', text: `No new action · next: ${nba.title}` });
  return out;
}

/**
 * Process one event.
 * @returns {{ state: object, result: object | null }} result is null for a duplicate.
 */
export function processEvent(state, event) {
  if (state.seen.includes(event.id)) return { state, result: null };
  const now = Math.max(state.now, event.t);
  const before = scoreProfile(state.profile, now);
  const { profile, changes } = mergeEvent(state.profile, event);
  const after = scoreProfile(profile, now);
  const { alarms, log: alarmLog } = applyAlarmRules({ alarms: state.alarms, profile, event, changes, before, after, now });
  const nba = nextBestAction(profile, after);
  const send = sendDecision(profile, nba, now);
  const automations = automationsFor({ profile, before, after, changes, alarmLog, nba });

  const result = {
    eventId: event.id,
    t: event.t,
    before: { total: before.total, group: before.group },
    after: { total: after.total, group: after.group, blocked: after.blocked },
    changes,
    stageLabel: changes.stageAdvanced ? STAGE_LABEL[changes.stageAdvanced] : null,
    automations,
  };
  const next = {
    ...state,
    now,
    profile,
    score: after,
    alarms,
    history: [...state.history, { event, result }],
    seen: [...state.seen, event.id],
  };
  return { state: next, result };
}

/** Move the clock forward, then re-score and run the cooling rule. */
export function advanceClock(state, ms) {
  const now = state.now + ms;
  const score = scoreProfile(state.profile, now);
  const { alarms, log } = applyCoolingRule({
    alarms: state.alarms, profile: state.profile, score, lastActivity: lastActivityAt(state.profile), now,
  });
  return { state: { ...state, now, score, alarms }, log };
}

/** Everything the UI or API needs to show one lead. */
export function viewLead(state) {
  const { profile, score, now } = state;
  const nba = nextBestAction(profile, score);
  return { profile, score, now, nba, send: sendDecision(profile, nba, now), reasons: reasons(profile, score) };
}
