/**
 * Advisor and team-lead notifications over WhatsApp (dry-run in demo mode).
 */
import { config } from '../../config/env.js';
import { formatIST } from '../../shared/engine/time.js';
import { sendText } from './whatsapp.js';

export async function notifyAdvisor(alarm, profile) {
  const to = config.alerts.advisorNumbers[profile.owner];
  const body = `${alarm.title}\n${alarm.detail}\nDue ${formatIST(alarm.dueAt)} IST.`;
  if (!to) return { skipped: true, reason: `No alert number for ${profile.owner}`, body };
  return sendText(to, body);
}

export async function notifyTeamLead(alarm, profile) {
  const to = config.alerts.teamLeadNumber;
  const body = `Escalated: ${alarm.title} (owner ${profile.owner}) was not actioned by ${formatIST(alarm.escalateAt)} IST.`;
  if (!to) return { skipped: true, reason: 'TEAM_LEAD_NUMBER not set', body };
  return sendText(to, body);
}
