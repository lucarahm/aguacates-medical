import { z } from 'zod';

import { DOMAINS } from '@aguacate/shared';

const at = z.number().int().nonnegative();

/** One concrete improvement hint for the student, tied to a domain and, when possible, to a line of the transcript. */
export const HintSchema = z.object({
  domain: z.enum(DOMAINS),
  at: at.nullable(),
  quote: z.string().nullable(),
  advice: z.string(),
});

/** What stage 2 writes. Everything here is shown to the student, so it contains no numbers. */
export const WritingSchema = z.object({
  summaries: z.array(z.object({ domain: z.enum(DOMAINS), summary: z.string() })),
  hints: z.array(HintSchema),
  teacherFeedback: z.string(),
});

export type Hint = z.infer<typeof HintSchema>;
export type Writing = z.infer<typeof WritingSchema>;
