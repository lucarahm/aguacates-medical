import { Hono } from 'hono';
import { z } from 'zod';

import { isDemoStudent, SCOREBOARD_PERIODS } from '@aguacate/shared';

import { getStudent, listHistory, listScoreboard, type Db } from '../db';
import { getDb } from '../db/instance';
import { demoHistory, demoScoreboard } from './demo';

const ScoreboardQuerySchema = z.object({
  period: z.enum(SCOREBOARD_PERIODS).default('week'),
  studentId: z.string().optional(),
});

const isDemo = (db: Db, studentId: string | undefined) => {
  const student = studentId ? getStudent(db, studentId) : undefined;
  return student ? isDemoStudent(student) : false;
};

/** GET /api/history lists the finished sessions of one student, newest first. GET /api/scoreboard ranks students by their graded test sessions. `studentId` only marks the caller's own row. The demo account always gets the generated data from `demo.ts`, never real sessions. */
export const createHistoryRoutes = (resolve: () => Db) =>
  new Hono()
    .get('/history', (c) => {
      const studentId = c.req.query('studentId');
      if (!studentId) {
        return c.json({ error: 'studentId is required' }, 400);
      }
      const db = resolve();
      return c.json(isDemo(db, studentId) ? demoHistory() : listHistory(db, studentId), 200);
    })
    .get('/scoreboard', (c) => {
      const parsed = ScoreboardQuerySchema.safeParse(c.req.query());
      if (!parsed.success) {
        return c.json({ error: 'invalid request', issues: parsed.error.issues.slice(0, 5) }, 400);
      }
      const db = resolve();
      const { period, studentId } = parsed.data;
      return c.json(isDemo(db, studentId) ? demoScoreboard(period) : listScoreboard(db, period, studentId), 200);
    });

export const historyRoutes = createHistoryRoutes(getDb);
