// TODO: remove stub
// Mock scoreboard. No route, table or contract exists yet; see the PR notes.

export type Result = 'pass' | 'borderline' | 'fail' | 'none';
export type Period = 'week' | 'month' | 'all';

export interface BoardRow {
  key: string;
  name: string;
  isYou: boolean;
  tests: number;
  passed: number;
  results: Result[];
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

export const boardRows = (period: Period, you: string): BoardRow[] => {
  const rand = rng(SEED[period]);
  const scale = SCALE[period];
  const list = STUDENTS.map((name) => {
    const skill = rand();
    const results = Array.from({ length: 8 }, (): Result => {
      const r = rand();
      return r < skill * 0.8 ? 'pass' : r < skill * 0.8 + 0.25 ? 'borderline' : 'fail';
    });
    const passed = Math.round((skill * 6 + rand() * 2) * scale);
    const tests = passed + Math.round((1 + rand() * 3) * scale);
    return { key: name, name, isYou: false, results, passed, tests, rank: 0 };
  });
  list.push({
    key: '__you',
    name: you,
    isYou: true,
    results: ['borderline', 'pass', 'fail', 'pass', 'borderline', 'none', 'none', 'none'],
    passed: 2 * scale,
    tests: 5 * scale,
    rank: 0,
  });
  list.sort((a, b) => b.passed - a.passed || a.name.localeCompare(b.name));
  list.forEach((row, index) => {
    row.rank = index + 1;
  });
  return list;
};

export const LAST_SESSION = { block: 'emergency', level: 'medium', mode: 'practice', band: 'borderline' } as const;
