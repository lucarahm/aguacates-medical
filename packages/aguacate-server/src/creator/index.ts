import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { createMiddleware } from 'hono/factory';

import {
  CREATOR_HEADER,
  CreatorBoardSchema,
  DemographicSchema,
  isEligible,
  MaskSchema,
  NewDemographicSchema,
  NewMaskSchema,
  NewPatientSchema,
  PatientSchema,
  type CreatorBoard,
} from '@aguacate/shared';
import { tables } from '@aguacate/shared/db';

import { getStudent, type Db } from '../db';
import { getDb } from '../db/instance';
import { freeCode } from '../patient/code';
import { listDemographics, listMasks, listPatients } from '../patient/loader';

const { cases, demographics, diagnoses, masks, patients } = tables;

const invalid = (issues: { message: string; path: PropertyKey[] }[]) => ({ error: 'invalid request', issues: issues.slice(0, 5) });

export const loadBoard = (db: Db): CreatorBoard =>
  CreatorBoardSchema.parse({
    demographics: listDemographics(db),
    cases: db
      .select({ item: cases, block: diagnoses.block, diagnosisName: diagnoses.name })
      .from(cases)
      .innerJoin(diagnoses, eq(diagnoses.id, cases.primaryDiagnosisId))
      .all()
      .map(({ item, block, diagnosisName }) => Object.assign(item, { block, diagnosisName })),
    masks: listMasks(db),
    patients: listPatients(db),
    diagnoses: db.select({ id: diagnoses.id, name: diagnoses.name, block: diagnoses.block }).from(diagnoses).all(),
  });

/** Creator routes on an injected database. Each call reads the role from the database, never from the client. */
export const createCreatorRoutes = (resolve: () => Db) => {
  const requireCreator = createMiddleware(async (c, next) => {
    const id = c.req.header(CREATOR_HEADER);
    const student = id ? getStudent(resolve(), id) : undefined;
    if (!student) {
      return c.json({ error: 'unknown student' }, 401);
    }
    if (student.role !== 'creator') {
      return c.json({ error: 'the creator role is required' }, 403);
    }
    return next();
  });

  return new Hono()
    .use('/creator/*', requireCreator)
    .get('/creator/board', (c) => c.json(loadBoard(resolve()), 200))
    .post('/creator/demographics', async (c) => {
      const parsed = NewDemographicSchema.safeParse(await c.req.json().catch(() => null));
      if (!parsed.success) {
        return c.json(invalid(parsed.error.issues), 400);
      }
      const row = { ...parsed.data, id: crypto.randomUUID() };
      resolve().insert(demographics).values(row).run();
      return c.json(DemographicSchema.parse({ voice: null, ...row }), 201);
    })
    .post('/creator/masks', async (c) => {
      const parsed = NewMaskSchema.safeParse(await c.req.json().catch(() => null));
      if (!parsed.success) {
        return c.json(invalid(parsed.error.issues), 400);
      }
      const row = { ...parsed.data, id: crypto.randomUUID() };
      const db = resolve();
      db.insert(masks).values(row).run();
      return c.json(MaskSchema.parse(db.select().from(masks).where(eq(masks.id, row.id)).get()), 201);
    })
    .post('/creator/patients', async (c) => {
      const parsed = NewPatientSchema.safeParse(await c.req.json().catch(() => null));
      if (!parsed.success) {
        return c.json(invalid(parsed.error.issues), 400);
      }
      const { demographicId, caseId, maskId } = parsed.data;
      const db = resolve();
      const person = db.select().from(demographics).where(eq(demographics.id, demographicId)).get();
      const item = db.select().from(cases).where(eq(cases.id, caseId)).get();
      const mask = db.select().from(masks).where(eq(masks.id, maskId)).get();
      if (!person || !item || !mask) {
        return c.json({ error: 'demographic, case or personality not found' }, 404);
      }
      if (!isEligible(item.eligibility, person)) {
        return c.json({ error: `${person.name} does not meet the eligibility of "${item.title}"` }, 422);
      }
      const existing = listPatients(db).find((p) => p.demographicId === demographicId && p.caseId === caseId && p.maskId === maskId);
      if (existing) {
        return c.json(existing, 200);
      }
      const row = {
        id: crypto.randomUUID(),
        demographicId,
        caseId,
        maskId,
        code: freeCode(db, demographicId, caseId, maskId),
        createdAt: new Date().toISOString(),
      };
      db.insert(patients).values(row).run();
      return c.json(PatientSchema.parse(row), 201);
    })
    .delete('/creator/patients/:id', (c) => {
      resolve()
        .delete(patients)
        .where(eq(patients.id, c.req.param('id')))
        .run();
      return c.body(null, 204);
    });
};

export const creatorRoutes = createCreatorRoutes(getDb);
