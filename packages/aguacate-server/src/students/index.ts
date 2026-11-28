import { Hono } from 'hono';

import { IdentifyRequestSchema } from '@aguacate/shared';

import { identifyStudent, type Db } from '../db';
import { getDb } from '../db/instance';

/** POST /api/students/identify: finds or creates a student by name and birth date. */
export const createStudentRoutes = (resolve: () => Db) =>
  new Hono().post('/students/identify', async (c) => {
    const parsed = IdentifyRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: 'invalid request', issues: parsed.error.issues.slice(0, 5) }, 400);
    }
    return c.json(identifyStudent(resolve(), parsed.data), 200);
  });

export const studentRoutes = createStudentRoutes(getDb);
