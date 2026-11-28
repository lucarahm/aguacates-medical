import { EXAM_BUDGET, type Domain, type Session } from '@aguacate/shared';

import { expectedResult } from './expected';
import { RATING_MAX, type GradeLabels } from './labels';

import type { Rubric } from './rubric';
import type { Signals } from './signals';

export interface DomainResult {
  domain: Domain;
  /** Integer 0 to 10, or null when the session gives nothing to judge this domain on. */
  score: number | null;
  /** The components behind the score, each 0 to 1 unless the key says otherwise. Admin and debug only. */
  parts: Record<string, number>;
}

export interface ScoreResult {
  /** Which rubric produced these scores, so an old grade stays explainable after the rubric changes. */
  rubric: { id: string; version: number };
  domains: DomainResult[];
}

interface Raw {
  value: number | null;
  parts: Record<string, number>;
}

/** How many student turns after an emotional cue count as the reply to it. */
const CUE_REPLY_TURNS = 2;

const normalizeLine = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Weighted mean over the parts that exist. Missing parts do not count as zero. */
const blend = (parts: { value: number | null; weight: number }[]): number | null => {
  const present = parts.filter((p): p is { value: number; weight: number } => p.value !== null && p.weight > 0);
  const total = present.reduce((sum, p) => sum + p.weight, 0);
  return total === 0 ? null : present.reduce((sum, p) => sum + p.value * p.weight, 0) / total;
};

const mean = (values: number[]): number | null => (values.length === 0 ? null : values.reduce((a, b) => a + b, 0) / values.length);

const normalizeItem = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** True when the student wrote the expected item, ignoring case and punctuation, or one contains the other ("ECG" and "12-lead ECG"). */
export const sameItem = (written: string, expected: string): boolean => {
  const a = normalizeItem(written);
  const b = normalizeItem(expected);
  if (!a || !b) {
    return false;
  }
  const shorter = a.length <= b.length ? a : b;
  return a === b || (shorter.length >= 3 && (` ${a} `.includes(` ${b} `) || ` ${b} `.includes(` ${a} `)));
};

const toScore = (value: number | null): number | null => (value === null ? null : Math.min(10, Math.max(0, Math.round(value * 10))));

const history = (session: Session, labels: GradeLabels, rubric: Rubric): Raw => {
  const contradicted = new Set(labels.consistency.filter((c) => c.affectsStudent).map((c) => c.factId));
  const facts = session.caseSnapshot.facts.filter((f) => !contradicted.has(f.id));
  const weight = (redFlag: boolean) => (redFlag ? rubric.history.redFlagWeight : rubric.history.factWeight);
  const elicited = (id: string) => labels.facts.find((l) => l.factId === id)?.elicited ?? false;

  const total = facts.reduce((sum, f) => sum + weight(f.redFlag), 0);
  const found = facts.filter((f) => elicited(f.id)).reduce((sum, f) => sum + weight(f.redFlag), 0);
  const redFlags = facts.filter((f) => f.redFlag);

  // A right diagnosis shows the student got the information that mattered, so a missed ordinary fact still earns part of its
  // weight. A missed red flag never does: it stays a gap in safety.
  const { diagnosisCredit } = rubric.history;
  const verdict = reportCoverage(session, labels).diagnosis;
  const credit = verdict === 'match' ? diagnosisCredit.match : verdict === 'related' ? diagnosisCredit.related : 0;
  const credited = facts.filter((f) => !f.redFlag && !elicited(f.id)).reduce((sum, f) => sum + weight(f.redFlag) * credit, 0);

  return {
    value: total === 0 ? null : (found + credited) / total,
    parts: {
      weightedCoverage: total === 0 ? 0 : (found + credited) / total,
      rawCoverage: total === 0 ? 0 : found / total,
      diagnosisCredit: credit,
      factsFound: facts.filter((f) => elicited(f.id)).length,
      factsTotal: facts.length,
      redFlagsFound: redFlags.filter((f) => elicited(f.id)).length,
      redFlagsTotal: redFlags.length,
    },
  };
};

const communication = (labels: GradeLabels, rubric: Rubric): Raw => {
  const value = blend(labels.communication.map((c) => ({ value: c.rating / RATING_MAX, weight: rubric.communication.itemWeights[c.item] })));
  return { value, parts: { checklist: value ?? 0 } };
};

const empathy = (session: Session, labels: GradeLabels, signals: Signals, rubric: Rubric): Raw => {
  const { cueScore, negativeTones, trendSwing, weights, dismissedCueCap } = rubric.empathy;
  const negativeAt = new Set(labels.tones.filter((t) => negativeTones.includes(t.tone)).map((t) => t.at));

  const studentTurns = session.transcript.filter((t) => t.speaker === 'student').toSorted((a, b) => a.at - b.at);
  const said = (statement: string) => {
    const needle = normalizeLine(statement);
    return session.transcript.find((t) => t.speaker === 'patient' && needle !== '' && normalizeLine(t.text).includes(needle))?.at ?? null;
  };

  // A cue is dismissed when a dismissive, rushed or falsely reassuring student line follows it within CUE_REPLY_TURNS,
  // whatever response the model gave it. The cue is placed by the model's time or by where the patient said it,
  // whichever comes first, so the rule does not depend on which line the model points at.
  const responses = session.caseSnapshot.emotionalCues.map((cue) => {
    const label = labels.cues.find((l) => l.cueId === cue.id);
    const anchors = [label?.at ?? null, said(cue.statement)].filter((a): a is number => a !== null);
    const anchor = anchors.length === 0 ? null : Math.min(...anchors);
    const dismissed =
      anchor !== null &&
      studentTurns
        .filter((t) => t.at >= anchor)
        .slice(0, CUE_REPLY_TURNS)
        .some((t) => negativeAt.has(t.at));
    return { response: dismissed || !label ? ('none' as const) : label.response, dismissed };
  });
  const dismissedCues = responses.filter((r) => r.dismissed).length;
  const cueValue = mean(responses.map((r) => cueScore[r.response]));

  const d = signals.emotionDelta;
  const trendValue = d ? clamp01(0.5 + (d.trust + d.understanding - d.anxiety - d.frustration) / (2 * trendSwing)) : null;

  // Only turns that carry emotion count. Neutral questions must not dilute a dismissive line.
  const empathic = labels.tones.filter((t) => t.tone === 'empathic').length;
  const negative = labels.tones.filter((t) => negativeTones.includes(t.tone)).length;
  const toneValue = empathic + negative === 0 ? null : empathic / (empathic + negative);

  const blended = blend([
    { value: cueValue, weight: weights.cues },
    { value: trendValue, weight: weights.trend },
    { value: toneValue, weight: weights.tone },
  ]);
  const capped = blended !== null && dismissedCues > 0 && dismissedCueCap !== null ? Math.min(blended, dismissedCueCap / 10) : blended;

  return {
    value: capped,
    parts: { cues: cueValue ?? 0, trend: trendValue ?? 0, tone: toneValue ?? 0, dismissedCues, capped: capped === blended ? 0 : 1 },
  };
};

export interface ReportMatchResult {
  diagnosis: 'match' | 'related' | 'wrong' | 'missing';
  /** The expected differentials the student covered. */
  differentials: string[];
  /** The expected next steps the student covered. */
  nextSteps: string[];
}

/**
 * What the student's report covers of the expected result. Literal matches are found in code, so they never depend on the
 * model run; the model only adds paraphrases. Scoring, the stored grade and the feedback page all use this one result.
 */
export const reportCoverage = (session: Session, labels: GradeLabels): ReportMatchResult => {
  const expected = expectedResult(session);
  const { report } = session;
  if (!report) {
    return { diagnosis: 'missing', differentials: [], nextSteps: [] };
  }
  const covered = (modelMatched: string[], studentWrote: string[], wanted: string[]) =>
    wanted.filter((w) => modelMatched.includes(w) || studentWrote.some((s) => sameItem(s, w)));

  return {
    diagnosis: sameItem(report.workingDiagnosis, expected.diagnosis) ? 'match' : labels.report.diagnosis,
    differentials: covered(labels.report.differentials, report.differentials, expected.differentials),
    nextSteps: covered(labels.report.nextSteps, report.nextSteps, expected.nextSteps),
  };
};

/**
 * The examinations the student requested against the ones the case marks as indicated. Each indicated request is a hit, each
 * other request takes away `lowYieldPenalty` of a hit. The budget caps how many hits are possible. Null when the case marks
 * no examination as indicated, so cases and sessions from before examinations keep their score.
 */
export const investigationScore = (session: Session, lowYieldPenalty: number) => {
  const indicated = new Set(session.caseSnapshot.examFindings.filter((f) => f.indicated).map((f) => f.examinationId));
  const requested = session.examinations.map((e) => e.examinationId);
  const hits = requested.filter((id) => indicated.has(id)).length;
  const lowYield = requested.length - hits;
  const value = indicated.size === 0 ? null : Math.min(1, Math.max(0, (hits - lowYieldPenalty * lowYield) / Math.min(EXAM_BUDGET, indicated.size)));
  return { value, hits, lowYield };
};

const reasoning = (session: Session, labels: GradeLabels, rubric: Rubric): Raw => {
  const { weights, diagnosisScore, lowYieldPenalty } = rubric.reasoning;
  const expected = expectedResult(session);
  const exams = investigationScore(session, lowYieldPenalty);
  const examParts = { investigations: exams.value ?? 0, examHits: exams.hits, examLowYield: exams.lowYield };

  if (!session.report) {
    return { value: 0, parts: { diagnosis: 0, differentials: 0, nextSteps: 0, ...examParts } };
  }

  const match = reportCoverage(session, labels);
  const share = (found: string[], wanted: string[]) => (wanted.length === 0 ? null : found.length / wanted.length);
  const diagnosis = diagnosisScore[match.diagnosis];
  const differentials = share(match.differentials, expected.differentials);
  const nextSteps = share(match.nextSteps, expected.nextSteps);

  return {
    value: blend([
      { value: diagnosis, weight: weights.diagnosis },
      { value: differentials, weight: weights.differentials },
      { value: nextSteps, weight: weights.nextSteps },
      { value: exams.value, weight: weights.investigations },
    ]),
    parts: { diagnosis, differentials: differentials ?? 0, nextSteps: nextSteps ?? 0, ...examParts },
  };
};

/** Turns the labels of the language model and the numeric signals into scores. No model call, no randomness. */
export const scoreSession = (input: { session: Session; labels: GradeLabels; signals: Signals; rubric: Rubric }): ScoreResult => {
  const { session, labels, signals, rubric } = input;
  const raw = {
    history: history(session, labels, rubric),
    communication: communication(labels, rubric),
    empathy: empathy(session, labels, signals, rubric),
    reasoning: reasoning(session, labels, rubric),
  };

  const globalValue = blend(
    (Object.keys(rubric.global.weights) as (keyof typeof rubric.global.weights)[]).map((key) => ({
      value: raw[key].value,
      weight: rubric.global.weights[key],
    })),
  );

  return {
    rubric: { id: rubric.id, version: rubric.version },
    domains: [
      ...(['history', 'communication', 'empathy', 'reasoning'] as const).map((domain) => ({
        domain,
        score: toScore(raw[domain].value),
        parts: raw[domain].parts,
      })),
      { domain: 'global', score: toScore(globalValue), parts: {} },
    ],
  };
};
