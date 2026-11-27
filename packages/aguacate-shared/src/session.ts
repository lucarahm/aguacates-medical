import { z } from 'zod';

import { BlockSchema } from './case';
import { EmotionalStateSchema, MoodSchema } from './emotion';

export const LevelSchema = z.enum(['easy', 'medium', 'hard']);

export type Level = z.infer<typeof LevelSchema>;

export const ModeSchema = z.enum(['practice', 'test']);

export type Mode = z.infer<typeof ModeSchema>;

/** `score = 2 × case.difficulty + mask.difficulty`, see docs/architecture/patient-model.md. */
export const levelForScore = (score: number): Level => {
  if (score <= 4) {
    return 'easy';
  }
  if (score <= 6) {
    return 'medium';
  }
  return 'hard';
};

export const SessionPhaseSchema = z.enum(['briefing', 'connecting', 'entering', 'live', 'closing', 'report', 'grading', 'feedback', 'walkout']);

export type SessionPhase = z.infer<typeof SessionPhaseSchema>;

/** Milliseconds since the session went live. */
const at = z.number().int().nonnegative();

export const TranscriptEntrySchema = z.object({
  at,
  speaker: z.enum(['student', 'patient']),
  text: z.string(),
});

export type TranscriptEntry = z.infer<typeof TranscriptEntrySchema>;

export const StateLogEntrySchema = z.object({
  at,
  state: EmotionalStateSchema,
  mood: MoodSchema,
});

export type StateLogEntry = z.infer<typeof StateLogEntrySchema>;

/** One latency sample: end of student speech to first patient audio. */
export const LatencySampleSchema = z.object({
  at,
  ms: z.number().nonnegative(),
});

export type LatencySample = z.infer<typeof LatencySampleSchema>;

export const StudentReportSchema = z.object({
  workingDiagnosis: z.string(),
  differentials: z.array(z.string()),
  nextSteps: z.array(z.string()),
});

export type StudentReport = z.infer<typeof StudentReportSchema>;

export const SessionRecordSchema = z.object({
  id: z.string(),
  studentId: z.string(),
  caseId: z.string(),
  maskId: z.string(),
  block: BlockSchema,
  level: LevelSchema,
  mode: ModeSchema,
  startedAt: z.iso.datetime(),
  endedAt: z.iso.datetime(),
  endReason: z.enum(['student', 'timeout', 'walkout']),
  transcript: z.array(TranscriptEntrySchema),
  stateLog: z.array(StateLogEntrySchema),
  latency: z.array(LatencySampleSchema),
  report: StudentReportSchema.nullable(),
});

export type SessionRecord = z.infer<typeof SessionRecordSchema>;
