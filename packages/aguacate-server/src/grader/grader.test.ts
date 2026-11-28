import { describe, expect, test } from 'bun:test';

import { expectedResult } from './expected';
import { fixtureLabels, loadFixtureSession } from './fixtures';
import { GradeLabelsSchema } from './labels';
import { scoreSession } from './score';
import { computeSignals } from './signals';

const scores = (result: ReturnType<typeof scoreSession>) => Object.fromEntries(result.map((r) => [r.domain, r.score]));

const run = (mutate?: (s: ReturnType<typeof loadFixtureSession>, l: ReturnType<typeof fixtureLabels>) => void) => {
  const session = loadFixtureSession();
  const labels = fixtureLabels();
  mutate?.(session, labels);
  return scoreSession({ session, labels, signals: computeSignals(session) });
};

describe('fixture', () => {
  test('the session parses with the real schema and the labels with the label schema', () => {
    expect(loadFixtureSession().caseSnapshot.facts).toHaveLength(7);
    expect(GradeLabelsSchema.safeParse(fixtureLabels()).success).toBe(true);
  });

  test('the expected result comes from the snapshot', () => {
    const expected = expectedResult(loadFixtureSession());
    expect(expected.diagnosis).toBe('Unstable angina');
    expect(expected.differentials).toEqual(['Myocardial infarction', 'Aortic dissection', 'Musculoskeletal pain']);
    expect(expected.nextSteps).toHaveLength(4);
  });
});

describe('signals', () => {
  test('counts turns, words and the emotion change on the fixture', () => {
    const signals = computeSignals(loadFixtureSession());
    expect(signals.studentTurns).toBe(12);
    expect(signals.patientTurns).toBe(13);
    expect(signals.firstStudentAt).toBe(8000);
    expect(signals.patientOpened).toBe(false);
    expect(signals.durationMs).toBe(460000);
    expect(signals.talkShare).toBeGreaterThan(0.3);
    expect(signals.talkShare).toBeLessThan(0.7);
    expect(signals.emotionDelta).toEqual({ anxiety: 1, trust: 3, frustration: 0, understanding: 5 });
  });

  test('detects a late start when the patient speaks first', () => {
    const session = loadFixtureSession();
    session.transcript = [
      { at: 2000, speaker: 'patient', channel: 'voice', text: 'Hello?' },
      { at: 12000, speaker: 'student', channel: 'voice', text: 'Hello.' },
    ];
    expect(computeSignals(session).patientOpened).toBe(true);
  });

  test('handles an empty session', () => {
    const signals = computeSignals({ transcript: [], stateLog: [] });
    expect(signals.talkShare).toBe(0);
    expect(signals.firstStudentAt).toBeNull();
    expect(signals.emotionDelta).toBeNull();
    expect(signals.durationMs).toBe(0);
  });
});

describe('scores', () => {
  test('the fixture labels give the expected integer scores', () => {
    expect(scores(run())).toEqual({ history: 5, communication: 7, empathy: 7, reasoning: 5, global: 6 });
  });

  test('history weights red flags three times', () => {
    const history = run().find((r) => r.domain === 'history');
    expect(history?.parts.redFlagsFound).toBe(1);
    expect(history?.parts.redFlagsTotal).toBe(2);
    expect(history?.parts.weightedCoverage).toBeCloseTo(6 / 11);
  });

  test('a contradicted fact is not counted against the student', () => {
    const result = run((_, labels) => {
      labels.consistency = [{ at: 120000, quote: 'I never smoked.', factId: '00000000-0000-4000-8000-000000000105', affectsStudent: true }];
    });
    expect(scores(result).history).toBe(6);
  });

  test('facts without a label count as missed', () => {
    const result = run((_, labels) => {
      labels.facts = [];
    });
    expect(scores(result).history).toBe(0);
  });

  test('empathy renormalizes when the case has no emotional cues', () => {
    const result = run((session) => {
      session.caseSnapshot.emotionalCues = [];
    });
    expect(scores(result).empathy).toBe(8);
  });

  test('no report gives zero for reasoning', () => {
    const result = run((session) => {
      session.report = null;
    });
    expect(scores(result).reasoning).toBe(0);
  });

  test('a domain with nothing to judge is null, and the global score skips it', () => {
    const result = run((_, labels) => {
      labels.communication = [];
    });
    expect(scores(result).communication).toBeNull();
    expect(scores(result).global).not.toBeNull();
  });

  test('all scores are integers from 0 to 10', () => {
    for (const r of run()) {
      expect(Number.isInteger(r.score)).toBe(true);
      expect(r.score).toBeGreaterThanOrEqual(0);
      expect(r.score).toBeLessThanOrEqual(10);
    }
  });
});
