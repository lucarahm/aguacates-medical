import { describe, expect, test } from 'bun:test';
import { Hono } from 'hono';

import { bandForScore, FinishSessionRequestSchema, StudentFeedbackSchema, type Session } from '@aguacate/shared';

import { finishSession, getGradeReport, identifyStudent, insertSession, openDatabase, saveGradeReport } from '../db';
import { toStudentFeedback } from './bands';
import { fixtureLabels, loadFixtureSession } from './fixtures';
import { assemblePayload, type GradeOutput, type TranscriptStage } from './grade';
import { createGradeRoutes } from './index';
import { defaultRubric } from './rubric';
import { earlyLabelsInFlight, gradingInFlight, type GradeDeps } from './runner';
import { scoreSession } from './score';
import { computeSignals } from './signals';

const fakeOutput = (session: Session): GradeOutput => {
  const labels = fixtureLabels();
  const scores = scoreSession({ session, labels, signals: computeSignals(session), rubric: defaultRubric() });
  return {
    payload: assemblePayload({ session, labels, scores, writing: null }),
    extras: { hints: [], teacherFeedback: '', tones: [], rubric: scores.rubric },
    scores,
    labels,
    usage: { inputTokens: 0, outputTokens: 0, costUsd: 0 },
    warnings: [],
  };
};

const fakeTranscriptStage = (): TranscriptStage => {
  const { report: _report, ...labels } = fixtureLabels();
  return { labels, usage: { inputTokens: 0, outputTokens: 0, costUsd: 0 } };
};

const setup = (
  grade: (session: Session) => Promise<GradeOutput> = async (s) => fakeOutput(s),
  label: (session: Session) => Promise<TranscriptStage> = async () => fakeTranscriptStage(),
) => {
  const db = openDatabase(':memory:');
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
  });
  const logs: string[] = [];
  const calls = { count: 0, labels: 0, early: [] as (Promise<TranscriptStage> | undefined)[] };
  const deps: GradeDeps = {
    db,
    model: 'fake-model',
    log: (line) => logs.push(line),
    grade: (session, early) => {
      calls.count++;
      calls.early.push(early);
      return grade(session);
    },
    labelTranscript: (session) => {
      calls.labels++;
      return label(session);
    },
  };
  const app = new Hono().route(
    '/api',
    createGradeRoutes(() => deps),
  );
  const record = FinishSessionRequestSchema.parse({
    sessionId: fixture.id,
    liveAt: fixture.liveAt,
    endedAt: fixture.endedAt,
    endReason: fixture.endReason,
    transcript: fixture.transcript,
    stateLog: fixture.stateLog,
    report: fixture.report,
  });
  const finish = (body: unknown = record, id = fixture.id) =>
    app.request(`/api/sessions/${id}/finish`, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } });
  const feedback = (id = fixture.id) => app.request(`/api/sessions/${id}/feedback`);
  const transcript = (body: unknown = { ...record, report: null }) =>
    app.request(`/api/sessions/${fixture.id}/transcript`, {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json' },
    });
  return { db, id: fixture.id, record, logs, calls, finish, feedback, transcript };
};

describe('finish and feedback', () => {
  test('finish starts grading, and feedback returns each score with the band it falls in', async () => {
    const t = setup();
    expect((await t.finish()).status).toBe(202);
    await gradingInFlight(t.id);

    const res = await t.feedback();
    expect(res.status).toBe(200);
    const body = StudentFeedbackSchema.parse(await res.json());
    expect(StudentFeedbackSchema.safeParse(body).success).toBe(true);
    expect(body.overallBand).toBe('borderline');
    for (const d of body.domains) {
      expect(Number.isInteger(d.score)).toBe(true);
      expect(d.band).toBe(bandForScore(d.score));
    }
    expect(body.overallScore).toBe(body.domains.find((d) => d.domain === 'global')?.score ?? -1);
    expect(body.context.mode).toBe('practice');
    expect(t.calls.count).toBe(1);
    expect(t.logs[0]).toContain('graded');
  });

  test('feedback answers 202 while the grade is running', async () => {
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const t = setup(async (s) => {
      await gate;
      return fakeOutput(s);
    });
    await t.finish();
    expect((await t.feedback()).status).toBe(202);
    expect((await t.feedback()).status).toBe(202);
    release();
    await gradingInFlight(t.id);
    expect((await t.feedback()).status).toBe(200);
    expect(t.calls.count).toBe(1);
  });

  test('a session finishes only once', async () => {
    const t = setup();
    await t.finish();
    await gradingInFlight(t.id);
    expect((await t.finish()).status).toBe(409);
    expect(t.calls.count).toBe(1);
  });

  test('bad requests are rejected before anything is stored', async () => {
    const t = setup();
    expect((await t.finish({ nonsense: true })).status).toBe(400);
    expect((await t.finish({ ...t.record, sessionId: '00000000-0000-4000-8000-000000000999' })).status).toBe(400);
    expect((await t.finish({ ...t.record, sessionId: '00000000-0000-4000-8000-000000000999' }, '00000000-0000-4000-8000-000000000999')).status).toBe(
      404,
    );
    expect((await t.feedback()).status).toBe(409);
    expect(t.calls.count).toBe(0);
  });

  test('a failed grade marks the session failed and is not retried by polling', async () => {
    const t = setup(async () => {
      throw new Error('model down');
    });
    await t.finish();
    await gradingInFlight(t.id);
    expect((await t.feedback()).status).toBe(500);
    expect((await t.feedback()).status).toBe(500);
    expect(t.calls.count).toBe(1);
    expect(t.logs.some((l) => l.includes('failed: model down'))).toBe(true);
  });

  test('a finished session without a running grade resumes on the next feedback request', async () => {
    const t = setup();
    finishSession(t.db, t.record);
    expect((await t.feedback()).status).toBe(202);
    await gradingInFlight(t.id);
    expect((await t.feedback()).status).toBe(200);
    expect(t.calls.count).toBe(1);
  });
});

describe('early labels', () => {
  test('labels posted at the end of the consultation are handed to the grade', async () => {
    const t = setup();
    expect((await t.transcript()).status).toBe(202);
    expect((await t.transcript()).status).toBe(202);
    expect(t.calls.labels).toBe(1);
    await t.finish();
    await gradingInFlight(t.id);
    expect(t.calls.early[0]).toBeDefined();
    expect(await t.calls.early[0]).toEqual(fakeTranscriptStage());
    expect(earlyLabelsInFlight(t.id)).toBeUndefined();
  });

  test('without early labels the grade runs the full path', async () => {
    const t = setup();
    await t.finish();
    await gradingInFlight(t.id);
    expect(t.calls.labels).toBe(0);
    expect(t.calls.early).toEqual([undefined]);
  });

  test('a failed early label is dropped silently and the session still grades', async () => {
    const t = setup(undefined, async () => {
      throw new Error('model down');
    });
    await t.transcript();
    await earlyLabelsInFlight(t.id)?.catch(() => {});
    await Bun.sleep(0);
    expect(t.logs.some((l) => l.includes('early labels failed: model down'))).toBe(true);
    expect((await t.finish()).status).toBe(202);
    await gradingInFlight(t.id);
    expect(t.calls.early).toEqual([undefined]);
    expect((await t.feedback()).status).toBe(200);
  });

  test('early labels of another transcript are not used', async () => {
    const t = setup();
    const changed = [{ ...t.record.transcript[0]!, text: 'Something else.' }, ...t.record.transcript.slice(1)];
    await t.transcript({ ...t.record, transcript: changed, report: null });
    await t.finish();
    await gradingInFlight(t.id);
    expect(t.calls.labels).toBe(1);
    expect(t.calls.early).toEqual([undefined]);
  });

  test('no early labels for a finished session or a transcript without a student turn', async () => {
    const t = setup();
    const silent = t.record.transcript.filter((l) => l.speaker !== 'student');
    expect((await t.transcript({ ...t.record, transcript: silent, report: null })).status).toBe(200);
    await t.finish();
    await gradingInFlight(t.id);
    expect((await t.transcript()).status).toBe(409);
    expect(t.calls.labels).toBe(0);
  });
});

describe('toStudentFeedback', () => {
  test('maps scores to bands and keeps only the patient slips that affected the student', () => {
    const session = loadFixtureSession();
    const out = fakeOutput(session);
    const flag = (affectsStudent: boolean, n: number) => ({
      id: `00000000-0000-4000-8000-00000000080${n}`,
      at: 1000,
      quote: 'I never smoked.',
      factId: '00000000-0000-4000-8000-000000000105',
      affectsStudent,
    });
    const feedback = toStudentFeedback(
      {
        sessionId: session.id,
        overallBand: 'borderline',
        payload: { ...out.payload, patientConsistency: [flag(true, 1), flag(false, 2)] },
      },
      session,
    );
    expect(feedback.patientConsistency).toHaveLength(1);
    expect(feedback.domains.find((d) => d.domain === 'communication')?.band).toBe('pass');
    expect(feedback.domains.find((d) => d.domain === 'history')?.band).toBe('borderline');
  });
});

describe('student feedback carries the written feedback and the session context', () => {
  test('hints, teacher feedback and context reach the student', async () => {
    const t = setup(async (s) => {
      const out = fakeOutput(s);
      return {
        ...out,
        payload: {
          ...out.payload,
          hints: [{ domain: 'empathy', at: null, quote: null, advice: 'Name the worry before you reassure.' }],
          teacherFeedback: 'A solid start.',
        },
      };
    });
    await t.finish();
    await gradingInFlight(t.id);
    const res = await t.feedback();
    const text = await res.text();
    const body = StudentFeedbackSchema.parse(JSON.parse(text));
    expect(body.hints[0]?.advice).toContain('Name the worry');
    expect(body.teacherFeedback).toBe('A solid start.');
    expect(body.context.stationTitle).toBe('Chest tightness on exertion');
    expect(body.context.patient.name).toBe('Karl Huber');
    expect(body.context.facts).toHaveLength(7);
    expect(body.context.expected.workingDiagnosis).toBe('Unstable angina');
    expect(body.context.report?.workingDiagnosis).toBe('Stable angina');
    expect(body.context.stateLog.length).toBeGreaterThan(0);
  });

  test('a grade stored before the new payload fields existed still loads', () => {
    const t = setup();
    finishSession(t.db, t.record);
    const out = fakeOutput(loadFixtureSession());
    const { hints: _h, teacherFeedback: _t, tones: _o, rubric: _r, ...legacy } = out.payload;
    saveGradeReport(t.db, { sessionId: t.id, model: 'old', payload: legacy });
    const grade = getGradeReport(t.db, t.id);
    expect(grade?.payload.hints).toEqual([]);
    expect(grade?.payload.teacherFeedback).toBe('');
    expect(grade?.payload.rubric).toBeNull();
  });
});

describe('the page shows what the grader scored for the report', () => {
  test('a paraphrase the model matched is reported as covered, so the page cannot disagree with the grade', async () => {
    const t = setup(async (s) => {
      const out = fakeOutput(s);
      return {
        ...out,
        payload: { ...out.payload, reportMatch: { diagnosis: 'match', differentials: ['Myocardial infarction'], nextSteps: ['12-lead ECG'] } },
      };
    });
    await t.finish();
    await gradingInFlight(t.id);
    const body = StudentFeedbackSchema.parse(await (await t.feedback()).json());
    expect(body.reportMatch?.diagnosis).toBe('match');
    expect(body.reportMatch?.differentials).toEqual(['Myocardial infarction']);
  });

  test('without a report there is no match to show', async () => {
    const t = setup();
    await t.finish({ ...t.record, report: null });
    await gradingInFlight(t.id);
    const body = StudentFeedbackSchema.parse(await (await t.feedback()).json());
    expect(body.reportMatch).toBeNull();
  });
});
