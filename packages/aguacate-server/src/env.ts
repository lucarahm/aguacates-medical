import { z } from 'zod';

const EnvSchema = z.object({
  OPENAI_API_KEY: z.string().default(''),
  PORT: z.coerce.number().int().positive().default(8787),
  ADMIN_PASSWORD: z.string().default(''),
  DATABASE_PATH: z.string().default('./cate.db'),
  GRADER_MODEL: z.string().min(1).default('gpt-5.4-mini'),
  GRADER_MAX_SPEND_USD: z.coerce.number().positive().default(1),
});

export const env = EnvSchema.parse(process.env);
