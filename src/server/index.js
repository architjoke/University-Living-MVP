/**
 * Stage Signal server: webhooks in, intent out.
 * Zero runtime dependencies (Node >= 20.6). Start with `npm start`.
 */
import http from 'node:http';
import { config } from '../config/env.js';
import { logger } from '../config/logger.js';
import { openStore } from '../services/store/index.js';
import { createLeadService } from '../services/leadService.js';
import { seedDemo, seedSamples } from '../services/demoSeed.js';
import { webhookRoutes } from './routes/webhooks.js';
import { apiRoutes } from './routes/api.js';
import { serveStatic } from './static.js';
import { securityHeaders, sendJson } from './http.js';

const store = await openStore();
const service = createLeadService(store);
if (config.demoMode) {
  const existing = (await store.listLeads()).length;
  if (existing === 0) {
    const leads = store.kind === 'supabase' ? await seedSamples(store) : await seedDemo(store);
    logger.info('demo data seeded', { leads, store: store.kind });
  } else {
    logger.info('loaded leads', { leads: existing, store: store.kind });
  }
}

const routes = [...webhookRoutes(service), ...apiRoutes(service)];

function match(method, pathname) {
  for (const [m, pattern, handler] of routes) {
    if (m !== method) continue;
    if (typeof pattern === 'string' && pattern === pathname) return { handler, params: [] };
    if (pattern instanceof RegExp) {
      const found = pattern.exec(pathname);
      if (found) return { handler, params: found.slice(1) };
    }
  }
  return null;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host ?? 'localhost'}`);
  securityHeaders(res);
  try {
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
    const route = match(req.method, url.pathname);
    if (route) { await route.handler(req, res, url, route.params); return; }
    if (await serveStatic(req, res, url)) return;
    sendJson(res, 404, { error: 'Not found' });
  } catch (error) {
    const status = error.status ?? 500;
    if (status >= 500) logger.error('request failed', { path: url.pathname, error: error.message });
    if (!res.headersSent) sendJson(res, status, { error: status >= 500 ? 'Internal error' : error.message });
  }
});

server.listen(config.port, config.host, () => {
  logger.info('Stage Signal running', { url: `http://localhost:${config.port}`, demoMode: config.demoMode, ai: config.ai.provider });
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    logger.info('shutting down', { signal });
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 5000).unref();
  });
}
