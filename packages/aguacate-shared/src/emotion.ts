import { z } from 'zod';

export const EMOTION_DIMENSIONS = ['anxiety', 'trust', 'frustration', 'understanding'] as const;

export type EmotionDimension = (typeof EMOTION_DIMENSIONS)[number];

const level = z.number().min(0).max(10);

export const EmotionalStateSchema = z.object({
  anxiety: level,
  trust: level,
  frustration: level,
  understanding: level,
});

export type EmotionalState = z.infer<typeof EmotionalStateSchema>;

/** RoboEyes moods drawn on the visor. */
export const MoodSchema = z.enum(['neutral', 'happy', 'tired', 'angry', 'worried', 'confused', 'curious']);

export type Mood = z.infer<typeof MoodSchema>;

/** Arguments of the `set_state` tool that the patient model calls with each reply. */
export const SetStateArgsSchema = EmotionalStateSchema.extend({
  mood: MoodSchema,
});

export type SetStateArgs = z.infer<typeof SetStateArgsSchema>;
