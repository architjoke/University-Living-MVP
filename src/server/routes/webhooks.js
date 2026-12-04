/** Inbound webhooks: WhatsApp Cloud API (direct or via DoubleTick/AiSensy) and generic events. */
import { config } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { parseWebhook, verifySignature } from '../../services/integrations/whatsapp.js';
import { readBody, parseJson, sendJson, requireApiKey, HttpError } from '../http.js';

export function webhookRoutes(service) {
  return [
    // Meta webhook verification handshake.
    ['GET', '/webhooks/whatsapp', async (req, res, url) => {
      const mode = url.searchParams.get('hub.mode');
      const token = url.searchParams.get('hub.verify_token');
      const challenge = url.searchParams.get('hub.challenge');
      if (mode === 'subscribe' && config.whatsapp.verifyToken && token === config.whatsapp.verifyToken) {
        res.writeHead(200, { 'content-type': 'text/plain' });
        res.end(challenge ?? '');
        return;
      }
      throw new HttpError(403, 'Verification failed');
    }],

    // Inbound WhatsApp messages. Acknowledge fast; process each message idempotently.
    ['POST', '/webhooks/whatsapp', async (req, res) => {
      const raw = await readBody(req);
      if (!verifySignature(raw, req.headers['x-hub-signature-256'])) throw new HttpError(401, 'Invalid signature');
      const messages = parseWebhook(parseJson(raw));
      sendJson(res, 200, { received: messages.length });
      for (const m of messages) {
        await service.ingest({ id: m.id, phone: m.from, name: m.name, channel: 'whatsapp', actor: 'student', text: m.text, t: m.t, referral: m.referral })
          .catch((e) => logger.error('whatsapp ingest failed', { error: e.message, id: m.id }));
      }
    }],

    // Generic events: web/app tracking, call transcripts, CRM changes, advisor actions.
    ['POST', '/webhooks/events', async (req, res) => {
      requireApiKey(req);
      const body = parseJson(await readBody(req));
      const items = Array.isArray(body) ? body : [body];
      const results = [];
      for (const item of items) results.push(await service.ingest(item));
      sendJson(res, 200, results.map((r) => ({
        duplicate: r.duplicate,
        lead: r.lead.profile.id,
        group: r.lead.score.group,
        total: r.lead.score.total,
        next_best_action: r.lead.nba.title,
        automations: r.result?.automations ?? [],
      })));
    }],
  ];
}
