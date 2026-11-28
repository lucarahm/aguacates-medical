import { useEffect, useId, useState, type ReactNode } from 'react';

import { Icon } from '@/components/Icon';

import { onDetailsRequested } from './details';

/**
 * One divider between the summary of the page and its details. Closed, the details are not on the page. A link that points into
 * them (the Sections menu, a timestamp) opens it by itself.
 */
export const MoreDetails = ({ contents, children }: { contents: string; children: ReactNode }) => {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  useEffect(() => onDetailsRequested(() => setOpen(true)), []);

  return (
    <div className='feedback-more'>
      <button
        type='button'
        className='feedback-more__toggle'
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen(!open)}>
        <span className='feedback-more__rule' aria-hidden='true' />
        <span className='feedback-more__label'>
          <span className='feedback-more__title'>{open ? 'Fewer details' : 'More details'}</span>
          {!open && <span className='feedback-more__contents'>{contents}</span>}
        </span>
        <Icon name='chevDown' size='sm' className={`feedback-more__chevron ${open ? 'is-open' : ''}`} />
        <span className='feedback-more__rule' aria-hidden='true' />
      </button>
      {open && (
        <div id={panelId} className='feedback-details'>
          {children}
        </div>
      )}
    </div>
  );
};
