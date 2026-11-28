import { useSyncExternalStore } from 'react';
import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer } from 'recharts';

import type { Band } from '@aguacate/shared';

import { BAND_DOT, BAND_LABELS, DOMAIN_LABELS } from './format';

import type { FeedbackDomain } from './types';

const RING: Record<Band, number> = { fail: 1, borderline: 2, pass: 3 };
const BANDS: Band[] = ['fail', 'borderline', 'pass'];
const INK = '#1d2a33';
const SLATE = '#395467';
const HAIR = 'rgba(57, 84, 103, 0.18)';

const NARROW = '(max-width: 480px)';
const subscribe = (onChange: () => void) => {
  const query = window.matchMedia(NARROW);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
};
const useNarrow = () => useSyncExternalStore(subscribe, () => window.matchMedia(NARROW).matches);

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
  const narrow = useNarrow();
  const side = narrow ? 94 : 76;
  const data = domains.filter((d) => d.domain !== 'global').map((d) => ({ domain: DOMAIN_LABELS[d.domain], ring: RING[d.band], band: d.band }));

  return (
    <div className='feedback-chart'>
      <div className='feedback-chart__plot feedback-radar' role='img' aria-label='Your result per skill'>
        <ResponsiveContainer width='100%' height='100%'>
          <RadarChart data={data} startAngle={135} endAngle={-225} outerRadius='100%' margin={{ top: 30, right: side, bottom: 30, left: side }}>
            <PolarGrid gridType='circle' stroke={HAIR} />
            <PolarAngleAxis dataKey='domain' tick={{ fill: INK, fontSize: narrow ? 11 : 12, fontWeight: 550 }} />
            <PolarRadiusAxis domain={[0, 3]} ticks={[1, 2, 3]} tick={false} axisLine={false} />
            <Radar dataKey='ring' stroke={SLATE} strokeWidth={2} fill={SLATE} fillOpacity={0.14} dot={BandDot} isAnimationActive={false} />
          </RadarChart>
        </ResponsiveContainer>
      </div>
      <ul className='feedback-legend'>
        {BANDS.map((band) => (
          <li key={band}>
            <span className='feedback-legend__dot' style={{ backgroundColor: BAND_DOT[band] }} />
            {BAND_LABELS[band]}
          </li>
        ))}
        <li className='feedback-legend__note'>from the centre outwards</li>
      </ul>
    </div>
  );
};
