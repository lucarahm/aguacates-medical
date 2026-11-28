import { describe, expect, test } from 'bun:test';

import type { GradePayloadInput } from '@aguacate/shared';

import { createGuest, openDatabase } from './index';
import {
  finishSession,
  getGradeReport,
  getSession,
  identifyStudent,
  insertSession,
  listAdminSessions,
  listHistory,
  listScoreboard,
  saveGradeReport,
} from './queries';

const uuid = () => crypto.randomUUID();
const now = () => new Date().toISOString();

const buildSession = (studentId: string, startedAt = now()) => {
  const caseId = uuid();
  const maskId = uuid();
  const diagnosisId = uuid();
  return {
    id: uuid(),
    studentId,
    caseId,
    maskId,
    block: 'urology',
    level: 'easy',
    mode: 'practice',
    status: 'started',
    startedAt,
    schemaVersion: 1,
    caseSnapshot: {
      id: caseId,
      title: 'Truck driver with flank pain',
      difficulty: 1,
      demographics: { name: 'Karl Huber', age: 52, sex: 'male', job: 'truck driver', country: 'AT' },
      voice: null,
      backstory: 'Drives long distance.',
      openingLine: 'Honestly, it is probably nothing.',
      primaryDiagnosisId: diagnosisId,
      comorbidityIds: [],
      differentialIds: [],
      nextSteps: ['Urinalysis'],
      challengeQuestions: [],
      hints: [],
      excludedMaskIds: [],
      reviewedBy: null,
      facts: [],
      emotionalCues: [],
    },
    maskSnapshot: {
      id: maskId,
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
    },
    diagnosisSnapshot: [],
    instructions: 'You are Karl Huber.',
    transcript: [],
    stateLog: [],
  };
};

const finishRecord = (sessionId: string) => ({
  sessionId,
  liveAt: now(),
  endedAt: now(),
  endReason: 'student' as const,
  transcript: [{ at: 0, speaker: 'student' as const, channel: 'voice' as const, text: 'Hello, I am Dr. Meier.' }],
  stateLog: [{ at: 0, mood: 'neutral' as const, state: { anxiety: 3, trust: 5, frustration: 1, understanding: 2 } }],
  report: { workingDiagnosis: 'Renal colic', differentials: [], nextSteps: ['Urinalysis'] },
});

const payload = (globalScore: number): GradePayloadInput => ({
  domains: (['history', 'communication', 'empathy', 'reasoning', 'global'] as const).map((domain) => ({
    domain,
    score: domain === 'global' ? globalScore : 6,
    summary: 'ok',
    evidenceIds: [],
  })),
  findings: [],
  patientConsistency: [],
});

const setup = () => {
  const db = openDatabase(':memory:');
  const student = identifyStudent(db, { displayName: 'Anna Muster', birthDate: '07-03-2001' });
  return { db, student };
};

describe('students', () => {
  test('the same name and birth date map to the same student', () => {
    const { db, student } = setup();
    const again = identifyStudent(db, { displayName: '  anna MUSTER ', birthDate: '07-03-2001' });
    expect(again.id).toBe(student.id);
  });

  test('another birth date is another student', () => {
    const { db, student } = setup();
    expect(identifyStudent(db, { displayName: 'Anna Muster', birthDate: '08-03-2001' }).id).not.toBe(student.id);
  });

  test('a bad birth date is rejected', () => {
    const { db } = setup();
    expect(() => identifyStudent(db, { displayName: 'Anna', birthDate: '2001-03-07' })).toThrow();
  });
});

describe('sessions', () => {
  test('finish stores the record and moves the status on', () => {
    const { db, student } = setup();
    const session = insertSession(db, buildSession(student.id));
    const finished = finishSession(db, finishRecord(session.id));
    expect(finished.status).toBe('finished');
    expect(finished.transcript).toHaveLength(1);
    expect(finished.report?.workingDiagnosis).toBe('Renal colic');
    expect(finished.endReason).toBe('student');
  });

  test('a session finishes only once', () => {
    const { db, student } = setup();
    const session = insertSession(db, buildSession(student.id));
    finishSession(db, finishRecord(session.id));
    expect(() => finishSession(db, finishRecord(session.id))).toThrow();
  });

  test('finishing an unknown session fails', () => {
    const { db } = setup();
    expect(() => finishSession(db, finishRecord(uuid()))).toThrow();
  });
});

describe('grade reports', () => {
  test('saving a grade sets the overall band from the global domain and marks the session graded', () => {
    const { db, student } = setup();
    const session = insertSession(db, buildSession(student.id));
    finishSession(db, finishRecord(session.id));
    saveGradeReport(db, { sessionId: session.id, model: 'test-model', payload: payload(5) });
    expect(getGradeReport(db, session.id)?.overallBand).toBe('borderline');
    expect(getSession(db, session.id)?.status).toBe('graded');
  });

  test('grading twice replaces the first grade', () => {
    const { db, student } = setup();
    const session = insertSession(db, buildSession(student.id));
    finishSession(db, finishRecord(session.id));
    saveGradeReport(db, { sessionId: session.id, model: 'm', payload: payload(2) });
    saveGradeReport(db, { sessionId: session.id, model: 'm', payload: payload(9) });
    expect(getGradeReport(db, session.id)?.overallBand).toBe('pass');
    expect(listAdminSessions(db)).toHaveLength(1);
  });

  test('a payload without a global domain is rejected', () => {
    const { db, student } = setup();
    const session = insertSession(db, buildSession(student.id));
    const incomplete = { ...payload(5), domains: payload(5).domains.filter((d) => d.domain !== 'global') };
    expect(() => saveGradeReport(db, { sessionId: session.id, model: 'm', payload: incomplete })).toThrow();
  });
});

describe('history', () => {
  test('lists finished sessions of one student, newest first, with the band once graded', () => {
    const { db, student } = setup();
    const other = identifyStudent(db, { displayName: 'Ben Beispiel', birthDate: '01-01-1999' });

    const older = insertSession(db, buildSession(student.id, '2026-11-28T10:00:00.000Z'));
    const newer = insertSession(db, buildSession(student.id, '2026-11-28T11:00:00.000Z'));
    const unfinished = insertSession(db, buildSession(student.id, '2026-11-28T12:00:00.000Z'));
    const foreign = insertSession(db, buildSession(other.id));

    for (const s of [older, newer, foreign]) {
      finishSession(db, finishRecord(s.id));
    }
    saveGradeReport(db, { sessionId: older.id, model: 'm', payload: payload(8) });

    const history = listHistory(db, student.id);
    expect(history.map((h) => h.sessionId)).toEqual([newer.id, older.id]);
    expect(history.map((h) => h.overallBand)).toEqual([null, 'pass']);
    expect(history.map((h) => h.scores)).toEqual([null, { history: 6, communication: 6, empathy: 6, reasoning: 6, overall: 6 }]);
    expect(history[0]!.title).toBe('Truck driver with flank pain');
    expect(history.some((h) => h.sessionId === unfinished.id)).toBe(false);
  });
});

describe('scoreboard', () => {
  const scored = (score: number): GradePayloadInput => ({
    ...payload(score),
    domains: (['history', 'communication', 'empathy', 'reasoning', 'global'] as const).map((domain) => ({
      domain,
      score,
      summary: 'ok',
      evidenceIds: [],
    })),
  });

  test('ranks graded test sessions only and marks the caller without exposing ids', () => {
    const { db, student } = setup();
    const ben = identifyStudent(db, { displayName: 'Ben Beispiel', birthDate: '01-01-1999' });
    const guest = createGuest(db);
    const graded = (studentId: string, score: number, extra: object = {}) => {
      const session = insertSession(db, { ...buildSession(studentId), mode: 'test', ...extra });
      finishSession(db, finishRecord(session.id));
      saveGradeReport(db, { sessionId: session.id, model: 'm', payload: scored(score) });
    };
    graded(student.id, 8);
    graded(student.id, 6);
    graded(ben.id, 9);
    graded(ben.id, 10, { mode: 'practice' });
    graded(ben.id, 10, { viaCode: true });
    graded(guest.id, 10);
    graded(identifyStudent(db, { displayName: 'demo_user', birthDate: '11-11-2001' }).id, 10);
    insertSession(db, { ...buildSession(student.id), mode: 'test' });

    const board = listScoreboard(db, 'all', student.id);
    expect(board).toEqual([
      { rank: 1, name: 'Ben B.', isYou: false, tests: 1, scores: { history: 9, communication: 9, empathy: 9, reasoning: 9 }, overall: 9 },
      { rank: 2, name: 'Anna M.', isYou: true, tests: 2, scores: { history: 7, communication: 7, empathy: 7, reasoning: 7 }, overall: 7 },
    ]);
  });
});
