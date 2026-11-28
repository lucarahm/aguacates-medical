import type { MouseEvent } from 'react';

import { Logo } from './Logo';

export interface BrandHomeProps {
  /** Overrides the hash link, for screens that return to the dashboard through their own state. */
  onHome?: () => void;
  /** Text after the name, for example "Voice lab". */
  suffix?: string;
}

/** The logo and name in the menu bar. It links back to the dashboard. */
export const BrandHome = ({ onHome, suffix }: BrandHomeProps) => {
  const click = (event: MouseEvent<HTMLAnchorElement>) => {
    if (onHome) {
      event.preventDefault();
      onHome();
    }
  };
  return (
    <a className='menubar__brand menubar__brand--link' href='#/' onClick={click} aria-label='CATE AI: back to the dashboard'>
      <Logo className='menubar__logo' />
      CATE AI{suffix ? ` · ${suffix}` : ''}
    </a>
  );
};
