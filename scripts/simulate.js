/**
 * Replays the sample scenarios against a running server through POST /webhooks/events,
 * exactly as WhatsApp, the website, the call system and the CRM would send them.
 * Usage: npm start (in one terminal), then npm run simulate
 * Note: in DEMO_MODE the server is pre-seeded, so this creates fresh copies under new phone numbers.
 */
import { SCENARIOS } from '../src/shared/data/scenarios.js';

const base = `http://localhost:${process.env.PORT ?? 3000}`;
const headers = { 'content-type': 'application/json', ...(process.env.INGEST_API_KEY ? { 'x-api-key': process.env.INGEST_API_KEY } : {}) };

for (const scenario of SCENARIOS) {
  const phone = `+44 7700 ${String(Math.floor(Math.random() * 900000) + 100000)}`;
  console.log(`\n${scenario.seed.name} (${scenario.persona})`);
  for (const event of scenario.events) {
    const res = await fetch(`${base}/webhooks/events`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ id: `${phone}:${event.id}`, phone, name: scenario.seed.name, channel: event.channel, actor: event.actor, text: event.text, x: event.x, t: event.t }),
    });
    if (!res.ok) { console.error(`  ${event.id} failed: ${res.status} ${await res.text()}`); continue; }
    const [out] = await res.json();
    const ok = out.total === event.expect.total && out.group === event.expect.group ? 'ok' : `expected ${event.expect.total} ${event.expect.group}`;
    console.log(`  ${event.id.padEnd(4)} ${String(out.total).padStart(3)} ${out.group.padEnd(9)} ${ok}  · ${out.next_best_action}`);
  }
}
