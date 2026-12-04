import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SCENARIOS } from '../src/shared/data/scenarios.js';
import {
  createLeadState, processEvent, advanceClock, alarmState, MINUTE, DAY,
} from '../src/shared/engine/index.js';

function play(scenario, upTo = scenario.events.length) {
  let state = createLeadState(scenario.seed);
  const results = [];
  for (const event of scenario.events.slice(0, upTo)) {
    const out = processEvent(state, event);
    state = out.state;
    results.push(out.result);
  }
  return { state, results };
}

for (const scenario of SCENARIOS) {
  test(`${scenario.id}: every event matches the expected score and group`, () => {
    const { results } = play(scenario);
    scenario.events.forEach((event, i) => {
      assert.equal(results[i].after.total, event.expect.total, `${event.id} total`);
      assert.equal(results[i].after.group, event.expect.group, `${event.id} group`);
    });
  });
}

test('duplicate events are ignored', () => {
  const [riya] = SCENARIOS;
  let state = createLeadState(riya.seed);
  state = processEvent(state, riya.events[0]).state;
  const again = processEvent(state, riya.events[0]);
  assert.equal(again.result, null);
  assert.equal(again.state.history.length, 1);
});

test('Riya: hot alert fires once, supersedes the stage alarm and escalates after 15 minutes', () => {
  const { state } = play(SCENARIOS[0]);
  const hot = state.alarms.filter((a) => a.type === 'hot');
  assert.equal(hot.length, 1);
  assert.equal(alarmState(hot[0], state.now), 'due_soon');
  assert.equal(alarmState(hot[0], state.now + 6 * MINUTE), 'overdue');
  assert.equal(alarmState(hot[0], state.now + 16 * MINUTE), 'escalated');
  const cas = state.alarms.find((a) => a.key === 'stage:lead-riya:cas');
  assert.equal(cas.status, 'closed');
  assert.match(cas.closedNote, /superseded/);
});

test('Riya: blockers are resolved and no blocker alarm stays open', () => {
  const { state } = play(SCENARIOS[0]);
  assert.equal(state.profile.blockers.visa_fear.status, 'resolved');
  assert.equal(state.profile.blockers.parent.status, 'resolved');
  assert.ok(state.alarms.filter((a) => a.type === 'blocker').every((a) => a.status === 'closed'));
});

test('Arjun: promise closes when the student re-engages; competitor alarm is open', () => {
  const { state } = play(SCENARIOS[1]);
  const promise = state.alarms.find((a) => a.type === 'promise');
  assert.equal(promise.status, 'closed');
  assert.match(promise.closedNote, /re-engaged/);
  const competitor = state.alarms.find((a) => a.type === 'competitor');
  assert.equal(competitor.status, 'open');
  assert.equal(competitor.dueAt - competitor.createdAt, 30 * MINUTE);
});

test('Arjun: three quiet days cool the score and raise one cooling alarm', () => {
  const { state } = play(SCENARIOS[1]);
  const first = advanceClock(state, 3 * DAY);
  assert.equal(first.state.score.total, 48);
  assert.equal(first.state.score.group, 'Medium');
  assert.equal(first.state.alarms.filter((a) => a.type === 'cooling').length, 1);
  const second = advanceClock(first.state, 60 * MINUTE);
  assert.equal(second.state.alarms.filter((a) => a.type === 'cooling').length, 1, 'no duplicate cooling alarm');
  const competitor = second.state.alarms.find((a) => a.type === 'competitor');
  assert.equal(alarmState(competitor, second.state.now), 'escalated');
});

test('Sneha: stage plays close stage alarms and the visa promise closes on her return', () => {
  const { state } = play(SCENARIOS[2]);
  assert.equal(state.score.group, 'High');
  assert.ok(state.alarms.filter((a) => a.type !== 'hot').every((a) => a.status === 'closed'));
});
