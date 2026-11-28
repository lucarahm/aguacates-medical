/**
 * Fixed settings of the grader. The OpenAI key is shared with the voice, so every limit here errs on the side of spending less.
 * The model and the spend limit come from `.env` through `src/env.ts`: GRADER_MODEL and GRADER_MAX_SPEND_USD.
 */
export const GRADER_DEFAULTS = {
  /** Reasoning effort per call. The labels call decides every score, and medium effort made all bands stable in 5 of 5 runs where low flipped one (2026-11-28, about 1 US cent more per session); the report match and the writing are simple and stay at low. */
  reasoningEffort: { labels: 'medium', report: 'low', writing: 'low' },
  endpoint: 'https://api.openai.com/v1/responses',
  /** Hard cap on generated tokens per call, reasoning tokens included. */
  maxOutputTokens: { labels: 8000, report: 1500, writing: 2500 },
  /** Attempts per call: the first one and one retry when the output does not fit the schema. */
  maxAttempts: 2,
} as const;

/** USD per million tokens, from the OpenAI pricing page, read on 2026-11-28. Re-check before relying on the numbers. */
export const PRICES_USD_PER_MILLION: Record<string, { input: number; output: number }> = {
  'gpt-5.4-mini': { input: 0.75, output: 4.5 },
  'gpt-5.4-nano': { input: 0.2, output: 1.25 },
};

/** A model we have no price for is assumed to be expensive, so the guard stays strict. */
const UNKNOWN_MODEL_PRICE = { input: 5, output: 30 };

export const priceFor = (model: string) => PRICES_USD_PER_MILLION[model] ?? UNKNOWN_MODEL_PRICE;

export const costUsd = (model: string, inputTokens: number, outputTokens: number): number => {
  const price = priceFor(model);
  return (inputTokens * price.input + outputTokens * price.output) / 1_000_000;
};
