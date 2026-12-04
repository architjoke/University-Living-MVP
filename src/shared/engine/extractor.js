/**
 * Rule-based extractor: the offline fallback for the LLM extractor.
 * Understands common English and Hinglish phrasings. Returns the same shape as the LLM
 * (see src/services/ai/extractionSchema.js), with lower confidence values.
 */
import { DAY, nextIstMorning } from './time.js';
import { UNIVERSITY_CITY } from './constants.js';

const HINGLISH = /\b(hai|hain|kya|nahi|kitn[ae]|kar|karna|mera|meri|aa gaya|ho gaya|papa|mummy|batata|batati|sasta|kal|abhi|bas|theek|wapas|milega|chahiye|baad)\b/i;

const RULES = {
  stage: [
    ['booked', /\b(booked|booking (is )?(done|confirmed))\b/i, 0.8],
    ['visa_granted', /\bvisa\b[^.!?]{0,25}\b(approved|granted|mil gaya|aa gaya|received)\b/i, 0.8],
    ['visa_applied', /\bvisa\b[^.!?]{0,25}\b(applied|apply ho gaya|submitted|biometric)\b/i, 0.75],
    ['cas', /\bcas\b[^.!?]{0,20}\b(aa gaya|received|issued|mil gaya|got)\b|\b(got|received) (my |the )?cas\b/i, 0.85],
    ['deposit', /\b(deposit|tuition fee|fees?)\b[^.!?]{0,30}\b(paid|pay (ho gaya|kar diya)|done)\b/i, 0.8],
    ['offer_accepted', /\b(accepted|accept kar (diya|liya))\b[^.!?]{0,15}\boffer\b|\boffer\b[^.!?]{0,20}\b(accepted|accept kar (diya|liya))\b/i, 0.75],
    ['offer', /\b(got|received|mil gaya|aa gaya)\b[^.!?]{0,20}\b(offer|admit)\b|\b(offer|admit)\b[^.!?]{0,20}\b(aa gaya|mil gaya|received|got)\b/i, 0.75],
    ['exploring', /\b(just (looking|exploring)|bas dekh rah[ai])\b/i, 0.6],
  ],
  blockers: [
    ['visa_fear', /\b(reject|refus|refund|paisa wapas|money back)/i],
    ['parent', /\b(papa|mummy|dad|mom|father|mother|parents?)\b/i],
    ['hall', /\b(uni(versity)? hall|halls?|uni accommodation)\b/i],
    ['budget', /\b(sasta|cheaper|expensive|zyada|mehenga|over (my )?budget|budget)\b/i],
    ['competitor', /\b(another site|other site|kam mein|cheaper on|amber|uniacco|casita)\b/i],
  ],
  buying: [
    ['link', /\b(link|book (it|now)|confirm (kar|the room)|confirm)\b/i],
    ['terms', /\b(contract|\d+[- ]?weeks?|tenancy|move[- ]?in)\b/i],
    ['payment', /\b(instal+ment|emi|payment plan|monthly)\b/i],
    ['price', /\b(price|kitn[ae] ka|how much|cost|rent)\b/i],
  ],
};

/** The sentence (or clause) that contains the match, used as evidence. */
function quote(text, re) {
  const m = re.exec(text);
  if (!m) return null;
  const parts = text.split(/(?<=[.!?])\s+/);
  let pos = 0;
  for (const part of parts) {
    const at = text.indexOf(part, pos);
    if (m.index >= at && m.index < at + part.length) return part.trim().slice(0, 120);
    pos = at + part.length;
  }
  return m[0];
}

function detectPromise(text, now) {
  if (/\b(kal|tomorrow)\b/i.test(text)) return { label: quote(text, /\b(kal|tomorrow)\b/i), dueAt: now + DAY };
  if (/\b(next week|agle hafte)\b/i.test(text)) return { label: quote(text, /\b(next week|agle hafte)\b/i), dueAt: now + 7 * DAY };
  const at = /\b(?:after|baad)\s+(\d{1,2})\s*(pm|baje)?/i.exec(text) || /\b(\d{1,2})\s*(pm|baje)\s*(?:ke baad|after)?/i.exec(text);
  if (at) {
    let hour = Number(at[1]);
    if (/pm/i.test(at[2] ?? '') && hour < 12) hour += 12;
    if (hour >= 0 && hour <= 23) return { label: at[0].trim(), dueAt: nextIstMorning(now, hour) };
  }
  return null;
}

/**
 * @param {string} text
 * @param {{ channel: string, actor: string, now: number, openBlockers?: string[] }} ctx
 */
export function extractRuleBased(text, ctx) {
  const x = { evidence: {}, blockers: [], buying: [], answer: [], resolve: [], facts: {} };
  const clean = String(text ?? '').trim();
  if (!clean) return { ...x, understood: false };

  for (const [stage, re, conf] of RULES.stage) {
    if (re.test(clean)) { x.stage = stage; x.confidence = conf; x.evidence.stage = quote(clean, re); break; }
  }
  for (const [type, re] of RULES.blockers) {
    if (re.test(clean)) { x.blockers.push(type); x.evidence[type] = quote(clean, re); }
  }
  // A parent asking, or 'decide', means the parent decides.
  if (x.blockers.includes('parent') || ctx.actor === 'parent') x.decisionMaker = 'Parent';
  if (ctx.actor === 'parent') x.blockers = x.blockers.filter((b) => b !== 'parent');

  for (const [signal, re] of RULES.buying) if (re.test(clean)) x.buying.push(signal);

  for (const [re, university, city] of UNIVERSITY_CITY) {
    if (re.test(clean)) { x.facts.university = university; x.facts.city = city; x.evidence.university = quote(clean, re); break; }
  }
  const budget = /£\s?(\d{2,3})/.exec(clean);
  if (budget) x.facts.budget = Number(budget[1]);
  const date = /\b(\d{1,2})\s?(sep|sept|september)\b/i.exec(clean);
  if (date) { x.facts.moveIn = `2027-09-${String(date[1]).padStart(2, '0')}`; x.buying.push('date'); }

  // Resolutions
  const open = ctx.openBlockers ?? [];
  if (/\b(hall nahi mila|no hall|didn'?t get (the|a)? ?hall|hall rejected)\b/i.test(clean) && open.includes('hall')) {
    x.resolve.push('hall'); x.blockers = x.blockers.filter((b) => b !== 'hall');
  }
  if (/\b(theek hai|okay|ok|fine|agreed|haan|go ahead|confirm)\b/i.test(clean)) {
    for (const b of ['parent', 'visa_fear', 'budget']) if (open.includes(b) && !x.blockers.includes(b)) x.resolve.push(b);
  }

  const promise = detectPromise(clean, ctx.now);
  if (promise) x.promise = promise;
  if (/\b(stop|unsubscribe|not interested)\b/i.test(clean)) x.optOut = true;
  if (HINGLISH.test(clean)) x.language = 'Hinglish';

  x.buying = [...new Set(x.buying)];
  x.activity = x.buying.includes('link') ? 'link_request' : ctx.channel === 'call' ? 'call' : 'whatsapp';
  x.understood = Boolean(x.stage || x.blockers.length || x.buying.length || x.promise || x.optOut || x.resolve.length || budget);
  x.engine = 'rules';
  return x;
}

export { detectPromise };
