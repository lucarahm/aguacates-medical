import { useEffect, useState, type ReactNode } from 'react';

import { navigate } from '@/app/router';
import { Icon } from '@/components/Icon';
import { Logo } from '@/components/Logo';
import { Menu, MenuBar, MenuItem } from '@/components/Menu';
import { PatientScene } from '@/scene';

import { BandRadar } from './BandRadar';
import { CaseFile, type CaseFileContext } from './CaseFile';
import { EmotionTimeline } from './EmotionTimeline';
import { keyMoments } from './findings';
import { BAND_LABELS } from './format';
import { ConsistencyNotes, DomainChip, DomainEvidence, KeyMoments, ReasoningCompare, Section, TeacherFeedback } from './Sections';
import { DEMO_SESSION_ID, useFeedback, type FailReason, type FeedbackState } from './useFeedback';

import type { FeedbackData } from './types';

import './feedback.css';

export interface FeedbackScreenProps {
  sessionId: string;
}

const GRADING_STEPS = ['Session saved', 'Matching your questions to the case', 'Rating each skill', 'Writing your feedback'];
const STEP_MS = 4000;

const FAILURES: Record<FailReason, { title: string; text: string; retry: boolean }> = {
  not_finished: {
    title: 'This session is not finished',
    text: 'The feedback is ready only after you end the session and submit your report.',
    retry: false,
  },
  not_found: { title: 'Session not found', text: 'There is no session with this link.', retry: false },
  grading_failed: {
    title: 'Grading failed',
    text: 'The grader could not finish this session. Your transcript is saved, but no feedback is available.',
    retry: false,
  },
  unreachable: { title: 'Feedback could not load', text: 'The server did not answer. Check your connection and try again.', retry: true },
};

const toDashboard = () => navigate({ name: 'session' });

const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

const caseFileContext = (data: FeedbackData): CaseFileContext | null => {
  const { patient, expected, studentReport, facts } = data;
  return patient && expected && studentReport && facts ? { patient, expected, studentReport, facts } : null;
};

const Grading = () => {
  const [step, setStep] = useState(1);

  useEffect(() => {
    const timer = setInterval(() => setStep((s) => Math.min(s + 1, GRADING_STEPS.length - 1)), STEP_MS);
    return () => clearInterval(timer);
  }, []);

  return (
    <section className='feedback-pane feedback-status glass glass--frost' aria-live='polite' aria-busy='true'>
      <h1 className='feedback-status__title'>Grading your session</h1>
      <div className='feedback-progress' role='progressbar' aria-label='Grading in progress'>
        <i />
      </div>
      <ol className='feedback-steps'>
        {GRADING_STEPS.map((label, i) => (
          <li key={label} className={i < step ? 'is-done' : i === step ? 'is-active' : undefined} aria-current={i === step ? 'step' : undefined}>
            <span className='feedback-steps__mark' aria-hidden='true'>
              {i < step && <Icon name='check' size='xs' />}
            </span>
            {label}
          </li>
        ))}
      </ol>
      <p className='feedback-muted'>You can stay on this page. The feedback opens when it is ready.</p>
    </section>
  );
};

const Failed = ({ reason, onRetry }: { reason: FailReason; onRetry: () => void }) => {
  const failure = FAILURES[reason];
  return (
    <section className='feedback-pane feedback-status glass glass--frost' role='alert'>
      <span className='feedback-status__icon' aria-hidden='true'>
        <Icon name='close' size='sm' />
      </span>
      <h1 className='feedback-status__title'>{failure.title}</h1>
      <p className='feedback-status__text'>{failure.text}</p>
      <div className='feedback-status__actions'>
        {failure.retry && (
          <button className='btn' type='button' onClick={onRetry}>
            Try again
          </button>
        )}
        <button className='btn btn--primary' type='button' onClick={toDashboard}>
          <Icon name='arrowLeft' size='sm' />
          Back to dashboard
        </button>
      </div>
    </section>
  );
};

const hasTeacherFeedback = (feedback: FeedbackData['feedback']) => feedback.teacherFeedback !== '' || feedback.hints.length > 0;

const Report = ({ data }: { data: FeedbackData }) => {
  const { feedback, stateLog, studentReport, expected, facts } = data;
  const overall = feedback.domains.find((d) => d.domain === 'global');
  const skills = feedback.domains.filter((d) => d.domain !== 'global');
  const moments = keyMoments(feedback.domains, feedback.findings);
  const band = feedback.overallBand;
  const caseFile = caseFileContext(data);
  const hasTimeline = stateLog !== undefined && stateLog.length > 0;

  return (
    <>
      <section id='summary' className='feedback-summary' aria-label='Summary'>
        <div className='feedback-pane feedback-overall glass glass--frost'>
          <div className='feedback-overall__result'>
            <p className='feedback-eyebrow'>Overall result</p>
            <p className={`feedback-overall__band feedback-overall__band--${band}`}>
              <span className='feedback-overall__dot' aria-hidden='true' />
              {BAND_LABELS[band]}
              <span className='feedback-overall__score'>{feedback.overallScore}/10</span>
            </p>
          </div>
          {overall && <p className='feedback-overall__summary'>{overall.summary}</p>}
          <div className='feedback-overall__chips'>
            {skills.map((d) => (
              <DomainChip key={d.domain} domain={d} />
            ))}
          </div>
        </div>

        <div className={`feedback-board ${caseFile ? 'has-case' : ''}`}>
          {caseFile && <CaseFile context={caseFile} feedback={feedback} />}
          <div className='feedback-charts'>
            <div className='feedback-pane feedback-chart-pane feedback-chart-pane--radar glass glass--frost'>
              <header className='feedback-pane__bar'>
                <h2 className='feedback-pane__title'>Your skills</h2>
              </header>
              <BandRadar domains={feedback.domains} />
            </div>
            {hasTimeline && (
              <div className='feedback-pane feedback-chart-pane feedback-chart-pane--timeline glass glass--frost'>
                <header className='feedback-pane__bar'>
                  <h2 className='feedback-pane__title'>How the patient felt</h2>
                </header>
                <EmotionTimeline stateLog={stateLog} moments={moments} />
              </div>
            )}
          </div>
        </div>
      </section>

      {hasTeacherFeedback(feedback) && (
        <Section id='teacher' title='Teacher feedback' hint='What went well and what to work on next time.'>
          <TeacherFeedback feedback={feedback} />
        </Section>
      )}

      <Section id='evidence' title='Evidence' hint='The lines of your consultation behind each result.'>
        <div className='feedback-evidence-grid'>
          {skills.map((d) => (
            <DomainEvidence key={d.domain} domain={d} data={data} />
          ))}
        </div>
      </Section>

      {moments.length > 0 && (
        <Section
          id='moments'
          title='Key moments'
          hint={hasTimeline ? 'The dots on the timeline: lines that changed how the patient felt.' : 'Lines that changed how the patient felt.'}>
          <KeyMoments moments={moments} />
        </Section>
      )}

      {feedback.patientConsistency.length > 0 && (
        <Section id='slips' title='Where the patient slipped'>
          <ConsistencyNotes data={data} facts={facts} />
        </Section>
      )}

      {studentReport && expected && (
        <Section id='reasoning' title='Your reasoning' hint='Your report next to the expected result.'>
          <ReasoningCompare studentReport={studentReport} expected={expected} />
        </Section>
      )}
    </>
  );
};

const sectionsOf = (data: FeedbackData) =>
  [
    { id: 'summary', label: 'Summary', shown: true },
    { id: 'teacher', label: 'Teacher feedback', shown: hasTeacherFeedback(data.feedback) },
    { id: 'evidence', label: 'Evidence', shown: true },
    { id: 'moments', label: 'Key moments', shown: keyMoments(data.feedback.domains, data.feedback.findings).length > 0 },
    { id: 'slips', label: 'Where the patient slipped', shown: data.feedback.patientConsistency.length > 0 },
    { id: 'reasoning', label: 'Reasoning', shown: data.studentReport !== undefined && data.expected !== undefined },
  ].filter((s) => s.shown);

const noop = () => {};

const DEMO_NOTE = 'Sample feedback: demo mode, not graded. It does not show what you said in this session.';

export interface FeedbackPageProps {
  state: FeedbackState;
  onRetry: () => void;
  /** A notice above the report, for example for demo or lab data. */
  note?: string;
  /** Extra menu bar content, for example the setup button of the feedback lab. */
  toolbar?: ReactNode;
}

/** The feedback page for any state. `FeedbackScreen` loads the state from the server; the feedback lab builds it from a scenario. */
export const FeedbackPage = ({ state, onRetry, note, toolbar }: FeedbackPageProps) => {
  const data = state.status === 'ready' ? state.data : null;

  return (
    <div className={`screen feedback-screen ${data ? '' : 'is-waiting'}`}>
      {!data && (
        <div className='sheet-room' aria-hidden='true'>
          <PatientScene phase='briefing' mood='neutral' speaking={null} onSeated={noop} lookAround={false} />
        </div>
      )}
      <MenuBar label='Feedback menu bar'>
        <span className='menubar__brand'>
          <Logo className='menubar__logo' />
          CATE AI
        </span>
        {data && (
          <Menu label='Sections' className='feedback-menubar__optional'>
            {sectionsOf(data).map((s) => (
              <MenuItem key={s.id} onSelect={() => scrollTo(s.id)}>
                {s.label}
              </MenuItem>
            ))}
          </Menu>
        )}
        <div className='menubar__end'>
          {toolbar}
          <button className='menu__trigger' type='button' role='menuitem' onClick={toDashboard}>
            <Icon name='arrowLeft' size='xs' />
            Dashboard
          </button>
        </div>
      </MenuBar>

      <div className='feedback-scroll'>
        <main className={`feedback ${data ? '' : 'feedback--centered'}`}>
          {data && (
            <header className='feedback-head'>
              <p className='feedback-eyebrow'>Feedback</p>
              <h1 className='feedback-head__title'>{data.stationTitle ?? 'Your session'}</h1>
            </header>
          )}
          {data && note && (
            <p className='feedback-demo-note' role='note'>
              {note}
            </p>
          )}
          {state.status === 'grading' && <Grading />}
          {state.status === 'failed' && <Failed reason={state.reason} onRetry={onRetry} />}
          {data && <Report data={data} />}
        </main>
      </div>
    </div>
  );
};

export const FeedbackScreen = ({ sessionId }: FeedbackScreenProps) => {
  const { state, retry } = useFeedback(sessionId);
  return <FeedbackPage state={state} onRetry={retry} note={sessionId === DEMO_SESSION_ID ? DEMO_NOTE : undefined} />;
};
