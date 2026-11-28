import { useEffect, useRef, useState, type FormEvent } from 'react';
import { z } from 'zod';

import { getJson } from '@/app/api';
import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/Sheet';
import { noteStamp } from '@/lib/notes';

import type { EndReason, StudentReport } from '@aguacate/shared';

import { DiagnosisSelect } from './DiagnosisSelect';
import { DifferentialPicker } from './DifferentialPicker';

import './report.css';

export interface ReportScreenProps {
  endReason: EndReason;
  onSubmit: (report: StudentReport) => Promise<void>;
  /** Notes from the live session, shown next to the form. */
  notes?: string;
  /** Examination results from the live session, shown under the notes. `at` is the session time in seconds. */
  exams?: { examinationId: string; name: string; result: string; at: number }[];
}

const NO_EXAMS: NonNullable<ReportScreenProps['exams']> = [];

const lines = (text: string) =>
  text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

export const ReportScreen = ({ endReason, onSubmit, notes = '', exams = NO_EXAMS }: ReportScreenProps) => {
  const [diagnosis, setDiagnosis] = useState('');
  const [differentials, setDifferentials] = useState<string[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [nextSteps, setNextSteps] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(false);
  const [failed, setFailed] = useState(false);
  const diagnosisRef = useRef<HTMLInputElement>(null);
  const hasNotes = notes.trim() !== '';
  const hasSide = hasNotes || exams.length > 0;

  useEffect(() => diagnosisRef.current?.focus(), []);

  useEffect(() => {
    // Without suggestions the picker still takes free text.
    getJson('/diagnoses/names', z.array(z.string()))
      .then(setSuggestions)
      .catch(() => setSuggestions([]));
  }, []);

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
      await onSubmit({ workingDiagnosis: diagnosis.trim(), differentials, nextSteps: lines(nextSteps) });
    } catch {
      setFailed(true);
      setSubmitting(false);
    }
  };

  return (
    <div className={`report-layout ${hasSide ? 'has-notes' : ''}`}>
      <Sheet title='Report' titleId='report-title' className='report'>
        <form className='sheet__body' onSubmit={(e) => void submit(e)} noValidate>
          <p className='report__lead'>
            {endReason === 'timeout' ? 'The time is up. ' : ''}
            {endReason === 'walkout' ? 'The patient left the consultation because of rude or abusive language. ' : ''}Write down your clinical
            reasoning. The grading of the consultation already runs, and your report completes it.
          </p>
          <div className='field'>
            <span className='label'>Working diagnosis</span>
            <DiagnosisSelect
              ref={diagnosisRef}
              value={diagnosis}
              onChange={setDiagnosis}
              suggestions={suggestions}
              invalid={error}
              describedBy={error ? 'report-error' : undefined}
            />
            {error && (
              <span className='error-text' id='report-error' role='alert'>
                {suggestions.length > 0 ? 'Choose a working diagnosis from the list.' : 'Enter a working diagnosis.'}
              </span>
            )}
          </div>
          <div className='field'>
            <span className='label'>Differentials</span>
            <DifferentialPicker value={differentials} onChange={setDifferentials} suggestions={suggestions} />
          </div>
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
      {hasSide && (
        <Sheet title={hasNotes ? 'Your notes' : 'Examinations'} titleId='report-notes-title' className='report-notes'>
          <div className='report-notes__scroll'>
            {hasNotes && <p className='report-notes__text'>{notes}</p>}
            {exams.length > 0 && (
              <section className='report-exams' aria-label='Examination results'>
                {hasNotes && <h2 className='report-exams__title'>Examinations</h2>}
                <ol className='report-exams__list'>
                  {exams.map((e) => (
                    <li key={e.examinationId}>
                      <p className='report-exams__head'>
                        <time>{noteStamp(e.at)}</time>
                        <b>{e.name}</b>
                      </p>
                      <p className='report-exams__result'>{e.result}</p>
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </div>
        </Sheet>
      )}
    </div>
  );
};
