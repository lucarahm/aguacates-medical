import { useEffect, useState } from 'react';
import { z } from 'zod';

import { getJson } from '@/app/api';

import { ScoreboardRowSchema, type ScoreboardPeriod } from '@aguacate/shared';

export type Period = ScoreboardPeriod;
export type Anchor = 'history' | 'communication' | 'empathy' | 'reasoning';

export const ANCHORS: { key: Anchor; label: string; short: string }[] = [
  { key: 'history', label: 'History', short: 'Hist.' },
  { key: 'communication', label: 'Communication', short: 'Comm.' },
  { key: 'empathy', label: 'Empathy', short: 'Emp.' },
  { key: 'reasoning', label: 'Clinical reasoning', short: 'Reas.' },
];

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

export type BoardState = { status: 'loading' } | { status: 'failed' } | { status: 'ready'; rows: BoardRow[] };

/** The scoreboard from the server: graded test sessions of real students in the period. */
export const useScoreboard = (period: Period, studentId: string): BoardState => {
  const key = `${period}|${studentId}`;
  const [result, setResult] = useState<{ key: string; state: BoardState } | null>(null);
  useEffect(() => {
    let active = true;
    const settle = (state: BoardState) => active && setResult({ key, state });
    getJson(`/scoreboard?period=${period}&studentId=${encodeURIComponent(studentId)}`, z.array(ScoreboardRowSchema))
      .then((rows) =>
        settle({
          status: 'ready',
          rows: rows.map((r) => ({
            key: `${r.rank}-${r.name}`,
            name: r.name,
            isYou: r.isYou,
            tests: r.tests,
            scores: r.scores,
            metric: r.overall,
            rank: r.rank,
          })),
        }),
      )
      .catch(() => settle({ status: 'failed' }));
    return () => {
      active = false;
    };
  }, [key, period, studentId]);
  // A result for an earlier period or student still counts as loading.
  return result?.key === key ? result.state : { status: 'loading' };
};
