import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer } from 'recharts';

import type { Band, StudentFeedback } from '@aguacate/shared';

import { BAND_COLORS, BAND_LABELS, DOMAIN_LABELS } from './format';

const RING: Record<Band, number> = { fail: 1, borderline: 2, pass: 3 };
const RING_LABELS: Record<number, string> = { 1: BAND_LABELS.fail, 2: BAND_LABELS.borderline, 3: BAND_LABELS.pass };

interface DotProps {
  cx?: number;
  cy?: number;
  payload?: { band: Band };
}

const BandDot = ({ cx, cy, payload }: DotProps) =>
  cx === undefined || cy === undefined || !payload ? null : (
    <circle cx={cx} cy={cy} r={7} fill={BAND_COLORS[payload.band]} stroke='#fff' strokeWidth={2} />
  );

export const BandRadar = ({ domains }: { domains: StudentFeedback['domains'] }) => {
  const data = domains.map((d) => ({ domain: DOMAIN_LABELS[d.domain], ring: RING[d.band], band: d.band }));

  return (
    <div className='flex h-full w-full flex-col'>
      <div className='min-h-0 flex-1' role='img' aria-label='Radar chart of your result per domain'>
        <ResponsiveContainer width='100%' height='100%'>
          <RadarChart data={data} outerRadius='84%' margin={{ top: 20, right: 88, bottom: 20, left: 88 }}>
            <PolarGrid gridType='circle' stroke='#d4d4d4' />
            <PolarAngleAxis dataKey='domain' tick={{ fill: '#262626', fontSize: 14 }} />
            <PolarRadiusAxis domain={[0, 3]} ticks={[1, 2, 3]} tick={false} axisLine={false} />
            <Radar dataKey='ring' stroke='#525252' strokeWidth={2} fill='#525252' fillOpacity={0.12} dot={BandDot} isAnimationActive={false} />
          </RadarChart>
        </ResponsiveContainer>
      </div>
      <ul className='flex justify-center gap-5 pt-2 text-xs text-neutral-600'>
        {(['fail', 'borderline', 'pass'] as const).map((band) => (
          <li key={band} className='flex items-center gap-1.5'>
            <span className='inline-block h-2.5 w-2.5 rounded-full' style={{ backgroundColor: BAND_COLORS[band] }} />
            {RING_LABELS[RING[band]]}
          </li>
        ))}
        <li className='text-neutral-400'>centre to edge</li>
      </ul>
    </div>
  );
};
