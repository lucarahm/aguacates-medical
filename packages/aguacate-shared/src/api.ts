import { z } from 'zod';

import { StudentSchema } from './db/zod';
import { BLOCKS, LEVELS, MODES, VOICES } from './enums';
import {
  BandSchema,
  BirthDateSchema,
  DemographicsSchema,
  DomainScoreSchema,
  EmotionalStateSchema,
  FindingSchema,
  HintSchema,
  IsoDateTimeSchema,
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
 * GET  /api/history?studentId=       -                    -> HistoryItem[]
 * GET  /api/admin/sessions           admin password       -> Session[] with GradeReport
 * GET  /api/creator/...              patient creator CRUD on diagnoses, cases, masks
 */
export const IdentifyRequestSchema = z.object({
  displayName: z.string().trim().min(1),
  birthDate: BirthDateSchema,
});
export type IdentifyRequest = z.infer<typeof IdentifyRequestSchema>;

export const IdentifyResponseSchema = StudentSchema;

export const StartSessionRequestSchema = z.object({
  studentId: UuidSchema,
  block: z.enum(BLOCKS),
  level: z.enum(LEVELS),
  mode: z.enum(MODES),
});
export type StartSessionRequest = z.infer<typeof StartSessionRequestSchema>;

export const StartSessionResponseSchema = z.object({
  sessionId: UuidSchema,
  ephemeralKey: z.string(),
  model: z.string(),
  voice: z.enum(VOICES),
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
  endedAt: IsoDateTimeSchema.nullable(),
  overallBand: BandSchema.nullable(),
});
export type HistoryItem = z.infer<typeof HistoryItemSchema>;
