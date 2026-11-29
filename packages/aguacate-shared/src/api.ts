import { z } from 'zod';

import {
  CaseInsertSchema,
  CaseSchema,
  DemographicInsertSchema,
  DemographicSchema,
  DiagnosisSchema,
  EmotionalCueInsertSchema,
  ExaminationIdSchema,
  ExaminationSchema,
  FactInsertSchema,
  MaskInsertSchema,
  MaskSchema,
  PatientInsertSchema,
  PatientSchema,
  StudentSchema,
} from './db/zod';
import { BLOCKS, LEVELS, MODES, SEXES, VOICES } from './enums';
import {
  BandSchema,
  BirthDateSchema,
  DifficultySchema,
  DemographicsSchema,
  DomainScoreSchema,
  EligibilitySchema,
  EmotionalStateSchema,
  FindingSchema,
  HintSchema,
  IsoDateTimeSchema,
  PatientCodeSchema,
  PatientConsistencyFlagSchema,
  ProfileScoreSchema,
  ReportMatchSchema,
  StateLogEntrySchema,
  TranscriptEntrySchema,
  TurnToneSchema,
  StudentReportSchema,
  UuidSchema,
} from './json';
import { SessionRecordSchema } from './session';

/**
 * HTTP contract between web and server. All routes live under `/api`.
 * The OpenAPI document is generated from these schemas with @hono/zod-openapi.
 *
 * POST /api/students/identify        IdentifyRequest      -> Student
 * POST /api/sessions                 StartSessionRequest  -> StartSessionResponse
 * POST /api/sessions/:id/transcript  SessionRecord        -> 202 (report null: grading of the transcript starts early)
 * POST /api/sessions/:id/finish      SessionRecord        -> 202
 * GET  /api/sessions/:id/feedback    -                    -> StudentFeedback (202 while grading)
 * GET  /api/examinations             -                    -> ExaminationOption[]
 * POST /api/sessions/:id/examinations RequestExamination  -> ExamResult (400 unknown examination, 404 unknown session, 409 budget exhausted or session ended)
 * GET  /api/history?studentId=       -                    -> HistoryItem[]
 * GET  /api/scoreboard?period=&studentId= -              -> ScoreboardRow[]
 * GET  /api/admin/sessions           admin password       -> Session[] with GradeReport
 * GET  /api/creator/...              patient creator CRUD on diagnoses, cases, masks
 */
export const IdentifyRequestSchema = z.object({
  displayName: z.string().trim().min(1),
  birthDate: BirthDateSchema,
});
export type IdentifyRequest = z.infer<typeof IdentifyRequestSchema>;

export const IdentifyResponseSchema = StudentSchema;

/** What GET /api/students/:id returns: no birth date. */
export const StudentProfileSchema = StudentSchema.pick({ id: true, displayName: true, role: true });
export type StudentProfile = z.infer<typeof StudentProfileSchema>;

export const StartSessionRequestSchema = z.object({
  studentId: UuidSchema,
  block: z.enum(BLOCKS),
  level: z.enum(LEVELS),
  mode: z.enum(MODES),
  /** Starts exactly this patient. The block then comes from the patient's case. The session never counts for the scoreboard. */
  code: PatientCodeSchema.optional(),
});
export type StartSessionRequest = z.infer<typeof StartSessionRequestSchema>;

export const StartSessionResponseSchema = z.object({
  sessionId: UuidSchema,
  /** The block of the patient's case. It differs from the request when a code started the session. */
  block: z.enum(BLOCKS),
  ephemeralKey: z.string(),
  model: z.string(),
  voice: z.enum(VOICES),
  /** Picks the character model in the 3D room. */
  sex: z.enum(SEXES),
  instructions: z.string(),
  startState: EmotionalStateSchema,
  openingLine: z.string(),
  timeLimitSec: z.number().int().positive(),
  briefing: z.object({
    station: z.string(),
    task: z.string(),
  }),
});
export type StartSessionResponse = z.infer<typeof StartSessionResponseSchema>;

/** A catalogue entry as the student sees it before the request: no normal values and no case data. */
export const ExaminationOptionSchema = ExaminationSchema.pick({ id: true, name: true, category: true, cost: true });
export type ExaminationOption = z.infer<typeof ExaminationOptionSchema>;

export const RequestExaminationSchema = z.object({
  examinationId: ExaminationIdSchema,
  /** Seconds since the consultation went live, as the client's timer shows it. For display only. */
  at: z.number().int().min(0).max(7200).optional(),
});
export type RequestExamination = z.infer<typeof RequestExaminationSchema>;

/** The result of one requested examination. A repeated request returns the stored result and costs nothing. */
export const ExamResultSchema = z.object({
  examinationId: ExaminationIdSchema,
  name: z.string(),
  result: z.string(),
  /** Examination points left after this request. */
  remaining: z.number().int().nonnegative(),
});
export type ExamResult = z.infer<typeof ExamResultSchema>;

/** The body of a 409 response when the examination costs more than the points left. */
export const EXAM_BUDGET_EXHAUSTED = 'budget_exhausted';

export const FinishSessionRequestSchema = SessionRecordSchema;
export type FinishSessionRequest = z.infer<typeof FinishSessionRequestSchema>;

/** What the student sees: bands, never numeric scores; only flags that affected them. */
/** The session context the feedback screen shows next to the grade: the case file, the emotion timeline and the reasoning comparison. */
export const FeedbackContextSchema = z.object({
  stationTitle: z.string(),
  block: z.enum(BLOCKS),
  level: z.enum(LEVELS),
  mode: z.enum(MODES),
  patient: DemographicsSchema.pick({ name: true, age: true, sex: true, job: true }),
  facts: z.array(z.object({ id: UuidSchema, topic: z.string(), redFlag: z.boolean(), present: z.boolean() })),
  stateLog: z.array(StateLogEntrySchema),
  /** The consultation as it was said, for the transcript viewer. */
  transcript: z.array(TranscriptEntrySchema),
  report: StudentReportSchema.nullable(),
  expected: z.object({
    workingDiagnosis: z.string(),
    differentials: z.array(z.string()),
    nextSteps: z.array(z.string()),
  }),
  /** The examinations the student requested, in order. `indicated` marks the ones a good clinician would order. */
  examinations: z.array(
    z.object({
      examinationId: ExaminationIdSchema,
      name: z.string(),
      result: z.string(),
      indicated: z.boolean(),
      at: z.number().int().nonnegative(),
    }),
  ),
  /** Names of the indicated examinations the student did not request. */
  missedIndicated: z.array(z.string()),
});
export type FeedbackContext = z.infer<typeof FeedbackContextSchema>;

export const StudentFeedbackSchema = z.object({
  sessionId: UuidSchema,
  overallBand: BandSchema,
  /** Each domain with its 0 to 10 score and the band that score falls in. */
  domains: z.array(DomainScoreSchema.extend({ band: BandSchema })),
  /** The 0 to 10 score of the global domain; its band is `overallBand`. */
  overallScore: z.number().int().min(0).max(10),
  findings: z.array(FindingSchema),
  patientConsistency: z.array(PatientConsistencyFlagSchema),
  hints: z.array(HintSchema),
  teacherFeedback: z.string(),
  strengths: z.array(z.string()),
  improvements: z.array(z.string()),
  context: FeedbackContextSchema,
  /** The skill profile behind the four domain scores, shown on the radar. */
  profile: z.array(ProfileScoreSchema),
  /** The tone of each student turn, for the timeline markers and the transcript highlights. */
  tones: z.array(TurnToneSchema),
  /** What the report covered of the expected result. Null when no report was submitted. */
  reportMatch: ReportMatchSchema.nullable(),
});
export type StudentFeedback = z.infer<typeof StudentFeedbackSchema>;

export const HistoryItemSchema = z.object({
  sessionId: UuidSchema,
  block: z.enum(BLOCKS),
  level: z.enum(LEVELS),
  mode: z.enum(MODES),
  /** The case title the student saw on the feedback page. */
  title: z.string(),
  endedAt: IsoDateTimeSchema.nullable(),
  overallBand: BandSchema.nullable(),
  /** Domain scores 0 to 10 and the overall score weighted with `OVERALL_WEIGHTS`. Null until graded. */
  scores: z.object({ history: z.number(), communication: z.number(), empathy: z.number(), reasoning: z.number(), overall: z.number() }).nullable(),
  /** True for the generated rows of the demo account. Their feedback link opens the demo feedback page. */
  demo: z.boolean().optional(),
});
export type HistoryItem = z.infer<typeof HistoryItemSchema>;

export const SCOREBOARD_PERIODS = ['week', 'month', 'all'] as const;
export type ScoreboardPeriod = (typeof SCOREBOARD_PERIODS)[number];

/** One student on the scoreboard: graded test sessions only, see `countsForScoreboard`. No student id, so a row cannot be used to act as that student. */
export const ScoreboardRowSchema = z.object({
  rank: z.number().int().positive(),
  /** First name and the initial of the last name. */
  name: z.string(),
  /** True for the student named in `studentId`. */
  isYou: z.boolean(),
  tests: z.number().int().positive(),
  /** Mean domain score over the period, 0 to 10. */
  scores: z.object({ history: z.number(), communication: z.number(), empathy: z.number(), reasoning: z.number() }),
  /** Weighted with `OVERALL_WEIGHTS`. */
  overall: z.number(),
});
export type ScoreboardRow = z.infer<typeof ScoreboardRowSchema>;

/**
 * Patient creator. Every route needs the header `X-Student-Id` of a student with the `creator` role.
 *
 * GET    /api/students/:id              -                      -> StudentProfile (refreshes the role)
 * GET    /api/creator/board             -                      -> CreatorBoard
 * POST   /api/creator/demographics      NewDemographic         -> Demographic
 * POST   /api/creator/masks             NewMask                -> Mask
 * POST   /api/creator/patients          NewPatient             -> Patient (422 when the demographic does not meet the case eligibility)
 * PATCH  /api/creator/patients/:id      NewPatient             -> Patient (the code never changes)
 * DELETE /api/creator/patients/:id      -                      -> 204
 * POST   /api/students/guest            -                      -> Student (anonymous, for a shared patient link; no header)
 * POST   /api/creator/cases/draft       CaseDraftRequest       -> CaseDraftResponse
 * POST   /api/creator/cases             CaseDraft              -> CreatorCase
 */
export const CREATOR_HEADER = 'X-Student-Id';

export const NewDemographicSchema = DemographicInsertSchema.omit({ id: true });
export type NewDemographic = z.infer<typeof NewDemographicSchema>;

export const NewMaskSchema = MaskInsertSchema.omit({ id: true, speechSpeed: true });
export type NewMask = z.infer<typeof NewMaskSchema>;

export const NewPatientSchema = PatientInsertSchema.pick({ demographicId: true, caseId: true, maskId: true });
export type NewPatient = z.infer<typeof NewPatientSchema>;

export const CreatorCaseSchema = CaseSchema.pick({ id: true, title: true, difficulty: true, eligibility: true, primaryDiagnosisId: true }).extend({
  block: z.enum(BLOCKS),
  diagnosisName: z.string(),
});
export type CreatorCase = z.infer<typeof CreatorCaseSchema>;

export const CreatorBoardSchema = z.object({
  demographics: z.array(DemographicSchema),
  cases: z.array(CreatorCaseSchema),
  masks: z.array(MaskSchema),
  patients: z.array(PatientSchema),
  diagnoses: z.array(DiagnosisSchema.pick({ id: true, name: true, block: true })),
});
export type CreatorBoard = z.infer<typeof CreatorBoardSchema>;

/** What the teacher enters before the model drafts the rest of the case. */
export const CaseDraftRequestSchema = z.object({
  diagnosisId: UuidSchema,
  brief: z.string().trim().min(10).max(3000),
  difficulty: DifficultySchema,
  eligibility: EligibilitySchema,
});
export type CaseDraftRequest = z.infer<typeof CaseDraftRequestSchema>;

/** A complete case without ids. The model drafts it, the teacher edits it, the server stores it. */
export const CaseDraftSchema = CaseInsertSchema.omit({ id: true, reviewedBy: true }).extend({
  facts: z.array(FactInsertSchema.omit({ id: true, caseId: true })).min(1),
  emotionalCues: z.array(EmotionalCueInsertSchema.omit({ id: true, caseId: true })),
});
export type CaseDraft = z.infer<typeof CaseDraftSchema>;

/** The draft plus the model's view of who can have the condition, which the teacher may apply. */
export const CaseDraftResponseSchema = z.object({
  draft: CaseDraftSchema,
  suggestedEligibility: EligibilitySchema,
});
export type CaseDraftResponse = z.infer<typeof CaseDraftResponseSchema>;
