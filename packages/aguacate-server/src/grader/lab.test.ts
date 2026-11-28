import { describe, expect, test } from 'bun:test';
import { Hono } from 'hono';

import { StudentFeedbackSchema } from '@aguacate/shared';

import { getSession, openDatabase } from '../db';
import { seedDatabase } from '../patient';
import { createGradeRoutes } from './index';
import { createFeedbackLabRoutes, type LabRequest } from './lab';
import { gradingInFlight, type GradeDeps } from './runner';

const setup = () => {
  const db = openDatabase(':memory:');
  seedDatabase(db);
  const logs: string[] = [];
  const unusedLive = (): GradeDeps => {
    throw new Error('the scripted lab grader must not touch the live grader');
  };
  const app = new Hono()
    .route(
      '/api',
      createFeedbackLabRoutes(() => ({ db, live: unusedLive, log: (line) => logs.push(line) })),
    )
    .route(
      '/api',
      createGradeRoutes(() => ({ ...({} as GradeDeps), db, model: 'unused', log: () => {} })),
    );
  const create = (body: Partial<LabRequest>) =>
    app.request('/api/feedback-lab/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        block: 'emergency',
        factsAsked: 1,
        redFlags: true,
        cues: 'good',
        communication: 2,
        report: 'match',
        patientSlip: false,
        grader: 'scripted',
        ...body,
      }),
    });
  const feedbackOf = async (id: string) => {
    await gradingInFlight(id);
    return StudentFeedbackSchema.parse(await (await app.request(`/api/sessions/${id}/feedback`)).json());
  };
  return { db, create, feedbackOf, logs };
};

describe('feedback lab', () => {
  test('a strong scripted student is graded through the real routes and passes', async () => {
    const t = setup();
    const res = await t.create({});
    expect(res.status).toBe(202);
    const { sessionId } = (await res.json()) as { sessionId: string };
    expect(getSession(t.db, sessionId)?.status).not.toBe('started');
    const feedback = await t.feedbackOf(sessionId);
    expect(feedback.overallBand).toBe('pass');
    expect(feedback.domains.find((d) => d.domain === 'history')?.score).toBe(10);
    expect(feedback.teacherFeedback).toContain('scripted grader');
    expect(feedback.context.report).not.toBeNull();
  });

  test('the traps show up: a patient slip, a dismissed cue and a missing report', async () => {
    const t = setup();
    const { sessionId } = (await (await t.create({ patientSlip: true, cues: 'none', report: 'missing', factsAsked: 0.5 })).json()) as {
      sessionId: string;
    };
    const feedback = await t.feedbackOf(sessionId);
    expect(feedback.patientConsistency).toHaveLength(1);
    expect(feedback.domains.find((d) => d.domain === 'empathy')?.score).toBeLessThanOrEqual(6);
    expect(feedback.domains.find((d) => d.domain === 'reasoning')?.score).toBe(0);
    expect(feedback.context.report).toBeNull();
    expect(feedback.hints.some((h) => h.domain === 'empathy')).toBe(true);
  });

  test('an invalid request is rejected before anything is stored', async () => {
    const t = setup();
    expect((await t.create({ factsAsked: 3 })).status).toBe(400);
  });
});
