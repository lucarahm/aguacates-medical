// TODO: remove stub
// Mock scoreboard. No route, table or contract exists yet; see the PR notes.
// The real one must filter sessions with `countsForScoreboard` from @aguacate/shared: test mode only, never a session started with a patient code.

import { OVERALL_WEIGHTS } from '@aguacate/shared';

export type Period = 'week' | 'month' | 'all';
export type Anchor = 'history' | 'communication' | 'empathy' | 'reasoning';

export const ANCHORS: { key: Anchor; label: string; short: string }[] = [
  { key: 'history', label: 'History', short: 'Hist.' },
  { key: 'communication', label: 'Communication', short: 'Comm.' },
  { key: 'empathy', label: 'Empathy', short: 'Emp.' },
  { key: 'reasoning', label: 'Clinical reasoning', short: 'Reas.' },
];

// The grader's overall weights (`OVERALL_WEIGHTS` in @aguacate/shared), so the scoreboard and the feedback page agree.
const WEIGHTS: Record<Anchor, number> = OVERALL_WEIGHTS;

export interface BoardRow {
  key: string;
  name: string;
  isYou: boolean;
  tests: number;
  /** Mean test score per anchor over the selected period, 0 to 10. */
  scores: Record<Anchor, number>;
  metric: number;
  rank: number;
}

const STUDENTS = [
  'Lena K.',
  'Jonas M.',
  'Sofia R.',
  'Paul H.',
  'Mia W.',
  'Elias B.',
  'Hannah S.',
  'Noah T.',
  'Emma F.',
  'Felix G.',
  'Clara N.',
  'David O.',
  'Leonie V.',
  'Tim Z.',
  'Amelie P.',
  'Luca D.',
  'Nora J.',
  'Ben A.',
  'Ida C.',
  'Max L.',
  'Zoe E.',
  'Jan U.',
  'Marie Y.',
  'Finn Q.',
  'Anna I.',
  'Leo X.',
  'Julia R.',
  'Tom B.',
];

const SEED: Record<Period, number> = { week: 7, month: 23, all: 61 };
const SCALE: Record<Period, number> = { week: 1, month: 3, all: 9 };

const rng = (seed: number) => {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
};

const weighted = (scores: Record<Anchor, number>) => ANCHORS.reduce((sum, a) => sum + scores[a.key] * WEIGHTS[a.key], 0);

export const boardRows = (period: Period, you: string): BoardRow[] => {
  const rand = rng(SEED[period]);
  const scale = SCALE[period];
  const score = (skill: number) => Math.round(Math.min(10, Math.max(1, skill * 7 + 2 + (rand() - 0.5) * 4)) * 10) / 10;
  const list: BoardRow[] = STUDENTS.map((name) => {
    const skill = rand();
    const scores = { history: score(skill), communication: score(skill), empathy: score(skill), reasoning: score(skill) };
    return { key: name, name, isYou: false, tests: Math.round((2 + rand() * 6) * scale), scores, metric: weighted(scores), rank: 0 };
  });
  const yours = { history: 6.4, communication: 7.6, empathy: 5.2, reasoning: 4.8 };
  list.push({ key: '__you', name: you, isYou: true, tests: 5 * scale, scores: yours, metric: weighted(yours), rank: 0 });
  list.sort((a, b) => b.metric - a.metric || a.name.localeCompare(b.name));
  list.forEach((row, index) => {
    row.rank = index + 1;
  });
  return list;
};
