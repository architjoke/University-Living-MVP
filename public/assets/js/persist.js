/**
 * Console persistence: prefer same-origin /api/state (local Node + service role),
 * else Supabase REST with the anon key (static build injects window.__SS_CONFIG__).
 */

function clientCfg() {
  const c = globalThis.__SS_CONFIG__ ?? {};
  const url = String(c.supabaseUrl || '').trim().replace(/\/$/, '');
  const anon = String(c.supabaseAnonKey || '').trim();
  if (!url.startsWith('https://') || !anon) return null;
  return { url, anon };
}

function leadRow(state) {
  const p = state.profile;
  const nowIso = new Date().toISOString();
  const iso = (ms) => (Number.isFinite(ms) ? new Date(ms).toISOString() : null);
  return {
    id: p.id,
    phone_e164: p.phone || null,
    name: p.name ?? null,
    owner: p.owner || 'Unassigned',
    counsellor: p.counsellor ?? null,
    university: p.university ?? null,
    course: p.course ?? null,
    city: p.city ?? null,
    intake: p.intake ?? null,
    source: p.source ?? null,
    budget_gbp_week: p.budget ?? null,
    room: p.room ?? null,
    move_in: typeof p.moveIn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.moveIn) ? p.moveIn : null,
    stage: p.stage ?? null,
    stage_confidence: p.stageConfidence ?? null,
    decision_maker: p.decisionMaker || 'Student',
    parent_in_chat: Boolean(p.parentInChat),
    language: p.language || 'English',
    opted_out: Boolean(p.optedOut),
    consent_at: iso(p.createdAt),
    last_wa_inbound: iso(p.lastWhatsAppInbound),
    first_wa_inbound: iso(p.firstWhatsAppInbound),
    created_at: iso(p.createdAt) ?? nowIso,
    updated_at: nowIso,
    engine_state: state,
  };
}

async function apiLoad() {
  const res = await fetch('/api/state');
  const type = res.headers.get('content-type') || '';
  if (!res.ok || !type.includes('application/json')) return null;
  const body = await res.json();
  return Array.isArray(body) ? body : null;
}

async function apiSave(state) {
  const res = await fetch('/api/state', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(state),
  });
  const type = res.headers.get('content-type') || '';
  if (!type.includes('application/json')) return { ok: false, soft: true };
  if (res.status === 503) return { ok: false, soft: true };
  if (!res.ok) {
    let detail = `Could not save (${res.status})`;
    try { detail = (await res.json()).error ?? detail; } catch { /* keep */ }
    return { ok: false, soft: false, detail };
  }
  return { ok: true };
}

async function supabaseLoad(cfg) {
  const res = await fetch(
    `${cfg.url}/rest/v1/leads?select=engine_state&engine_state=not.is.null&order=updated_at.desc`,
    {
      headers: {
        apikey: cfg.anon,
        authorization: `Bearer ${cfg.anon}`,
        accept: 'application/json',
      },
    },
  );
  if (!res.ok) throw new Error(`Supabase load (${res.status})`);
  const rows = await res.json();
  return (rows ?? []).map((r) => r.engine_state).filter((s) => s?.profile?.id);
}

async function supabaseSave(cfg, state) {
  const res = await fetch(`${cfg.url}/rest/v1/leads`, {
    method: 'POST',
    headers: {
      apikey: cfg.anon,
      authorization: `Bearer ${cfg.anon}`,
      'content-type': 'application/json',
      prefer: 'return=minimal,resolution=merge-duplicates',
    },
    body: JSON.stringify(leadRow(state)),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text.slice(0, 180) || `Supabase save (${res.status})`);
  }
}

/** @returns {Promise<object[]>} */
export async function loadStates() {
  try {
    const fromApi = await apiLoad();
    if (fromApi) return fromApi;
  } catch { /* try client Supabase */ }

  const cfg = clientCfg();
  if (!cfg) return [];
  try {
    return await supabaseLoad(cfg);
  } catch {
    return [];
  }
}

/**
 * @returns {Promise<{ ok: boolean, soft?: boolean, detail?: string, mode?: string }>}
 */
export async function saveState(state) {
  try {
    const viaApi = await apiSave(state);
    if (viaApi.ok) return { ok: true, mode: 'api' };
    if (!viaApi.soft) return viaApi;
  } catch { /* try client Supabase */ }

  const cfg = clientCfg();
  if (!cfg) return { ok: false, soft: true };
  try {
    await supabaseSave(cfg, state);
    return { ok: true, mode: 'supabase' };
  } catch (error) {
    return { ok: false, soft: false, detail: error.message };
  }
}
