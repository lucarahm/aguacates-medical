/** The patient's head: rounded comic outline, flat red facets and the LED visor. */
export const PatientAvatar = () => (
  <svg viewBox='0 0 40 40'>
    <path d='M20,3.5C29,3.5 34,10.5 34,19.5C34,28.5 28,36 20,36C12,36 6,28.5 6,19.5C6,10.5 11,3.5 20,3.5Z' fill='#e83c2e' />
    <path d='M24,4.2C31,6.5 34,12.5 34,19.5C34,28.5 28,36 20,36C25.5,32 28.5,26.5 28.5,19.5C28.5,12.5 27,7.5 24,4.2Z' fill='#b5251b' />
    <polygon points='10.5,9 20,3.8 17,13' fill='#ff5446' />
    <polygon points='7.5,26 15,34.5 16.5,27' fill='#cf2f23' />
    <path d='M12,10.5Q14.5,6.5 19,5.2Q15.5,8.5 13.6,12.5Z' fill='#ffffff' opacity='0.85' />
    <circle cx='10.6' cy='14.2' r='1' fill='#ffffff' opacity='0.85' />
    <path d='M6.4,16Q20,12 33.6,16L33.2,24.4Q20,27.6 6.8,24.4Z' fill='#14181b' />
    <path d='M8.5,16.2Q20,13.4 31.5,16.2' fill='none' stroke='#ffffff' strokeWidth='0.8' strokeLinecap='round' opacity='0.3' />
    <rect x='12.8' y='17.6' width='5.8' height='4.6' rx='1.8' fill='#9af3e2' />
    <rect x='21.4' y='17.6' width='5.8' height='4.6' rx='1.8' fill='#9af3e2' />
    <path
      d='M20,3.5C29,3.5 34,10.5 34,19.5C34,28.5 28,36 20,36C12,36 6,28.5 6,19.5C6,10.5 11,3.5 20,3.5Z'
      fill='none'
      stroke='#4a0f0a'
      strokeWidth='1.6'
    />
  </svg>
);

/** The student: a red cross. */
export const StudentAvatar = () => (
  <svg viewBox='0 0 24 24' className='avatar__cross'>
    <path d='M9.5 4.5h5v5h5v5h-5v5h-5v-5h-5v-5h5z' fill='#e5322d' />
  </svg>
);
