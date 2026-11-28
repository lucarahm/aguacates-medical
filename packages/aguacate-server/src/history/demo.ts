import { bandForScore, OVERALL_WEIGHTS, type HistoryItem, type ScoreboardPeriod, type ScoreboardRow } from '@aguacate/shared';

/**
 * Generated history and scoreboard for the demo account. The numbers are fixed, so every demo shows the same picture;
 * the dates move with the current day.
 */

const ANCHORS = ['history', 'communication', 'empathy', 'reasoning'] as const;
type Scores = Record<(typeof ANCHORS)[number], number>;

const round1 = (value: number) => Math.round(value * 10) / 10;
const overallOf = (scores: Scores) => round1(ANCHORS.reduce((sum, a) => sum + scores[a] * OVERALL_WEIGHTS[a], 0));

const SESSIONS: {
  daysAgo: number;
  block: HistoryItem['block'];
  level: HistoryItem['level'];
  mode: HistoryItem['mode'];
  title: string;
  scores: Scores;
}[] = [
  {
    daysAgo: 34,
    block: 'emergency',
    level: 'easy',
    mode: 'practice',
    title: 'Smoker who downplays exertional chest tightness',
    scores: { history: 3, communication: 5, empathy: 4, reasoning: 3 },
  },
  {
    daysAgo: 30,
    block: 'urology',
    level: 'easy',
    mode: 'practice',
    title: 'Young man with a painless testicular lump who fears cancer',
    scores: { history: 4, communication: 5, empathy: 5, reasoning: 4 },
  },
  {
    daysAgo: 26,
    block: 'emergency',
    level: 'medium',
    mode: 'practice',
    title: 'Pain and swelling after a hand injury',
    scores: { history: 5, communication: 6, empathy: 4, reasoning: 5 },
  },
  {
    daysAgo: 21,
    block: 'urology',
    level: 'medium',
    mode: 'test',
    title: 'Man with erection problems on a beta blocker and finasteride',
    scores: { history: 5, communication: 6, empathy: 6, reasoning: 4 },
  },
  {
    daysAgo: 17,
    block: 'emergency',
    level: 'medium',
    mode: 'practice',
    title: 'Smoker who downplays exertional chest tightness',
    scores: { history: 6, communication: 7, empathy: 6, reasoning: 5 },
  },
  {
    daysAgo: 13,
    block: 'urology',
    level: 'hard',
    mode: 'test',
    title: 'Young man with a painless testicular lump who fears cancer',
    scores: { history: 6, communication: 7, empathy: 7, reasoning: 6 },
  },
  {
    daysAgo: 9,
    block: 'emergency',
    level: 'hard',
    mode: 'practice',
    title: 'Pain and swelling after a hand injury',
    scores: { history: 7, communication: 7, empathy: 6, reasoning: 7 },
  },
  {
    daysAgo: 5,
    block: 'emergency',
    level: 'hard',
    mode: 'test',
    title: 'Smoker who downplays exertional chest tightness',
    scores: { history: 7, communication: 8, empathy: 7, reasoning: 6 },
  },
  {
    daysAgo: 2,
    block: 'urology',
    level: 'hard',
    mode: 'test',
    title: 'Man with erection problems on a beta blocker and finasteride',
    scores: { history: 8, communication: 8, empathy: 7, reasoning: 7 },
  },
];

const DAY_MS = 86_400_000;

export const demoHistory = (now = Date.now()): HistoryItem[] =>
  SESSIONS.map((s, index) => {
    const overall = overallOf(s.scores);
    return {
      sessionId: `de300000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
      block: s.block,
      level: s.level,
      mode: s.mode,
      title: s.title,
      endedAt: new Date(now - s.daysAgo * DAY_MS).toISOString(),
      overallBand: bandForScore(Math.round(overall)),
      scores: { ...s.scores, overall },
      demo: true,
    };
  }).reverse();

const CLASSMATES = [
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
];

const SEED: Record<ScoreboardPeriod, number> = { week: 7, month: 23, all: 61 };
const SCALE: Record<ScoreboardPeriod, number> = { week: 1, month: 3, all: 9 };

const rng = (seed: number) => {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
};

/** Classmates with fixed scores per period, and the demo account itself. */
export const demoScoreboard = (period: ScoreboardPeriod): ScoreboardRow[] => {
  const rand = rng(SEED[period]);
  const scale = SCALE[period];
  const score = (skill: number) => round1(Math.min(10, Math.max(1, skill * 7 + 2 + (rand() - 0.5) * 4)));
  const rows = CLASSMATES.map((name) => {
    const skill = rand();
    const scores = { history: score(skill), communication: score(skill), empathy: score(skill), reasoning: score(skill) };
    return { name, isYou: false, tests: Math.round((2 + rand() * 6) * scale), scores, overall: overallOf(scores) };
  });
  const yours = { history: 7.4, communication: 7.8, empathy: 6.9, reasoning: 6.6 };
  rows.push({ name: 'demo_user', isYou: true, tests: 4 * scale, scores: yours, overall: overallOf(yours) });
  return rows.sort((a, b) => b.overall - a.overall || a.name.localeCompare(b.name)).map((row, index) => Object.assign(row, { rank: index + 1 }));
};
