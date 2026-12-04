/**
 * Stage Signal: engine constants.
 * Every tunable number lives here so scoring, alarms and the UI read one source of truth.
 * Weights are starting values, to be recalibrated on real booking outcomes.
 */

export const STAGES = Object.freeze([
  'exploring', 'applied', 'offer', 'offer_accepted', 'deposit',
  'cas', 'visa_applied', 'visa_granted', 'booked',
]);

export const STAGE_LABEL = Object.freeze({
  exploring: 'Exploring',
  applied: 'Applied',
  offer: 'Offer received',
  offer_accepted: 'Offer accepted',
  deposit: 'Deposit paid',
  cas: 'CAS issued',
  visa_applied: 'Visa applied',
  visa_granted: 'Visa granted',
  booked: 'Booked',
});

/** Readiness points per journey stage (R). */
export const STAGE_POINTS = Object.freeze({
  exploring: 5, applied: 10, offer: 30, offer_accepted: 45, deposit: 60,
  cas: 80, visa_applied: 85, visa_granted: 90, booked: 100,
});

/** Stages that trigger a "stage play" follow-up. */
export const PLAY_STAGES = Object.freeze(['offer', 'deposit', 'cas', 'visa_applied']);

/**
 * City coverage. `floor` = lowest weekly rent (GBP) used for the budget-fit check.
 * London floor comes from the public University Living London listing; others are sample values.
 */
export const CITIES = Object.freeze({
  London: { floor: 206, demand: 1.0, floorSource: 'universityliving.com London listing' },
  Manchester: { floor: 165, demand: 0.9, floorSource: 'sample' },
  Birmingham: { floor: 155, demand: 0.85, floorSource: 'sample' },
  Leeds: { floor: 150, demand: 0.85, floorSource: 'sample' },
  Glasgow: { floor: 160, demand: 0.85, floorSource: 'sample' },
  Edinburgh: { floor: 190, demand: 0.9, floorSource: 'sample' },
  Coventry: { floor: 140, demand: 0.8, floorSource: 'sample' },
});

/** University -> city, so a message naming only the university still sets the city. */
export const UNIVERSITY_CITY = Object.freeze([
  [/\b(ucl|university college london)\b/i, 'UCL', 'London'],
  [/\b(kcl|king'?s college)\b/i, "King's College London", 'London'],
  [/\b(lse|london school of economics)\b/i, 'LSE', 'London'],
  [/\bimperial\b/i, 'Imperial College London', 'London'],
  [/\b(queen mary|qmul)\b/i, 'Queen Mary University of London', 'London'],
  [/\b(manchester|uom)\b/i, 'University of Manchester', 'Manchester'],
  [/\bbirmingham\b/i, 'University of Birmingham', 'Birmingham'],
  [/\bleeds\b/i, 'University of Leeds', 'Leeds'],
  [/\bglasgow\b/i, 'University of Glasgow', 'Glasgow'],
  [/\bedinburgh\b/i, 'University of Edinburgh', 'Edinburgh'],
  [/\bwarwick\b/i, 'University of Warwick', 'Coventry'],
]);

export const SCORE_WEIGHTS = Object.freeze({ R: 0.40, F: 0.20, E: 0.25, U: 0.15 });

/** Fit (F) components. */
export const FIT = Object.freeze({
  cityCovered: 50, cityUnknown: 35,
  budgetOk: 30, budgetNear: 15, budgetUnknown: 15, budgetNearRatio: 0.85,
  roomKnown: 20, roomUnknown: 10,
});

/** Engagement (E): activity weights and decay. */
export const ACTIVITY_WEIGHTS = Object.freeze({
  web_view: 1, key_page: 2, whatsapp: 3, call: 3, form: 4, link_request: 6, crm: 1,
});
export const ENGAGEMENT = Object.freeze({ halfLifeHours: 48, multiplier: 10, max: 100 });

/** Urgency (U): days to move-in -> points (first band that fits wins). */
export const URGENCY_BANDS = Object.freeze([
  [60, 100], [90, 85], [120, 70], [180, 50], [Infinity, 25],
]);
export const DEFAULT_MOVE_IN_MMDD = '09-15';

/** Group rules, applied in order (see scoring.js). */
export const GROUP_RULES = Object.freeze({
  lowMaxFit: 40,
  inactiveDaysLow: 30,
  highMinReadiness: 60,
  highMinTotal: 70,
  mediumMinReadiness: 30,
  mediumMinTotal: 45,
  potentialMinFit: 50,
});

export const GROUPS = Object.freeze(['High', 'Medium', 'Potential', 'Low']);

/** Alarm deadlines in minutes. Escalation goes to the team lead. */
export const SLA = Object.freeze({
  hot: { dueMin: 5, escMin: 15 },
  competitor: { dueMin: 30, escMin: 90 },
  blocker: { dueMin: 240, escMin: 720 },
  promise: { escAfterDueMin: 120 },
  stage: { dueMin: 60, escMin: 180 },
  cooling: { dueMin: 120, escMin: 360, afterHours: 72 },
});

export const BLOCKERS = Object.freeze({
  competitor: { label: 'Competitor price', play: 'Check price match and explain what is included' },
  visa_fear: { label: 'Visa refusal fear', play: 'Send the No Visa No Pay policy in one line, with the written policy' },
  parent: { label: 'Parent decides', play: 'Invite the parent to the chat and send a Hindi cost summary' },
  hall: { label: 'Waiting for a university hall', play: 'Offer a backup booking with free cancellation if a hall offer arrives' },
  budget: { label: 'Budget stretch', play: 'Share two options within budget plus monthly instalments' },
});
/** Order used when choosing which blocker to address first. */
export const BLOCKER_PRIORITY = Object.freeze(['competitor', 'visa_fear', 'parent', 'hall', 'budget']);

export const BUYING_SIGNALS = Object.freeze({
  price: 'Asked about price',
  terms: 'Asked about contract terms',
  payment: 'Asked about instalments',
  link: 'Requested the booking link',
  date: 'Gave a move-in date',
});

/** WhatsApp Business Platform, India, approximate INR per delivered message. */
export const WA_PRICING = Object.freeze({
  marketing: 0.86, utility: 0.12, service: 0.12, freeServicePerMonth: 1000,
  serviceWindowHours: 24, freeEntryWindowHours: 72,
});

export const QUIET_HOURS_IST = Object.freeze({ start: 21, end: 9 });

/** Illustrative booking probability by group, used for queue priority until a model is trained. */
export const P_BOOK = Object.freeze({ High: 0.40, Medium: 0.18, Potential: 0.06, Low: 0.01 });
export const CONTRACT_WEEKS = 51;
export const DEFAULT_WEEKLY_VALUE = 220;

export const ACTORS = Object.freeze(['student', 'parent', 'advisor', 'system', 'counsellor']);
export const CHANNELS = Object.freeze(['whatsapp', 'call', 'web', 'crm', 'system']);
