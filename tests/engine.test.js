import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createProfile, scoreProfile, sendDecision, nextBestAction, extractRuleBased, mergeEvent,
  ist, HOUR, DAY, rankQueue,
} from '../src/shared/engine/index.js';
import { SAMPLE_LEADS, QUEUE_NOW } from '../src/shared/data/sampleLeads.js';

const NOW = ist('2027-06-10T15:00');
const base = (profile = {}) => createProfile({ id: 't', name: 'Test', profile: {
  city: 'London', budget: 250, room: 'Studio', stage: 'cas', moveIn: '2027-09-10', engagementFixed: 80, lastActivityFixed: NOW - HOUR, ...profile,
} });

test('group rules apply in order', () => {
  assert.equal(scoreProfile(base(), NOW).group, 'High');
  assert.equal(scoreProfile(base({ optedOut: true }), NOW).group, 'Low');
  assert.equal(scoreProfile(base({ city: 'Aberystwyth' }), NOW).group, 'Low');
  assert.equal(scoreProfile(base({ lastActivityFixed: NOW - 31 * DAY }), NOW).group, 'Low');
  const blocked = scoreProfile(base({ blockers: { hall: { status: 'answered' } } }), NOW);
  assert.equal(blocked.group, 'Medium');
  assert.equal(blocked.blocked, true);
  assert.equal(scoreProfile(base({ stage: 'exploring', engagementFixed: 10 }), NOW).group, 'Potential');
});

test('stage never moves backwards and CRM facts beat self-reported ones', () => {
  let p = base({ stage: 'deposit' });
  p = mergeEvent(p, { id: 'e1', t: NOW, channel: 'crm', actor: 'system', x: { facts: { budget: 240 } } }).profile;
  const out = mergeEvent(p, { id: 'e2', t: NOW + 1, channel: 'whatsapp', actor: 'student', x: { stage: 'offer', facts: { budget: 300 } } });
  assert.equal(out.profile.stage, 'deposit');
  assert.equal(out.profile.budget, 240);
  assert.equal(out.changes.conflicts.length, 1);
});

test('send decision: free entry window for ad leads within 72 hours', () => {
  const p = base({ source: 'Instagram Click-to-WhatsApp ad', firstWhatsAppInbound: NOW - 10 * HOUR, lastWhatsAppInbound: NOW - 10 * HOUR });
  const d = sendDecision(p, { kind: 'promo' }, NOW);
  assert.equal(d.mode, 'free_entry');
  assert.equal(d.costINR, 0);
});

test('send decision: service window, then template with marketing-cap warning', () => {
  const open = sendDecision(base({ lastWhatsAppInbound: NOW - 2 * HOUR }), { kind: 'promo' }, NOW);
  assert.equal(open.mode, 'service');
  const closed = sendDecision(base({ lastWhatsAppInbound: NOW - 30 * HOUR }), { kind: 'promo' }, NOW);
  assert.equal(closed.mode, 'template');
  assert.equal(closed.category, 'marketing');
  assert.equal(closed.capRisk, true);
  const utility = sendDecision(base({ lastWhatsAppInbound: NOW - 30 * HOUR }), { kind: 'transactional' }, NOW);
  assert.equal(utility.category, 'utility');
  assert.equal(utility.capRisk, false);
});

test('send decision: quiet hours hold automated sends, not calls', () => {
  const late = ist('2027-06-10T22:30');
  assert.ok(sendDecision(base({ lastWhatsAppInbound: late - HOUR }), { kind: 'promo' }, late).holdUntil);
  assert.equal(sendDecision(base({ lastWhatsAppInbound: late - HOUR }), { kind: 'call' }, late).holdUntil, null);
});

test('next best action: opt-out, High, then blockers by priority', () => {
  assert.equal(nextBestAction(base({ optedOut: true }), { group: 'Low', openBlockers: [] }).key, 'stop');
  assert.equal(nextBestAction(base(), { group: 'High', openBlockers: [] }).key, 'call_now');
  assert.equal(nextBestAction(base(), { group: 'Medium', openBlockers: ['budget', 'competitor'] }).key, 'blocker_competitor');
});

test('rule extractor reads Hinglish stage, blockers, buying signals and promises', () => {
  const ctx = { channel: 'whatsapp', actor: 'student', now: NOW, openBlockers: [] };
  const a = extractRuleBased('CAS aa gaya! Can I move in on 12 Sept? Send the booking link', ctx);
  assert.equal(a.stage, 'cas');
  assert.deepEqual([...a.buying].sort(), ['date', 'link', 'terms']);
  assert.equal(a.facts.moveIn, '2027-09-12');
  const b = extractRuleBased('Visa reject hua toh paisa wapas milega? Papa se baat karke kal batata hoon', ctx);
  assert.ok(b.blockers.includes('visa_fear') && b.blockers.includes('parent'));
  assert.equal(b.promise.dueAt, NOW + DAY);
  assert.equal(b.language, 'Hinglish');
  const c = extractRuleBased('ok', { ...ctx, openBlockers: [] });
  assert.equal(c.understood, false);
  const d = extractRuleBased('Hall nahi mila, theek hai', { ...ctx, openBlockers: ['hall', 'parent'] });
  assert.ok(d.resolve.includes('hall') && d.resolve.includes('parent'));
});

test('queue: intent ranking puts High leads first and Low leads last', () => {
  const rows = SAMPLE_LEADS.map((seed) => {
    const profile = createProfile(seed);
    return { profile, score: scoreProfile(profile, QUEUE_NOW) };
  });
  const ranked = rankQueue(rows, 'intent');
  assert.equal(ranked[0].score.group, 'High');
  assert.equal(ranked.at(-1).score.group, 'Low');
  const arrival = rankQueue(rows, 'arrival');
  assert.ok(arrival[0].profile.createdAt <= arrival[1].profile.createdAt);
});
