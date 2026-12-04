/**
 * Alerts and follow-up alarms.
 * Alarms are plain records; their live state (overdue, escalated) is derived from `now`,
 * so a clock jump never needs to mutate stored data.
 */
import { SLA, BLOCKERS, STAGE_LABEL, PLAY_STAGES } from './constants.js';
import { MINUTE, HOUR, formatIST } from './time.js';

const OPEN = 'open';

export function makeAlarm({ leadId, type, key, title, detail, createdAt, dueAt, escalateAt, owner }) {
  return {
    id: `${key}@${createdAt}`, leadId, type, key, title, detail, owner,
    createdAt, dueAt, escalateAt, status: OPEN, closedAt: null, closedNote: null,
  };
}

/** Derived state for display and escalation. */
export function alarmState(alarm, now) {
  if (alarm.status !== OPEN) return alarm.status; // 'done' | 'closed'
  if (now >= alarm.escalateAt) return 'escalated';
  if (now >= alarm.dueAt) return 'overdue';
  if (alarm.dueAt - now <= HOUR) return 'due_soon';
  return 'upcoming';
}

function close(alarm, now, note) {
  return { ...alarm, status: 'closed', closedAt: now, closedNote: note };
}

function hasOpen(alarms, key) {
  return alarms.some((a) => a.key === key && a.status === OPEN);
}

/**
 * Apply alarm rules after an event. Returns the new alarm list and a log of what fired.
 * Rule order matters: closes first, then creations, then the hot-lead supersede.
 */
export function applyAlarmRules({ alarms, profile, event, changes, before, after, now }) {
  let list = alarms.slice();
  const log = [];
  const leadId = profile.id;
  const owner = profile.owner;
  const x = event.x ?? {};
  const studentSide = event.actor === 'student' || event.actor === 'parent';

  const closeWhere = (pred, note) => {
    list = list.map((a) => {
      if (a.leadId === leadId && a.status === OPEN && pred(a)) {
        log.push({ kind: 'alarm_closed', text: `Alarm closed: ${a.title} (${note})` });
        return close(a, now, note);
      }
      return a;
    });
  };
  const add = (alarm) => {
    if (hasOpen(list, alarm.key)) return;
    list.push(alarm);
    log.push({ kind: 'alarm_created', text: `Follow-up set: ${alarm.title} · due ${formatIST(alarm.dueAt)}` });
  };

  // Closes
  if (x.play) closeWhere((a) => a.type === 'stage', 'stage message sent');
  if (studentSide) closeWhere((a) => (a.type === 'promise' || a.type === 'cooling') && a.createdAt < event.t, 'student re-engaged');
  for (const type of [...changes.answered, ...changes.resolved]) {
    closeWhere((a) => (a.type === 'blocker' || a.type === 'competitor') && a.key.endsWith(`:${type}`), changes.resolved.includes(type) ? 'blocker resolved' : 'blocker answered');
  }

  // Blockers
  for (const type of changes.newBlockers) {
    const sla = type === 'competitor' ? SLA.competitor : SLA.blocker;
    add(makeAlarm({
      leadId, owner, type: type === 'competitor' ? 'competitor' : 'blocker', key: `blocker:${leadId}:${type}`,
      title: `${BLOCKERS[type].label}: ${profile.name}`, detail: BLOCKERS[type].play,
      createdAt: now, dueAt: now + sla.dueMin * MINUTE, escalateAt: now + sla.escMin * MINUTE,
    }));
  }

  // Promises
  for (const promise of changes.newPromises) {
    add(makeAlarm({
      leadId, owner, type: 'promise', key: `promise:${promise.id}`,
      title: `Follow up: ${profile.name} said "${promise.label}"`, detail: 'Follow up at the time the student committed to.',
      createdAt: now, dueAt: promise.dueAt, escalateAt: promise.dueAt + SLA.promise.escAfterDueMin * MINUTE,
    }));
  }

  // Stage plays
  if (changes.stageAdvanced && PLAY_STAGES.includes(changes.stageAdvanced) && !x.play) {
    add(makeAlarm({
      leadId, owner, type: 'stage', key: `stage:${leadId}:${changes.stageAdvanced}`,
      title: `${STAGE_LABEL[changes.stageAdvanced]}: send the stage message to ${profile.name}`,
      detail: 'Send the message for this stage through the WhatsApp send check.',
      createdAt: now, dueAt: now + SLA.stage.dueMin * MINUTE, escalateAt: now + SLA.stage.escMin * MINUTE,
    }));
  }

  // Hot lead (supersedes stage and cooling alarms)
  if (after.group === 'High' && before.group !== 'High') {
    closeWhere((a) => a.type === 'stage' || a.type === 'cooling', 'superseded by hot-lead alert');
    add(makeAlarm({
      leadId, owner, type: 'hot', key: `hot:${leadId}:${now}`,
      title: `Hot lead: ${profile.name} (${after.total})`, detail: 'Call within 5 minutes with exact rooms and the booking link.',
      createdAt: now, dueAt: now + SLA.hot.dueMin * MINUTE, escalateAt: now + SLA.hot.escMin * MINUTE,
    }));
  }

  return { alarms: list, log };
}

/** Cooling check, run on clock jumps and by the scheduled job. */
export function applyCoolingRule({ alarms, profile, score, lastActivity, now }) {
  if (!['High', 'Medium'].includes(score.group)) return { alarms, log: [] };
  if (!Number.isFinite(lastActivity) || now - lastActivity < SLA.cooling.afterHours * HOUR) return { alarms, log: [] };
  const key = `cool:${profile.id}:${lastActivity}`;
  if (alarms.some((a) => a.key === key)) return { alarms, log: [] };
  const alarm = makeAlarm({
    leadId: profile.id, owner: profile.owner, type: 'cooling', key,
    title: `Intent cooling: ${profile.name}`, detail: 'No activity for 72 hours. Re-engage inside the reply window or with a utility check-in.',
    createdAt: now, dueAt: now + SLA.cooling.dueMin * MINUTE, escalateAt: now + SLA.cooling.escMin * MINUTE,
  });
  return { alarms: [...alarms, alarm], log: [{ kind: 'alarm_created', text: `Follow-up set: ${alarm.title}` }] };
}

export function markDone(alarms, id, now) {
  return alarms.map((a) => (a.id === id && a.status === OPEN ? { ...a, status: 'done', closedAt: now, closedNote: 'marked done' } : a));
}

/** Snooze from whichever is later, the due time or now, keeping the gap to escalation. */
export function snooze(alarms, id, now, minutes = 60) {
  return alarms.map((a) => {
    if (a.id !== id || a.status !== OPEN) return a;
    const dueAt = Math.max(a.dueAt, now) + minutes * MINUTE;
    return { ...a, dueAt, escalateAt: dueAt + (a.escalateAt - a.dueAt) };
  });
}
