import { useEffect, useState, type ReactNode } from 'react';

import { navigate } from '@/app/router';
import { BrandHome } from '@/components/BrandHome';
import { Icon } from '@/components/Icon';
import { Logo } from '@/components/Logo';
import { Menu, MenuBar, MenuItem } from '@/components/Menu';
import { PatientScene } from '@/scene';

import { BandRadar, MIN_RADAR_AXES, profileAxes } from './BandRadar';
import { CaseFile, type CaseFileContext } from './CaseFile';
import { withElement } from './details';
import { EmotionTimeline } from './EmotionTimeline';
import { keyMoments } from './findings';
import { BAND_LABELS } from './format';
import { MoreDetails } from './MoreDetails';
import { ConsistencyNotes, DomainEvidence, ExamReview, KeyMoments, Pane, ReasoningCompare, ScoreRows, Section, TeacherFeedback } from './Sections';
import { TranscriptViewer } from './TranscriptViewer';
import { DEMO_SESSION_ID, useFeedback, type FailReason, type FeedbackState } from './useFeedback';

import type { FeedbackData } from './types';

import './feedback.css';

export interface FeedbackScreenProps {
  sessionId: string;
}

const GRADING_STEPS = ['Session saved', 'Matching your questions to the case', 'Rating each skill', 'Writing your feedback'];
const STEP_MS = 2500;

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

const scrollTo = (id: string) => withElement(id, (el) => el.scrollIntoView({ behavior: 'smooth', block: 'start' }));

const caseFileContext = (data: FeedbackData): CaseFileContext | null => {
  const { patient, expected, studentReport, facts } = data;
  return patient && expected && facts ? { patient, expected, studentReport, facts } : null;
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

const hasExams = (data: FeedbackData) => (data.examinations?.length ?? 0) > 0 || (data.missedIndicated?.length ?? 0) > 0;

const hasTeacherFeedback = (feedback: FeedbackData['feedback']) =>
  feedback.teacherFeedback !== '' || feedback.hints.length > 0 || feedback.strengths.length > 0 || feedback.improvements.length > 0;

const BLOCK_LABEL = { emergency: 'Emergency care', urology: 'Urology' } as const;
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The header of the page, built like the head of the dashboard: logo, the session in one line, the station, and stat chips. */
const FeedbackHead = ({ data }: { data: FeedbackData }) => {
  const { feedback, session, facts } = data;
  // Only what the patient had: the ruled-out facts are counted in their own group of the case file.
  const had = facts?.filter((f) => f.present);
  const asked = had?.filter((f) => feedback.findings.some((x) => x.factId === f.id && x.elicited)).length;
  const flags = had?.filter((f) => f.redFlag);
  const flagsAsked = flags?.filter((f) => feedback.findings.some((x) => x.factId === f.id && x.elicited)).length;

  return (
    <header className='feedback-top'>
      <Logo className='feedback-top__logo' />
      <div className='feedback-top__text'>
        <p className='feedback-top__team'>
          Feedback
          {session && ` · ${BLOCK_LABEL[session.block]} · ${capitalize(session.mode)} · ${capitalize(session.level)}`}
        </p>
        <h1 className='feedback-top__title'>{data.stationTitle ?? 'Your session'}</h1>
      </div>
      <p className='feedback-top__stats'>
        <span>
          <b>{feedback.overallScore}</b>/10 overall
        </span>
        {had && asked !== undefined && (
          <span>
            Asked <b>{asked}</b> of {had.length}
          </span>
        )}
        {flags && flags.length > 0 && (
          <span>
            Red flags <b>{flagsAsked}</b> of {flags.length}
          </span>
        )}
      </p>
    </header>
  );
};

const Report = ({ data }: { data: FeedbackData }) => {
  const { feedback, stateLog, studentReport, expected, facts, transcript } = data;
  const overall = feedback.domains.find((d) => d.domain === 'global');
  const skills = feedback.domains.filter((d) => d.domain !== 'global');
  const moments = keyMoments(feedback.domains, feedback.findings);
  const band = feedback.overallBand;
  const caseFile = caseFileContext(data);
  const hasTimeline = stateLog !== undefined && stateLog.length > 0;
  const teacher = hasTeacherFeedback(feedback);
  const axes = profileAxes(feedback);
  const radar = axes.length >= MIN_RADAR_AXES;

  return (
    <>
      <div className='feedback-grid'>
        <Pane id='summary' title='Your result' className={`feedback-result ${radar ? '' : 'feedback-grid__wide'}`}>
          <div className='feedback-result__overall'>
            <p className={`feedback-result__score feedback-result__score--${band}`}>
              <b>{feedback.overallScore}</b>
              <span>/10</span>
            </p>
            <div>
              <p className='feedback-result__band'>{BAND_LABELS[band]}</p>
              {overall && <p className='feedback-result__summary'>{overall.summary}</p>}
            </div>
          </div>
          <ScoreRows domains={skills} />
        </Pane>

        {radar && (
          <Pane id='skills' title='Your skills' meta='The profile behind your scores' className='feedback-chart-pane feedback-chart-pane--radar'>
            <BandRadar axes={axes} />
          </Pane>
        )}

        {hasTimeline && (
          <Pane id='timeline' title='How the patient felt' className='feedback-chart-pane feedback-chart-pane--timeline feedback-grid__wide'>
            <EmotionTimeline stateLog={stateLog} tones={feedback.tones} />
          </Pane>
        )}

        {caseFile && <CaseFile context={caseFile} feedback={feedback} />}

        {teacher && (
          <Pane id='teacher' title='Teacher feedback' meta='What to work on next time' className={caseFile ? '' : 'feedback-grid__wide'}>
            <TeacherFeedback feedback={feedback} />
          </Pane>
        )}
      </div>

      <MoreDetails contents={detailsContents(data)}>
        <Section id='evidence' title='Evidence' hint='The lines of your consultation behind each result'>
          <div className='feedback-evidence-grid'>
            {skills.map((d) => (
              <DomainEvidence key={d.domain} domain={d} data={data} />
            ))}
          </div>
        </Section>

        {moments.length > 0 && (
          <Section id='moments' title='Key moments' hint='Lines that changed how the patient felt'>
            <KeyMoments moments={moments} />
          </Section>
        )}

        {feedback.patientConsistency.length > 0 && (
          <Section id='slips' title='Where the patient slipped' hint='Not counted against you'>
            <ConsistencyNotes data={data} facts={facts} />
          </Section>
        )}

        {studentReport && expected && (
          <Section id='reasoning' title='Your reasoning' hint='Your report next to the expected result'>
            <ReasoningCompare studentReport={studentReport} expected={expected} match={feedback.reportMatch} />
          </Section>
        )}

        {hasExams(data) && (
          <Section id='examinations' title='Examinations' hint='What you requested, and the indicated examinations you missed'>
            <ExamReview exams={data.examinations ?? []} missed={data.missedIndicated ?? []} />
          </Section>
        )}

        {transcript && transcript.length > 0 && (
          <Section id='transcript' title='Transcript' hint='Your consultation with the feedback on the lines it refers to'>
            <TranscriptViewer transcript={transcript} feedback={feedback} facts={facts} />
          </Section>
        )}
      </MoreDetails>
    </>
  );
};

/** The short list shown on the closed divider, so the student knows what is behind it. */
const detailsContents = (data: FeedbackData): string =>
  [
    'evidence',
    keyMoments(data.feedback.domains, data.feedback.findings).length > 0 && 'key moments',
    data.feedback.patientConsistency.length > 0 && 'patient slips',
    data.studentReport !== undefined && data.expected !== undefined && 'your reasoning',
    hasExams(data) && 'examinations',
    (data.transcript?.length ?? 0) > 0 && 'the transcript',
  ]
    .filter((x): x is string => typeof x === 'string')
    .join(', ');

const sectionsOf = (data: FeedbackData) =>
  [
    { id: 'summary', label: 'Your result', shown: true },
    { id: 'teacher', label: 'Teacher feedback', shown: hasTeacherFeedback(data.feedback) },
    { id: 'case-file', label: 'Case file', shown: caseFileContext(data) !== null },
    { id: 'timeline', label: 'How the patient felt', shown: (data.stateLog?.length ?? 0) > 0 },
    { id: 'evidence', label: 'Evidence', shown: true },
    { id: 'moments', label: 'Key moments', shown: keyMoments(data.feedback.domains, data.feedback.findings).length > 0 },
    { id: 'slips', label: 'Where the patient slipped', shown: data.feedback.patientConsistency.length > 0 },
    { id: 'reasoning', label: 'Reasoning', shown: data.studentReport !== undefined && data.expected !== undefined },
    { id: 'examinations', label: 'Examinations', shown: hasExams(data) },
    { id: 'transcript', label: 'Transcript', shown: (data.transcript?.length ?? 0) > 0 },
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
        <BrandHome />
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
          {data && <FeedbackHead data={data} />}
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
