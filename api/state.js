/**
 * Vercel serverless: GET/PUT /api/state → Supabase (same contract as the Node server).
 * Set SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY in the Vercel project env (server-only).
 */
import { createSupabaseRest, SupabaseStore } from '../src/services/store/supabaseStore.js';

function supabaseEnv() {
  const url = process.env.SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url?.startsWith('https://') || !serviceRoleKey) return null;
  return { url, serviceRoleKey };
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

export default async function handler(req, res) {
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
      const rest = createSupabaseRest(cfg);
      const rows = await rest.request(
        'leads?select=engine_state&engine_state=not.is.null&order=updated_at.desc',
      );
      const states = (rows ?? []).map((row) => row.engine_state).filter((s) => s?.profile?.id);
      res.statusCode = 200;
      res.setHeader('content-type', 'application/json; charset=utf-8');
      res.end(JSON.stringify(states));
      return;
    }

    if (req.method === 'PUT') {
      const state = readBody(req);
      if (!state?.profile?.id) {
        res.statusCode = 400;
        res.setHeader('content-type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ error: 'profile.id is required' }));
        return;
      }
      const store = new SupabaseStore(cfg);
      await store.saveLead(state);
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
    res.end(JSON.stringify({ error: error.message || 'Internal error' }));
  }
}
