import { CartesianGrid, Line, LineChart, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

import type { EmotionalState, StateLogEntry, Tone, TurnTone } from '@aguacate/shared';

import { formatTime } from './format';
import { jumpToTurn } from './Stamp';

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

/** A student line moves the patient most on one dimension, so its marker sits on that line. */
const TONE_MARKER: Record<Exclude<Tone, 'neutral'>, { dimension: EmotionDimension; good: boolean; text: string }> = {
  empathic: { dimension: 'trust', good: true, text: 'Empathic line' },
  dismissive: { dimension: 'frustration', good: false, text: 'Dismissive line' },
  rushed: { dimension: 'frustration', good: false, text: 'Rushed line' },
  premature_reassurance: { dimension: 'anxiety', good: false, text: 'Reassured too early' },
  jargon: { dimension: 'understanding', good: false, text: 'Unexplained jargon' },
};

const GOOD = '#3d8a7a';
const BAD = '#1d2a33';

const valueAt = (log: StateLogEntry[], at: number, dim: EmotionDimension): number => {
  const before = log.filter((e) => e.at <= at);
  return (before.at(-1) ?? log[0])?.state[dim] ?? 0;
};

interface Row extends EmotionalState {
  at: number;
}

const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);

/** Values at the hovered time with their change since the previous entry, and the student lines in that stretch. */
const TimelineTip = ({ active, payload, rows, tones }: { active?: boolean; payload?: { payload: Row }[]; rows: Row[]; tones: TurnTone[] }) => {
  const row = active ? payload?.[0]?.payload : undefined;
  if (!row) {
    return null;
  }
  const index = rows.findIndex((r) => r.at === row.at);
  const previous = index > 0 ? rows[index - 1] : undefined;
  const until = rows[index + 1]?.at ?? Number.POSITIVE_INFINITY;
  const lines = tones.filter((t) => t.tone !== 'neutral' && t.at >= row.at && t.at < until);

  return (
    <div className='feedback-tip'>
      <p className='feedback-tip__time'>{formatTime(row.at)}</p>
      <ul className='feedback-tip__values'>
        {EMOTION_DIMENSIONS.map((dim) => (
          <li key={dim}>
            <span className='feedback-tip__dot' style={{ backgroundColor: COLORS[dim] }} />
            {label(dim)}
            <b>{row[dim]}</b>
            {previous && row[dim] !== previous[dim] && <i>{signed(row[dim] - previous[dim])}</i>}
          </li>
        ))}
      </ul>
      {lines.map((t) => (
        <p key={t.at} className='feedback-tip__line'>
          <b>{TONE_MARKER[t.tone as Exclude<Tone, 'neutral'>].text}</b> {formatTime(t.at)}: &ldquo;{t.quote}&rdquo;
        </p>
      ))}
    </div>
  );
};

export interface EmotionTimelineProps {
  stateLog: StateLogEntry[];
  tones: TurnTone[];
}

export const EmotionTimeline = ({ stateLog, tones }: EmotionTimelineProps) => {
  const data: Row[] = stateLog.map((e) => ({ at: e.at, ...e.state }));
  const markers = tones.filter((t): t is TurnTone & { tone: Exclude<Tone, 'neutral'> } => t.tone !== 'neutral');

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
            <Tooltip content={<TimelineTip rows={data} tones={tones} />} />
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
            {markers.map((m) => {
              const { dimension, good } = TONE_MARKER[m.tone];
              return (
                <ReferenceDot
                  key={`${m.at}-${m.tone}`}
                  x={m.at}
                  y={valueAt(stateLog, m.at, dimension)}
                  r={6}
                  fill={good ? GOOD : BAD}
                  stroke='#fff'
                  strokeWidth={2}
                  style={{ cursor: 'pointer' }}
                  onClick={() => jumpToTurn(m.at)}
                />
              );
            })}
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
        {markers.length > 0 && (
          <>
            <li>
              <span className='feedback-legend__dot' style={{ backgroundColor: GOOD }} />
              Empathic line
            </li>
            <li>
              <span className='feedback-legend__dot feedback-legend__dot--ink' />
              Line to work on
            </li>
            <li className='feedback-legend__note'>click a dot to read the line</li>
          </>
        )}
      </ul>
    </div>
  );
};
