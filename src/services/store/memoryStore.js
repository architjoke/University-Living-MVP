/**
 * In-memory store for the MVP. Same interface a Postgres/Supabase store would implement
 * (see db/schema.sql), so swapping it does not touch the services.
 */
export class MemoryStore {
  #leads = new Map();
  #byPhone = new Map();
  #notified = new Set();

  getLead(id) { return this.#leads.get(id) ?? null; }

  findByPhone(phone) {
    const id = this.#byPhone.get(normalizePhone(phone));
    return id ? this.getLead(id) : null;
  }

  saveLead(state) {
    this.#leads.set(state.profile.id, state);
    if (state.profile.phone) this.#byPhone.set(normalizePhone(state.profile.phone), state.profile.id);
    return state;
  }

  listLeads() { return [...this.#leads.values()]; }

  /** Idempotency guard for side effects such as escalation messages. */
  markNotified(key) {
    if (this.#notified.has(key)) return false;
    this.#notified.add(key);
    return true;
  }
}

export function normalizePhone(phone) {
  return String(phone ?? '').replace(/[^\d]/g, '');
}
