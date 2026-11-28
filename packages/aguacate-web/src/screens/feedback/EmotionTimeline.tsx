import { CartesianGrid, Line, LineChart, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

import type { EmotionalState, StateLogEntry } from '@aguacate/shared';

import { formatTime } from './format';

import type { FeedbackFinding } from './types';

type EmotionDimension = keyof EmotionalState;

const EMOTION_DIMENSIONS: EmotionDimension[] = ['anxiety', 'trust', 'frustration', 'understanding'];

const label = (dim: EmotionDimension) => dim.charAt(0).toUpperCase() + dim.slice(1);

const COLORS: Record<EmotionDimension, string> = {
  anxiety: '#ff9500',
  trust: '#34c759',
  frustration: '#ff3b30',
  understanding: '#0a84ff',
};

const nearestValue = (log: StateLogEntry[], at: number, dim: EmotionDimension): number => {
  const before = log.filter((e) => e.at <= at);
  return (before.at(-1) ?? log[0])?.state[dim] ?? 0;
};

export interface EmotionTimelineProps {
  stateLog: StateLogEntry[];
  moments: FeedbackFinding[];
}

export const EmotionTimeline = ({ stateLog, moments }: EmotionTimelineProps) => {
  const data = stateLog.map((e) => ({ at: e.at, ...e.state }));

  return (
    <div className='flex h-full min-h-0 flex-col'>
      <div className='min-h-0 flex-1' role='img' aria-label='Patient emotional state over the session'>
        <ResponsiveContainer width='100%' height='100%'>
          <LineChart data={data} margin={{ top: 12, right: 16, bottom: 4, left: 0 }}>
            <CartesianGrid stroke='#e5e5ea' vertical={false} />
            <XAxis dataKey='at' type='number' domain={['dataMin', 'dataMax']} tickFormatter={formatTime} tick={{ fill: '#737373', fontSize: 12 }} />
            <YAxis
              domain={[0, 10]}
              ticks={[0, 10]}
              tickFormatter={(v: number) => (v === 0 ? 'Low' : 'High')}
              tick={{ fill: '#737373', fontSize: 12 }}
              width={44}
            />
            <Tooltip labelFormatter={(v) => formatTime(Number(v))} contentStyle={{ fontSize: 12 }} />
            {EMOTION_DIMENSIONS.map((dim) => (
              <Line
                key={dim}
                dataKey={dim}
                name={label(dim)}
                type='stepAfter'
                stroke={COLORS[dim]}
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
            ))}
            {moments.map((m) =>
              m.at === null ? null : (
                <ReferenceDot key={m.id} x={m.at} y={nearestValue(stateLog, m.at, 'anxiety')} r={5} fill='#171717' stroke='#fff' strokeWidth={2} />
              ),
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <ul className='mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-600'>
        {EMOTION_DIMENSIONS.map((dim) => (
          <li key={dim} className='flex items-center gap-2'>
            <span className='inline-block h-0.5 w-5' style={{ backgroundColor: COLORS[dim] }} />
            {label(dim)}
          </li>
        ))}
        <li className='flex items-center gap-2'>
          <span className='inline-block h-2.5 w-2.5 rounded-full bg-neutral-900' />
          Key line
        </li>
      </ul>
    </div>
  );
};
