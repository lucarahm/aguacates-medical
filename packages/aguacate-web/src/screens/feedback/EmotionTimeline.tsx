import { CartesianGrid, Line, LineChart, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

import type { EmotionalState, StateLogEntry } from '@aguacate/shared';

import { formatTime } from './format';

import type { FeedbackFinding } from './types';

type EmotionDimension = keyof EmotionalState;

const EMOTION_DIMENSIONS: EmotionDimension[] = ['anxiety', 'trust', 'frustration', 'understanding'];

const label = (dim: EmotionDimension) => dim.charAt(0).toUpperCase() + dim.slice(1);

const COLORS: Record<EmotionDimension, string> = {
  anxiety: '#c9893d',
  trust: '#3d8a7a',
  frustration: '#b8382d',
  understanding: '#5c788a',
};

const AXIS = { fill: '#566a76', fontSize: 11 };
const HAIR = 'rgba(57, 84, 103, 0.14)';
const TOOLTIP = {
  fontSize: 12,
  border: 0,
  borderRadius: 10,
  background: 'rgba(232, 242, 240, 0.94)',
  boxShadow: '0 8px 24px -10px rgba(29, 52, 64, 0.3)',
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
    <div className='feedback-chart'>
      <div className='feedback-chart__plot' role='img' aria-label='Patient emotional state over the session'>
        <ResponsiveContainer width='100%' height='100%'>
          <LineChart data={data} margin={{ top: 12, right: 12, bottom: 4, left: 0 }}>
            <CartesianGrid stroke={HAIR} vertical={false} />
            <XAxis
              dataKey='at'
              type='number'
              domain={['dataMin', 'dataMax']}
              tickFormatter={formatTime}
              tick={{ ...AXIS, fontFamily: 'JetBrains Mono, ui-monospace, monospace' }}
              stroke={HAIR}
            />
            <YAxis domain={[0, 10]} ticks={[0, 10]} tickFormatter={(v: number) => (v === 0 ? 'Low' : 'High')} tick={AXIS} stroke={HAIR} width={40} />
            <Tooltip labelFormatter={(v) => formatTime(Number(v))} contentStyle={TOOLTIP} />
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
                <ReferenceDot key={m.id} x={m.at} y={nearestValue(stateLog, m.at, 'anxiety')} r={5} fill='#1d2a33' stroke='#fff' strokeWidth={2} />
              ),
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <ul className='feedback-legend feedback-legend--start'>
        {EMOTION_DIMENSIONS.map((dim) => (
          <li key={dim}>
            <span className='feedback-legend__line' style={{ backgroundColor: COLORS[dim] }} />
            {label(dim)}
          </li>
        ))}
        {moments.length > 0 && (
          <li>
            <span className='feedback-legend__dot feedback-legend__dot--ink' />
            Key line
          </li>
        )}
      </ul>
    </div>
  );
};
