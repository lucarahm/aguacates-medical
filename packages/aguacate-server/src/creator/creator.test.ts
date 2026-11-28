import { describe, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { Hono } from 'hono';

import { CaseDraftResponseSchema, CREATOR_HEADER, CreatorBoardSchema, PatientSchema, type Eligibility } from '@aguacate/shared';
import { tables } from '@aguacate/shared/db';

import { identifyStudent, openDatabase } from '../db';
import { seedDatabase } from '../patient/seed';
import { createCreatorRoutes } from './index';

import type { ModelDraft } from './draft';

const fakeDraft = (featureId: string): ModelDraft => ({
  title: 'Patient with a sudden swollen calf',
  backstory: 'The patient came back from a long trip two days ago. Their partner noticed the swelling.',
  openingLine: 'My leg looks strange since yesterday.',
  challengeQuestions: ['Is it dangerous?'],
  hints: ['Ask about recent travel.'],
  facts: [
    {
      featureId,
      category: 'symptom',
      topic: 'calf',
      content: 'My left calf is swollen and tight.',
      present: true,
      tier: 'volunteer',
      redFlag: false,
      vagueAnswer: null,
    },
    {
      featureId: '00000000-0000-4000-8000-000000000000',
      category: 'symptom',
      topic: 'fever',
      content: 'No fever',
      present: false,
      tier: 'on_ask',
      redFlag: false,
      vagueAnswer: null,
    },
  ],
  emotionalCues: [{ statement: 'Could this kill me?', expectedResponse: 'Name the fear and explain the next steps.' }],
  suggestedEligibility: { sexes: ['female', 'male'], minAge: null, maxAge: null },
});

const setup = () => {
  const db = openDatabase(':memory:');
  const prompts: string[] = [];
  seedDatabase(db);
  const student = identifyStudent(db, { displayName: 'Anna Muster', birthDate: '07-03-2001' });
  const creator = identifyStudent(db, { displayName: 'Dr Weber', birthDate: '01-01-1980' });
  db.update(tables.students).set({ role: 'creator' }).where(eq(tables.students.id, creator.id)).run();
  const app = new Hono().route(
    '/api',
    createCreatorRoutes(
      () => db,
      () =>
        async ({ user }) => {
          prompts.push(user);
          const featureId = /^([0-9a-f-]{36}) \|/m.exec(user)?.[1] ?? null;
          return fakeDraft(featureId!);
        },
    ),
  );
  const call = (path: string, init: { method?: string; body?: unknown; as?: string } = {}) =>
    app.request(path, {
      method: init.method ?? 'GET',
      headers: { 'Content-Type': 'application/json', ...(init.as ? { [CREATOR_HEADER]: init.as } : {}) },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  return { db, call, student, creator, prompts };
};

const board = async (call: ReturnType<typeof setup>['call'], as: string) =>
  CreatorBoardSchema.parse(await (await call('/api/creator/board', { as })).json());

describe('creator routes', () => {
  test('need a student with the creator role', async () => {
    const { call, student } = setup();
    expect((await call('/api/creator/board')).status).toBe(401);
    expect((await call('/api/creator/board', { as: student.id })).status).toBe(403);
  });

  test('the board lists the seeded content', async () => {
    const { call, creator } = setup();
    const b = await board(call, creator.id);
    expect(b.demographics).toHaveLength(4);
    expect(b.cases).toHaveLength(3);
    expect(b.patients).toHaveLength(4);
    expect(b.patients.every((p) => /^\d{8}$/.test(p.code))).toBe(true);
  });

  test('a new demographic can be linked to an open case but not to a male-only case', async () => {
    const { call, creator } = setup();
    const res = await call('/api/creator/demographics', {
      method: 'POST',
      as: creator.id,
      body: { name: 'Sofia Rossi', age: 58, sex: 'female', job: 'nurse', country: 'IT', voice: 'manus_sister' },
    });
    expect(res.status).toBe(201);
    const sofia = (await res.json()) as { id: string };
    const b = await board(call, creator.id);
    const open = b.cases.find((c) => c.eligibility.sexes.includes('female'))!;
    const maleOnly = b.cases.find((c) => !c.eligibility.sexes.includes('female'))!;
    const maskId = b.masks[0]!.id;

    const refused = await call('/api/creator/patients', {
      method: 'POST',
      as: creator.id,
      body: { demographicId: sofia.id, caseId: maleOnly.id, maskId },
    });
    expect(refused.status).toBe(422);

    const made = await call('/api/creator/patients', { method: 'POST', as: creator.id, body: { demographicId: sofia.id, caseId: open.id, maskId } });
    expect(made.status).toBe(201);
    const patient = PatientSchema.parse(await made.json());

    const again = await call('/api/creator/patients', { method: 'POST', as: creator.id, body: { demographicId: sofia.id, caseId: open.id, maskId } });
    expect(again.status).toBe(200);
    expect(PatientSchema.parse(await again.json()).code).toBe(patient.code);

    expect((await call(`/api/creator/patients/${patient.id}`, { method: 'DELETE', as: creator.id })).status).toBe(204);
    expect((await board(call, creator.id)).patients).toHaveLength(4);
  });

  test('a demographic under the minimum age is refused', async () => {
    const { call, creator } = setup();
    const b = await board(call, creator.id);
    const item = b.cases.find((c) => c.eligibility.minAge !== null)!;
    const res = await call('/api/creator/demographics', {
      method: 'POST',
      as: creator.id,
      body: { name: 'Tim Young', age: 12, sex: 'male', job: 'pupil', country: 'DE' },
    });
    const tim = (await res.json()) as { id: string };
    const link = await call('/api/creator/patients', {
      method: 'POST',
      as: creator.id,
      body: { demographicId: tim.id, caseId: item.id, maskId: b.masks[0]!.id },
    });
    expect(link.status).toBe(422);
  });

  test('a new mask is stored with its defaults', async () => {
    const { call, creator } = setup();
    const res = await call('/api/creator/masks', {
      method: 'POST',
      as: creator.id,
      body: {
        name: 'Chatty optimist',
        difficulty: 1,
        tone: 'warm, upbeat',
        pace: 'quick',
        verbosity: 'verbose',
        quirks: ['jokes when nervous'],
        fears: [],
        startState: { anxiety: 3, trust: 6, frustration: 1, understanding: 5 },
        anxietySensitivity: 1,
        trustSensitivity: 1,
        frustrationSensitivity: 1,
        understandingSensitivity: 1,
        rapportThreshold: 5,
      },
    });
    expect(res.status).toBe(201);
    expect((await board(call, creator.id)).masks.map((m) => m.name)).toContain('Chatty optimist');
  });
});

describe('seed after creator edits', () => {
  test('a seed patient removed and drawn again does not break the next seed', async () => {
    const { db, call, creator } = setup();
    const [seeded] = (await board(call, creator.id)).patients;
    expect((await call(`/api/creator/patients/${seeded!.id}`, { method: 'DELETE', as: creator.id })).status).toBe(204);
    const again = await call('/api/creator/patients', {
      method: 'POST',
      as: creator.id,
      body: { demographicId: seeded!.demographicId, caseId: seeded!.caseId, maskId: seeded!.maskId },
    });
    expect(again.status).toBe(201);
    expect(() => seedDatabase(db)).not.toThrow();
    const after = (await board(call, creator.id)).patients;
    expect(after).toHaveLength(4);
    expect(after.find((p) => p.caseId === seeded!.caseId && p.demographicId === seeded!.demographicId)?.code).toBe(seeded!.code);
  });
});

describe('AI-assisted case', () => {
  test('a draft keeps catalogue feature ids, drops invented ones and takes the eligibility from the request', async () => {
    const { call, creator, prompts } = setup();
    const b = await board(call, creator.id);
    const diagnosis = b.diagnoses[0]!;
    const eligibility: Eligibility = { sexes: ['female', 'male'], minAge: 18, maxAge: null };
    const res = await call('/api/creator/cases/draft', {
      method: 'POST',
      as: creator.id,
      body: { diagnosisId: diagnosis.id, brief: 'Long-haul traveller, anxious, downplays the pain.', difficulty: 2, eligibility },
    });
    expect(res.status).toBe(200);
    const { draft, suggestedEligibility } = CaseDraftResponseSchema.parse(await res.json());
    expect(suggestedEligibility.sexes).toHaveLength(2);
    expect(prompts[0]).toContain(diagnosis.name);
    expect(prompts[0]).toContain('Long-haul traveller');
    expect(draft.eligibility).toEqual(eligibility);
    expect(draft.primaryDiagnosisId).toBe(diagnosis.id);
    expect(draft.facts[0]!.featureId).not.toBeNull();
    expect(draft.facts[1]!.featureId).toBeNull();

    const saved = await call('/api/creator/cases', { method: 'POST', as: creator.id, body: draft });
    expect(saved.status).toBe(201);
    const after = await board(call, creator.id);
    expect(after.cases).toHaveLength(4);
    expect(after.cases.find((c) => c.title === draft.title)?.eligibility.minAge).toBe(18);
  });

  test('saving a case with an unknown diagnosis is refused', async () => {
    const { call, creator } = setup();
    const { suggestedEligibility: _, ...model } = fakeDraft('00000000-0000-4000-8000-000000000000');
    const draft = {
      ...model,
      difficulty: 1,
      eligibility: { sexes: ['male'], minAge: null, maxAge: null },
      primaryDiagnosisId: '00000000-0000-4000-8000-000000000001',
      comorbidityIds: [],
      differentialIds: [],
      nextSteps: [],
    };
    const res = await call('/api/creator/cases', { method: 'POST', as: creator.id, body: draft });
    expect(res.status).toBe(422);
  });
});

describe('editing a patient', () => {
  test('an edited patient keeps its code; a duplicate or an ineligible combination is refused', async () => {
    const { db, call, creator } = setup();
    const b = await board(call, creator.id);
    const karlChest = b.patients.find((p) => b.demographics.find((d) => d.id === p.demographicId)?.name === 'Karl Huber')!;
    const otherMask = b.masks.find((m) => m.id !== karlChest.maskId)!;
    const moved = await call(`/api/creator/patients/${karlChest.id}`, {
      method: 'PATCH',
      as: creator.id,
      body: { demographicId: karlChest.demographicId, caseId: karlChest.caseId, maskId: otherMask.id },
    });
    expect(moved.status).toBe(200);
    const updated = PatientSchema.parse(await moved.json());
    expect(updated.id).toBe(karlChest.id);
    expect(updated.code).toBe(karlChest.code);
    expect(updated.maskId).toBe(otherMask.id);
    seedDatabase(db);
    expect((await board(call, creator.id)).patients.find((p) => p.id === karlChest.id)?.maskId).toBe(otherMask.id);

    const eva = b.patients.find((p) => b.demographics.find((d) => d.id === p.demographicId)?.name === 'Eva Lindner')!;
    const duplicate = await call(`/api/creator/patients/${eva.id}`, {
      method: 'PATCH',
      as: creator.id,
      body: { demographicId: updated.demographicId, caseId: updated.caseId, maskId: updated.maskId },
    });
    expect(duplicate.status).toBe(409);

    const maleOnly = b.cases.find((c) => !c.eligibility.sexes.includes('female'))!;
    const ineligible = await call(`/api/creator/patients/${eva.id}`, {
      method: 'PATCH',
      as: creator.id,
      body: { demographicId: eva.demographicId, caseId: maleOnly.id, maskId: eva.maskId },
    });
    expect(ineligible.status).toBe(422);
  });
});
