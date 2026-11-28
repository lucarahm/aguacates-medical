import type { ReactNode } from 'react';

import './field.css';

/** One setting row: the label on the left, the control and an optional hint on the right. */
export const Field = ({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) => (
  <div className='start-field'>
    <span className='start-field__label' id={`${id}-label`}>
      {label}
    </span>
    <div className='start-field__control'>
      {children}
      {hint && (
        <p className='hint-text' id={`${id}-hint`}>
          {hint}
        </p>
      )}
    </div>
  </div>
);

/** A yes/no option: a switch with its label and a short explanation. */
export const Toggle = ({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) => (
  <label className={`switch start-toggle ${disabled ? 'is-disabled' : ''}`} aria-label={label}>
    <span className='start-toggle__text'>
      <span className='start-toggle__title'>{label}</span>
      <span className='hint-text'>{hint}</span>
    </span>
    <input type='checkbox' role='switch' aria-checked={checked} checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    <span className='switch__track' />
  </label>
);
