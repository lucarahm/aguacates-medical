import { z } from 'zod';

import { TONES, TurnToneSchema, UuidSchema, type Tone, type TurnTone } from '@aguacate/shared';

export { TONES, TurnToneSchema, type Tone, type TurnTone };

const at = z.number().int().nonnegative();

export const CALGARY_ITEMS = ['initiate', 'gather', 'structure', 'relationship', 'explain', 'close'] as const;

/** Did the student uncover this fact of the case? */
export const FactLabelSchema = z.object({
  factId: UuidSchema,
  elicited: z.boolean(),
  at: at.nullable(),
  quote: z.string().nullable(),
  reasoning: z.string(),
});

/** How did the student respond to one scripted emotional cue (NURSE)? */
export const CueLabelSchema = z.object({
  cueId: UuidSchema,
  response: z.enum(['none', 'partial', 'good']),
  at: at.nullable(),
  quote: z.string().nullable(),
  reasoning: z.string(),
});

/** The rating scale of a Calgary-Cambridge item, from 0 to `RATING_MAX`. */
export const RATING_LABELS = ['absent', 'poor', 'partly', 'good', 'excellent'] as const;
export const RATING_MAX = RATING_LABELS.length - 1;

/** One Calgary-Cambridge item, rated 0 (absent) to 4 (excellent). */
export const ChecklistRatingSchema = z.object({
  item: z.enum(CALGARY_ITEMS),
  rating: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  at: at.nullable(),
  quote: z.string().nullable(),
  reasoning: z.string(),
});

/** The student's report matched against the expected result. Lists hold the expected entries that the student covered. */
export const ReportMatchSchema = z.object({
  diagnosis: z.enum(['match', 'related', 'wrong', 'missing']),
  differentials: z.array(z.string()),
  nextSteps: z.array(z.string()),
  reasoning: z.string(),
});

/** A patient statement that contradicts a fact of the case. */
export const ConsistencyLabelSchema = z.object({
  at,
  quote: z.string(),
  factId: UuidSchema,
  affectsStudent: z.boolean(),
});

/** Everything the language model extracts from a session. It contains no scores. */
export const GradeLabelsSchema = z.object({
  facts: z.array(FactLabelSchema),
  cues: z.array(CueLabelSchema),
  tones: z.array(TurnToneSchema),
  communication: z.array(ChecklistRatingSchema),
  report: ReportMatchSchema,
  consistency: z.array(ConsistencyLabelSchema),
});

/** Stage 1a: everything that needs only the transcript, so it can run before the report arrives. */
export const TranscriptLabelsSchema = GradeLabelsSchema.omit({ report: true });

export type CalgaryItem = (typeof CALGARY_ITEMS)[number];
export type FactLabel = z.infer<typeof FactLabelSchema>;
export type CueLabel = z.infer<typeof CueLabelSchema>;
export type ChecklistRating = z.infer<typeof ChecklistRatingSchema>;
export type ReportMatch = z.infer<typeof ReportMatchSchema>;
export type GradeLabels = z.infer<typeof GradeLabelsSchema>;
export type TranscriptLabels = z.infer<typeof TranscriptLabelsSchema>;
