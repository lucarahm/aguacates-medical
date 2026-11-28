import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { createMiddleware } from 'hono/factory';

import {
  CaseDraftRequestSchema,
  CaseDraftSchema,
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
  type NewPatient,
  type Student,
} from '@aguacate/shared';
import { tables } from '@aguacate/shared/db';

import { getStudent, type Db } from '../db';
import { getDb } from '../db/instance';
import { env } from '../env';
import { LlmError } from '../grader/openai';
import { freeCode } from '../patient/code';
import { listDemographics, listMasks, listPatients } from '../patient/loader';
import { buildDraftPrompt, completeDraft, DraftError, openAiDrafter, saveCase, type Drafter } from './draft';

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

/** The three parts exist and the demographic meets the case eligibility. */
const checkCombination = (db: Db, { demographicId, caseId, maskId }: NewPatient): { ok: true } | { error: string; status: 404 | 422 } => {
  const person = db.select().from(demographics).where(eq(demographics.id, demographicId)).get();
  const item = db.select().from(cases).where(eq(cases.id, caseId)).get();
  const mask = db.select().from(masks).where(eq(masks.id, maskId)).get();
  if (!person || !item || !mask) {
    return { error: 'demographic, case or personality not found', status: 404 };
  }
  if (!isEligible(item.eligibility, person)) {
    return { error: `${person.name} does not meet the eligibility of "${item.title}"`, status: 422 };
  }
  return { ok: true };
};

/** Creator routes on an injected database. Each call reads the role from the database, never from the client. */
export const createCreatorRoutes = (resolve: () => Db, drafter: () => Drafter | null) => {
  const requireCreator = createMiddleware<{ Variables: { creator: Student } }>(async (c, next) => {
    const id = c.req.header(CREATOR_HEADER);
    const student = id ? getStudent(resolve(), id) : undefined;
    if (!student) {
      return c.json({ error: 'unknown student' }, 401);
    }
    if (student.role !== 'creator') {
      return c.json({ error: 'the creator role is required' }, 403);
    }
    c.set('creator', student);
    return next();
  });

  return new Hono<{ Variables: { creator: Student } }>()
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
      const checked = checkCombination(db, parsed.data);
      if ('error' in checked) {
        return c.json({ error: checked.error }, checked.status);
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
    .post('/creator/cases/draft', async (c) => {
      const parsed = CaseDraftRequestSchema.safeParse(await c.req.json().catch(() => null));
      if (!parsed.success) {
        return c.json(invalid(parsed.error.issues), 400);
      }
      const draft = drafter();
      if (!draft) {
        return c.json({ error: 'drafting needs OPENAI_API_KEY on the server' }, 503);
      }
      const prompt = buildDraftPrompt(resolve(), parsed.data);
      if (!prompt) {
        return c.json({ error: 'diagnosis not found' }, 404);
      }
      try {
        const model = await draft({ system: prompt.system, user: prompt.user });
        return c.json(completeDraft(parsed.data, prompt.diagnosis, new Set(prompt.features.map((f) => f.id)), model), 200);
      } catch (error) {
        return c.json({ error: error instanceof LlmError ? error.message : 'the draft failed' }, 502);
      }
    })
    .post('/creator/cases', async (c) => {
      const parsed = CaseDraftSchema.safeParse(await c.req.json().catch(() => null));
      if (!parsed.success) {
        return c.json(invalid(parsed.error.issues), 400);
      }
      const db = resolve();
      try {
        const id = saveCase(db, parsed.data, c.get('creator').displayName);
        const item = loadBoard(db).cases.find((x) => x.id === id);
        return c.json(item, 201);
      } catch (error) {
        if (error instanceof DraftError) {
          return c.json({ error: error.message }, 422);
        }
        throw error;
      }
    })
    .patch('/creator/patients/:id', async (c) => {
      const parsed = NewPatientSchema.safeParse(await c.req.json().catch(() => null));
      if (!parsed.success) {
        return c.json(invalid(parsed.error.issues), 400);
      }
      const db = resolve();
      const id = c.req.param('id');
      const current = db.select().from(patients).where(eq(patients.id, id)).get();
      if (!current) {
        return c.json({ error: 'patient not found' }, 404);
      }
      const checked = checkCombination(db, parsed.data);
      if ('error' in checked) {
        return c.json({ error: checked.error }, checked.status);
      }
      const { demographicId, caseId, maskId } = parsed.data;
      const other = listPatients(db).find((p) => p.id !== id && p.demographicId === demographicId && p.caseId === caseId && p.maskId === maskId);
      if (other) {
        return c.json({ error: `this combination already exists as patient ${other.code}` }, 409);
      }
      const unchanged = current.demographicId === demographicId && current.caseId === caseId && current.maskId === maskId;
      const code = unchanged ? current.code : freeCode(db, demographicId, caseId, maskId);
      db.update(patients).set({ demographicId, caseId, maskId, code }).where(eq(patients.id, id)).run();
      return c.json(PatientSchema.parse({ ...current, demographicId, caseId, maskId, code }), 200);
    })
    .delete('/creator/patients/:id', (c) => {
      resolve()
        .delete(patients)
        .where(eq(patients.id, c.req.param('id')))
        .run();
      return c.body(null, 204);
    });
};

export const creatorRoutes = createCreatorRoutes(getDb, () =>
  env.OPENAI_API_KEY ? openAiDrafter({ apiKey: env.OPENAI_API_KEY, model: env.GRADER_MODEL }) : null,
);
