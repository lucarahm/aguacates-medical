import type { Band, Level } from './enums';

/** `score = 2 × case.difficulty + mask.difficulty`, see docs/architecture/patient-model.md. */
export const levelFor = (caseDifficulty: number, maskDifficulty: number): Level => {
  const score = 2 * caseDifficulty + maskDifficulty;
  if (score <= 4) {
    return 'easy';
  }
  if (score <= 6) {
    return 'medium';
  }
  return 'hard';
};

/** Default cut-offs until the medical reviewer confirms them. */
export const bandForScore = (score: number): Band => {
  if (score <= 4) {
    return 'fail';
  }
  if (score <= 6) {
    return 'borderline';
  }
  return 'pass';
};

/** Number of vague answers a mask activates, by mask difficulty. */
export const activeVagueAnswerCount = (maskDifficulty: number, available: number): number => {
  if (maskDifficulty === 1) {
    return 0;
  }
  if (maskDifficulty === 2) {
    return Math.min(1, available);
  }
  return available;
};

/**
 * Weights of the four domains in the overall score. The grader's default rubric (`grader/rubrics/default.json`) must use the
 * same values; a server test checks that. The scoreboard uses them too, so the student sees one formula everywhere.
 * Defaults until the medical reviewer confirms them.
 */
export const OVERALL_WEIGHTS = { history: 0.3, communication: 0.25, empathy: 0.25, reasoning: 0.2 } as const;
