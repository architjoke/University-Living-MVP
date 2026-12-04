/**
 * Intent scoring: Readiness (R), Fit (F), Engagement (E), Urgency (U) -> total -> group.
 * Pure function of (profile, now). No side effects.
 */
import {
  STAGE_POINTS, CITIES, SCORE_WEIGHTS, FIT, ENGAGEMENT, URGENCY_BANDS,
  DEFAULT_MOVE_IN_MMDD, GROUP_RULES,
} from './constants.js';
import { DAY, HOUR, moveInTs } from './time.js';
import { lastActivityAt } from './profile.js';

export function readiness(profile) {
  return STAGE_POINTS[profile.stage] ?? 0;
}

export function fit(profile) {
  const city = CITIES[profile.city];
  let score = city ? FIT.cityCovered : profile.city ? 0 : FIT.cityUnknown;
  if (profile.budget == null) score += FIT.budgetUnknown;
  else if (city && profile.budget >= city.floor) score += FIT.budgetOk;
  else if (city && profile.budget >= city.floor * FIT.budgetNearRatio) score += FIT.budgetNear;
  score += profile.room ? FIT.roomKnown : FIT.roomUnknown;
  return score;
}

export function engagement(profile, now) {
  if (profile.engagementFixed != null) return profile.engagementFixed;
  let sum = 0;
  for (const a of profile.activity) {
    if (a.t > now) continue;
    sum += a.w * 0.5 ** ((now - a.t) / HOUR / ENGAGEMENT.halfLifeHours);
  }
  return Math.min(ENGAGEMENT.max, Math.round(ENGAGEMENT.multiplier * sum));
}

export function resolveMoveIn(profile) {
  if (profile.moveIn) return profile.moveIn;
  const year = /\d{4}/.exec(profile.intake ?? '')?.[0] ?? '2027';
  return `${year}-${DEFAULT_MOVE_IN_MMDD}`;
}

export function daysToMoveIn(profile, now) {
  return Math.ceil((moveInTs(resolveMoveIn(profile)) - now) / DAY);
}

export function urgency(profile, now) {
  const days = daysToMoveIn(profile, now);
  const band = URGENCY_BANDS.find(([maxDays]) => days <= maxDays)[1];
  const demand = CITIES[profile.city]?.demand ?? 1;
  return Math.round(band * demand);
}

export function openBlockers(profile) {
  return Object.entries(profile.blockers)
    .filter(([, b]) => b.status !== 'resolved')
    .map(([type, b]) => ({ type, ...b }));
}

export function inactiveDays(profile, now) {
  const last = lastActivityAt(profile);
  return Number.isFinite(last) ? (now - last) / DAY : Infinity;
}

/**
 * Group rules, applied in order:
 *  1 opted out -> Low · 2 Fit < 40 -> Low · 3 inactive > 30 days -> Low
 *  4 R >= 60 and total >= 70 -> High, unless a blocker is open/answered -> Medium (blocked)
 *  5 R >= 30 and total >= 45 -> Medium · 6 Fit >= 50 -> Potential · 7 Low
 */
export function groupFor({ R, F, total }, profile, now) {
  const g = GROUP_RULES;
  if (profile.optedOut) return { group: 'Low', rule: 'Opted out', blocked: false };
  if (F < g.lowMaxFit) return { group: 'Low', rule: 'Poor fit', blocked: false };
  if (inactiveDays(profile, now) > g.inactiveDaysLow) return { group: 'Low', rule: 'Inactive 30+ days', blocked: false };
  if (R >= g.highMinReadiness && total >= g.highMinTotal) {
    return openBlockers(profile).length
      ? { group: 'Medium', rule: 'High intent, held by a blocker', blocked: true }
      : { group: 'High', rule: 'Ready and active', blocked: false };
  }
  if (R >= g.mediumMinReadiness && total >= g.mediumMinTotal) return { group: 'Medium', rule: 'Progressing', blocked: false };
  if (F >= g.potentialMinFit) return { group: 'Potential', rule: 'Good fit, early stage', blocked: false };
  return { group: 'Low', rule: 'Weak signals', blocked: false };
}

export function scoreProfile(profile, now) {
  const R = readiness(profile);
  const F = fit(profile);
  const E = engagement(profile, now);
  const U = urgency(profile, now);
  const w = SCORE_WEIGHTS;
  const total = Math.round(w.R * R + w.F * F + w.E * E + w.U * U);
  const { group, rule, blocked } = groupFor({ R, F, total }, profile, now);
  return {
    R, F, E, U, total, group, rule, blocked,
    daysToMoveIn: daysToMoveIn(profile, now),
    inactiveDays: inactiveDays(profile, now),
    openBlockers: openBlockers(profile).map((b) => b.type),
  };
}
