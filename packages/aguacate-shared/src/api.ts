import { z } from 'zod';

import { BlockSchema } from './case';
import { EmotionalStateSchema } from './emotion';
import { LevelSchema, ModeSchema, SessionRecordSchema } from './session';

/**
 * HTTP contract between web and server. All routes live under `/api`.
 *
 * POST /api/sessions                 StartSessionRequest  -> StartSessionResponse
 * POST /api/sessions/:id/finish      SessionRecord        -> { gradeUrl }
 * GET  /api/sessions/:id/feedback    -                    -> StudentFeedback (202 while grading)
 * GET  /api/history?studentId=       -                    -> HistoryItem[]
 * GET  /api/admin/sessions           admin password       -> admin list with GradeReport
 * GET  /api/creator/cases            -                    -> Case[]
 * PUT  /api/creator/cases/:id        Case                 -> Case
 * GET  /api/creator/masks            -                    -> Mask[]
 * PUT  /api/creator/masks/:id        Mask                 -> Mask
 */
export const StartSessionRequestSchema = z.object({
  studentId: z.string().min(1),
  block: BlockSchema,
  level: LevelSchema,
  mode: ModeSchema,
});

export type StartSessionRequest = z.infer<typeof StartSessionRequestSchema>;

/** The server picks case and mask, builds the patient instructions and mints the ephemeral key. */
export const StartSessionResponseSchema = z.object({
  sessionId: z.string(),
  ephemeralKey: z.string(),
  model: z.string(),
  voice: z.string(),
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

export const HistoryItemSchema = z.object({
  sessionId: z.string(),
  block: BlockSchema,
  level: LevelSchema,
  mode: ModeSchema,
  endedAt: z.iso.datetime(),
  overall: z.enum(['fail', 'borderline', 'pass']).nullable(),
});

export type HistoryItem = z.infer<typeof HistoryItemSchema>;
