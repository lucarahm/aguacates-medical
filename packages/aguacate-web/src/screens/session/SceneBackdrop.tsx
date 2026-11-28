import { useEffect, useState } from 'react';

import type { PatientSceneProps } from '@/scene';

import './backdrop.css';

export interface SceneBackdropProps extends PatientSceneProps {
  /** Zoom on the patient's head and shoulders. Not in the `PatientScene` contract yet. */
  zoomed?: boolean;
  /** Slow idle camera pan. Not in the `PatientScene` contract yet. */
  pan?: boolean;
  dimmed?: boolean;
}

// Head and shoulders of the patient in office.webp (1672 × 941 image units), drawn at object-position 50% 42%.
const IMAGE = { w: 1672, h: 941, headX: 845, headY: 490, posY: 0.42 };

const zoomOrigin = () => {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const s = Math.max(vw / IMAGE.w, vh / IMAGE.h);
  const x = IMAGE.headX * s - (IMAGE.w * s - vw) * 0.5;
  const y = IMAGE.headY * s - (IMAGE.h * s - vh) * IMAGE.posY;
  return `${Math.round(x)}px ${Math.round(y)}px`;
};

// TODO: remove stub
// Static image in place of the WS1 Three.js scene. Swap it for `PatientScene` from '@/scene' once WS1 lands.
export const SceneBackdrop = ({ phase, mood, speaking, zoomed = false, pan = true, dimmed = false }: SceneBackdropProps) => {
  const [origin, setOrigin] = useState(zoomOrigin);

  useEffect(() => {
    const onResize = () => setOrigin(zoomOrigin());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  return (
    <div
      className={`backdrop ${zoomed ? 'is-zoomed' : ''} ${pan ? '' : 'no-pan'} ${dimmed ? 'is-dimmed' : ''}`}
      style={{ transformOrigin: origin }}
      data-phase={phase}
      data-mood={mood}
      data-speaking={speaking ?? 'none'}>
      <img
        className='backdrop__img'
        src='/scene/office.webp'
        alt='A white consulting room. A red low-poly patient with an LED visor sits in the chair across the desk.'
      />
    </div>
  );
};
