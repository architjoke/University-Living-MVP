/** Seeds the in-memory store with the sample scenarios and queue leads (DEMO_MODE only). */
import { createLeadState, processEvent } from '../shared/engine/index.js';
import { SCENARIOS } from '../shared/data/scenarios.js';
import { SAMPLE_LEADS, QUEUE_NOW } from '../shared/data/sampleLeads.js';

export async function seedDemo(store) {
  for (const scenario of SCENARIOS) {
    let state = createLeadState(scenario.seed);
    for (const event of scenario.events) state = processEvent(state, event).state;
    await store.saveLead(state);
  }
  return seedSamples(store);
}

/** Queue snapshots only. The advisor console saves the three live scenarios itself. */
export async function seedSamples(store) {
  for (const seed of SAMPLE_LEADS) await store.saveLead(createLeadState(seed, QUEUE_NOW));
  return (await store.listLeads()).length;
}
