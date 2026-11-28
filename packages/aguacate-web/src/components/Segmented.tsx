import type { CSSProperties } from 'react';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
}

export interface SegmentedProps<T extends string> {
  name: string;
  label: string;
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
}

/** Radio group with a thumb that slides to the selected option. */
export const Segmented = <T extends string>({ name, label, options, value, onChange }: SegmentedProps<T>) => {
  const index = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const style = { '--count': options.length, '--index': index } as CSSProperties;
  return (
    <div className='seg' role='radiogroup' aria-label={label} style={style}>
      <span className='seg__thumb' aria-hidden='true' />
      {options.map((o) => (
        <label key={o.value}>
          <input type='radio' name={name} value={o.value} checked={value === o.value} disabled={o.disabled} onChange={() => onChange(o.value)} />
          <span>{o.label}</span>
        </label>
      ))}
    </div>
  );
};
