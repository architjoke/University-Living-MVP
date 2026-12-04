/**
 * Advisor queue ranking.
 * priority = P(book | group, score) x booking value x urgency factor.
 * P values are illustrative until a model is trained on real outcomes.
 */
import { P_BOOK, CONTRACT_WEEKS, DEFAULT_WEEKLY_VALUE } from './constants.js';

export function bookingProbability(score) {
  const base = P_BOOK[score.group] ?? 0;
  const adjusted = base + (score.total - 50) * 0.003;
  return Math.min(0.95, Math.max(0.005, adjusted));
}

export function bookingValueGBP(profile) {
  return (profile.budget ?? DEFAULT_WEEKLY_VALUE) * CONTRACT_WEEKS;
}

export function priority(profile, score) {
  if (score.group === 'Low') return 0;
  return Math.round(bookingProbability(score) * bookingValueGBP(profile) * (0.5 + score.U / 100));
}

/**
 * @param {Array<{profile, score}>} rows
 * @param {'intent'|'arrival'} mode
 */
export function rankQueue(rows, mode = 'intent') {
  const withPriority = rows.map((r) => ({ ...r, priority: priority(r.profile, r.score) }));
  const sorted = mode === 'arrival'
    ? withPriority.sort((a, b) => (a.profile.createdAt ?? 0) - (b.profile.createdAt ?? 0))
    : withPriority.sort((a, b) => b.priority - a.priority || b.score.total - a.score.total);
  return sorted.map((r, i) => ({ ...r, rank: i + 1 }));
}
