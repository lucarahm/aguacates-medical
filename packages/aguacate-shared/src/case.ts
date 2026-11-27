import { z } from 'zod';

export const BlockSchema = z.enum(['urology', 'emergency']);

export type Block = z.infer<typeof BlockSchema>;

/** Difficulty of one case or one mask, from 1 (easy) to 3 (hard). */
export const DifficultySchema = z.union([z.literal(1), z.literal(2), z.literal(3)]);

export type Difficulty = z.infer<typeof DifficultySchema>;

export const DisclosureTierSchema = z.enum(['volunteer', 'on_ask', 'on_rapport', 'never_unless_specific']);

export type DisclosureTier = z.infer<typeof DisclosureTierSchema>;

export const FactSchema = z.object({
  id: z.string(),
  topic: z.string(),
  content: z.string(),
  tier: DisclosureTierSchema,
  redFlag: z.boolean().default(false),
});

export type Fact = z.infer<typeof FactSchema>;

/** A bounded imprecision approved by the medical reviewer. Never a lie. */
export const MisreportSchema = z.object({
  factId: z.string(),
  firstAnswer: z.string(),
  revealedBy: z.string(),
});

export type Misreport = z.infer<typeof MisreportSchema>;

export const EmotionalCueSchema = z.object({
  id: z.string(),
  statement: z.string(),
  expectedResponse: z.string(),
});

export type EmotionalCue = z.infer<typeof EmotionalCueSchema>;

export const CaseSchema = z.object({
  id: z.string(),
  title: z.string(),
  block: BlockSchema,
  difficulty: DifficultySchema,
  demographics: z.object({
    name: z.string(),
    age: z.number().int().positive(),
    sex: z.enum(['female', 'male']),
    job: z.string(),
  }),
  voice: z.string(),
  openingLine: z.string(),
  facts: z.array(FactSchema).min(1),
  misreports: z.array(MisreportSchema).max(2).default([]),
  emotionalCues: z.array(EmotionalCueSchema).default([]),
  challengeQuestions: z.array(z.string()).default([]),
  answerKey: z.object({
    workingDiagnosis: z.string(),
    differentials: z.array(z.string()),
    nextSteps: z.array(z.string()),
    redFlags: z.array(z.string()).default([]),
  }),
  excludedMasks: z.array(z.string()).default([]),
  reviewedBy: z.string().optional(),
});

export type Case = z.infer<typeof CaseSchema>;
