import type { Band, Level, Mode, Role, Sex } from './enums';
import type { Eligibility } from './json';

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

/** True when a person of this sex and age can have the condition of the case. */
export const isEligible = (eligibility: Eligibility, person: { sex: Sex; age: number }): boolean =>
  eligibility.sexes.includes(person.sex) &&
  (eligibility.minAge === null || person.age >= eligibility.minAge) &&
  (eligibility.maxAge === null || person.age <= eligibility.maxAge);

/**
 * Only test sessions with a random patient count for the scoreboard.
 * A code starts a known patient, so a student could practise it first and then score it.
 */
/** The seeded demo account. It always sees demo data in the history and on the scoreboard, and never appears on the real scoreboard. */
export const DEMO_STUDENT = { displayName: 'demo_user', birthDate: '11-11-2001' } as const;

export const isDemoStudent = (student: { displayName: string; birthDate: string }): boolean =>
  student.displayName.trim().toLowerCase() === DEMO_STUDENT.displayName && student.birthDate === DEMO_STUDENT.birthDate;

/** `admin` has every right of `creator`. */
export const hasCreatorRights = (role: Role): boolean => role === 'creator' || role === 'admin';

export const countsForScoreboard = (session: { mode: Mode; viaCode: boolean }, student?: { role: Role }): boolean =>
  session.mode === 'test' && !session.viaCode && student?.role !== 'guest';

/**
 * Weights of the four domains in the overall score. The grader's default rubric (`grader/rubrics/default.json`) must use the
 * same values; a server test checks that. The scoreboard uses them too, so the student sees one formula everywhere.
 * Defaults until the medical reviewer confirms them.
 */
export const OVERALL_WEIGHTS = { history: 0.3, communication: 0.25, empathy: 0.25, reasoning: 0.2 } as const;

/** Examination points a student can spend in one session. Imaging costs 2, every other examination 1. */
export const EXAM_BUDGET = 3;
