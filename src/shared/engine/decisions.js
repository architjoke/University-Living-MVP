/**
 * Decisions: next best action, WhatsApp send check, and human-readable reasons.
 */
import {
  BLOCKERS, BLOCKER_PRIORITY, BUYING_SIGNALS, STAGE_LABEL, WA_PRICING, QUIET_HOURS_IST, CITIES,
} from './constants.js';
import { HOUR, istHour, nextIstMorning, formatIST } from './time.js';

/**
 * Next best action, first match wins.
 * kind: 'call' | 'promo' | 'transactional' | 'none'
 */
export function nextBestAction(profile, score) {
  const uni = profile.university ?? 'campus';
  if (profile.optedOut) return { key: 'stop', kind: 'none', title: 'Stop contact', detail: 'Student opted out. Remove from all sequences.' };
  if (score.group === 'High') {
    return {
      key: 'call_now', kind: 'call', title: 'Call now and close',
      detail: `Call within 5 minutes. Send 3 rooms near ${uni} with the booking link and ask for call permission.`,
    };
  }
  const open = score.openBlockers;
  for (const type of BLOCKER_PRIORITY) {
    if (open.includes(type)) {
      return { key: `blocker_${type}`, kind: 'promo', title: `Address: ${BLOCKERS[type].label}`, detail: BLOCKERS[type].play, blocker: type };
    }
  }
  if (score.group === 'Low') return { key: 'low', kind: 'none', title: 'No advisor time', detail: 'Low-cost monthly digest only.' };
  if (score.group === 'Potential') {
    return { key: 'nurture', kind: 'promo', title: 'Nurture until the offer', detail: 'Send the monthly area guide and ask permission to message when the offer arrives.' };
  }
  switch (profile.stage) {
    case 'offer':
      return { key: 'play_offer', kind: 'promo', title: 'Rooms near campus', detail: `Send 3 rooms near ${uni} with No University No Pay.` };
    case 'offer_accepted':
    case 'deposit':
      return { key: 'play_shortlist', kind: 'promo', title: 'Shortlist and instalments', detail: 'Send a 3-room shortlist with monthly instalments and no-deposit options.' };
    case 'cas':
    case 'visa_applied':
    case 'visa_granted':
      return { key: 'play_book', kind: 'transactional', title: 'Send the booking link', detail: 'Send the booking link for the shortlisted room with No Visa No Pay.' };
    default:
      return { key: 'qualify', kind: 'promo', title: 'Qualify', detail: 'Send the qualification form: university, intake, offer status, budget, room type.' };
  }
}

/**
 * WhatsApp send check, applied before any automated outbound message.
 * Order: opt-out -> 72h free entry window (ad leads) -> 24h service window -> template.
 * Quiet hours (21:00-09:00 IST) hold automated sends; advisor alerts still go out.
 */
export function sendDecision(profile, nba, now) {
  const notes = [];
  if (nba.kind === 'none') return { mode: 'none', label: 'No message', costINR: 0, notes: ['No outbound message for this action.'] };
  if (profile.optedOut) return { mode: 'blocked', label: 'Do not send', costINR: 0, notes: ['Student opted out.'] };

  const sinceFirst = profile.firstWhatsAppInbound != null ? now - profile.firstWhatsAppInbound : Infinity;
  const sinceLast = profile.lastWhatsAppInbound != null ? now - profile.lastWhatsAppInbound : Infinity;
  const fromAd = /\bad\b/i.test(profile.source ?? '');

  let mode; let label; let costINR; let category = null; let capRisk = false;
  if (fromAd && sinceFirst <= WA_PRICING.freeEntryWindowHours * HOUR) {
    mode = 'free_entry'; label = 'Free reply window open'; costINR = 0;
  } else if (sinceLast <= WA_PRICING.serviceWindowHours * HOUR) {
    mode = 'service'; label = 'Reply window open'; costINR = WA_PRICING.service;
  } else {
    mode = 'template';
    category = nba.kind === 'transactional' ? 'utility' : 'marketing';
    costINR = WA_PRICING[category];
    label = category === 'utility' ? 'Utility template' : 'Marketing template';
    if (category === 'marketing') capRisk = true;
  }

  const hour = istHour(now);
  const quiet = hour >= QUIET_HOURS_IST.start || hour < QUIET_HOURS_IST.end;
  let holdUntil = null;
  if (quiet && nba.kind !== 'call') {
    holdUntil = nextIstMorning(now, QUIET_HOURS_IST.end);
    notes.push(`Quiet hours: automated send held until ${formatIST(holdUntil)}.`);
  }
  const language = profile.language === 'Hinglish' ? 'Hinglish' : profile.decisionMaker === 'Parent' ? 'English + Hindi summary' : 'English';
  return { mode, label, category, costINR, capRisk, holdUntil, language, notes };
}

/** Plain-language reasons behind the score, strongest first. */
export function reasons(profile, score) {
  const out = [];
  const latestStage = profile.stageHistory.at(-1);
  if (profile.stage) {
    const via = latestStage ? ` (${latestStage.channel}, ${Math.round(latestStage.confidence * 100)}%)` : '';
    out.push({ sign: '+', text: `${STAGE_LABEL[profile.stage]}${via}` });
  }
  for (const s of profile.buying.slice(-2).reverse()) out.push({ sign: '+', text: BUYING_SIGNALS[s] });
  if (score.E >= 40) out.push({ sign: '+', text: 'Active in the last 72 hours' });
  if (score.daysToMoveIn <= 120) out.push({ sign: '+', text: `Move-in in ${score.daysToMoveIn} days` });
  if (profile.parentInChat) out.push({ sign: '+', text: 'Parent is in the conversation' });
  for (const type of score.openBlockers) out.push({ sign: '-', text: `${BLOCKERS[type].label} (${profile.blockers[type].status})` });
  if (Number.isFinite(score.inactiveDays) && score.inactiveDays >= 3) out.push({ sign: '-', text: `No activity for ${Math.floor(score.inactiveDays)} days` });
  if (!CITIES[profile.city] && profile.city) out.push({ sign: '-', text: `${profile.city} is not covered` });
  const city = CITIES[profile.city];
  if (city && profile.budget != null && profile.budget < city.floor) out.push({ sign: '-', text: `Budget £${profile.budget} is below the £${city.floor} city floor` });
  if (profile.optedOut) out.push({ sign: '-', text: 'Opted out' });
  return out;
}
