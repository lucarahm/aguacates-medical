export interface LogoProps {
  className?: string;
  label?: string;
}

/** Low-poly avocado half with a red pit. */
export const Logo = ({ className, label }: LogoProps) => (
  <svg viewBox='0 0 40 48' className={className} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
    <polygon points='20,2 27,6 31,15 36,27 35,38 28,45 20,47 12,45 5,38 4,27 9,15 13,6' fill='#395467' />
    <polygon points='20,2 13,6 9,15 20,12' fill='#5c788a' />
    <polygon points='20,2 27,6 31,15 20,12' fill='#4a6779' />
    <polygon points='20,6 25,9 28,17 32,28 31,37 26,42 20,43 14,42 9,37 8,28 12,17 15,9' fill='#e4efed' />
    <polygon points='20,6 15,9 12,17 8,28 20,22' fill='#f3f8f7' />
    <g className='logo__pit'>
      <polygon points='20,23 27,27 27,35 20,39 13,35 13,27' fill='#cf2f23' />
      <polygon points='20,23 13,27 20,31' fill='#ff5446' />
      <polygon points='20,23 27,27 20,31' fill='#e83c2e' />
      <polygon points='13,27 13,35 20,31' fill='#e83c2e' />
      <polygon points='27,27 27,35 20,31' fill='#b5251b' />
      <polygon points='13,35 20,39 20,31' fill='#c52b20' />
      <polygon points='27,35 20,39 20,31' fill='#961c14' />
    </g>
  </svg>
);
