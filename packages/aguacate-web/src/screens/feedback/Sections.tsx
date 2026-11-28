import type { ReactNode } from 'react';

import { Icon } from '@/components/Icon';

import type { Band, ReportMatch, StudentReport } from '@aguacate/shared';

import { findingsFor } from './findings';
import { BAND_LABELS, DOMAIN_HINTS, DOMAIN_LABELS, formatTime } from './format';
import { useReveal } from './reveal';
import { Stamp } from './Stamp';

import type { ExpectedResult, FeedbackData, FeedbackDomain, FeedbackExam, FeedbackFact, FeedbackFinding } from './types';

/** A window like the panes of the dashboard: a title bar with an optional note or control on the right, then the content. */
export const Pane = ({
  id,
  title,
  meta,
  aside,
  className = '',
  children,
}: {
  id: string;
  title: string;
  meta?: string;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) => {
  const reveal = useReveal<HTMLElement>();
  return (
    <section ref={reveal.ref} id={id} className={`feedback-pane glass glass--frost ${reveal.className} ${className}`} aria-labelledby={`${id}-title`}>
      <header className='feedback-pane__bar'>
        <h2 className='feedback-pane__title' id={`${id}-title`}>
          {title}
        </h2>
        {meta && <p className='feedback-pane__meta'>{meta}</p>}
        {aside}
      </header>
      <div className='feedback-pane__body'>{children}</div>
    </section>
  );
};

export const Section = ({ id, title, hint, children }: { id: string; title: string; hint?: string; children: ReactNode }) => (
  <Pane id={id} title={title} meta={hint} className='feedback-section'>
    {children}
  </Pane>
);

export const BandPill = ({ band }: { band: Band }) => <span className={`tag tag--${band} feedback-pill`}>{BAND_LABELS[band]}</span>;

const VERDICT_TEXT = {
  match: 'Your working diagnosis matches.',
  related: 'Your working diagnosis is related: right area, different specifics.',
  wrong: 'Your working diagnosis does not match.',
  missing: 'No report was submitted.',
} as const;

/** The clinical reasoning has no transcript quotes: it is the report against the expected result, so show what was covered and missed. */
const ReportBreakdown = ({ data }: { data: FeedbackData }) => {
  const { reportMatch } = data.feedback;
  const { expected } = data;
  if (!reportMatch || !expected) {
    return <p className='feedback-muted'>No report was submitted, so there is nothing to compare.</p>;
  }
  const covered = (found: string[], wanted: string[]) => ({
    found: wanted.filter((w) => found.includes(w)),
    missed: wanted.filter((w) => !found.includes(w)),
  });
  const parts = [
    { label: 'Differentials', ...covered(reportMatch.differentials, expected.differentials) },
    { label: 'Next steps', ...covered(reportMatch.nextSteps, expected.nextSteps) },
  ];

  return (
    <div className='feedback-breakdown'>
      <p className='feedback-quote__line'>{VERDICT_TEXT[reportMatch.diagnosis]}</p>
      {parts.map((p) => (
        <div key={p.label} className='feedback-breakdown__part'>
          <p className='feedback-eyebrow'>
            {p.label}: {p.found.length} of {p.found.length + p.missed.length}
          </p>
          <ul>
            {p.found.map((item) => (
              <li key={item} className='is-matched'>
                {item}
              </li>
            ))}
            {p.missed.map((item) => (
              <li key={item} className='is-missed'>
                {item}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
};

export const DomainEvidence = ({ domain, data }: { domain: FeedbackDomain; data: FeedbackData }) => {
  const evidence = findingsFor(domain, data.feedback.findings).filter((f) => f.quote !== null);

  return (
    <article className='feedback-evidence'>
      <header className='feedback-evidence__head'>
        <h3 className='feedback-evidence__title'>{DOMAIN_LABELS[domain.domain]}</h3>
        <BandPill band={domain.band} />
      </header>
      <p className='feedback-evidence__summary'>{domain.summary}</p>
      {domain.domain === 'reasoning' ? (
        <ReportBreakdown data={data} />
      ) : (
        <ul className='feedback-quotes'>
          {evidence.map((f) => (
            <li key={f.id} className='feedback-quote'>
              <p className='feedback-quote__line'>
                {f.at !== null && <Stamp at={f.at} />}
                &ldquo;{f.quote}&rdquo;
              </p>
              <p className='feedback-quote__why'>{f.reasoning}</p>
            </li>
          ))}
          {evidence.length === 0 && <li className='feedback-muted'>No quotes for this domain.</li>}
        </ul>
      )}
    </article>
  );
};

export const ConsistencyNotes = ({ data, facts }: { data: FeedbackData; facts?: FeedbackFact[] }) => (
  <ul className='feedback-quotes'>
    {data.feedback.patientConsistency.map((flag) => {
      const topic = facts?.find((f) => f.id === flag.factId)?.topic ?? 'a fact of the case';
      return (
        <li key={flag.id} className='feedback-quote'>
          <p className='feedback-quote__line'>
            <Stamp at={flag.at} />
            &ldquo;{flag.quote}&rdquo;
          </p>
          <p className='feedback-quote__why'>The patient contradicted: {topic}. This fact was not counted against you.</p>
        </li>
      );
    })}
  </ul>
);

const Compare = ({ label, student, expected, matched }: { label: string; student: string[]; expected: string[]; matched: string[] }) => (
  <div className='feedback-compare__line'>
    <span className='feedback-compare__label'>{label}</span>
    <ul className='feedback-compare__list'>
      <li className='feedback-compare__caption'>Your answer</li>
      {student.map((s) => (
        <li key={s}>{s}</li>
      ))}
    </ul>
    <ul className='feedback-compare__list'>
      <li className='feedback-compare__caption'>Expected</li>
      {expected.map((e) => (
        <li key={e} className={matched.includes(e) ? 'is-matched' : undefined}>
          {e}
        </li>
      ))}
    </ul>
  </div>
);

/** Your report next to the expected result. What counts as covered comes from the grader (`reportMatch`), not from comparing text here. */
export const ReasoningCompare = ({
  studentReport,
  expected,
  match,
}: {
  studentReport: StudentReport;
  expected: ExpectedResult;
  match: ReportMatch | null;
}) => (
  <div className='feedback-compare'>
    <div className='feedback-compare__head' aria-hidden='true'>
      <span />
      <span>Your answer</span>
      <span>Expected</span>
    </div>
    <Compare
      label='Working diagnosis'
      student={[studentReport.workingDiagnosis]}
      expected={[expected.workingDiagnosis]}
      matched={match?.diagnosis === 'match' ? [expected.workingDiagnosis] : []}
    />
    <Compare label='Differentials' student={studentReport.differentials} expected={expected.differentials} matched={match?.differentials ?? []} />
    <Compare label='Next steps' student={studentReport.nextSteps} expected={expected.nextSteps} matched={match?.nextSteps ?? []} />
  </div>
);

/** The skills as rows like the scoreboard on the dashboard: name, score with a bar, and the band. */
export const ScoreRows = ({ domains }: { domains: FeedbackDomain[] }) => (
  <ol className='feedback-scores'>
    {domains.map((d) => (
      <li key={d.domain} className='feedback-score'>
        <span className='feedback-score__name'>
          {DOMAIN_LABELS[d.domain]}
          <span className='feedback-score__hint'>{DOMAIN_HINTS[d.domain]}</span>
        </span>
        <span className='feedback-score__bar' aria-hidden='true'>
          <i style={{ width: `${d.score * 10}%` }} />
        </span>
        <span className='feedback-score__value'>
          <b>{d.score}</b>
          <span className='sr-only'> out of 10</span>
        </span>
        <BandPill band={d.band} />
      </li>
    ))}
  </ol>
);

export const KeyMoments = ({ moments }: { moments: FeedbackFinding[] }) => (
  <ol className='feedback-quotes'>
    {moments.map((m) => (
      <li key={m.id} className='feedback-quote feedback-moment'>
        {m.at !== null && <Stamp at={m.at} />}
        <span>
          <span className='feedback-quote__line'>&ldquo;{m.quote}&rdquo;</span>
          <span className='feedback-quote__why'>{m.reasoning}</span>
        </span>
      </li>
    ))}
  </ol>
);

/** The written feedback of the grader: one teacher paragraph and up to five concrete hints, the most useful first. */
export const TeacherFeedback = ({ feedback }: { feedback: FeedbackData['feedback'] }) => (
  <div className='feedback-teacher'>
    {feedback.teacherFeedback && <p className='feedback-teacher__text'>{feedback.teacherFeedback}</p>}
    {(feedback.strengths.length > 0 || feedback.improvements.length > 0) && (
      <div className='feedback-proscons'>
        <section className='feedback-proscons__col feedback-proscons__col--pro' aria-label='What went well'>
          <h3 className='feedback-proscons__title'>
            <Icon name='check' size='xs' />
            What went well
          </h3>
          <ul>
            {feedback.strengths.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </section>
        <section className='feedback-proscons__col feedback-proscons__col--con' aria-label='What to work on'>
          <h3 className='feedback-proscons__title'>
            <Icon name='arrowRight' size='xs' />
            What to work on
          </h3>
          <ul>
            {feedback.improvements.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </section>
      </div>
    )}
    {feedback.hints.length > 0 && (
      <ol className='feedback-quotes'>
        {feedback.hints.map((hint) => (
          <li key={`${hint.domain}-${hint.at ?? 'x'}-${hint.advice.slice(0, 24)}`} className='feedback-quote feedback-moment'>
            {hint.at !== null && <Stamp at={hint.at} />}
            <span>
              <span className='feedback-teacher__domain'>{DOMAIN_LABELS[hint.domain]}</span>
              {hint.quote && <span className='feedback-quote__why'>You said: &ldquo;{hint.quote}&rdquo;</span>}
              <span className='feedback-quote__line'>{hint.advice}</span>
            </span>
          </li>
        ))}
      </ol>
    )}
  </div>
);

/** The examinations the student requested, each marked as indicated or low yield, then the indicated ones that were missed. */
export const ExamReview = ({ exams, missed }: { exams: FeedbackExam[]; missed: string[] }) => (
  <div className='feedback-exams'>
    {exams.length > 0 ? (
      <ol className='feedback-quotes'>
        {exams.map((e) => (
          <li key={e.examinationId} className='feedback-quote feedback-exam'>
            <p className='feedback-exam__head'>
              <span className='feedback-stamp feedback-stamp--plain'>{formatTime(e.at * 1000)}</span>
              <b className='feedback-exam__name'>{e.name}</b>
              <span className={`tag ${e.indicated ? 'tag--pass' : 'tag--borderline'}`}>{e.indicated ? 'Indicated' : 'Low yield'}</span>
            </p>
            <p className='feedback-quote__why'>{e.result}</p>
          </li>
        ))}
      </ol>
    ) : (
      <p className='feedback-muted'>You did not request an examination.</p>
    )}
    {missed.length > 0 && (
      <div className='feedback-breakdown__part'>
        <p className='feedback-eyebrow'>Indicated but not requested: {missed.length}</p>
        <ul>
          {missed.map((name) => (
            <li key={name} className='is-missed'>
              {name}
            </li>
          ))}
        </ul>
      </div>
    )}
  </div>
);
