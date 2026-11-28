import { describe, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';

import {
  CaseAggregateSchema,
  CaseInsertSchema,
  ClinicalFeatureInsertSchema,
  DiagnosisInsertSchema,
  FactInsertSchema,
  MaskInsertSchema,
  SessionInsertSchema,
  SessionSchema,
  StudentInsertSchema,
} from '@aguacate/shared';
import { tables } from '@aguacate/shared/db';

import { openDatabase } from './index';

const uuid = () => crypto.randomUUID();
const now = () => new Date().toISOString();

const seed = () => {
  const db = openDatabase(':memory:');
  const diagnosis = DiagnosisInsertSchema.parse({
    id: uuid(),
    name: 'Renal colic',
    icd10: 'N23',
    block: 'urology',
    differentialIds: [],
    nextSteps: ['Urinalysis', 'Low-dose CT'],
  });
  const feature = ClinicalFeatureInsertSchema.parse({
    id: uuid(),
    diagnosisId: diagnosis.id,
    category: 'symptom',
    topic: 'pain',
    clinical: 'Colicky flank pain radiating to the groin',
    layExample: 'It comes in waves, down to my groin',
    prevalence: 'common',
    redFlag: false,
    defaultTier: 'volunteer',
  });
  const mask = MaskInsertSchema.parse({
    id: uuid(),
    name: 'Stoic minimizer',
    difficulty: 2,
    tone: 'dry',
    pace: 'slow',
    verbosity: 'terse',
    quirks: [],
    fears: [],
    startState: { anxiety: 3, trust: 5, frustration: 1, understanding: 2 },
    anxietySensitivity: 1,
    trustSensitivity: 1,
    frustrationSensitivity: 1,
    understandingSensitivity: 1,
    rapportThreshold: 6,
  });
  const patientCase = CaseInsertSchema.parse({
    id: uuid(),
    title: 'Truck driver with flank pain',
    difficulty: 1,
    eligibility: { sexes: ['male'], minAge: 18, maxAge: null },
    backstory: 'Drives long distance. Their partner made them come.',
    openingLine: 'Honestly, it is probably nothing.',
    primaryDiagnosisId: diagnosis.id,
    comorbidityIds: [],
    differentialIds: [],
    nextSteps: diagnosis.nextSteps,
    challengeQuestions: ['Is it serious?'],
    hints: ['Ask where the pain goes.'],
  });
  const fact = FactInsertSchema.parse({
    id: uuid(),
    caseId: patientCase.id,
    featureId: feature.id,
    category: 'symptom',
    topic: 'pain',
    content: 'Left side since Tuesday night, comes in waves, 8 out of 10',
    present: true,
    tier: 'volunteer',
    redFlag: false,
  });
  const student = StudentInsertSchema.parse({
    id: uuid(),
    displayName: 'Anna Muster',
    nameKey: 'anna muster|07-03-2001',
    birthDate: '07-03-2001',
    createdAt: now(),
  });

  db.insert(tables.diagnoses).values(diagnosis).run();
  db.insert(tables.clinicalFeatures).values(feature).run();
  db.insert(tables.masks).values(mask).run();
  db.insert(tables.cases).values(patientCase).run();
  db.insert(tables.facts).values(fact).run();
  db.insert(tables.students).values(student).run();
  return { db, diagnosis, feature, mask, patientCase, student };
};

describe('database schema', () => {
  test('a case round-trips and parses as an aggregate', () => {
    const { db, patientCase } = seed();
    const row = db.query.cases.findFirst({ where: eq(tables.cases.id, patientCase.id) }).sync();
    const facts = db.select().from(tables.facts).where(eq(tables.facts.caseId, patientCase.id)).all();
    const aggregate = CaseAggregateSchema.parse({ ...row, facts, emotionalCues: [] });
    expect(aggregate.eligibility.sexes).toEqual(['male']);
    expect(aggregate.facts[0]?.present).toBe(true);
    expect(aggregate.facts[0]?.vagueAnswer).toBeNull();
  });

  test('a session with snapshots round-trips', () => {
    const { db, patientCase, mask, student } = seed();
    const facts = db.select().from(tables.facts).all();
    const caseRow = db.select().from(tables.cases).all()[0];
    const maskRow = db.select().from(tables.masks).all()[0];
    const session = SessionInsertSchema.parse({
      id: uuid(),
      studentId: student.id,
      caseId: patientCase.id,
      maskId: mask.id,
      block: 'urology',
      level: 'easy',
      mode: 'practice',
      status: 'started',
      startedAt: now(),
      schemaVersion: 1,
      caseSnapshot: {
        ...caseRow,
        facts,
        emotionalCues: [],
        demographics: { name: 'Karl Huber', age: 52, sex: 'male', job: 'truck driver', country: 'AT' },
        voice: null,
      },
      maskSnapshot: maskRow,
      diagnosisSnapshot: [],
      instructions: 'You are Karl Huber.',
      transcript: [{ at: 0, speaker: 'student', channel: 'voice', text: 'Hello, I am Dr. Meier.' }],
      stateLog: [],
    });
    db.insert(tables.sessions).values(session).run();
    const stored = SessionSchema.parse(db.select().from(tables.sessions).all()[0]);
    expect(stored.transcript).toHaveLength(1);
    expect(stored.caseSnapshot.facts).toHaveLength(1);
    expect(stored.report).toBeNull();
  });

  test('invalid input is rejected', () => {
    expect(() => StudentInsertSchema.parse({ id: uuid(), displayName: 'A', nameKey: 'a', birthDate: '2001-03-07', createdAt: now() })).toThrow();
    expect(() => StudentInsertSchema.parse({ id: uuid(), displayName: 'A', nameKey: 'a', birthDate: '31-02-2001', createdAt: now() })).toThrow();
    expect(() => MaskInsertSchema.shape.difficulty.parse(4)).toThrow();
    expect(() => SessionInsertSchema.shape.transcript.parse([{ at: -1, speaker: 'doctor', text: 1 }])).toThrow();
  });

  test('foreign keys are enforced', () => {
    const { db } = seed();
    expect(() =>
      db
        .insert(tables.facts)
        .values({ id: uuid(), caseId: uuid(), category: 'symptom', topic: 't', content: 'c', present: true, tier: 'on_ask', redFlag: false })
        .run(),
    ).toThrow();
  });
});
