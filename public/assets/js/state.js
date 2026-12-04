/**
 * Front-end state: one engine lead-state per scenario, driven by the same pure engine
 * the server uses (/shared is served from src/shared).
 */
import {
  createLeadState, processEvent, advanceClock, extractRuleBased, markDone, snooze, alarmState,
  MINUTE, formatIST,
} from '/shared/engine/index.js';
import { SCENARIOS } from '/shared/data/scenarios.js';
import { toast } from './ui.js';

/** Each scenario opens mid-journey so the first screen shows a working state. */
const START_AT = { 'lead-riya': 6, 'lead-arjun': 4, 'lead-sneha': 3 };

export const ui = { tab: 'live', lead: 'lead-riya', selected: {}, queueMode: 'intent', alertFilter: 'active', drawer: null };
export const runs = {};
const listeners = new Set();

export const subscribe = (fn) => listeners.add(fn);
export const emit = () => listeners.forEach((fn) => fn());

function freshRun(scenario) {
  return { scenario, state: createLeadState(scenario.seed), idx: 0, custom: 0 };
}

function announce(run, beforeIds, prevNow) {
  const name = run.state.profile.name;
  for (const alarm of run.state.alarms) {
    if (!beforeIds.has(alarm.id)) {
      const hot = alarm.type === 'hot';
      toast({
        title: hot ? `Hot lead: ${name}` : alarm.title,
        detail: hot ? `Score ${run.state.score.total}. Call within 5 minutes. Due ${formatIST(alarm.dueAt, { withYear: false })}.` : `Due ${formatIST(alarm.dueAt, { withYear: false })}`,
        hot,
        action: hot ? { label: 'Open alerts', run: () => { location.hash = '#alerts'; } } : null,
      });
    } else if (prevNow != null && alarm.status === 'open'
      && alarmState(alarm, run.state.now) === 'escalated' && alarmState(alarm, prevNow) !== 'escalated') {
      toast({ title: 'Escalated to team lead', detail: alarm.title, hot: true });
    }
  }
}

function step(id, { quiet = false } = {}) {
  const run = runs[id];
  const event = run.scenario.events[run.idx];
  if (!event) return null;
  const before = new Set(run.state.alarms.map((a) => a.id));
  const prevNow = run.state.now;
  const out = processEvent(run.state, event);
  run.state = out.state;
  run.idx += 1;
  ui.selected[id] = event.id;
  if (!quiet) announce(run, before, prevNow);
  return out.result;
}

let saveQueue = Promise.resolve();

function progress(scenario, state) {
  const seen = new Set(state.seen ?? []);
  let idx = 0;
  while (idx < scenario.events.length && seen.has(scenario.events[idx].id)) idx += 1;
  const custom = (state.history ?? []).filter((item) => item.event?.custom).length;
  return { idx, custom };
}

/** True when a real backend answered; static hosts (e.g. Vercel) have no /api/state. */
let persistenceAvailable = null;

function queueSave(state) {
  if (persistenceAvailable === false) return;
  const copy = structuredClone(state);
  copy.source = 'console';
  saveQueue = saveQueue.then(async () => {
    try {
      const res = await fetch('/api/state', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(copy),
      });
      // Static host without API, or API without Supabase env.
      if (res.status === 404 || res.status === 405 || res.status === 503) {
        persistenceAvailable = false;
        return;
      }
      const type = res.headers.get('content-type') || '';
      if (!type.includes('application/json')) {
        persistenceAvailable = false;
        return;
      }
      if (!res.ok) {
        let detail = `Could not save (${res.status})`;
        try { detail = (await res.json()).error ?? detail; } catch { /* keep the status */ }
        toast({ title: 'Not saved to Supabase', detail });
        return;
      }
      persistenceAvailable = true;
    } catch {
      persistenceAvailable = false;
    }
  });
}

function saveCurrent() {
  const run = currentRun();
  if (run) queueSave(run.state);
}

async function loadSaved() {
  try {
    const res = await fetch('/api/state');
    if (!res.ok) return [];
    const body = await res.json();
    return Array.isArray(body) ? body : [];
  } catch {
    return [];
  }
}

export async function init() {
  const saved = new Map((await loadSaved()).map((state) => [state.profile.id, state]));
  for (const scenario of SCENARIOS) {
    const existing = saved.get(scenario.id);
    if (existing?.source === 'console') {
      const { idx, custom } = progress(scenario, existing);
      runs[scenario.id] = { scenario, state: existing, idx, custom };
    } else {
      runs[scenario.id] = freshRun(scenario);
      for (let i = 0; i < (START_AT[scenario.id] ?? 0); i += 1) step(scenario.id, { quiet: true });
      queueSave(runs[scenario.id].state);
    }
  }
}

export const currentRun = () => runs[ui.lead];
export const hasNext = (id = ui.lead) => runs[id].idx < runs[id].scenario.events.length;

export function next() { step(ui.lead); emit(); saveCurrent(); }

export function playAll() {
  while (hasNext()) step(ui.lead);
  emit();
  saveCurrent();
}

export function reset() {
  const run = runs[ui.lead];
  runs[ui.lead] = freshRun(run.scenario);
  ui.selected[ui.lead] = null;
  emit();
  saveCurrent();
}

export function advance(ms) {
  const run = currentRun();
  const before = new Set(run.state.alarms.map((a) => a.id));
  const prevNow = run.state.now;
  run.state = advanceClock(run.state, ms).state;
  announce(run, before, prevNow);
  emit();
  saveCurrent();
}

/** Free-text message, read by the rule-based extractor (production uses Claude). */
export function tryMessage(text, source) {
  const run = currentRun();
  const [channel, actor] = source.split(':');
  const openBlockers = Object.entries(run.state.profile.blockers).filter(([, b]) => b.status !== 'resolved').map(([k]) => k);
  const now = run.state.now + 10 * MINUTE;
  const x = extractRuleBased(text, { channel, actor, now, openBlockers });
  run.custom += 1;
  const event = { id: `${ui.lead}-custom-${run.custom}`, t: now, channel, actor, text, x, custom: true };
  const before = new Set(run.state.alarms.map((a) => a.id));
  const prevNow = run.state.now;
  run.state = processEvent(run.state, event).state;
  ui.selected[ui.lead] = event.id;
  announce(run, before, prevNow);
  emit();
  saveCurrent();
}

function runOfAlarm(alarmId) {
  return Object.values(runs).find((r) => r.state.alarms.some((a) => a.id === alarmId));
}

export function alarmDone(alarmId) {
  const run = runOfAlarm(alarmId);
  if (!run) return;
  run.state = { ...run.state, alarms: markDone(run.state.alarms, alarmId, run.state.now) };
  emit();
  queueSave(run.state);
}

export function alarmSnooze(alarmId) {
  const run = runOfAlarm(alarmId);
  if (!run) return;
  run.state = { ...run.state, alarms: snooze(run.state.alarms, alarmId, run.state.now, 60) };
  emit();
  queueSave(run.state);
}

export function allAlarms() {
  return Object.values(runs).flatMap((r) => r.state.alarms.map((a) => ({
    ...a, state: alarmState(a, r.state.now), now: r.state.now, leadName: r.state.profile.name,
  })));
}
