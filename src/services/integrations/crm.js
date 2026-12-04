/**
 * CRM write-back. Writes only custom intent fields; never overwrites University Living's own data.
 * Point CRM_WEBHOOK_URL at the CRM's inbound webhook or an n8n workflow that maps the fields.
 */
import { config } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { formatIST } from '../../shared/engine/time.js';

export function toCrmPayload(view, alarms = []) {
  const { profile, score, nba } = view;
  const nextDue = alarms.filter((a) => a.status === 'open').sort((a, b) => a.dueAt - b.dueAt)[0];
  return {
    lead_id: profile.id,
    phone: profile.phone,
    intent_group: score.group,
    intent_score: score.total,
    intent_dimensions: { readiness: score.R, fit: score.F, engagement: score.E, urgency: score.U },
    journey_stage: profile.stage,
    stage_confidence: profile.stageConfidence,
    decision_maker: profile.decisionMaker,
    open_blockers: score.openBlockers,
    buying_signals: profile.buying,
    next_best_action: nba.title,
    follow_up_due: nextDue ? new Date(nextDue.dueAt).toISOString() : null,
    follow_up_due_ist: nextDue ? formatIST(nextDue.dueAt) : null,
    owner: profile.owner,
    updated_at: new Date(view.now).toISOString(),
  };
}

export async function writeBack(view, alarms) {
  const payload = toCrmPayload(view, alarms);
  if (!config.crm.webhookUrl) {
    logger.info('crm.writeBack (no CRM configured)', { lead: payload.lead_id, group: payload.intent_group, score: payload.intent_score });
    return { skipped: true, payload };
  }
  const res = await fetch(config.crm.webhookUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(config.crm.apiKey ? { authorization: `Bearer ${config.crm.apiKey}` } : {}) },
    body: JSON.stringify(payload),
  });
  if (!res.ok) logger.error('crm.writeBack failed', { status: res.status });
  return { ok: res.ok, payload };
}
