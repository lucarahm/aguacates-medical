import { Hono } from 'hono';

import { FinishSessionRequestSchema, SessionRecordSchema, type Session } from '@aguacate/shared';

import { finishSession, getGradeReport, getSession } from '../db';
import { getDb } from '../db/instance';
import { env } from '../env';
import { examinationNames } from '../examinations';
import { toStudentFeedback } from './bands';
import { GradeError, gradeSession, labelTranscript, type TranscriptStage } from './grade';
import { createFeedbackLabRoutes } from './lab';
import { SpendGuard } from './openai';
import { gradingInFlight, startEarlyLabels, startGrading, type GradeDeps } from './runner';

/** Builds the routes on top of injected dependencies, so tests run with an in-memory database and no model. */
export const createGradeRoutes = (resolve: () => GradeDeps) =>
  new Hono()
    // The consultation ended and the report is not in yet: label the transcript while the student writes.
    .post('/sessions/:id/transcript', async (c) => {
      const deps = resolve();
      const id = c.req.param('id');
      const parsed = SessionRecordSchema.safeParse(await c.req.json().catch(() => null));
      if (!parsed.success) {
        return c.json({ error: 'invalid session record', issues: parsed.error.issues.slice(0, 5) }, 400);
      }
      if (parsed.data.sessionId !== id) {
        return c.json({ error: 'the session id in the body does not match the url' }, 400);
      }
      const session = getSession(deps.db, id);
      if (!session) {
        return c.json({ error: 'session not found' }, 404);
      }
      if (session.status !== 'started') {
        return c.json({ error: `session is already ${session.status}` }, 409);
      }
      const { transcript, stateLog, liveAt, endedAt, endReason } = parsed.data;
      if (!transcript.some((t) => t.speaker === 'student')) {
        return c.json({ status: 'skipped' }, 200);
      }
      const started = startEarlyLabels(deps, { ...session, transcript, stateLog, liveAt, endedAt, endReason, report: null });
      return c.json({ status: started ? 'labelling' : 'already labelling' }, 202);
    })
    .post('/sessions/:id/finish', async (c) => {
      const deps = resolve();
      const id = c.req.param('id');
      const parsed = FinishSessionRequestSchema.safeParse(await c.req.json().catch(() => null));
      if (!parsed.success) {
        return c.json({ error: 'invalid session record', issues: parsed.error.issues.slice(0, 5) }, 400);
      }
      if (parsed.data.sessionId !== id) {
        return c.json({ error: 'the session id in the body does not match the url' }, 400);
      }
      const session = getSession(deps.db, id);
      if (!session) {
        return c.json({ error: 'session not found' }, 404);
      }
      if (session.status !== 'started') {
        return c.json({ error: `session is already ${session.status}` }, 409);
      }
      finishSession(deps.db, parsed.data);
      void startGrading(deps, id);
      return c.json({ status: 'grading' }, 202);
    })
    .get('/sessions/:id/feedback', (c) => {
      const deps = resolve();
      const id = c.req.param('id');
      const session = getSession(deps.db, id);
      if (!session) {
        return c.json({ error: 'session not found' }, 404);
      }
      switch (session.status) {
        case 'started':
          return c.json({ error: 'session is not finished' }, 409);
        case 'finished':
          // a grade lost to a server restart resumes here; a running one is not started twice
          if (!gradingInFlight(id)) {
            void startGrading(deps, id);
          }
          return c.json({ status: 'grading' }, 202);
        case 'failed':
          return c.json({ status: 'failed', error: 'grading failed' }, 500);
        case 'graded': {
          const grade = getGradeReport(deps.db, id);
          if (!grade) {
            return c.json({ status: 'failed', error: 'grade missing' }, 500);
          }
          return c.json(toStudentFeedback(grade, session, examinationNames(deps.db)), 200);
        }
      }
    });

let defaults: GradeDeps | undefined;

/** The production grader setup: one spend guard for the whole server process, with the limit from GRADER_MAX_SPEND_USD. The feedback lab reuses it for live grades. */
export const defaultDeps = (): GradeDeps => {
  defaults ??= {
    db: getDb(),
    model: env.GRADER_MODEL,
    log: (line) => console.log(line),
    ...(() => {
      const guard = new SpendGuard(env.GRADER_MAX_SPEND_USD);
      const llm = () => {
        if (!env.OPENAI_API_KEY) {
          throw new GradeError('OPENAI_API_KEY is not set');
        }
        return { apiKey: env.OPENAI_API_KEY, model: env.GRADER_MODEL };
      };
      return {
        grade: async (session: Session, early?: Promise<TranscriptStage>) =>
          gradeSession({ session, guard, llm: llm(), early, examNames: examinationNames(getDb()) }),
        labelTranscript: async (session: Session) => labelTranscript({ session, guard, llm: llm() }),
      };
    })(),
  };
  return defaults;
};

export const gradeRoutes = createGradeRoutes(defaultDeps);

/** Development only, mounted by the server when NODE_ENV is not production. See `lab.ts`. */
export const feedbackLabRoutes = createFeedbackLabRoutes(() => ({ db: getDb(), live: defaultDeps, log: (line) => console.log(line) }));
