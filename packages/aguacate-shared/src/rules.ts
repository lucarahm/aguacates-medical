import type { Band, Level, Sex } from './enums';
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
