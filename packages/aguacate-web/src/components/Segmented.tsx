import type { CSSProperties, ReactNode } from 'react';

import { Icon, type IconName } from './Icon';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: IconName;
  /** A second line under the label. Any option with one makes the whole control the taller rich variant. */
  description?: string;
  disabled?: boolean;
  /** Replaces the label on the option face, for example with an inline input. The label still names the option for screen readers. */
  content?: ReactNode;
}

export interface SegmentedProps<T extends string> {
  name: string;
  label: string;
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Id of a hint that describes the whole group. */
  describedBy?: string;
}

/** Radio group with a thumb that slides to the selected option. */
export const Segmented = <T extends string>({ name, label, options, value, onChange, describedBy }: SegmentedProps<T>) => {
  const index = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const style = { '--count': options.length, '--index': index } as CSSProperties;
  const rich = options.some((o) => o.description);
  return (
    <div className={rich ? 'seg seg--rich' : 'seg'} role='radiogroup' aria-label={label} aria-describedby={describedBy} style={style}>
      <span className='seg__thumb' aria-hidden='true' />
      {options.map((o) => (
        <label key={o.value}>
          <input
            type='radio'
            name={name}
            value={o.value}
            aria-label={o.content ? o.label : undefined}
            checked={value === o.value}
            disabled={o.disabled}
            onChange={() => onChange(o.value)}
          />
          {rich ? (
            <span>
              {o.icon && (
                <span className='seg__icon'>
                  <Icon name={o.icon} />
                </span>
              )}
              <span className='seg__text'>
                <strong>{o.label}</strong>
                {o.description && <small>{o.description}</small>}
              </span>
            </span>
          ) : (
            <span>
              {o.icon && <Icon name={o.icon} size='sm' />}
              {o.content ?? o.label}
            </span>
          )}
        </label>
      ))}
    </div>
  );
};
