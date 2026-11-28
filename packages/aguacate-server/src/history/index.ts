import { Hono } from 'hono';
import { z } from 'zod';

import { SCOREBOARD_PERIODS } from '@aguacate/shared';

import { listScoreboard, type Db } from '../db';
import { getDb } from '../db/instance';

const ScoreboardQuerySchema = z.object({
  period: z.enum(SCOREBOARD_PERIODS).default('week'),
  studentId: z.string().optional(),
});

/** GET /api/scoreboard ranks students by their graded test sessions. `studentId` only marks the caller's own row. */
export const createHistoryRoutes = (resolve: () => Db) =>
  new Hono()
    // TODO: remove stub
    .get('/history', (c) => c.json([]))
    .get('/scoreboard', (c) => {
      const parsed = ScoreboardQuerySchema.safeParse(c.req.query());
      if (!parsed.success) {
        return c.json({ error: 'invalid request', issues: parsed.error.issues.slice(0, 5) }, 400);
      }
      return c.json(listScoreboard(resolve(), parsed.data.period, parsed.data.studentId), 200);
    });

export const historyRoutes = createHistoryRoutes(getDb);
