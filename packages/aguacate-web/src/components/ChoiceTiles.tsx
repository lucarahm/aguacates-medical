import { Icon, type IconName } from './Icon';

export interface ChoiceTile<T extends string> {
  value: T;
  label: string;
  icon: IconName;
}

export interface ChoiceTilesProps<T extends string> {
  name: string;
  label: string;
  options: ChoiceTile<T>[];
  value: T;
  onChange: (value: T) => void;
  describedBy?: string;
}

/** Radio group of equal tiles, each with an icon above its label. Wraps onto a second line on narrow screens. */
export const ChoiceTiles = <T extends string>({ name, label, options, value, onChange, describedBy }: ChoiceTilesProps<T>) => (
  <div className='tiles' role='radiogroup' aria-label={label} aria-describedby={describedBy}>
    {options.map((o) => (
      <label key={o.value} className='tile' aria-label={o.label}>
        <input type='radio' name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
        <span className='tile__face'>
          <span className='tile__icon'>
            <Icon name={o.icon} />
          </span>
          <span className='tile__label'>{o.label}</span>
        </span>
      </label>
    ))}
  </div>
);
