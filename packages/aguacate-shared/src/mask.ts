import { z } from 'zod';

import { DifficultySchema } from './case';
import { EmotionalStateSchema } from './emotion';

const sensitivity = z.number().min(0).max(3);

/** Behaviour only. A mask holds no demographics. */
export const MaskSchema = z.object({
  id: z.string(),
  name: z.string(),
  difficulty: DifficultySchema,
  style: z.object({
    tone: z.string(),
    pace: z.string(),
    verbosity: z.enum(['terse', 'normal', 'verbose']),
    quirks: z.array(z.string()).default([]),
  }),
  startState: EmotionalStateSchema,
  sensitivity: z.object({
    anxiety: sensitivity,
    trust: sensitivity,
    frustration: sensitivity,
    understanding: sensitivity,
  }),
  /** `trust` at or above this value unlocks `on_rapport` facts. */
  rapportThreshold: z.number().min(0).max(10),
  /** Fears the patient may voice, for example "cancer". Not facts. */
  fears: z.array(z.string()).default([]),
});

export type Mask = z.infer<typeof MaskSchema>;

/** Number of case misreports a mask activates, by mask difficulty. */
export const activeMisreportCount = (mask: Mask, available: number): number => {
  if (mask.difficulty === 1) {
    return 0;
  }
  if (mask.difficulty === 2) {
    return Math.min(1, available);
  }
  return available;
};
