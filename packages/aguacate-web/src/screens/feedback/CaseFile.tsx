import type { StudentFeedback } from '@aguacate/shared';

import { formatTime } from './format';

import type { FeedbackContext } from './types';

/** The report is optional: after a walkout the case file still shows what the patient had. */
export type CaseFileContext = Pick<FeedbackContext, 'patient' | 'expected' | 'facts'> & { studentReport?: FeedbackContext['studentReport'] };

const Checkbox = ({ checked }: { checked: boolean }) => (
  <span aria-hidden='true' className={`feedback-check ${checked ? 'is-checked' : ''}`}>
    {checked && (
      <svg viewBox='0 0 12 12' fill='none' stroke='currentColor' strokeWidth='2' strokeLinecap='round' strokeLinejoin='round'>
        <path d='M2.5 6.5l2.5 2.5 4.5-5.5' />
      </svg>
    )}
  </span>
);

const Label = ({ children }: { children: string }) => <p className='feedback-eyebrow'>{children}</p>;

export const CaseFile = ({ context, feedback }: { context: CaseFileContext; feedback: StudentFeedback }) => {
  const { patient, expected, studentReport, facts } = context;
  const rows = facts.map((fact) => ({ fact, finding: feedback.findings.find((f) => f.factId === fact.id) }));
  const asked = rows.filter((r) => r.finding?.elicited).length;
  const matched = studentReport?.workingDiagnosis.trim().toLowerCase() === expected.workingDiagnosis.trim().toLowerCase();

  return (
    <article id='case-file' className='feedback-pane feedback-casefile glass glass--frost' aria-label='Case file'>
      <header className='feedback-pane__bar'>
        <h2 className='feedback-pane__title'>Case file</h2>
        <p className='feedback-pane__meta'>
          {patient.name}, {patient.age}, {patient.sex}, {patient.job}
        </p>
      </header>

      <div className='feedback-casefile__diagnoses'>
        <div>
          <Label>Diagnosis</Label>
          <p className='feedback-casefile__diagnosis'>{expected.workingDiagnosis}</p>
        </div>
        <div>
          <Label>Your diagnosis</Label>
          {studentReport ? (
            <p className='feedback-casefile__diagnosis feedback-casefile__diagnosis--yours'>
              {studentReport.workingDiagnosis}
              <span className={`tag ${matched ? 'tag--pass' : 'tag--borderline'}`}>{matched ? 'Matches' : 'Differs'}</span>
            </p>
          ) : (
            <p className='feedback-casefile__diagnosis feedback-casefile__diagnosis--yours'>
              <span className='feedback-muted'>No report submitted</span>
              <span className='tag tag--fail'>Missing</span>
            </p>
          )}
        </div>
      </div>

      <div className='feedback-casefile__facts'>
        <div className='feedback-casefile__facts-head'>
          <Label>What the patient had</Label>
          <p className='feedback-muted'>
            You asked about {asked} of {rows.length}
          </p>
        </div>
        <ul className='feedback-facts'>
          {rows.map(({ fact, finding }) => {
            const found = finding?.elicited ?? false;
            const at = finding?.at ?? null;
            return (
              <li key={fact.id} className={`feedback-fact ${!found && fact.redFlag ? 'is-missed-flag' : ''} ${found ? 'is-found' : ''}`}>
                <Checkbox checked={found} />
                <div className='feedback-fact__body'>
                  <p className='feedback-fact__topic'>
                    {fact.topic}
                    {fact.redFlag && <span className='tag tag--fail'>Red flag</span>}
                  </p>
                  {!found && finding && <p className='feedback-fact__why'>{finding.reasoning}</p>}
                </div>
                {found && at !== null ? (
                  <time className='feedback-stamp feedback-stamp--plain'>{formatTime(at)}</time>
                ) : (
                  <span className='feedback-fact__status'>Not asked</span>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </article>
  );
};
