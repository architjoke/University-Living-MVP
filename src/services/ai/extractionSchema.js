/**
 * The contract between the AI layer and the engine. Both the LLM extractor and the
 * rule-based fallback must return this shape.
 */
import { STAGES, BLOCKERS, BUYING_SIGNALS } from '../../shared/engine/constants.js';

export const EXTRACTION_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    stage: { type: ['string', 'null'], enum: [...STAGES, null], description: 'Furthest journey stage the message states as done. Null if not stated.' },
    confidence: { type: 'number', minimum: 0, maximum: 1, description: 'Confidence in the stage.' },
    facts: {
      type: 'object',
      additionalProperties: false,
      properties: {
        university: { type: ['string', 'null'] },
        course: { type: ['string', 'null'] },
        city: { type: ['string', 'null'] },
        budget: { type: ['number', 'null'], description: 'Weekly budget in GBP.' },
        room: { type: ['string', 'null'], description: 'Studio, En-suite or Shared flat.' },
        moveIn: { type: ['string', 'null'], description: 'ISO date yyyy-mm-dd.' },
      },
    },
    blockers: { type: 'array', items: { type: 'string', enum: Object.keys(BLOCKERS) } },
    resolve: { type: 'array', items: { type: 'string', enum: Object.keys(BLOCKERS) }, description: 'Blockers the message clearly removes.' },
    buying: { type: 'array', items: { type: 'string', enum: Object.keys(BUYING_SIGNALS) } },
    decisionMaker: { type: ['string', 'null'], enum: ['Student', 'Parent', null] },
    language: { type: 'string', enum: ['English', 'Hinglish', 'Hindi'] },
    promise: {
      type: ['object', 'null'],
      properties: { label: { type: 'string' }, dueInHours: { type: 'number' } },
      description: 'A commitment to come back at a time, e.g. "kal batata hoon" = 24 hours.',
    },
    optOut: { type: 'boolean' },
    evidence: { type: 'object', additionalProperties: { type: 'string' }, description: 'Field name to a short exact quote from the message.' },
  },
  required: ['stage', 'confidence', 'blockers', 'buying', 'language', 'optOut', 'evidence'],
};

/** Normalise and guard an extraction against the schema enums. */
export function sanitizeExtraction(raw, now) {
  const pick = (list, allowed) => (Array.isArray(list) ? [...new Set(list.filter((v) => allowed.includes(v)))] : []);
  const x = {
    stage: STAGES.includes(raw?.stage) ? raw.stage : undefined,
    confidence: Math.min(1, Math.max(0, Number(raw?.confidence ?? 0.6))),
    facts: {},
    blockers: pick(raw?.blockers, Object.keys(BLOCKERS)),
    resolve: pick(raw?.resolve, Object.keys(BLOCKERS)),
    answer: [],
    buying: pick(raw?.buying, Object.keys(BUYING_SIGNALS)),
    language: ['English', 'Hinglish', 'Hindi'].includes(raw?.language) ? raw.language : 'English',
    optOut: raw?.optOut === true,
    evidence: typeof raw?.evidence === 'object' && raw.evidence ? raw.evidence : {},
  };
  for (const key of ['university', 'course', 'city', 'room', 'moveIn']) {
    if (typeof raw?.facts?.[key] === 'string' && raw.facts[key].trim()) x.facts[key] = raw.facts[key].trim();
  }
  if (Number.isFinite(raw?.facts?.budget)) x.facts.budget = raw.facts.budget;
  if (x.facts.moveIn && !/^\d{4}-\d{2}-\d{2}$/.test(x.facts.moveIn)) delete x.facts.moveIn;
  if (raw?.decisionMaker === 'Parent' || raw?.decisionMaker === 'Student') x.decisionMaker = raw.decisionMaker;
  if (raw?.promise?.label && Number.isFinite(raw.promise.dueInHours)) {
    x.promise = { label: raw.promise.label, dueAt: now + raw.promise.dueInHours * 3_600_000 };
  }
  return x;
}
