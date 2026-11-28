import { readFileSync } from 'node:fs';
import { z } from 'zod';

import { CALGARY_ITEMS, TONES } from './labels';

const weight = z.number().nonnegative();
const unit = z.number().min(0).max(1);
const hasWeight = (weights: Record<string, number>) => Object.values(weights).some((w) => w > 0);

/**
 * Everything a reviewer or teacher may tune. The scoring code reads only this object.
 * A rubric is data: change the file, bump the version, and every grade records which version produced it.
 * The pass, borderline and fail cut-offs are not part of it: they live in `bandForScore` in @aguacate/shared.
 */
export const RubricSchema = z.object({
  id: z.string().min(1),
  version: z.number().int().positive(),
  name: z.string().min(1),
  /** Who approved this rubric. Null means it is a draft that no medical reviewer has confirmed. */
  reviewedBy: z.string().nullable(),
  history: z
    .object({
      factWeight: weight,
      redFlagWeight: weight,
      /**
       * When the working diagnosis is right, an ordinary fact the student did not ask about still counts for this share of its
       * weight: experts gather less data than novices but reach the diagnosis more often, so a correct diagnosis shows the
       * information that mattered was there. Red flags get no credit, and a wrong or missing diagnosis gets none.
       */
      diagnosisCredit: z.object({ match: unit, related: unit }),
    })
    .refine((h) => h.factWeight > 0 || h.redFlagWeight > 0, 'history needs at least one positive weight'),
  /** Calgary-Cambridge items. A weight of 0 switches an item off. */
  communication: z.object({
    itemWeights: z.record(z.enum(CALGARY_ITEMS), weight).refine(hasWeight, 'communication needs at least one positive weight'),
  }),
  /** NURSE responses to the scripted cues, the change in the patient state, and the tone of the student turns. */
  empathy: z.object({
    weights: z.object({ cues: weight, trend: weight, tone: weight }).refine(hasWeight, 'empathy needs at least one positive weight'),
    cueScore: z.object({ none: unit, partial: unit, good: unit }),
    negativeTones: z.array(z.enum(TONES)),
    /** A combined swing of this many points in the patient state moves the trend score from 0.5 to 0 or 1. */
    trendSwing: z.number().positive(),
    /** Highest empathy score when the student dismissed an emotional cue. 6 keeps it at borderline at best; null switches the cap off. */
    dismissedCueCap: z.number().int().min(0).max(10).nullable(),
  }),
  reasoning: z.object({
    weights: z
      .object({ diagnosis: weight, differentials: weight, nextSteps: weight, investigations: weight })
      .refine(hasWeight, 'reasoning needs at least one positive weight'),
    diagnosisScore: z.object({ match: unit, related: unit, wrong: unit, missing: unit }),
    /** How much of one indicated examination a requested examination that the case does not mark as indicated takes away. */
    lowYieldPenalty: unit,
  }),
  global: z.object({
    weights: z
      .object({ history: weight, communication: weight, empathy: weight, reasoning: weight })
      .refine(hasWeight, 'global needs at least one positive weight'),
  }),
});

export type Rubric = z.infer<typeof RubricSchema>;

export const parseRubric = (input: unknown): Rubric => RubricSchema.parse(input);

export const loadRubric = (path: string | URL): Rubric => parseRubric(JSON.parse(readFileSync(path, 'utf8')));

export const defaultRubric = (): Rubric => loadRubric(new URL('./rubrics/default.json', import.meta.url));
