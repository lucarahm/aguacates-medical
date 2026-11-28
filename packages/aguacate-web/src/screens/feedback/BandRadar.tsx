import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer } from 'recharts';

import type { Band } from '@aguacate/shared';

import { BAND_DOT, BAND_LABELS, DOMAIN_LABELS } from './format';

import type { FeedbackDomain } from './types';

const RING: Record<Band, number> = { fail: 1, borderline: 2, pass: 3 };
const BANDS: Band[] = ['fail', 'borderline', 'pass'];

interface DotProps {
  cx?: number;
  cy?: number;
  payload?: { band: Band };
}

const BandDot = ({ cx, cy, payload }: DotProps) =>
  cx === undefined || cy === undefined || !payload ? null : (
    <circle cx={cx} cy={cy} r={7} fill={BAND_DOT[payload.band]} stroke='#fff' strokeWidth={2.5} />
  );

/** One axis per skill. The overall result is the headline, not an axis. */
export const BandRadar = ({ domains }: { domains: FeedbackDomain[] }) => {
  const data = domains.filter((d) => d.domain !== 'global').map((d) => ({ domain: DOMAIN_LABELS[d.domain], ring: RING[d.band], band: d.band }));

  return (
    <div className='flex h-full w-full flex-col'>
      <div className='min-h-0 flex-1' role='img' aria-label='Your result per skill'>
        <ResponsiveContainer width='100%' height='100%'>
          <RadarChart data={data} startAngle={135} endAngle={-225} outerRadius='100%' margin={{ top: 40, right: 92, bottom: 40, left: 92 }}>
            <PolarGrid gridType='circle' stroke='#e5e5ea' />
            <PolarAngleAxis dataKey='domain' tick={{ fill: '#1d1d1f', fontSize: 14, fontWeight: 500 }} />
            <PolarRadiusAxis domain={[0, 3]} ticks={[1, 2, 3]} tick={false} axisLine={false} />
            <Radar dataKey='ring' stroke='#404040' strokeWidth={2} fill='#404040' fillOpacity={0.12} dot={BandDot} isAnimationActive={false} />
          </RadarChart>
        </ResponsiveContainer>
      </div>
      <ul className='flex justify-center gap-5 pt-2 text-xs text-neutral-500'>
        {BANDS.map((band) => (
          <li key={band} className='flex items-center gap-1.5'>
            <span className='inline-block h-2.5 w-2.5 rounded-full' style={{ backgroundColor: BAND_DOT[band] }} />
            {BAND_LABELS[band]}
          </li>
        ))}
        <li className='text-neutral-400'>from the centre outwards</li>
      </ul>
    </div>
  );
};
