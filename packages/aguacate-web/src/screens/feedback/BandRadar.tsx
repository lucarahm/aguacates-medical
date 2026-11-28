import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer } from 'recharts';

import type { Band, StudentFeedback } from '@aguacate/shared';

import { BAND_LABELS, DOMAIN_LABELS } from './format';

const RING: Record<Band, number> = { fail: 1, borderline: 2, pass: 3 };
const RING_LABELS: Record<number, string> = { 1: BAND_LABELS.fail, 2: BAND_LABELS.borderline, 3: BAND_LABELS.pass };

export const BandRadar = ({ domains }: { domains: StudentFeedback['domains'] }) => {
  const data = domains.map((d) => ({ domain: DOMAIN_LABELS[d.domain], ring: RING[d.band] }));

  return (
    <div className='h-80 w-full' role='img' aria-label='Radar chart of your result per domain'>
      <ResponsiveContainer width='100%' height='100%'>
        <RadarChart data={data} outerRadius='72%'>
          <PolarGrid gridType='circle' stroke='#d4d4d4' />
          <PolarAngleAxis dataKey='domain' tick={{ fill: '#404040', fontSize: 13 }} />
          <PolarRadiusAxis
            angle={90}
            domain={[0, 3]}
            ticks={[1, 2, 3]}
            tickFormatter={(v: number) => RING_LABELS[v] ?? ''}
            tick={{ fill: '#737373', fontSize: 10 }}
            axisLine={false}
          />
          <Radar dataKey='ring' stroke='#047857' fill='#047857' fillOpacity={0.18} strokeWidth={2} isAnimationActive={false} />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
};
