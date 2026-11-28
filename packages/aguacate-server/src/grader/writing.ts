import { z } from 'zod';

import { DOMAINS, HintSchema } from '@aguacate/shared';

/** What stage 2 writes. Everything here is shown to the student. */
export const WritingSchema = z.object({
  summaries: z.array(z.object({ domain: z.enum(DOMAINS), summary: z.string() })),
  hints: z.array(HintSchema),
  teacherFeedback: z.string(),
  /** Two to four short points each: what went well, and what to work on first. */
  strengths: z.array(z.string()),
  improvements: z.array(z.string()),
});

export type Writing = z.infer<typeof WritingSchema>;
