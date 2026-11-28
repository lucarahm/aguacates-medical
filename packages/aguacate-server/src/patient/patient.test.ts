import { describe, expect, test } from 'bun:test';
import { Hono } from 'hono';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { countsForScoreboard, StartSessionResponseSchema, type Student } from '@aguacate/shared';
import { tables } from '@aguacate/shared/db';

import { getSession, identifyStudent, openDatabase } from '../db';
import { createStudentRoutes } from '../students';
import { createPatientRoutes, type PatientDeps } from './index';
import { getPatientByCode, listCasesForBlock, listDemographics, listPatients, listPatientsForBlock } from './loader';
import { buildInstructions } from './prompt';
import { seedDatabase } from './seed';

const seededDb = () => {
  const db = openDatabase(':memory:');
  seedDatabase(db);
  return db;
};

const count = (db: ReturnType<typeof openDatabase>) => ({
  diagnoses: db.select().from(tables.diagnoses).all().length,
  features: db.select().from(tables.clinicalFeatures).all().length,
  masks: db.select().from(tables.masks).all().length,
  cases: db.select().from(tables.cases).all().length,
  facts: db.select().from(tables.facts).all().length,
  cues: db.select().from(tables.emotionalCues).all().length,
  demographics: db.select().from(tables.demographics).all().length,
  patients: db.select().from(tables.patients).all().length,
});

const post = (app: Hono, path: string, body: unknown) =>
  app.request(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

describe('seed', () => {
  test('loads the demo patients and is idempotent', () => {
    const db = seededDb();
    const first = count(db);
    expect(first.cases).toBe(4);
    expect(first.masks).toBeGreaterThanOrEqual(1);
    expect(first.patients).toBe(8);
    expect(
      listPatientsForBlock(db, 'urology')
        .map((p) => p.item.demographics.name)
        .sort(),
    ).toEqual(['Lukas Brandt', 'Markus Bruder', 'Thomas Berger']);
    expect(
      listPatientsForBlock(db, 'emergency')
        .map((p) => p.item.demographics.name)
        .sort(),
    ).toEqual(['Aliana Myroz', 'Eva Lindner', 'Karl Huber', 'Loretta Mae Jenkins', 'Samuel Kato']);
    const codes = listPatients(db).map((p) => p.code);
    seedDatabase(db);
    expect(count(db)).toEqual(first);
    expect(listPatients(db).map((p) => p.code)).toEqual(codes);
  });

  test('case text names no person, so any eligible demographic fits', () => {
    const db = seededDb();
    const names = listDemographics(db).flatMap((d) => d.name.split(' '));
    for (const block of ['urology', 'emergency'] as const) {
      for (const item of listCasesForBlock(db, block)) {
        const text = JSON.stringify([item.title, item.backstory, item.openingLine, item.facts, item.emotionalCues, item.challengeQuestions]);
        for (const name of names) {
          expect(text).not.toContain(name);
        }
        expect(text).not.toMatch(/\b(wife|husband|girlfriend|boyfriend)\b/i);
      }
    }
  });

  test('a broken file throws an error that names the file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'seed-'));
    mkdirSync(join(dir, 'cases'));
    writeFileSync(join(dir, 'diagnoses.json'), '[]');
    writeFileSync(join(dir, 'masks.json'), '[{"id":"not-a-uuid"}]');
    expect(() => seedDatabase(openDatabase(':memory:'), dir)).toThrow(/masks\.json/);
  });
});

describe('anxious urology patient', () => {
  const lukas = (db: ReturnType<typeof openDatabase>) =>
    listPatientsForBlock(db, 'urology').find((p) => p.item.demographics.name === 'Lukas Brandt')!;

  test('pairs with the panicking mask', () => {
    const db = seededDb();
    const { mask } = lukas(db);
    expect(mask.name).toBe('Panicking catastrophizer');
    expect(mask.startState.anxiety).toBeGreaterThanOrEqual(8);
  });

  test('the prompt carries the spoken-style rules and keeps the diagnosis out', () => {
    const db = seededDb();
    const { item, mask } = lukas(db);
    const text = buildInstructions(item, mask);
    expect(text).toContain('You are Lukas Brandt, a 26-year-old male patient, bike courier');
    expect(text).toContain('# How you talk');
    expect(text).toContain('Never describe actions or feelings in brackets or asterisks');
    expect(text).toContain('No medical terms');
    expect(text).toContain('freaking out');
    expect(text).toContain('three short sentences at most');
    expect(text).toContain('No preambles of any kind');
    expect(text).toContain('Let me share this in a clear, simple way');
    expect(text).toContain('You may ask at most ONE short question in total before you go');
    expect(text).toContain('Do not repeat yourself.');
    expect(text.toLowerCase()).not.toContain('germ cell');
    expect(text.toLowerCase()).not.toContain('tumour');
  });
});

describe('prompt', () => {
  test('groups facts by disclosure tier and keeps the diagnosis out', () => {
    const db = seededDb();
    const karl = listPatientsForBlock(db, 'emergency').find((p) => p.item.demographics.name === 'Karl Huber')!;
    const text = buildInstructions(karl.item, karl.mask);
    const volunteer = text.indexOf('Say these early');
    const onAsk = text.indexOf('only when the doctor asks about the topic');
    const rapport = text.indexOf('AND your trust');
    const specific = text.indexOf('exact, specific question');
    expect(volunteer).toBeGreaterThan(-1);
    expect(volunteer).toBeLessThan(onAsk);
    expect(onAsk).toBeLessThan(rapport);
    expect(rapport).toBeLessThan(specific);
    expect(text.indexOf('20 cigarettes a day for 30 years')).toBeGreaterThan(onAsk);
    expect(text.indexOf('Ramipril')).toBeGreaterThan(rapport);
    expect(text.indexOf('woke me up')).toBeGreaterThan(specific);
    expect(text).toContain('NOT present: No tearing');
    expect(text).toContain('First answer vaguely');
    expect(text).toContain('set_state');
    expect(text).not.toContain('Unstable angina');
  });
});

describe('POST /api/sessions', () => {
  const setup = (deps: Partial<PatientDeps> = {}) => {
    const db = seededDb();
    const student: Student = identifyStudent(db, { displayName: 'Anna Muster', birthDate: '07-03-2001' });
    const calls: { voice: string; instructions: string }[] = [];
    const app = new Hono().route(
      '/api',
      createPatientRoutes(() => ({
        db,
        apiKey: 'sk-test',
        mint: async (input) => {
          calls.push(input);
          return { key: 'ek_test', model: 'gpt-realtime-test' };
        },
        ...deps,
      })),
    );
    return { db, app, student, calls };
  };

  test('returns 503 without an API key and stores no session', async () => {
    const { db, app, student, calls } = setup({ apiKey: '' });
    const res = await post(app, '/api/sessions', { studentId: student.id, block: 'emergency', level: 'medium', mode: 'practice' });
    expect(res.status).toBe(503);
    expect(((await res.json()) as { error: string }).error).toBe('voice_unavailable');
    expect(calls).toHaveLength(0);
    expect(db.select().from(tables.sessions).all()).toHaveLength(0);
  });

  test('returns 503 when the voice credits are used up, before minting', async () => {
    const { db, app, student, calls } = setup({
      quota: async () => ({ status: 'empty', remaining: 0, limit: 100_000, resetsAt: '2026-12-01T00:00:00.000Z' }),
    });
    const res = await post(app, '/api/sessions', { studentId: student.id, block: 'emergency', level: 'medium', mode: 'practice' });
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'voice_unavailable', message: 'The ElevenLabs credits are used up. They reset on 2026-12-01.' });
    expect(calls).toHaveLength(0);
    expect(db.select().from(tables.sessions).all()).toHaveLength(0);
  });

  test('returns 503 when minting fails and stores no session', async () => {
    const { db, app, student } = setup({
      mint: async () => {
        throw new Error('upstream down');
      },
    });
    const res = await post(app, '/api/sessions', { studentId: student.id, block: 'urology', level: 'easy', mode: 'test' });
    expect(res.status).toBe(503);
    expect(db.select().from(tables.sessions).all()).toHaveLength(0);
  });

  test('returns 400 on invalid input', async () => {
    const { app } = setup();
    const res = await post(app, '/api/sessions', { studentId: 'nope', block: 'cardiology' });
    expect(res.status).toBe(400);
  });

  test('returns a valid StartSessionResponse and stores the session', async () => {
    const { db, app, student, calls } = setup();
    const res = await post(app, '/api/sessions', { studentId: student.id, block: 'urology', level: 'hard', mode: 'practice' });
    expect(res.status).toBe(200);
    const body = StartSessionResponseSchema.parse(await res.json());
    expect(body.ephemeralKey).toBe('ek_test');
    expect(calls).toHaveLength(1);
    expect(body.instructions).toBe('');
    const session = getSession(db, body.sessionId);
    expect(calls[0]!.instructions).toBe(session!.instructions);
    expect(session?.instructions).toContain(session!.caseSnapshot.demographics.name);
    expect(['Thomas Berger', 'Lukas Brandt', 'Markus Bruder']).toContain(session!.caseSnapshot.demographics.name);
    expect(session?.status).toBe('started');
    expect(session?.level).toBe('hard');
    expect(session?.diagnosisSnapshot.map((d) => d.id)).toContain(session!.caseSnapshot.primaryDiagnosisId);
    expect(session?.patientId).not.toBeNull();
    expect(session?.viaCode).toBe(false);
  });

  test('a code starts exactly that patient and takes the block from its case', async () => {
    const { db, app, student } = setup();
    const eva = listPatientsForBlock(db, 'emergency').find((p) => p.item.demographics.name === 'Eva Lindner')!;
    expect(getPatientByCode(db, eva.patient.code)?.patient.id).toBe(eva.patient.id);
    const res = await post(app, '/api/sessions', {
      studentId: student.id,
      block: 'urology',
      level: 'easy',
      mode: 'practice',
      code: eva.patient.code,
    });
    expect(res.status).toBe(200);
    const session = getSession(db, StartSessionResponseSchema.parse(await res.json()).sessionId)!;
    expect(session.patientId).toBe(eva.patient.id);
    expect(session.block).toBe('emergency');
    expect(session.caseSnapshot.demographics.sex).toBe('female');
    expect(session.caseSnapshot.voice).toBe('sarah');
  });

  test('a code session in test mode never counts for the scoreboard', async () => {
    const { db, app, student } = setup();
    const [first] = listPatientsForBlock(db, 'urology');
    const res = await post(app, '/api/sessions', { studentId: student.id, block: 'urology', level: 'hard', mode: 'test', code: first!.patient.code });
    const session = getSession(db, StartSessionResponseSchema.parse(await res.json()).sessionId)!;
    expect(session.viaCode).toBe(true);
    expect(countsForScoreboard(session)).toBe(false);
    expect(countsForScoreboard({ mode: 'test', viaCode: false })).toBe(true);
  });

  test('an unknown code returns 404', async () => {
    const { app, student } = setup();
    const res = await post(app, '/api/sessions', { studentId: student.id, block: 'urology', level: 'easy', mode: 'practice', code: '00000000' });
    expect(res.status).toBe(404);
  });
});

describe('POST /api/students/guest', () => {
  test('creates an anonymous guest that can start a shared patient but never counts for the scoreboard', async () => {
    const db = seededDb();
    const students = new Hono().route(
      '/api',
      createStudentRoutes(() => db),
    );
    const res = await post(students, '/api/students/guest', {});
    expect(res.status).toBe(201);
    const guest = (await res.json()) as Student;
    expect(guest.role).toBe('guest');
    expect(countsForScoreboard({ mode: 'test', viaCode: false }, guest)).toBe(false);
    const second = (await (await post(students, '/api/students/guest', {})).json()) as Student;
    expect(second.id).not.toBe(guest.id);
  });
});

describe('POST /api/students/identify', () => {
  test('returns the same id for the same name and birth date', async () => {
    const db = openDatabase(':memory:');
    const app = new Hono().route(
      '/api',
      createStudentRoutes(() => db),
    );
    const first = await post(app, '/api/students/identify', { displayName: 'Anna Muster', birthDate: '07-03-2001' });
    const second = await post(app, '/api/students/identify', { displayName: '  anna muster ', birthDate: '07-03-2001' });
    expect(first.status).toBe(200);
    expect(((await first.json()) as Student).id).toBe(((await second.json()) as Student).id);
    const bad = await post(app, '/api/students/identify', { displayName: '', birthDate: '2001-03-07' });
    expect(bad.status).toBe(400);
  });
});
