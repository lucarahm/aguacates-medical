import type { SVGProps } from 'react';

const paths = {
  ecg: <path d='M2 12h4l2-5 3 10 3-13 2 8h6' />,
  flask: (
    <>
      <path d='M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6A2 2 0 0 0 19 18l-5-9V3' />
      <path d='M7.5 15h9' />
    </>
  ),
  chevDown: <path d='M6 9l6 6 6-6' />,
  chevRight: <path d='m9 6 6 6-6 6' />,
  arrowRight: <path d='M5 12h14M13 6l6 6-6 6' />,
  arrowLeft: <path d='M19 12H5M11 6l-6 6 6 6' />,
  lock: (
    <>
      <rect x='5' y='11' width='14' height='10' rx='2' />
      <path d='M8 11V7a4 4 0 0 1 8 0v4' />
    </>
  ),
  card: (
    <>
      <rect x='3.5' y='5' width='17' height='14' rx='2.5' />
      <path d='M7.5 9.5h5M7.5 13h9M7.5 16h6' />
    </>
  ),
  note: (
    <>
      <path d='M14 4H6.5A1.5 1.5 0 0 0 5 5.5v13A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V9' />
      <path d='M8.5 12.5h5M8.5 16h7M17.5 3.5l2 2-6 6H11.5v-2z' />
    </>
  ),
  lines: <path d='M4.5 6.5h11M4.5 10.5h15M4.5 14.5h9M4.5 18.5h13' />,
  bulb: <path d='M9 17.5h6M10 20.5h4M12 3.5a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2v.6h5v-.6c0-.8.4-1.5 1-2A6 6 0 0 0 12 3.5Z' />,
  keys: (
    <>
      <rect x='2.5' y='6' width='19' height='12' rx='2.5' />
      <path d='M6 10h.01M9.3 10h.01M12.6 10h.01M15.9 10h.01M7.5 14h9' />
    </>
  ),
  mic: (
    <>
      <rect x='9' y='3.5' width='6' height='11' rx='3' />
      <path d='M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5' />
    </>
  ),
  micOff: (
    <>
      <path d='M15 10V6.5a3 3 0 0 0-5.6-1.5M9 9v2.5a3 3 0 0 0 4.6 2.5' />
      <path d='M5.5 11.5a6.5 6.5 0 0 0 10.4 5.2M18.5 11.5a6.5 6.5 0 0 1-.6 2.7M12 18v2.5M3.5 3.5l17 17' />
    </>
  ),
  pause: <path d='M9 6v12M15 6v12' />,
  play: <path d='M8 5.5v13l10-6.5Z' />,
  captions: (
    <>
      <rect x='3' y='5.5' width='18' height='13' rx='2.5' />
      <path d='M10.5 10.2a2.2 2.2 0 1 0 0 3.6M16.5 10.2a2.2 2.2 0 1 0 0 3.6' />
    </>
  ),
  plus: <path d='M12 5v14M5 12h14' />,
  close: <path d='M6 6l12 12M18 6 6 18' />,
  check: <path d='m5.5 12.5 4 4 9-9' />,
  history: (
    <>
      <path d='M3.5 12a8.5 8.5 0 1 0 2.5-6' />
      <path d='M3.5 4v4h4M12 7.5V12l3 2' />
    </>
  ),
  grid: (
    <>
      <rect x='4' y='4' width='6.5' height='6.5' rx='1.5' />
      <rect x='13.5' y='4' width='6.5' height='6.5' rx='1.5' />
      <rect x='4' y='13.5' width='6.5' height='6.5' rx='1.5' />
      <rect x='13.5' y='13.5' width='6.5' height='6.5' rx='1.5' />
    </>
  ),
  clipboard: (
    <>
      <rect x='5' y='4.5' width='14' height='16.5' rx='2' />
      <path d='M9 4.5V3.5h6v1M8.5 10h7M8.5 13.5h7M8.5 17h4' />
    </>
  ),
  chat: <path d='M4.5 6.5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H11l-4.5 3.5v-3.5h0a2 2 0 0 1-2-2Z' />,
  heart: <path d='M12 19.5s-7.5-4.4-7.5-10A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 7.5 2.5c0 5.6-7.5 10-7.5 10Z' />,
  person: (
    <>
      <circle cx='12' cy='8' r='3.5' />
      <path d='M5 20a7 7 0 0 1 14 0' />
    </>
  ),
  sparkle: <path d='M12 3.5 13.8 10.2 20.5 12 13.8 13.8 12 20.5 10.2 13.8 3.5 12 10.2 10.2Z' />,
} as const;

export type IconName = keyof typeof paths;

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  name: IconName;
  size?: 'xs' | 'sm' | 'md';
}

export const Icon = ({ name, size = 'md', className, ...rest }: IconProps) => (
  <svg viewBox='0 0 24 24' aria-hidden='true' className={`icon ${size === 'md' ? '' : `icon--${size}`} ${className ?? ''}`} {...rest}>
    {paths[name]}
  </svg>
);
