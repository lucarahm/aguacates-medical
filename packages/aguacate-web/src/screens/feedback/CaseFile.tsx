import type { StudentFeedback } from '@aguacate/shared';

import { useReveal } from './reveal';
import { Stamp } from './Stamp';

import type { FeedbackContext } from './types';

/** The report is optional: after a walkout the case file still shows what the patient had. */
export type CaseFileContext = Pick<FeedbackContext, 'patient' | 'expected' | 'facts'> & { studentReport?: FeedbackContext['studentReport'] };

/** The badge next to the student's diagnosis, from the grader's report match. */
const DIAGNOSIS_VERDICT = {
  match: { label: 'Matches', tag: 'tag--pass' },
  related: { label: 'Related', tag: 'tag--borderline' },
  wrong: { label: 'Differs', tag: 'tag--fail' },
  missing: { label: 'Differs', tag: 'tag--fail' },
} as const;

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

interface FactRow {
  fact: CaseFileContext['facts'][number];
  finding: StudentFeedback['findings'][number] | undefined;
}

/** A group of facts as a checklist. A ruled-out fact is a pertinent negative: the patient does not have it, and asking about it earns credit. */
const FactList = ({ label, unit, rows, ruledOut = false }: { label: string; unit: string; rows: FactRow[]; ruledOut?: boolean }) => {
  const asked = rows.filter((r) => r.finding?.elicited).length;
  return (
    <div className='feedback-casefile__facts'>
      <div className='feedback-casefile__facts-head'>
        <Label>{label}</Label>
        <p className='feedback-muted'>
          You {unit} {asked} of {rows.length}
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
                <Stamp at={at} plain />
              ) : (
                <span className='feedback-fact__status'>{ruledOut ? 'Not checked' : 'Not asked'}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export const CaseFile = ({ context, feedback }: { context: CaseFileContext; feedback: StudentFeedback }) => {
  const reveal = useReveal<HTMLElement>();
  const { patient, expected, studentReport, facts } = context;
  const rows = facts.map((fact) => ({ fact, finding: feedback.findings.find((f) => f.factId === fact.id) }));
  const verdict = DIAGNOSIS_VERDICT[feedback.reportMatch?.diagnosis ?? 'wrong'];

  return (
    <article
      ref={reveal.ref}
      id='case-file'
      className={`feedback-pane feedback-casefile glass glass--frost ${reveal.className}`}
      aria-label='Case file'>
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
              <span className={`tag ${verdict.tag}`}>{verdict.label}</span>
            </p>
          ) : (
            <p className='feedback-casefile__diagnosis feedback-casefile__diagnosis--yours'>
              <span className='feedback-muted'>No report submitted</span>
              <span className='tag tag--fail'>Missing</span>
            </p>
          )}
        </div>
      </div>

      <FactList label='What the patient had' unit='asked about' rows={rows.filter((r) => r.fact.present)} />
      {rows.some((r) => !r.fact.present) && <FactList label='Ruled out' unit='checked' rows={rows.filter((r) => !r.fact.present)} ruledOut />}
    </article>
  );
};
