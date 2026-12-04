/**
 * WhatsApp Cloud API adapter (Meta). Works the same behind DoubleTick or AiSensy:
 * point their webhook forwarding at POST /webhooks/whatsapp.
 */
import crypto from 'node:crypto';
import { config } from '../../config/env.js';
import { logger } from '../../config/logger.js';

/** Verify X-Hub-Signature-256 against the raw request body. */
export function verifySignature(rawBody, signatureHeader) {
  if (!config.whatsapp.appSecret) return true; // Not configured: allowed in demo mode only (see env validation).
  if (!signatureHeader?.startsWith('sha256=')) return false;
  const expected = crypto.createHmac('sha256', config.whatsapp.appSecret).update(rawBody).digest('hex');
  const given = signatureHeader.slice(7);
  return given.length === expected.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

/** Flatten a Cloud API webhook body into inbound text messages. */
export function parseWebhook(body) {
  const out = [];
  for (const entry of body?.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const value = change.value ?? {};
      const names = Object.fromEntries((value.contacts ?? []).map((c) => [c.wa_id, c.profile?.name]));
      for (const m of value.messages ?? []) {
        const text = m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? null;
        if (!text) continue;
        out.push({ id: m.id, from: `+${m.from}`, name: names[m.from] ?? null, t: Number(m.timestamp) * 1000, text, referral: m.referral ?? null });
      }
    }
  }
  return out;
}

/** Send a free-form text (only valid inside the 24-hour service window). */
export async function sendText(to, body) {
  if (config.demoMode || !config.whatsapp.accessToken) {
    logger.info('whatsapp.send (dry run)', { to, body });
    return { dryRun: true };
  }
  const url = `https://graph.facebook.com/${config.whatsapp.apiVersion}/${config.whatsapp.phoneNumberId}/messages`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { authorization: `Bearer ${config.whatsapp.accessToken}`, 'content-type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to: to.replace(/[^\d]/g, ''), type: 'text', text: { body } }),
  });
  if (!res.ok) {
    const detail = await res.text();
    logger.error('whatsapp.send failed', { status: res.status, detail: detail.slice(0, 300) });
    throw new Error(`WhatsApp send failed: ${res.status}`);
  }
  return res.json();
}
