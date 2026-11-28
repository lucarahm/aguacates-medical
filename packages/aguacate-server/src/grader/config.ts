/**
 * Defaults of the grader. The OpenAI key is shared with the voice, so every limit here errs on the side of spending less.
 * The model is a parameter of the grader functions: change it here or pass it in, and check the pricing page before you do.
 */
export const GRADER_DEFAULTS = {
  model: 'gpt-5.4-mini',
  reasoningEffort: 'low',
  endpoint: 'https://api.openai.com/v1/responses',
  /** Hard cap on generated tokens per call, reasoning tokens included. */
  maxOutputTokens: { labels: 6000, writing: 2500 },
  /** Attempts per call: the first one and one retry when the output does not fit the schema. */
  maxAttempts: 2,
  /** A call is refused when the spend of this process plus its worst case would pass this. */
  maxSpendUsdPerProcess: 1,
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
