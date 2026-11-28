import { z } from 'zod';

const EnvSchema = z.object({
  OPENAI_API_KEY: z.string().default(''),
  PORT: z.coerce.number().int().positive().default(8787),
  ADMIN_PASSWORD: z.string().default(''),
  DATABASE_PATH: z.string().default('./cate.db'),
});

export const env = EnvSchema.parse(process.env);
