import { z } from 'zod';

import { END_REASONS } from './enums';
import { IsoDateTimeSchema, StateLogEntrySchema, StudentReportSchema, TranscriptEntrySchema, UuidSchema } from './json';

export const SessionPhaseSchema = z.enum(['briefing', 'connecting', 'entering', 'live', 'closing', 'report', 'grading', 'feedback', 'walkout']);
export type SessionPhase = z.infer<typeof SessionPhaseSchema>;

/** What the client holds in memory and sends once at the end of a session. */
export const SessionRecordSchema = z.object({
  sessionId: UuidSchema,
  liveAt: IsoDateTimeSchema.nullable(),
  endedAt: IsoDateTimeSchema,
  endReason: z.enum(END_REASONS),
  transcript: z.array(TranscriptEntrySchema),
  stateLog: z.array(StateLogEntrySchema),
  report: StudentReportSchema.nullable(),
});
export type SessionRecord = z.infer<typeof SessionRecordSchema>;
