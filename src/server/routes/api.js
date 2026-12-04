/** Read API for the advisor console and the scheduled job endpoint. */
import { sendJson, requireApiKey, HttpError, readBody, parseJson } from '../http.js';

export function apiRoutes(service) {
  return [
    ['GET', '/healthz', async (req, res) => sendJson(res, 200, { ok: true })],

    ['GET', '/api/leads', async (req, res, url) => {
      requireApiKey(req);
      const rows = await service.listQueue(url.searchParams.get('sort') ?? 'intent');
      sendJson(res, 200, rows.map((r) => ({
        rank: r.rank, priority: r.priority, id: r.profile.id, name: r.profile.name,
        university: r.profile.university, city: r.profile.city, stage: r.profile.stage,
        group: r.score.group, total: r.score.total, owner: r.profile.owner,
      })));
    }],

    ['GET', /^\/api\/leads\/([\w-]+)$/, async (req, res, url, [id]) => {
      requireApiKey(req);
      const lead = await service.getLead(id);
      if (!lead) throw new HttpError(404, 'Lead not found');
      sendJson(res, 200, lead);
    }],

    ['GET', '/api/alarms', async (req, res, url) => {
      requireApiKey(req);
      sendJson(res, 200, await service.listAlarms({ status: url.searchParams.get('status') }));
    }],

    ['POST', /^\/api\/alarms\/(.+)\/(done|snooze)$/, async (req, res, url, [id, action]) => {
      requireApiKey(req);
      const alarm = await service.updateAlarm(decodeURIComponent(id), action);
      if (!alarm) throw new HttpError(404, 'Alarm not found');
      sendJson(res, 200, alarm);
    }],

    // Full lead states for the advisor console. Writes land in Supabase when it is configured.
    ['GET', '/api/state', async (req, res) => {
      requireApiKey(req);
      sendJson(res, 200, await service.listStates());
    }],

    ['PUT', '/api/state', async (req, res) => {
      requireApiKey(req);
      const state = parseJson(await readBody(req));
      sendJson(res, 200, { id: await service.saveState(state) });
    }],

    // Called every minute by n8n (or cron): decay, cooling alarms, escalations.
    ['POST', '/api/jobs/tick', async (req, res) => {
      requireApiKey(req);
      sendJson(res, 200, await service.tick());
    }],
  ];
}
