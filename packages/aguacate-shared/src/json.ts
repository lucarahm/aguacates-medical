import { z } from 'zod';

import { BANDS, CHANNELS, DOMAINS, MOODS, PROFILE_AXES, SEXES, SPEAKERS, TONES } from './enums';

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

/** One examination the student requested, in the order of the requests. `at` counts seconds since the session went live. */
export const SessionExaminationSchema = z.object({
  examinationId: z.string().min(1),
  at,
  result: z.string(),
});
export type SessionExamination = z.infer<typeof SessionExaminationSchema>;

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

/** One concrete improvement hint for the student, tied to a domain and, when possible, to a line of the transcript. */
export const HintSchema = z.object({
  domain: z.enum(DOMAINS),
  at: at.nullable(),
  quote: z.string().nullable(),
  advice: z.string(),
});
export type Hint = z.infer<typeof HintSchema>;

/** The tone of one student turn, as the grader labelled it. Admin and timeline only. */
export const TurnToneSchema = z.object({
  at,
  tone: z.enum(TONES),
  quote: z.string(),
});
export type TurnTone = z.infer<typeof TurnToneSchema>;

/** Which grader rubric produced a grade, so old grades stay explainable after the rubric changes. */
export const RubricRefSchema = z.object({
  id: z.string(),
  version: z.number().int().positive(),
});
export type RubricRef = z.infer<typeof RubricRefSchema>;

/**
 * One axis of the skill profile, 0 to 10. Null when the session gives nothing to judge it on, for example a Calgary-Cambridge
 * item the rubric switched off. Computed in code from the grader's labels when the session is graded.
 */
export const ProfileScoreSchema = z.object({
  axis: z.enum(PROFILE_AXES),
  score: z.number().int().min(0).max(10).nullable(),
});
export type ProfileScore = z.infer<typeof ProfileScoreSchema>;

/** What the student's report covers of the expected result, as the grader scored it. The feedback page shows exactly this. */
export const ReportMatchSchema = z.object({
  diagnosis: z.enum(['match', 'related', 'wrong', 'missing']),
  differentials: z.array(z.string()),
  nextSteps: z.array(z.string()),
});
export type ReportMatch = z.infer<typeof ReportMatchSchema>;

/** Stored in grade_reports.payload. The defaults let grades stored before these fields existed still parse. */
export const GradePayloadSchema = z.object({
  domains: z.array(DomainScoreSchema),
  findings: z.array(FindingSchema),
  patientConsistency: z.array(PatientConsistencyFlagSchema),
  hints: z.array(HintSchema).default([]),
  teacherFeedback: z.string().default(''),
  /** Short points for the student: what went well and what to work on. */
  strengths: z.array(z.string()).default([]),
  improvements: z.array(z.string()).default([]),
  tones: z.array(TurnToneSchema).default([]),
  rubric: RubricRefSchema.nullable().default(null),
  profile: z.array(ProfileScoreSchema).default([]),
  reportMatch: ReportMatchSchema.nullable().default(null),
});
export type GradePayload = z.infer<typeof GradePayloadSchema>;
export type GradePayloadInput = z.input<typeof GradePayloadSchema>;

export const BandSchema = z.enum(BANDS);
