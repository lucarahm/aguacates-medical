import { useEffect, useRef, useState } from 'react';

import { useToast } from '@/components/Toast';
import { noteStamp } from '@/lib/notes';

import { EXAM_BUDGET, EXAM_CATEGORIES, type ExamCategory, type ExaminationOption } from '@aguacate/shared';

import { examErrorText, fetchExaminations, requestExamination, type RequestedExam } from './examinations';

export interface ExamPanelProps {
  /** Null in demo mode: without a server session there is nothing to examine. */
  sessionId: string | null;
  results: RequestedExam[];
  remaining: number;
  elapsedSec: number;
  /** True while the patient leaves: no more requests. */
  locked: boolean;
  onResult: (result: RequestedExam) => void;
}

const CATEGORY_LABEL: Record<ExamCategory, string> = {
  vitals: 'Vital signs',
  physical: 'Physical examination',
  bedside: 'Bedside tests',
  lab: 'Laboratory',
  imaging: 'Imaging',
};

export const ExamPanel = ({ sessionId, results, remaining, elapsedSec, locked, onResult }: ExamPanelProps) => {
  const toast = useToast();
  const [options, setOptions] = useState<ExaminationOption[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<ExaminationOption | null>(null);
  const [pending, setPending] = useState(false);
  const elapsed = useRef(elapsedSec);

  useEffect(() => {
    elapsed.current = elapsedSec;
  }, [elapsedSec]);

  useEffect(() => {
    if (!sessionId) {
      return undefined;
    }
    let active = true;
    fetchExaminations()
      .then((list) => {
        if (active) {
          setOptions(list);
          setLoadFailed(false);
        }
      })
      .catch(() => {
        if (active) {
          setLoadFailed(true);
        }
      });
    return () => {
      active = false;
    };
  }, [sessionId, attempt]);

  if (!sessionId) {
    return (
      <div className='win__body'>
        <p className='hint-copy'>Examinations need the live voice session.</p>
        <p className='win-note'>The demo patient follows a script and has no examination results.</p>
      </div>
    );
  }

  const requested = new Set(results.map((r) => r.examinationId));

  const confirm = async () => {
    if (!selected || pending) {
      return;
    }
    setPending(true);
    try {
      const result = await requestExamination(sessionId, selected.id, elapsed.current);
      onResult({ ...result, at: elapsed.current });
      setSelected(null);
    } catch (error) {
      toast(examErrorText(error), { tone: 'error' });
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      <div className='win__body exams'>
        <p className='exams__budget'>
          <b>{remaining}</b> of {EXAM_BUDGET} left
        </p>

        {results.length > 0 && (
          <ol className='exams__results'>
            {results.toReversed().map((r) => (
              <li key={r.examinationId} className='exams__result'>
                <p className='exams__result-head'>
                  <time>{noteStamp(r.at)}</time>
                  <b>{r.name}</b>
                </p>
                <p className='exams__result-text'>{r.result}</p>
              </li>
            ))}
          </ol>
        )}

        {loadFailed && (
          <p className='error-text' role='alert'>
            The examination list could not load.{' '}
            <button className='btn' type='button' onClick={() => setAttempt((a) => a + 1)}>
              Try again
            </button>
          </p>
        )}
        {!options && !loadFailed && <p className='win-note'>Loading examinations…</p>}

        {options &&
          EXAM_CATEGORIES.map((category) => {
            const items = options.filter((o) => o.category === category);
            if (items.length === 0) {
              return null;
            }
            return (
              <details key={category} className='exams__group'>
                <summary className='exams__group-title'>
                  {CATEGORY_LABEL[category]}
                  <span className='exams__count'>{items.length}</span>
                </summary>
                <ul className='exams__list'>
                  {items.map((o) => {
                    const done = requested.has(o.id);
                    const unaffordable = !done && o.cost > remaining;
                    return (
                      <li key={o.id}>
                        <button
                          className={`exams__item ${selected?.id === o.id ? 'is-selected' : ''} ${done ? 'is-done' : ''}`}
                          type='button'
                          disabled={done || unaffordable || locked}
                          aria-pressed={selected?.id === o.id}
                          onClick={() => setSelected(o)}>
                          <span>{o.name}</span>
                          <span className='exams__cost'>{done ? 'Requested' : o.cost === 1 ? '1 point' : `${o.cost} points`}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </details>
            );
          })}
      </div>
      {selected && (
        <div className='exams__confirm' role='group' aria-label='Confirm examination'>
          <p>
            <b>{selected.name}</b>
            <span>
              Uses {selected.cost} of {EXAM_BUDGET}
            </span>
          </p>
          <div className='exams__confirm-actions'>
            <button className='btn' type='button' onClick={() => setSelected(null)}>
              Cancel
            </button>
            <button className='btn btn--primary' type='button' disabled={pending || locked} onClick={() => void confirm()}>
              {pending ? 'Requesting…' : 'Request'}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
