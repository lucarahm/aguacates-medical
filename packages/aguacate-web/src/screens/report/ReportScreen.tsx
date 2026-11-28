import { useEffect, useRef, useState, type FormEvent } from 'react';

import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/Sheet';

import type { EndReason, StudentReport } from '@aguacate/shared';

import './report.css';

export interface ReportScreenProps {
  endReason: EndReason;
  onSubmit: (report: StudentReport) => Promise<void>;
}

const lines = (text: string) =>
  text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

export const ReportScreen = ({ endReason, onSubmit }: ReportScreenProps) => {
  const [diagnosis, setDiagnosis] = useState('');
  const [differentials, setDifferentials] = useState('');
  const [nextSteps, setNextSteps] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(false);
  const [failed, setFailed] = useState(false);
  const diagnosisRef = useRef<HTMLInputElement>(null);

  useEffect(() => diagnosisRef.current?.focus(), []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!diagnosis.trim()) {
      setError(true);
      return;
    }
    setError(false);
    setFailed(false);
    setSubmitting(true);
    try {
      await onSubmit({ workingDiagnosis: diagnosis.trim(), differentials: lines(differentials), nextSteps: lines(nextSteps) });
    } catch {
      setFailed(true);
      setSubmitting(false);
    }
  };

  return (
    <Sheet title='Report' titleId='report-title' className='report'>
      <form className='sheet__body' onSubmit={(e) => void submit(e)} noValidate>
        <p className='report__lead'>
          {endReason === 'timeout' ? 'The time is up. ' : ''}
          {endReason === 'walkout' ? 'The patient left the consultation because of rude or abusive language. ' : ''}Write down your clinical
          reasoning. The grading of the consultation already runs, and your report completes it.
        </p>
        <label className='field'>
          <span className='label'>Working diagnosis</span>
          <input
            className='input'
            value={diagnosis}
            placeholder='One line'
            aria-invalid={error}
            aria-describedby={error ? 'report-error' : undefined}
            onChange={(e) => setDiagnosis(e.target.value)}
            ref={diagnosisRef}
          />
          {error && (
            <span className='error-text' id='report-error' role='alert'>
              Enter a working diagnosis.
            </span>
          )}
        </label>
        <label className='field'>
          <span className='label'>Differentials</span>
          <textarea
            className='input report__area'
            rows={3}
            value={differentials}
            placeholder='One per line'
            onChange={(e) => setDifferentials(e.target.value)}
          />
        </label>
        <label className='field'>
          <span className='label'>Next steps</span>
          <textarea
            className='input report__area'
            rows={3}
            value={nextSteps}
            placeholder='One per line'
            onChange={(e) => setNextSteps(e.target.value)}
          />
        </label>
        {failed && (
          <p className='error-text' role='alert'>
            The report could not be sent. Check the connection and try again.
          </p>
        )}
        <div className='sheet__actions'>
          <button className='btn btn--primary btn--lg' type='submit' disabled={submitting}>
            {submitting ? 'Submitting…' : 'Submit report'}
            {!submitting && <Icon name='arrowRight' size='sm' />}
          </button>
        </div>
      </form>
    </Sheet>
  );
};
