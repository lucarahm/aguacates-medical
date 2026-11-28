import { z } from 'zod';

const EnvSchema = z.object({
  OPENAI_API_KEY: z.string().default(''),
  ELEVENLABS_API_KEY: z.string().trim().default(''),
  PORT: z.coerce.number().int().positive().default(8787),
  ADMIN_PASSWORD: z.string().default(''),
  DATABASE_PATH: z.string().default('./cate.db'),
  ELEVENLABS_REALTIME_MODEL: z.enum(['eleven_realtime_v1_max', 'eleven_realtime_v1_mini']).default('eleven_realtime_v1_max'),
  ELEVENLABS_VOICE_MARIN: z.string().trim().min(1).default('OZ0L6eISlOejga3XjDFt'),
  ELEVENLABS_VOICE_CEDAR: z.string().trim().min(1).default('8dEUmyPMdDdK91vboYih'),
  GRADER_MODEL: z.string().min(1).default('gpt-5.4-mini'),
  GRADER_MAX_SPEND_USD: z.coerce.number().positive().default(1),
  // Empty: resolve next to the source tree. Set both when the server runs from a bundle.
  SEED_DIR: z.string().default(''),
  MIGRATIONS_DIR: z.string().default(''),
});

export const env = EnvSchema.parse(process.env);
