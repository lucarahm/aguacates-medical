import { z } from 'zod';

import { costUsd, GRADER_DEFAULTS, priceFor } from './config';

export interface LlmConfig {
  apiKey: string;
  model: string;
  endpoint?: string;
  /** Injected in tests so no test touches the network. */
  fetch?: typeof fetch;
}

export interface LlmUsage {
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
}

export class LlmError extends Error {}

export class SpendLimitError extends LlmError {}

/** Counts the estimated spend of one process and refuses a call that could push it over the limit. */
export class SpendGuard {
  spentUsd = 0;

  constructor(readonly maxUsd: number = GRADER_DEFAULTS.maxSpendUsdPerProcess) {}

  reserve(worstCaseUsd: number): void {
    if (this.spentUsd + worstCaseUsd > this.maxUsd) {
      throw new SpendLimitError(
        `spend limit: ${this.spentUsd.toFixed(4)} USD spent, this call could cost ${worstCaseUsd.toFixed(4)} USD, limit is ${this.maxUsd} USD`,
      );
    }
  }

  record(usd: number): void {
    this.spentUsd += usd;
  }
}

const UNSUPPORTED_KEYS = new Set(['$schema', 'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'minLength', 'maxLength', 'pattern']);

const strip = (node: unknown): unknown => {
  if (Array.isArray(node)) {
    return node.map(strip);
  }
  if (node && typeof node === 'object') {
    return Object.fromEntries(Object.entries(node).flatMap(([k, v]) => (UNSUPPORTED_KEYS.has(k) ? [] : [[k, strip(v)]])));
  }
  return node;
};

/** The JSON schema that OpenAI strict mode accepts. Zod still validates every answer in full. */
export const toStrictJsonSchema = (schema: z.ZodType): Record<string, unknown> => strip(z.toJSONSchema(schema)) as Record<string, unknown>;

/** Rough token count for a worst case estimate. Overestimates on purpose. */
const estimateTokens = (text: string) => Math.ceil(text.length / 3);

interface ResponsesBody {
  status?: string;
  incomplete_details?: { reason?: string } | null;
  output?: { type: string; content?: { type: string; text?: string }[] }[];
  usage?: { input_tokens?: number; output_tokens?: number };
  error?: { message?: string } | null;
}

export interface StructuredCall<T extends z.ZodType> {
  config: LlmConfig;
  guard: SpendGuard;
  system: string;
  user: string;
  schema: T;
  name: string;
  maxOutputTokens: number;
  effort?: string;
}

export interface StructuredResult<T> {
  data: T;
  usage: LlmUsage;
}

/** One structured call with at most `maxAttempts` attempts. The attempt only repeats when the answer does not fit the schema. */
export const callStructured = async <T extends z.ZodType>(call: StructuredCall<T>): Promise<StructuredResult<z.infer<T>>> => {
  const { config, guard, schema } = call;
  const doFetch = config.fetch ?? fetch;
  const jsonSchema = toStrictJsonSchema(schema);
  const total: LlmUsage = { inputTokens: 0, outputTokens: 0, costUsd: 0 };
  let lastProblem = 'no attempt made';

  for (let attempt = 1; attempt <= GRADER_DEFAULTS.maxAttempts; attempt++) {
    const price = priceFor(config.model);
    const worstCase =
      (estimateTokens(call.system + call.user + JSON.stringify(jsonSchema)) * price.input + call.maxOutputTokens * price.output) / 1_000_000;
    guard.reserve(worstCase);

    // attempts must run one after the other: a retry only happens after the first answer was read
    // eslint-disable-next-line no-await-in-loop
    const response = await doFetch(config.endpoint ?? GRADER_DEFAULTS.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${config.apiKey}` },
      body: JSON.stringify({
        model: config.model,
        input: [
          { role: 'system', content: call.system },
          { role: 'user', content: call.user },
        ],
        text: { format: { type: 'json_schema', name: call.name, strict: true, schema: jsonSchema } },
        reasoning: { effort: call.effort ?? GRADER_DEFAULTS.reasoningEffort },
        max_output_tokens: call.maxOutputTokens,
        store: false,
      }),
    });

    // eslint-disable-next-line no-await-in-loop
    const body = (await response.json().catch(() => ({}))) as ResponsesBody;
    if (!response.ok) {
      throw new LlmError(`OpenAI answered ${response.status}: ${body.error?.message ?? 'no message'}`);
    }

    const inputTokens = body.usage?.input_tokens ?? 0;
    const outputTokens = body.usage?.output_tokens ?? 0;
    const spent = costUsd(config.model, inputTokens, outputTokens);
    guard.record(spent);
    total.inputTokens += inputTokens;
    total.outputTokens += outputTokens;
    total.costUsd += spent;

    if (body.status === 'incomplete') {
      throw new LlmError(`OpenAI stopped early: ${body.incomplete_details?.reason ?? 'unknown reason'}. Raise the token cap or shorten the input.`);
    }

    const text = body.output?.flatMap((item) => item.content ?? []).find((part) => part.type === 'output_text')?.text;
    if (!text) {
      lastProblem = 'the answer had no text';
      continue;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      lastProblem = 'the answer was not valid JSON';
      continue;
    }

    const checked = schema.safeParse(parsed);
    if (checked.success) {
      return { data: checked.data, usage: total };
    }
    lastProblem = `the answer did not fit the schema: ${checked.error.issues
      .slice(0, 3)
      .map((i) => `${i.path.join('.')} ${i.message}`)
      .join('; ')}`;
  }

  throw new LlmError(`OpenAI call "${call.name}" failed after ${GRADER_DEFAULTS.maxAttempts} attempts: ${lastProblem}`);
};
