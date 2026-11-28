import { bandForScore, OVERALL_WEIGHTS, type Hint, type StudentFeedback } from '@aguacate/shared';

import { mockFeedback } from '../mock';

import type { FeedbackData } from '../types';
import type { FailReason, FeedbackState } from '../useFeedback';

export type Skill = 'history' | 'communication' | 'empathy' | 'reasoning';

export const SKILLS: { key: Skill; label: string }[] = [
  { key: 'history', label: 'History taking' },
  { key: 'communication', label: 'Communication' },
  { key: 'empathy', label: 'Empathy' },
  { key: 'reasoning', label: 'Clinical reasoning' },
];

export interface Scenario {
  state: 'ready' | 'grading' | 'failed';
  failReason: FailReason;
  scores: Record<Skill, number>;
  /** Null computes the overall score from the skills with the rubric weights. */
  overall: number | null;
  /** How many of the five facts that are not red flags the student asked about. */
  factsAsked: number;
  redFlagsAsked: 0 | 1 | 2;
  teacherFeedback: boolean;
  hints: number;
  patientSlip: boolean;
  report: boolean;
  caseFile: boolean;
  timeline: boolean;
}

const base: Scenario = {
  state: 'ready',
  failReason: 'grading_failed',
  scores: { history: 5, communication: 8, empathy: 6, reasoning: 7 },
  overall: null,
  factsAsked: 3,
  redFlagsAsked: 1,
  teacherFeedback: true,
  hints: 3,
  patientSlip: false,
  report: true,
  caseFile: true,
  timeline: true,
};

export const PRESETS: { id: string; label: string; scenario: Scenario }[] = [
  { id: 'sample', label: 'Borderline student (sample)', scenario: base },
  {
    id: 'strong',
    label: 'Strong pass',
    scenario: { ...base, scores: { history: 9, communication: 9, empathy: 8, reasoning: 9 }, factsAsked: 5, redFlagsAsked: 2, hints: 1 },
  },
  {
    id: 'fail',
    label: 'Clear fail',
    scenario: { ...base, scores: { history: 2, communication: 4, empathy: 3, reasoning: 1 }, factsAsked: 1, redFlagsAsked: 0, hints: 5 },
  },
  {
    id: 'fear',
    label: 'Brushed off the fear',
    scenario: { ...base, scores: { history: 9, communication: 8, empathy: 4, reasoning: 8 }, factsAsked: 5, redFlagsAsked: 2 },
  },
  { id: 'slip', label: 'Patient slip (wrong denial)', scenario: { ...base, patientSlip: true } },
  { id: 'walkout', label: 'Walkout, no report', scenario: { ...base, scores: { ...base.scores, reasoning: 0 }, report: false, hints: 2 } },
  {
    id: 'bare',
    label: 'No context, no written feedback',
    scenario: { ...base, caseFile: false, timeline: false, report: false, teacherFeedback: false, hints: 0 },
  },
  { id: 'grading', label: 'Still grading', scenario: { ...base, state: 'grading' } },
  { id: 'failed', label: 'Grading failed', scenario: { ...base, state: 'failed', failReason: 'grading_failed' } },
];

export const DEFAULT_SCENARIO = base;

const EXTRA_HINTS: Hint[] = [
  { domain: 'communication', at: null, quote: null, advice: 'Signpost before you change topic: "I would now like to ask about your medication."' },
  { domain: 'history', at: null, quote: null, advice: 'Close with an open question such as "Is there anything else you are worried about?"' },
];

/** Communication items vary a little around the communication score, as real item ratings do. */
const COMMUNICATION_SPREAD = { opening: 2, gathering: -1, structure: 0, rapport: -2, explaining: 1 } as const;

const clamp10 = (v: number) => Math.min(10, Math.max(0, v));

const profileOf = (scenario: Scenario): StudentFeedback['profile'] => [
  ...(Object.entries(COMMUNICATION_SPREAD) as [keyof typeof COMMUNICATION_SPREAD, number][]).map(([axis, offset]) => ({
    axis,
    score: clamp10(scenario.scores.communication + offset),
  })),
  { axis: 'emotions', score: scenario.scores.empathy },
  { axis: 'facts', score: scenario.scores.history },
  { axis: 'diagnosis', score: scenario.scores.reasoning },
];

export const overallOf = (scenario: Scenario): number =>
  scenario.overall ?? Math.round(SKILLS.reduce((sum, { key }) => sum + scenario.scores[key] * OVERALL_WEIGHTS[key], 0));

/** Builds the page state for a scenario from the sample feedback. Nothing here calls the server. */
export const buildState = (scenario: Scenario): FeedbackState => {
  if (scenario.state === 'grading') {
    return { status: 'grading' };
  }
  if (scenario.state === 'failed') {
    return { status: 'failed', reason: scenario.failReason };
  }

  const sample = mockFeedback;
  const overall = overallOf(scenario);
  const facts = sample.facts ?? [];
  const plain = facts.filter((f) => f.present && !f.redFlag).map((f) => f.id);
  const ruledOut = facts.filter((f) => !f.present).map((f) => f.id);
  const red = facts.filter((f) => f.redFlag).map((f) => f.id);
  const slipFact = red[0];
  // The ruled-out facts follow the history: the student who asked about nothing did not check them either.
  const asked = new Set([
    ...plain.slice(0, scenario.factsAsked),
    ...red.slice(0, scenario.redFlagsAsked),
    ...(scenario.factsAsked > 0 ? ruledOut.slice(0, 1) : []),
  ]);

  const feedback: StudentFeedback = {
    ...sample.feedback,
    overallScore: overall,
    overallBand: bandForScore(overall),
    domains: sample.feedback.domains.map((d) => {
      const score = d.domain === 'global' ? overall : scenario.scores[d.domain];
      return { ...d, score, band: bandForScore(score) };
    }),
    findings: sample.feedback.findings.map((f) => {
      if (f.factId === null) {
        return f;
      }
      const elicited = asked.has(f.factId) && !(scenario.patientSlip && f.factId === slipFact);
      return elicited
        ? { ...f, elicited, at: f.at ?? 60000, quote: f.quote ?? 'Can you tell me more about that?' }
        : { ...f, elicited, at: null, quote: null };
    }),
    patientConsistency:
      scenario.patientSlip && slipFact
        ? [{ id: '00000000-0000-4000-8000-000000000801', at: 226000, quote: 'No, it stays in the chest.', factId: slipFact, affectsStudent: true }]
        : [],
    hints: [...sample.feedback.hints, ...EXTRA_HINTS].slice(0, scenario.hints),
    teacherFeedback: scenario.teacherFeedback ? sample.feedback.teacherFeedback : '',
    strengths: scenario.teacherFeedback ? sample.feedback.strengths : [],
    improvements: scenario.teacherFeedback ? sample.feedback.improvements : [],
    profile: profileOf(scenario),
    reportMatch: scenario.report ? sample.feedback.reportMatch : null,
  };

  const data: FeedbackData = {
    feedback,
    stationTitle: sample.stationTitle,
    session: sample.session,
    patient: scenario.caseFile ? sample.patient : undefined,
    facts: scenario.caseFile ? sample.facts : undefined,
    expected: scenario.caseFile || scenario.report ? sample.expected : undefined,
    studentReport: scenario.report ? sample.studentReport : undefined,
    stateLog: scenario.timeline ? sample.stateLog : undefined,
    transcript: sample.transcript,
    examinations: scenario.caseFile ? sample.examinations : undefined,
    missedIndicated: scenario.caseFile ? sample.missedIndicated : undefined,
  };
  return { status: 'ready', data };
};
