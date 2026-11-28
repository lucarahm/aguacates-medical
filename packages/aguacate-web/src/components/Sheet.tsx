import type { ReactNode } from 'react';

export interface SheetProps {
  title: string;
  titleId: string;
  className?: string;
  children: ReactNode;
}

/** A centred glass window over the dimmed scene, for the steps before and after the live session. */
export const Sheet = ({ title, titleId, className, children }: SheetProps) => (
  <section className={`sheet glass ${className ?? ''}`} aria-labelledby={titleId}>
    <div className='sheet__bar'>
      <h1 className='sheet__title' id={titleId}>
        {title}
      </h1>
    </div>
    {children}
  </section>
);
