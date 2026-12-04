/**
 * AI extraction with graceful fallback.
 * provider=anthropic: Claude Messages API with a forced tool call, so the output always matches
 * the schema. Any error, timeout or low-confidence result falls back to the rule-based extractor.
 */
import { config } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { extractRuleBased } from '../../shared/engine/extractor.js';
import { EXTRACTION_SCHEMA, sanitizeExtraction } from './extractionSchema.js';
import { EXTRACTION_SYSTEM_PROMPT } from './prompt.js';

const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';

async function callAnthropic(text, ctx) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.ai.timeoutMs);
  try {
    const res = await fetch(ANTHROPIC_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'content-type': 'application/json',
        'x-api-key': config.ai.anthropicApiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: config.ai.model,
        max_tokens: 800,
        temperature: 0,
        system: EXTRACTION_SYSTEM_PROMPT,
        tools: [{ name: 'record_extraction', description: 'Record the structured facts found in the message.', input_schema: EXTRACTION_SCHEMA }],
        tool_choice: { type: 'tool', name: 'record_extraction' },
        messages: [{
          role: 'user',
          content: `Channel: ${ctx.channel}. Speaker: ${ctx.actor}. Open blockers: ${(ctx.openBlockers ?? []).join(', ') || 'none'}.\nMessage:\n"""${text}"""`,
        }],
      }),
    });
    if (!res.ok) throw new Error(`Anthropic API ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const body = await res.json();
    const call = body.content?.find((c) => c.type === 'tool_use');
    if (!call) throw new Error('No tool_use block in response');
    return call.input;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * @returns {Promise<object>} extraction `x` for the engine, with `engine` and `needsReview` set.
 */
export async function extract(text, ctx) {
  const rules = () => ({ ...extractRuleBased(text, ctx), engine: 'rules' });
  if (config.ai.provider !== 'anthropic') return rules();
  try {
    const raw = await callAnthropic(text, ctx);
    const x = sanitizeExtraction(raw, ctx.now);
    x.activity = x.buying.includes('link') ? 'link_request' : ctx.channel === 'call' ? 'call' : 'whatsapp';
    x.engine = 'llm';
    x.needsReview = x.stage != null && x.confidence < config.ai.confidenceThreshold;
    if (x.needsReview) {
      // Low-confidence stage claims are flagged for the advisor and not applied.
      x.pendingStage = x.stage;
      delete x.stage;
    }
    return x;
  } catch (error) {
    logger.warn('LLM extraction failed, using rules', { error: error.message });
    return { ...rules(), fallback: true };
  }
}
