import { useEffect, useId, useRef } from 'react';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  text: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog = ({ open, title, text, confirmLabel, cancelLabel = 'Cancel', onConfirm, onCancel }: ConfirmDialogProps) => {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLButtonElement>('[data-cancel]')?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onCancel();
      }
      if (event.key === 'Tab' && ref.current) {
        const buttons = [...ref.current.querySelectorAll('button')];
        const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
        event.preventDefault();
        buttons[(index + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length]?.focus();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      previous?.focus?.();
    };
  }, [open, onCancel]);

  if (!open) {
    return null;
  }
  return (
    <>
      <button type='button' className='scrim' aria-label={cancelLabel} tabIndex={-1} onClick={onCancel} />
      <div ref={ref} className='dialog glass' role='alertdialog' aria-modal='true' aria-labelledby={`${id}-t`} aria-describedby={`${id}-d`}>
        <h2 id={`${id}-t`}>{title}</h2>
        <p id={`${id}-d`}>{text}</p>
        <div className='dialog__actions'>
          <button className='btn' type='button' data-cancel onClick={onCancel}>
            {cancelLabel}
          </button>
          <button className='btn btn--primary' type='button' onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </>
  );
};
