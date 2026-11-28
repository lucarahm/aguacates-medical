import { describe, expect, test } from 'bun:test';

import { expectedResult } from './expected';
import { fixtureLabels, loadFixtureSession } from './fixtures';
import { GradeLabelsSchema } from './labels';
import { defaultRubric, parseRubric, type Rubric } from './rubric';
import { scoreSession } from './score';
import { computeSignals } from './signals';

const scores = (result: ReturnType<typeof scoreSession>) => Object.fromEntries(result.domains.map((r) => [r.domain, r.score]));

const run = (mutate?: (s: ReturnType<typeof loadFixtureSession>, l: ReturnType<typeof fixtureLabels>) => void, rubric: Rubric = defaultRubric()) => {
  const session = loadFixtureSession();
  const labels = fixtureLabels();
  mutate?.(session, labels);
  return scoreSession({ session, labels, signals: computeSignals(session), rubric });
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
    expect(scores(run())).toEqual({ history: 5, communication: 7, empathy: 6, reasoning: 5, global: 6 });
  });

  test('history weights red flags three times', () => {
    const history = run().domains.find((r) => r.domain === 'history');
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
    for (const r of run().domains) {
      expect(Number.isInteger(r.score)).toBe(true);
      expect(r.score).toBeGreaterThanOrEqual(0);
      expect(r.score).toBeLessThanOrEqual(10);
    }
  });
});

describe('rubric', () => {
  const tuned = (change: (r: Rubric) => void) => {
    const rubric = structuredClone(defaultRubric());
    change(rubric);
    return parseRubric(rubric);
  };

  test('the default rubric is valid and a draft until a reviewer confirms it', () => {
    const rubric = defaultRubric();
    expect(rubric.id).toBe('default');
    expect(rubric.reviewedBy).toBeNull();
  });

  test('every grade records which rubric version produced it', () => {
    expect(run().rubric).toEqual({ id: 'default', version: 3 });
  });

  test('lowering the red flag weight changes the history score', () => {
    const flat = tuned((r) => {
      r.history.redFlagWeight = 1;
    });
    expect(scores(run(undefined, flat)).history).toBe(6);
  });

  test('switching a Calgary-Cambridge item off removes it from communication', () => {
    const noClose = tuned((r) => {
      r.communication.itemWeights.close = 0;
    });
    expect(scores(run(undefined, noClose)).communication).toBe(6);
  });

  test('a tuned global weighting shifts the overall score', () => {
    const onlyEmpathy = tuned((r) => {
      r.global.weights = { history: 0, communication: 0, empathy: 1, reasoning: 0 };
    });
    const result = scores(run(undefined, onlyEmpathy));
    expect(result.global).toBe(result.empathy as number);
  });

  test('invalid rubrics are rejected', () => {
    expect(() =>
      tuned((r) => {
        r.global.weights = { history: 0, communication: 0, empathy: 0, reasoning: 0 };
      }),
    ).toThrow();
    expect(() =>
      tuned((r) => {
        r.history.factWeight = -1;
      }),
    ).toThrow();
    expect(() =>
      tuned((r) => {
        delete (r.communication.itemWeights as Partial<Rubric['communication']['itemWeights']>).close;
      }),
    ).toThrow();
  });
});

describe('empathy reflects behaviour', () => {
  const s = (minutes: number, seconds: number) => (minutes * 60 + seconds) * 1000;
  /** A student who is warm once, then brushes off the patient's fear, as in the mock exam. */
  const brushOff = (_: unknown, labels: ReturnType<typeof fixtureLabels>) => {
    labels.tones = labels.tones.map((t) =>
      t.at === s(2, 14) ? { ...t, tone: 'empathic' as const } : t.at === s(4, 30) ? { ...t, tone: 'dismissive' as const } : t,
    );
    labels.cues = [
      { ...labels.cues[0]!, response: 'good' },
      { ...labels.cues[1]!, response: 'partial' },
    ];
  };

  test('brushing off the fear cannot pass empathy, even when the model rated the cue partial', () => {
    const result = run(brushOff);
    const empathy = result.domains.find((d) => d.domain === 'empathy');
    expect(empathy?.score).toBeLessThanOrEqual(6);
    expect(empathy?.parts.dismissedCues).toBe(1);
  });

  test('neutral questions do not dilute a dismissive line', () => {
    const empathy = run(brushOff).domains.find((d) => d.domain === 'empathy');
    expect(empathy?.parts.tone).toBeCloseTo(2 / 3);
  });

  test('the cap is a rubric setting and can be switched off', () => {
    const noCap = parseRubric({ ...defaultRubric(), empathy: { ...defaultRubric().empathy, dismissedCueCap: null } });
    const empathy = run(brushOff, noCap).domains.find((d) => d.domain === 'empathy');
    expect(empathy?.parts.capped).toBe(0);
  });

  test('a student who answers both cues well is not capped', () => {
    const result = run((_, labels) => {
      labels.tones = labels.tones.map((t) => (t.at === s(2, 14) ? { ...t, tone: 'empathic' as const } : t));
      labels.cues = labels.cues.map((c) => ({ ...c, response: 'good' as const }));
    });
    const empathy = result.domains.find((d) => d.domain === 'empathy');
    expect(empathy?.parts.capped).toBe(0);
    expect(empathy?.score).toBeGreaterThanOrEqual(7);
  });
});

describe('report matching does not depend on the model run', () => {
  test('literal matches count even when the model missed them', () => {
    const result = run((session, labels) => {
      session.report = {
        workingDiagnosis: 'unstable angina.',
        differentials: ['Myocardial Infarction'],
        nextSteps: ['12-lead ECG', 'troponin', 'Aspirin', 'Admit for monitoring'],
      };
      labels.report = { diagnosis: 'wrong', differentials: [], nextSteps: [], reasoning: 'a bad model run' };
    });
    const reasoning = result.domains.find((d) => d.domain === 'reasoning');
    expect(reasoning?.parts.diagnosis).toBe(1);
    expect(reasoning?.parts.nextSteps).toBe(1);
    expect(reasoning?.parts.differentials).toBeCloseTo(1 / 3);
  });

  test('sameItem accepts case, punctuation and a contained term, but not a different word', async () => {
    const { sameItem } = await import('./score');
    expect(sameItem('ECG', '12-lead ECG')).toBe(true);
    expect(sameItem('Troponin.', 'troponin')).toBe(true);
    expect(sameItem('Stable angina', 'Unstable angina')).toBe(false);
    expect(sameItem('MI', 'Myocardial infarction')).toBe(false);
  });
});

describe('one overall formula', () => {
  test('the default rubric uses the shared overall weights that the scoreboard also uses', async () => {
    const { OVERALL_WEIGHTS } = await import('@aguacate/shared');
    expect(defaultRubric().global.weights).toEqual({ ...OVERALL_WEIGHTS });
  });
});

describe('skill profile', () => {
  test('eight axes from the Calgary-Cambridge ratings (0 to 4) and the domain scores', async () => {
    const { skillProfile } = await import('./profile');
    const profile = Object.fromEntries(skillProfile(fixtureLabels(), run(), defaultRubric()).map((p) => [p.axis, p.score]));
    expect(profile).toEqual({ opening: 10, gathering: 5, structure: 5, rapport: 5, explaining: 8, emotions: 6, facts: 5, diagnosis: 5 });
  });

  test('an item the student never did is 0, also when the model left it out', async () => {
    const { skillProfile } = await import('./profile');
    const labels = fixtureLabels();
    labels.communication = labels.communication.filter((c) => c.item !== 'initiate');
    expect(skillProfile(labels, run(), defaultRubric()).find((p) => p.axis === 'opening')?.score).toBe(0);
  });

  test('only an item the rubric switched off has no value', async () => {
    const { skillProfile } = await import('./profile');
    const rubric = parseRubric({ ...defaultRubric(), communication: { itemWeights: { ...defaultRubric().communication.itemWeights, initiate: 0 } } });
    expect(skillProfile(fixtureLabels(), run(), rubric).find((p) => p.axis === 'opening')?.score).toBeNull();
  });
});

describe('a dismissed cue is found from the transcript, not from the model timestamp', () => {
  const s = (minutes: number, seconds: number) => (minutes * 60 + seconds) * 1000;
  const empathyOf = (mutate: (labels: ReturnType<typeof fixtureLabels>) => void) =>
    run((_, labels) => {
      labels.tones = labels.tones.map((t) => (t.at === s(2, 14) ? { ...t, tone: 'empathic' as const } : t));
      labels.cues = labels.cues.map((c) => ({ ...c, response: 'good' as const }));
      mutate(labels);
    }).domains.find((d) => d.domain === 'empathy');

  test('the model points the cue at the patient line, the student brushes it off on the next turn', () => {
    const empathy = empathyOf((labels) => {
      labels.tones.push({ at: s(4, 30), tone: 'dismissive', quote: 'It sounds like this has been worrying you.' });
      labels.tones = labels.tones.filter((t) => !(t.at === s(4, 30) && t.tone === 'empathic'));
      labels.cues[1] = { ...labels.cues[1]!, at: s(4, 22), response: 'partial' };
    });
    expect(empathy?.parts.dismissedCues).toBe(1);
    expect(empathy?.score).toBeLessThanOrEqual(6);
  });

  test('without a model timestamp the patient line places the cue', () => {
    const empathy = empathyOf((labels) => {
      labels.tones = labels.tones.map((t) => (t.at === s(4, 30) ? { ...t, tone: 'dismissive' as const } : t));
      labels.cues[1] = { ...labels.cues[1]!, at: null, quote: null };
    });
    expect(empathy?.parts.dismissedCues).toBe(1);
  });

  test('a dismissive line three student turns later is not the reply to the cue', () => {
    const empathy = empathyOf((labels) => {
      labels.tones = labels.tones.map((t) => (t.at === s(5, 55) ? { ...t, tone: 'dismissive' as const } : t));
      labels.cues[1] = { ...labels.cues[1]!, at: s(4, 22) };
    });
    expect(empathy?.parts.dismissedCues).toBe(0);
  });
});

describe('reportCoverage', () => {
  test('is the same result that scoring uses, including literal and model matches', async () => {
    const { reportCoverage } = await import('./score');
    const session = loadFixtureSession();
    session.report = { workingDiagnosis: 'MI', differentials: ['Musculoskeletal pain'], nextSteps: ['ecg', 'Troponin'] };
    const labels = fixtureLabels();
    labels.report = { diagnosis: 'match', differentials: ['Myocardial infarction'], nextSteps: [], reasoning: 'MI is the abbreviation.' };
    expect(reportCoverage(session, labels)).toEqual({
      diagnosis: 'match',
      differentials: ['Myocardial infarction', 'Musculoskeletal pain'],
      nextSteps: ['12-lead ECG', 'Troponin'],
    });
  });

  test('no report gives nothing covered', async () => {
    const { reportCoverage } = await import('./score');
    const session = loadFixtureSession();
    session.report = null;
    expect(reportCoverage(session, fixtureLabels())).toEqual({ diagnosis: 'missing', differentials: [], nextSteps: [] });
  });
});
