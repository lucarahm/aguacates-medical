import { useEffect, useRef, useState, type ReactNode } from 'react';
import { z } from 'zod';

import { ApiError, postJson } from '@/app/api';
import { navigate } from '@/app/router';
import { BrandHome } from '@/components/BrandHome';
import { Logo } from '@/components/Logo';
import { MenuBar } from '@/components/Menu';
import { useToast } from '@/components/Toast';
import { stationLine, TEST_TIME_LIMIT_SEC, type StationChoice } from '@/lib/labels';
import { modelForSex, PatientScene, preloadScene } from '@/scene';

import {
  EXAM_BUDGET,
  StartSessionResponseSchema,
  type EndReason,
  type SessionRecord,
  type Sex,
  type StartSessionRequest,
  type StartSessionResponse,
  type StudentReport,
} from '@aguacate/shared';

import type { Student } from '@/lib/student';

import { BriefingScreen } from '../briefing/BriefingScreen';
import { ReportScreen } from '../report/ReportScreen';
import { SelectScreen } from '../select/SelectScreen';
import { DEMO_SCRIPTS } from './demo';
import { LiveSession } from './LiveSession';

import type { RequestedExam } from './examinations';

import './stage.css';

export interface SessionFlowProps {
  student: Student;
  onIdentify: (displayName: string, birthDate: string) => Promise<Student>;
  onSignOut: () => void;
  /** Starts at the briefing with this choice, for a shared patient link. */
  initialChoice?: StationChoice;
  /** Replaces the way back to the select screen, for a shared patient link. */
  onExit?: () => void;
}

/** Null starts demo mode: the voice service is not configured or did not answer. */
type Start = StartSessionResponse | null;

type Step =
  | { name: 'select' }
  | { name: 'briefing'; choice: StationChoice; start: Start | undefined }
  | { name: 'live'; choice: StationChoice; start: Start }
  | { name: 'report'; choice: StationChoice; endReason: EndReason; record: SessionRecord | null; sex?: Sex };

const DEMO_NOTE = 'Demo mode: the voice service is not configured. The patient follows a script.';

const FinishResponseSchema = z.object({ status: z.string() });

/** Starts the transcript part of the grading while the patient walks out. A failure costs only time: finish grades in full. */
const sendTranscript = (record: SessionRecord) => {
  postJson(`/sessions/${record.sessionId}/transcript`, record, FinishResponseSchema).catch(() => {});
};

const timeLimitOf = (choice: StationChoice) => (choice.mode === 'test' ? TEST_TIME_LIMIT_SEC : (choice.timeLimitSec ?? TEST_TIME_LIMIT_SEC));

const requestStart = (studentId: string, { block, level, mode, code }: StationChoice) => {
  const body: StartSessionRequest = { studentId, block, level, mode, ...(code ? { code } : {}) };
  return postJson('/sessions', body, StartSessionResponseSchema);
};

const isUnknownCode = (error: unknown) => error instanceof ApiError && error.status === 404 && error.message.includes('no patient with this code');

const isUnknownStudent = (error: unknown) => error instanceof ApiError && error.status === 404 && error.message.includes('student not found');

const noop = () => {};

/** A code start takes the block of the patient's case, so the screens show that block. */
const withServerBlock = (choice: StationChoice, start: Start | undefined): StationChoice => (start ? { ...choice, block: start.block } : choice);

const OverScene = ({
  choice,
  room = false,
  onHome,
  sex,
  children,
}: {
  choice: StationChoice;
  room?: boolean;
  onHome?: () => void;
  sex?: Sex;
  children: ReactNode;
}) => (
  <div className='screen sheet-screen'>
    {room ? (
      <div className='sheet-room' aria-hidden='true'>
        <PatientScene phase='briefing' mood='neutral' speaking={null} onSeated={noop} lookAround={false} sex={sex} />
      </div>
    ) : (
      <div className='sheet-bg' aria-hidden='true' />
    )}
    <MenuBar label='Session menu bar'>
      {onHome ? (
        <BrandHome onHome={onHome} />
      ) : (
        <span className='menubar__brand'>
          <Logo className='menubar__logo' />
          CATE AI
        </span>
      )}
      <span className='menubar__end live__station'>{stationLine(choice)}</span>
    </MenuBar>
    {children}
  </div>
);

export const SessionFlow = ({ student, onIdentify, onSignOut, initialChoice, onExit }: SessionFlowProps) => {
  const toast = useToast();
  const [step, setStep] = useState<Step>(() => (initialChoice ? { name: 'briefing', choice: initialChoice, start: undefined } : { name: 'select' }));
  const exit = useRef(onExit);
  // Lives here so the report screen shows the notes from the live session.
  const [notes, setNotes] = useState('');
  const [exams, setExams] = useState<{ results: RequestedExam[]; left: number }>({ results: [], left: EXAM_BUDGET });
  const briefingChoice = step.name === 'briefing' ? step.choice : null;
  const briefingSex = step.name === 'briefing' ? step.start?.sex : undefined;

  // Fetch the room and the patient's model while the student checks the microphone.
  useEffect(() => {
    if (briefingChoice) {
      preloadScene([modelForSex(briefingSex)]);
    }
  }, [briefingChoice, briefingSex]);
  // Read through a ref: identifying again replaces the student, which must not restart the request.
  const identity = useRef({ student, onIdentify });

  useEffect(() => {
    identity.current = { student, onIdentify };
  }, [student, onIdentify]);

  useEffect(() => {
    if (!briefingChoice) {
      return;
    }
    let active = true;
    const current = identity.current;
    const load = async (): Promise<Start | 'unknown-code'> => {
      try {
        return await requestStart(current.student.id, briefingChoice);
      } catch (error) {
        // A wrong code must not fall back to the demo patient: the student asked for one exact patient.
        if (isUnknownCode(error)) {
          return 'unknown-code';
        }
        // An id from an older database: identify again with the same name and birth date, then retry once.
        if (!isUnknownStudent(error)) {
          return null;
        }
        try {
          const again = await current.onIdentify(current.student.displayName, current.student.birthDate);
          return await requestStart(again.id, briefingChoice);
        } catch {
          return null;
        }
      }
    };
    void load().then((start) => {
      if (!active) {
        return;
      }
      if (start === 'unknown-code') {
        toast(`No patient has the code ${briefingChoice.code}.`);
        if (exit.current) {
          exit.current();
        } else {
          setStep({ name: 'select' });
        }
        return;
      }
      setStep((s) => (s.name === 'briefing' && s.choice === briefingChoice ? { ...s, start } : s));
    });
    return () => {
      active = false;
    };
  }, [briefingChoice, toast]);

  const submit = async (record: SessionRecord | null, report: StudentReport) => {
    if (!record) {
      navigate({ name: 'feedback', sessionId: 'demo' });
      return;
    }
    try {
      await postJson(`/sessions/${record.sessionId}/finish`, { ...record, report }, FinishResponseSchema);
    } catch (error) {
      // 409: the session was already submitted, so the feedback exists.
      if (!(error instanceof ApiError && error.status === 409)) {
        throw error;
      }
    }
    navigate({ name: 'feedback', sessionId: record.sessionId });
  };

  switch (step.name) {
    case 'select':
      return <SelectScreen student={student} onSignOut={onSignOut} onStart={(choice) => setStep({ name: 'briefing', choice, start: undefined })} />;
    case 'briefing': {
      const { start } = step;
      const choice = withServerBlock(step.choice, start);
      const script = DEMO_SCRIPTS[choice.block];
      return (
        <OverScene choice={choice} room sex={start?.sex} onHome={() => (onExit ? onExit() : setStep({ name: 'select' }))}>
          <BriefingScreen
            choice={choice}
            station={start?.briefing.station ?? script.station}
            task={start?.briefing.task ?? script.task}
            timeLimitSec={timeLimitOf(choice)}
            loading={start === undefined}
            note={start === null ? DEMO_NOTE : undefined}
            onBack={() => (onExit ? onExit() : setStep({ name: 'select' }))}
            onEnter={() => {
              if (start !== undefined) {
                setNotes('');
                setExams({ results: [], left: EXAM_BUDGET });
                setStep({ name: 'live', choice, start });
              }
            }}
          />
        </OverScene>
      );
    }
    case 'live':
      return (
        <LiveSession
          choice={step.choice}
          timeLimitSec={timeLimitOf(step.choice)}
          start={step.start}
          onConsultationEnd={sendTranscript}
          notes={notes}
          onNotesChange={setNotes}
          exams={exams.results}
          examsLeft={exams.left}
          onExamResult={(result) =>
            setExams((e) => ({
              results: e.results.some((r) => r.examinationId === result.examinationId) ? e.results : [...e.results, result],
              left: result.remaining,
            }))
          }
          onEnd={(endReason, record) => setStep({ name: 'report', choice: step.choice, endReason, record, sex: step.start?.sex })}
        />
      );
    case 'report':
      return (
        <OverScene choice={step.choice} room sex={step.sex}>
          <ReportScreen endReason={step.endReason} notes={notes} exams={exams.results} onSubmit={(report) => submit(step.record, report)} />
        </OverScene>
      );
  }
};
