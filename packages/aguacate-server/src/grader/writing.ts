import { z } from 'zod';

import { DOMAINS, HintSchema } from '@aguacate/shared';

/** What stage 2 writes. Everything here is shown to the student, so it contains no numbers. */
export const WritingSchema = z.object({
  summaries: z.array(z.object({ domain: z.enum(DOMAINS), summary: z.string() })),
  hints: z.array(HintSchema),
  teacherFeedback: z.string(),
});

export type Writing = z.infer<typeof WritingSchema>;
