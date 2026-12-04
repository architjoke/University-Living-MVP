/**
 * Vercel serverless: GET/PUT /api/state → Supabase.
 * CommonJS for reliable @vercel/node builds.
 * Env (Vercel project): SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 */

function supabaseEnv() {
  const url = (process.env.SUPABASE_URL || '').trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url.startsWith('https://') || !serviceRoleKey) return null;
  return { url: url.replace(/\/$/, ''), serviceRoleKey };
}

async function rest(cfg, path, { method = 'GET', body, prefer } = {}) {
  const res = await fetch(`${cfg.url}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: cfg.serviceRoleKey,
      authorization: `Bearer ${cfg.serviceRoleKey}`,
      accept: 'application/json',
      ...(body != null ? { 'content-type': 'application/json' } : {}),
      ...(prefer ? { prefer } : {}),
    },
    body: body == null ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Supabase ${method} ${path.split('?')[0]} (${res.status}): ${text.slice(0, 280)}`);
  }
  return text ? JSON.parse(text) : null;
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

function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, PUT, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'content-type, x-api-key');
}

function readBody(req) {
  if (req.body == null || req.body === '') return {};
  if (typeof req.body === 'object') return req.body;
  return JSON.parse(String(req.body));
}

module.exports = async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const cfg = supabaseEnv();
  if (!cfg) {
    res.statusCode = 503;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Supabase not configured on this host' }));
    return;
  }

  try {
    if (req.method === 'GET') {
      const rows = await rest(
        cfg,
        'leads?select=engine_state&engine_state=not.is.null&order=updated_at.desc',
      );
      const states = (rows || []).map((row) => row.engine_state).filter((s) => s && s.profile && s.profile.id);
      res.statusCode = 200;
      res.setHeader('content-type', 'application/json; charset=utf-8');
      res.end(JSON.stringify(states));
      return;
    }

    if (req.method === 'PUT') {
      const state = readBody(req);
      if (!state || !state.profile || !state.profile.id) {
        res.statusCode = 400;
        res.setHeader('content-type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ error: 'profile.id is required' }));
        return;
      }
      await rest(cfg, 'leads', {
        method: 'POST',
        prefer: 'return=minimal,resolution=merge-duplicates',
        body: leadRow(state),
      });
      res.statusCode = 200;
      res.setHeader('content-type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ id: state.profile.id }));
      return;
    }

    res.statusCode = 405;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Method not allowed' }));
  } catch (error) {
    console.error('api/state failed', error);
    res.statusCode = 500;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: (error && error.message) || 'Internal error' }));
  }
};
