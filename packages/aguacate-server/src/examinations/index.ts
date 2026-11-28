import { eq } from 'drizzle-orm';
import { Hono } from 'hono';

import {
  EXAM_BUDGET,
  EXAM_BUDGET_EXHAUSTED,
  ExaminationOptionSchema,
  ExaminationSchema,
  ExamResultSchema,
  RequestExaminationSchema,
  type Examination,
  type ExaminationOption,
  type Session,
} from '@aguacate/shared';
import { tables } from '@aguacate/shared/db';

import { getSession, type Db } from '../db';
import { getDb } from '../db/instance';

const { examinations, sessions } = tables;

export const listExaminations = (db: Db): Examination[] =>
  db
    .select()
    .from(examinations)
    .all()
    .map((row) => ExaminationSchema.parse(row));

/** Catalogue names by examination id, for the feedback context and the grader. */
export const examinationNames = (db: Db): Record<string, string> => Object.fromEntries(listExaminations(db).map((e) => [e.id, e.name]));

/** The result the student sees: the case finding, or the catalogue normal value for the sex of the patient. */
export const examinationResult = (session: Session, exam: Examination): string => {
  const finding = session.caseSnapshot.examFindings.find((f) => f.examinationId === exam.id);
  return finding?.result ?? (session.caseSnapshot.demographics.sex === 'female' ? exam.normalFemale : exam.normalMale);
};

const ended = (session: Session) => session.status !== 'started' || session.endedAt !== null;

const secondsSince = (iso: string | null) => (iso ? Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000)) : 0);

/** GET /api/examinations and POST /api/sessions/:id/examinations. Results never leave the server before the request. */
export const createExaminationRoutes = (resolve: () => Db) =>
  new Hono()
    .get('/examinations', (c) => {
      const options: ExaminationOption[] = listExaminations(resolve()).map((e) => ExaminationOptionSchema.parse(e));
      return c.json(options, 200);
    })
    .post('/sessions/:id/examinations', async (c) => {
      const db = resolve();
      const parsed = RequestExaminationSchema.safeParse(await c.req.json().catch(() => null));
      if (!parsed.success) {
        return c.json({ error: 'invalid request', issues: parsed.error.issues.slice(0, 5) }, 400);
      }
      const session = getSession(db, c.req.param('id'));
      if (!session) {
        return c.json({ error: 'session not found' }, 404);
      }
      const catalogue = listExaminations(db);
      const exam = catalogue.find((e) => e.id === parsed.data.examinationId);
      if (!exam) {
        return c.json({ error: 'unknown examination' }, 400);
      }
      if (ended(session)) {
        return c.json({ error: 'session has ended' }, 409);
      }
      const costOf = (id: string) => catalogue.find((e) => e.id === id)?.cost ?? 0;
      const spent = session.examinations.reduce((sum, entry) => sum + costOf(entry.examinationId), 0);
      const previous = session.examinations.find((entry) => entry.examinationId === exam.id);
      if (previous) {
        const remaining = Math.max(0, EXAM_BUDGET - spent);
        return c.json(ExamResultSchema.parse({ examinationId: exam.id, name: exam.name, result: previous.result, remaining }), 200);
      }
      if (exam.cost > EXAM_BUDGET - spent) {
        return c.json({ error: EXAM_BUDGET_EXHAUSTED }, 409);
      }
      const result = examinationResult(session, exam);
      db.update(sessions)
        .set({
          examinations: [
            ...session.examinations,
            { examinationId: exam.id, at: parsed.data.at ?? secondsSince(session.liveAt ?? session.startedAt), result },
          ],
        })
        .where(eq(sessions.id, session.id))
        .run();
      return c.json(ExamResultSchema.parse({ examinationId: exam.id, name: exam.name, result, remaining: EXAM_BUDGET - spent - exam.cost }), 200);
    });

export const examinationRoutes = createExaminationRoutes(getDb);
