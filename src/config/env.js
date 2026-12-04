/**
 * Typed, validated configuration. Reads process.env once at start-up.
 * Load a file with `node --env-file=.env` (npm scripts already do this).
 */

const bool = (v, fallback) => (v == null || v === '' ? fallback : ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase()));
const int = (v, fallback) => (v == null || v === '' ? fallback : Number.parseInt(v, 10));
const num = (v, fallback) => (v == null || v === '' ? fallback : Number(v));
const str = (v, fallback = null) => (v == null || v === '' ? fallback : String(v));
const json = (v, fallback) => {
  if (v == null || v === '') return fallback;
  try { return JSON.parse(v); } catch { throw new Error(`Invalid JSON in environment value: ${v}`); }
};

function load(env = process.env) {
  const config = Object.freeze({
    nodeEnv: str(env.NODE_ENV, 'development'),
    port: int(env.PORT, 3000),
    host: str(env.HOST, '0.0.0.0'),
    logLevel: str(env.LOG_LEVEL, 'info'),
    demoMode: bool(env.DEMO_MODE, true),
    corsOrigin: str(env.CORS_ORIGIN, null),
    apiKey: str(env.INGEST_API_KEY, null),

    ai: Object.freeze({
      provider: str(env.AI_PROVIDER, 'rules'),
      anthropicApiKey: str(env.ANTHROPIC_API_KEY, null),
      model: str(env.ANTHROPIC_MODEL, 'claude-haiku-5-5'),
      timeoutMs: int(env.AI_TIMEOUT_MS, 15000),
      confidenceThreshold: num(env.AI_CONFIDENCE_THRESHOLD, 0.6),
    }),

    whatsapp: Object.freeze({
      apiVersion: str(env.WHATSAPP_API_VERSION, 'v23.0'),
      phoneNumberId: str(env.WHATSAPP_PHONE_NUMBER_ID, null),
      accessToken: str(env.WHATSAPP_ACCESS_TOKEN, null),
      verifyToken: str(env.WHATSAPP_VERIFY_TOKEN, null),
      appSecret: str(env.WHATSAPP_APP_SECRET, null),
    }),

    alerts: Object.freeze({
      advisorNumbers: json(env.ADVISOR_ALERT_NUMBERS, {}),
      teamLeadNumber: str(env.TEAM_LEAD_NUMBER, null),
    }),

    crm: Object.freeze({
      webhookUrl: str(env.CRM_WEBHOOK_URL, null),
      apiKey: str(env.CRM_API_KEY, null),
    }),

    supabase: Object.freeze({
      url: str(env.SUPABASE_URL, null),
      serviceRoleKey: str(env.SUPABASE_SERVICE_ROLE_KEY, null),
    }),
  });

  const problems = [];
  if (!Number.isInteger(config.port) || config.port <= 0) problems.push('PORT must be a positive integer');
  if (!['rules', 'anthropic'].includes(config.ai.provider)) problems.push('AI_PROVIDER must be "rules" or "anthropic"');
  if (config.ai.provider === 'anthropic' && !config.ai.anthropicApiKey) problems.push('ANTHROPIC_API_KEY is required when AI_PROVIDER=anthropic');
  if (!config.demoMode && (!config.whatsapp.accessToken || !config.whatsapp.phoneNumberId)) {
    problems.push('WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID are required when DEMO_MODE=false');
  }
  // Live demo / Vercel with DEMO_MODE can run without an ingest key; real production should set one.
  if (config.nodeEnv === 'production' && !config.demoMode && !config.apiKey) {
    problems.push('INGEST_API_KEY is required in production when DEMO_MODE=false');
  }
  if (problems.length) throw new Error(`Configuration error:\n - ${problems.join('\n - ')}`);
  return config;
}

export const config = load();
export { load as loadConfig };
