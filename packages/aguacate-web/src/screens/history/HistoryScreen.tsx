import { useEffect, useState } from 'react';
import { CartesianGrid, Legend, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { z } from 'zod';

import { getJson } from '@/app/api';
import { BrandHome } from '@/components/BrandHome';
import { DashBackdrop } from '@/components/DashBackdrop';
import { MenuBar } from '@/components/Menu';
import { BLOCK_LABEL, LEVEL_LABEL, MODE_LABEL } from '@/lib/labels';

import { HistoryItemSchema, type HistoryItem } from '@aguacate/shared';

import type { Student } from '@/lib/student';

import { BAND_DOT, BAND_LABELS } from '../feedback/format';
import { DEMO_SESSION_ID } from '../feedback/useFeedback';

import './history.css';

export interface HistoryScreenProps {
  student: Student;
}

type Load = { status: 'loading' } | { status: 'failed' } | { status: 'ready'; items: HistoryItem[] };

const LINES = [
  { key: 'overall', label: 'Overall', color: '#1d2a33', width: 3 },
  { key: 'history', label: 'History', color: '#5c788a', width: 1.5 },
  { key: 'communication', label: 'Communication', color: '#3d8a7a', width: 1.5 },
  { key: 'empathy', label: 'Empathy', color: '#c9893d', width: 1.5 },
  { key: 'reasoning', label: 'Clinical reasoning', color: '#8a5ca8', width: 1.5 },
] as const;

const AXIS = { fill: '#566a76', fontSize: 11 };
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Past consultations of the signed-in student, with a chart of the graded scores over time. */
export const HistoryScreen = ({ student }: HistoryScreenProps) => {
  const [load, setLoad] = useState<Load>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    getJson(`/history?studentId=${encodeURIComponent(student.id)}`, z.array(HistoryItemSchema))
      .then((items) => active && setLoad({ status: 'ready', items }))
      .catch(() => active && setLoad({ status: 'failed' }));
    return () => {
      active = false;
    };
  }, [student.id]);

  const items = load.status === 'ready' ? load.items : [];
  const graded = items
    .filter((i): i is HistoryItem & { scores: NonNullable<HistoryItem['scores']>; endedAt: string } => i.scores !== null && i.endedAt !== null)
    .toReversed()
    .map((i) => Object.assign({ date: day(i.endedAt) }, i.scores));

  return (
    <div className='screen dash-screen'>
      <DashBackdrop />
      <MenuBar label='History menu bar'>
        <BrandHome />
      </MenuBar>

      <main className='history'>
        <h1 className='history__title'>Your history</h1>

        <section className='history-pane glass glass--frost' aria-labelledby='h-growth'>
          <h2 className='history-pane__title' id='h-growth'>
            How you grew
          </h2>
          {graded.length >= 2 ? (
            <div
              className='history-chart'
              role='img'
              aria-label={`Overall score over ${graded.length} graded sessions, from ${graded[0]!.overall} to ${graded.at(-1)!.overall}`}>
              <ResponsiveContainer width='100%' height='100%'>
                <LineChart data={graded} margin={{ top: 8, right: 16, bottom: 0, left: -16 }}>
                  <ReferenceArea y1={0} y2={4.5} fill={BAND_DOT.fail} fillOpacity={0.05} />
                  <ReferenceArea y1={4.5} y2={6.5} fill={BAND_DOT.borderline} fillOpacity={0.06} />
                  <ReferenceArea y1={6.5} y2={10} fill={BAND_DOT.pass} fillOpacity={0.06} />
                  <CartesianGrid stroke='rgba(57, 84, 103, 0.12)' vertical={false} />
                  <XAxis dataKey='date' tick={AXIS} tickLine={false} axisLine={false} />
                  <YAxis domain={[0, 10]} ticks={[0, 2, 4, 6, 8, 10]} tick={AXIS} tickLine={false} axisLine={false} />
                  <Tooltip formatter={(value) => (typeof value === 'number' ? value.toFixed(1) : value)} />
                  <Legend iconType='plainline' wrapperStyle={{ fontSize: 12 }} />
                  {LINES.map((l) => (
                    <Line
                      key={l.key}
                      type='monotone'
                      dataKey={l.key}
                      name={l.label}
                      stroke={l.color}
                      strokeWidth={l.width}
                      dot={l.key === 'overall' ? { r: 3 } : false}
                      isAnimationActive={false}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className='history__empty'>
              {load.status === 'loading' ? 'Loading…' : 'The chart appears after two graded sessions. Practice and test sessions both count here.'}
            </p>
          )}
        </section>

        <section className='history-pane glass glass--frost' aria-labelledby='h-list'>
          <h2 className='history-pane__title' id='h-list'>
            Past consultations
          </h2>
          {items.length > 0 ? (
            <ol className='history-list'>
              {items.map((item) => (
                <li key={item.sessionId}>
                  <a className='history-row' href={`#/feedback/${item.demo ? DEMO_SESSION_ID : item.sessionId}`}>
                    <span className='history-row__when'>{item.endedAt ? when(item.endedAt) : ''}</span>
                    <span className='history-row__what'>
                      <strong>{item.title}</strong>
                      <small>
                        {BLOCK_LABEL[item.block]} · {LEVEL_LABEL[item.level]} · {MODE_LABEL[item.mode]}
                      </small>
                    </span>
                    {item.overallBand ? (
                      <span className={`tag tag--${item.overallBand}`}>{BAND_LABELS[item.overallBand]}</span>
                    ) : (
                      <span className='tag'>Grading</span>
                    )}
                    <span className='history-row__score'>{item.scores ? item.scores.overall.toFixed(1) : '–'}</span>
                  </a>
                </li>
              ))}
            </ol>
          ) : (
            <p className='history__empty' role='status'>
              {load.status === 'loading'
                ? 'Loading…'
                : load.status === 'failed'
                  ? 'Your history could not be loaded.'
                  : 'No finished consultations yet. Start a session from the dashboard.'}
            </p>
          )}
        </section>
      </main>
    </div>
  );
};
