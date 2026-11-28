import { z } from 'zod';

import { BANDS, CHANNELS, DOMAINS, MOODS, SEXES, SPEAKERS } from './enums';

const level = z.number().min(0).max(10);
const at = z.number().int().nonnegative();

export const UuidSchema = z.uuid();
export const DifficultySchema = z.union([z.literal(1), z.literal(2), z.literal(3)]);
export const BirthDateSchema = z
  .string()
  .regex(/^\d{2}-\d{2}-\d{4}$/)
  .refine((value) => {
    const [day, month, year] = value.split('-').map(Number) as [number, number, number];
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  }, 'not a real calendar date');
export const CountryCodeSchema = z.string().regex(/^[A-Z]{2}$/);
export const IsoDateTimeSchema = z.iso.datetime();

export const EmotionalStateSchema = z.object({
  anxiety: level,
  trust: level,
  frustration: level,
  understanding: level,
});
export type EmotionalState = z.infer<typeof EmotionalStateSchema>;

export const DemographicsSchema = z.object({
  name: z.string().min(1),
  age: z.number().int().positive(),
  sex: z.enum(SEXES),
  job: z.string(),
  country: CountryCodeSchema,
});
export type Demographics = z.infer<typeof DemographicsSchema>;

const ageLimit = z.number().int().min(0).max(120).nullable();

/** Who can have the condition of a case. A demographic outside these limits cannot be linked to the case. */
export const EligibilitySchema = z
  .object({
    sexes: z.array(z.enum(SEXES)).min(1),
    minAge: ageLimit,
    maxAge: ageLimit,
  })
  .refine((e) => e.minAge === null || e.maxAge === null || e.minAge <= e.maxAge, 'minAge must not be above maxAge');
export type Eligibility = z.infer<typeof EligibilitySchema>;

export const OPEN_ELIGIBILITY: Eligibility = { sexes: ['female', 'male'], minAge: null, maxAge: null };

/** Eight digits that start exactly one combination of demographic, case and personality. */
export const PatientCodeSchema = z.string().regex(/^\d{8}$/);

export const TranscriptEntrySchema = z.object({
  at,
  speaker: z.enum(SPEAKERS),
  channel: z.enum(CHANNELS),
  text: z.string(),
});
export type TranscriptEntry = z.infer<typeof TranscriptEntrySchema>;

export const StateLogEntrySchema = z.object({
  at,
  state: EmotionalStateSchema,
  mood: z.enum(MOODS),
});
export type StateLogEntry = z.infer<typeof StateLogEntrySchema>;

export const SetStateArgsSchema = EmotionalStateSchema.extend({ mood: z.enum(MOODS) });
export type SetStateArgs = z.infer<typeof SetStateArgsSchema>;

export const StudentReportSchema = z.object({
  workingDiagnosis: z.string(),
  differentials: z.array(z.string()),
  nextSteps: z.array(z.string()),
});
export type StudentReport = z.infer<typeof StudentReportSchema>;

export const FindingSchema = z.object({
  id: UuidSchema,
  factId: UuidSchema.nullable(),
  cueId: UuidSchema.nullable(),
  elicited: z.boolean(),
  at: at.nullable(),
  quote: z.string().nullable(),
  reasoning: z.string(),
});
export type Finding = z.infer<typeof FindingSchema>;

export const DomainScoreSchema = z.object({
  domain: z.enum(DOMAINS),
  score: z.number().int().min(0).max(10),
  summary: z.string(),
  evidenceIds: z.array(UuidSchema),
});
export type DomainScore = z.infer<typeof DomainScoreSchema>;

export const PatientConsistencyFlagSchema = z.object({
  id: UuidSchema,
  at,
  quote: z.string(),
  factId: UuidSchema,
  affectsStudent: z.boolean(),
});
export type PatientConsistencyFlag = z.infer<typeof PatientConsistencyFlagSchema>;

export const GradePayloadSchema = z.object({
  domains: z.array(DomainScoreSchema),
  findings: z.array(FindingSchema),
  patientConsistency: z.array(PatientConsistencyFlagSchema),
});
export type GradePayload = z.infer<typeof GradePayloadSchema>;

export const BandSchema = z.enum(BANDS);
