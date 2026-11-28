import { z } from 'zod';

const EnvSchema = z.object({
  OPENAI_API_KEY: z.string().default(''),
  PORT: z.coerce.number().int().positive().default(8787),
  ADMIN_PASSWORD: z.string().default(''),
  DATABASE_PATH: z.string().default('./cate.db'),
  REALTIME_MODEL: z.string().min(1).default('gpt-realtime-2.1-mini'),
  // Lower reasoning means fewer spoken preambles ("Let me...") and lower latency.
  REALTIME_REASONING: z.enum(['minimal', 'low', 'medium', 'high']).default('minimal'),
  GRADER_MODEL: z.string().min(1).default('gpt-5.4-mini'),
  GRADER_MAX_SPEND_USD: z.coerce.number().positive().default(1),
  // Empty: resolve next to the source tree. Set both when the server runs from a bundle.
  SEED_DIR: z.string().default(''),
  MIGRATIONS_DIR: z.string().default(''),
});

export const env = EnvSchema.parse(process.env);
