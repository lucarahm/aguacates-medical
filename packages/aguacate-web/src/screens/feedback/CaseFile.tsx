import { BAND_TEXT, BAND_TINT, formatTime } from './format';

import type { FeedbackData } from './types';

const PAPER = 'rounded-lg border border-neutral-300 bg-[#fffef8]';

const Checkbox = ({ checked }: { checked: boolean }) => (
  <span
    aria-hidden='true'
    className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-[3px] border ${checked ? 'border-neutral-800 bg-neutral-800 text-white' : 'border-neutral-400 bg-white'}`}>
    {checked && (
      <svg viewBox='0 0 12 12' className='h-3 w-3' fill='none' stroke='currentColor' strokeWidth='2' strokeLinecap='round' strokeLinejoin='round'>
        <path d='M2.5 6.5l2.5 2.5 4.5-5.5' />
      </svg>
    )}
  </span>
);

const Label = ({ children }: { children: string }) => <p className='text-[11px] font-medium tracking-wider text-neutral-500 uppercase'>{children}</p>;

export const CaseFile = ({ data }: { data: FeedbackData }) => {
  const { patient, expected, studentReport, feedback, facts } = data;
  const rows = facts.map((fact) => ({ fact, finding: feedback.findings.find((f) => f.factId === fact.id) }));
  const asked = rows.filter((r) => r.finding?.elicited).length;
  const matched = studentReport.workingDiagnosis.trim().toLowerCase() === expected.workingDiagnosis.trim().toLowerCase();

  return (
    <article className={`${PAPER} flex h-full min-h-0 flex-col`} aria-label='Case file'>
      <header className='flex items-baseline justify-between gap-4 border-b border-neutral-300 px-5 py-3'>
        <h2 className='text-xs font-semibold tracking-widest text-neutral-700 uppercase'>Case file</h2>
        <p className='truncate text-sm text-neutral-600'>
          {patient.name}, {patient.age}, {patient.sex}, {patient.job}
        </p>
      </header>

      <div className='grid grid-cols-2 gap-5 border-b border-neutral-300 px-5 py-4'>
        <div>
          <Label>Diagnosis</Label>
          <p className='mt-1 text-lg leading-snug font-semibold text-neutral-900'>{expected.workingDiagnosis}</p>
        </div>
        <div>
          <Label>Your diagnosis</Label>
          <p className='mt-1 flex flex-wrap items-center gap-2 text-lg leading-snug text-neutral-900'>
            {studentReport.workingDiagnosis}
            <span
              className='rounded px-1.5 py-0.5 text-xs font-medium'
              style={
                matched
                  ? { color: BAND_TEXT.pass, backgroundColor: BAND_TINT.pass }
                  : { color: BAND_TEXT.borderline, backgroundColor: BAND_TINT.borderline }
              }>
              {matched ? 'Matches' : 'Differs'}
            </span>
          </p>
        </div>
      </div>

      <div className='flex min-h-0 flex-1 flex-col px-5 py-4'>
        <div className='mb-2 flex items-baseline justify-between'>
          <Label>What the patient had</Label>
          <p className='text-xs text-neutral-500'>
            You asked about {asked} of {rows.length}
          </p>
        </div>
        <ul className='min-h-0 flex-1 divide-y divide-neutral-200/80 overflow-auto'>
          {rows.map(({ fact, finding }) => {
            const found = finding?.elicited ?? false;
            const at = finding?.at ?? null;
            return (
              <li key={fact.id} className={`flex items-start gap-3 py-2 ${!found && fact.redFlag ? '-mx-2 rounded bg-[#ffefee] px-2' : ''}`}>
                <Checkbox checked={found} />
                <div className='min-w-0 flex-1'>
                  <p className={`text-sm ${found ? 'text-neutral-900' : 'text-neutral-700'}`}>
                    {fact.topic}
                    {fact.redFlag && (
                      <span
                        className='ml-2 rounded px-1.5 py-0.5 text-[11px] font-medium'
                        style={{ color: BAND_TEXT.fail, backgroundColor: BAND_TINT.fail }}>
                        Red flag
                      </span>
                    )}
                  </p>
                  {!found && finding && <p className='mt-0.5 text-xs text-neutral-500'>{finding.reasoning}</p>}
                </div>
                <span className='shrink-0 font-mono text-xs text-neutral-500'>{found && at !== null ? formatTime(at) : 'Not asked'}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </article>
  );
};
