import type { Tone } from './labels';

/** All weights are defaults until the medical reviewer confirms them. Change them here, nowhere else. */
export const RUBRIC = {
  history: {
    factWeight: 1,
    redFlagWeight: 3,
  },
  empathy: {
    weights: { cues: 0.5, trend: 0.25, tone: 0.25 },
    cueScore: { none: 0, partial: 0.5, good: 1 },
    negativeTones: ['dismissive', 'premature_reassurance', 'rushed'] as Tone[],
    /** A combined swing of this many points in the patient state moves the trend score from 0.5 to 0 or 1. */
    trendSwing: 10,
  },
  reasoning: {
    weights: { diagnosis: 0.5, differentials: 0.25, nextSteps: 0.25 },
    diagnosisScore: { match: 1, related: 0.5, wrong: 0, missing: 0 },
  },
  global: {
    weights: { history: 0.3, communication: 0.25, empathy: 0.25, reasoning: 0.2 },
  },
} as const;
