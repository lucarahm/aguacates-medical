import { useEffect, useId, useRef, type FormEvent, type ReactNode } from 'react';

import { Icon } from '@/components/Icon';

export interface ModalProps {
  title: string;
  submitLabel: string;
  busy?: boolean;
  wide?: boolean;
  onSubmit: () => void;
  onClose: () => void;
  children: ReactNode;
}

/** The station-card sheet as a modal form over the board. */
export const Modal = ({ title, submitLabel, busy, wide, onSubmit, onClose, children }: ModalProps) => {
  const id = useId();
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('input, textarea, select')?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      previous?.focus?.();
    };
  }, [onClose]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!busy) {
      onSubmit();
    }
  };

  return (
    <div className='creator-modal'>
      <button type='button' className='scrim' aria-label='Close' tabIndex={-1} onClick={onClose} />
      <form
        ref={ref}
        className={`sheet glass creator-modal__sheet ${wide ? 'is-wide' : ''}`}
        role='dialog'
        aria-modal='true'
        aria-labelledby={`${id}-t`}
        onSubmit={submit}>
        <div className='sheet__bar creator-modal__bar'>
          <h2 className='sheet__title' id={`${id}-t`}>
            {title}
          </h2>
          <button type='button' className='creator-modal__close' aria-label='Close' onClick={onClose}>
            <Icon name='close' size='sm' />
          </button>
        </div>
        <div className='sheet__body creator-modal__body'>{children}</div>
        <div className='sheet__actions creator-modal__actions'>
          <button className='btn' type='button' onClick={onClose}>
            Cancel
          </button>
          <button className='btn btn--primary' type='submit' disabled={busy}>
            {busy ? 'Saving…' : submitLabel}
            {!busy && <Icon name='arrowRight' size='sm' />}
          </button>
        </div>
      </form>
    </div>
  );
};

/** Lines of a textarea as a list, without empty lines. */
export const linesOf = (text: string): string[] =>
  text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
