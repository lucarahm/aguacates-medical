import { describe, expect, test } from 'bun:test';
import { Hono } from 'hono';

import { EXAM_BUDGET, ExaminationOptionSchema, ExamResultSchema, type ExamFinding, type Session } from '@aguacate/shared';

import { getSession, identifyStudent, insertSession, openDatabase } from '../db';
import { feedbackContext } from '../grader/bands';
import { loadFixtureSession } from '../grader/fixtures';
import { seedDatabase } from '../patient/seed';
import { createExaminationRoutes, listExaminations } from './index';

const setup = (input: { sex?: 'male' | 'female'; findings?: ExamFinding[]; session?: Partial<Session> } = {}) => {
  const db = openDatabase(':memory:');
  seedDatabase(db);
  const student = identifyStudent(db, { displayName: 'Anna Muster', birthDate: '07-03-2001' });
  const fixture = loadFixtureSession();
  insertSession(db, {
    ...fixture,
    studentId: student.id,
    status: 'started',
    liveAt: null,
    endedAt: null,
    endReason: null,
    transcript: [],
    stateLog: [],
    report: null,
    examinations: [],
    caseSnapshot: {
      ...fixture.caseSnapshot,
      demographics: { ...fixture.caseSnapshot.demographics, sex: input.sex ?? 'male' },
      examFindings: input.findings ?? [],
    },
    ...input.session,
  });
  const app = new Hono().route(
    '/api',
    createExaminationRoutes(() => db),
  );
  const request = (examinationId: string, at: number | null = 42) =>
    app.request(`/api/sessions/${fixture.id}/examinations`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ examinationId, at: at ?? undefined }),
    });
  const exam = (id: string) => {
    const found = listExaminations(db).find((e) => e.id === id);
    if (!found) {
      throw new Error(`no examination ${id}`);
    }
    return found;
  };
  return { db, app, id: fixture.id, request, exam };
};

describe('GET /api/examinations', () => {
  test('returns the catalogue without normal values', async () => {
    const { app } = setup();
    const res = await app.request('/api/examinations');
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>[];
    expect(body.length).toBeGreaterThan(0);
    for (const item of body) {
      expect(Object.keys(item).sort()).toEqual(['category', 'cost', 'id', 'name']);
      ExaminationOptionSchema.parse(item);
    }
  });
});

describe('POST /api/sessions/:id/examinations', () => {
  test('returns the normal value for the sex of the patient', async () => {
    const male = setup({ sex: 'male' });
    const female = setup({ sex: 'female' });
    const exam = male.exam('full_blood_count');
    expect(exam.normalMale).not.toBe(exam.normalFemale);

    const m = ExamResultSchema.parse(await (await male.request('full_blood_count')).json());
    const f = ExamResultSchema.parse(await (await female.request('full_blood_count')).json());
    expect(m.result).toBe(exam.normalMale);
    expect(f.result).toBe(exam.normalFemale);
    expect(m.remaining).toBe(EXAM_BUDGET - 1);
  });

  test('returns the case finding and stores the request', async () => {
    const t = setup({ findings: [{ examinationId: 'heart_rate', result: '118 beats per minute, irregular.', indicated: true }] });
    const res = await t.request('heart_rate');
    expect(res.status).toBe(200);
    expect(ExamResultSchema.parse(await res.json())).toEqual({
      examinationId: 'heart_rate',
      name: t.exam('heart_rate').name,
      result: '118 beats per minute, irregular.',
      remaining: EXAM_BUDGET - 1,
    });
    expect(getSession(t.db, t.id)?.examinations).toEqual([{ examinationId: 'heart_rate', at: 42, result: '118 beats per minute, irregular.' }]);
  });

  test('a finding with a null result falls back to the normal value', async () => {
    const t = setup({ sex: 'female', findings: [{ examinationId: 'blood_pressure', result: null, indicated: true }] });
    const body = ExamResultSchema.parse(await (await t.request('blood_pressure')).json());
    expect(body.result).toBe(t.exam('blood_pressure').normalFemale);
  });

  test('a repeated request returns the stored result and costs nothing', async () => {
    const t = setup();
    const first = ExamResultSchema.parse(await (await t.request('temperature')).json());
    const second = ExamResultSchema.parse(await (await t.request('temperature')).json());
    expect(second).toEqual(first);
    expect(second.remaining).toBe(EXAM_BUDGET - 1);
    expect(getSession(t.db, t.id)?.examinations).toHaveLength(1);
  });

  test('refuses imaging with 409 when it costs more than the points left', async () => {
    const t = setup();
    expect(t.exam('chest_xray').cost).toBe(2);
    expect((await t.request('heart_rate')).status).toBe(200);
    expect((await t.request('blood_pressure')).status).toBe(200);
    const res = await t.request('chest_xray');
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'budget_exhausted' });
    expect(getSession(t.db, t.id)?.examinations).toHaveLength(2);
    const last = ExamResultSchema.parse(await (await t.request('temperature')).json());
    expect(last.remaining).toBe(0);
  });

  test('refuses a request after the session ended', async () => {
    const t = setup({ session: { status: 'finished', endedAt: '2026-11-29T10:08:00.000Z' } });
    expect((await t.request('heart_rate')).status).toBe(409);
  });

  test('returns 400 for an unknown examination and 404 for an unknown session', async () => {
    const t = setup();
    expect((await t.request('mri_of_the_soul')).status).toBe(400);
    expect((await t.request('Not A Slug')).status).toBe(400);
    const res = await t.app.request('/api/sessions/00000000-0000-4000-8000-000000000999/examinations', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ examinationId: 'heart_rate' }),
    });
    expect(res.status).toBe(404);
  });

  test('without a client time, counts seconds since the session went live', async () => {
    const liveAt = new Date(Date.now() - 90_000).toISOString();
    const t = setup({ session: { liveAt } });
    await t.request('heart_rate', null);
    const at = getSession(t.db, t.id)?.examinations[0]?.at ?? -1;
    expect(at).toBeGreaterThanOrEqual(89);
    expect(at).toBeLessThanOrEqual(91);
  });
});

describe('feedback context', () => {
  test('marks requested examinations as indicated or low yield and lists the missed indicated ones', async () => {
    const t = setup({
      findings: [
        { examinationId: 'heart_rate', result: '118 beats per minute, irregular.', indicated: true },
        { examinationId: 'chest_xray', result: null, indicated: true },
      ],
    });
    await t.request('heart_rate');
    await t.request('temperature');
    const session = getSession(t.db, t.id);
    if (!session) {
      throw new Error('session missing');
    }
    const names = { heart_rate: 'Heart rate', temperature: 'Temperature', chest_xray: 'Chest X-ray' };
    const context = feedbackContext(session, names);
    expect(context.examinations.map((e) => [e.name, e.indicated])).toEqual([
      ['Heart rate', true],
      ['Temperature', false],
    ]);
    expect(context.missedIndicated).toEqual(['Chest X-ray']);
  });
});
