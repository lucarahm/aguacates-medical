import { Hono } from 'hono';

import { IdentifyRequestSchema, StudentProfileSchema } from '@aguacate/shared';

import { createGuest, getStudent, identifyStudent, listDiagnosisNames, type Db } from '../db';
import { getDb } from '../db/instance';

/**
 * POST /api/students/identify finds or creates a student by name and birth date. GET /api/students/:id returns the current role.
 * GET /api/diagnoses/names returns the catalogue names that the report form suggests as differentials.
 */
export const createStudentRoutes = (resolve: () => Db) =>
  new Hono()
    .post('/students/identify', async (c) => {
      const parsed = IdentifyRequestSchema.safeParse(await c.req.json().catch(() => null));
      if (!parsed.success) {
        return c.json({ error: 'invalid request', issues: parsed.error.issues.slice(0, 5) }, 400);
      }
      return c.json(identifyStudent(resolve(), parsed.data), 200);
    })
    .post('/students/guest', (c) => c.json(createGuest(resolve()), 201))
    .get('/students/:id', (c) => {
      const student = getStudent(resolve(), c.req.param('id'));
      return student ? c.json(StudentProfileSchema.parse(student), 200) : c.json({ error: 'student not found' }, 404);
    })
    .get('/diagnoses/names', (c) => c.json(listDiagnosisNames(resolve()), 200));

export const studentRoutes = createStudentRoutes(getDb);
