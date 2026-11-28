import { useState, type ReactNode } from 'react';

import { navigate } from '@/app/router';
import { Logo } from '@/components/Logo';
import { MenuBar } from '@/components/Menu';
import { stationLine, TEST_TIME_LIMIT_SEC, type StationChoice } from '@/lib/labels';

import type { Student } from '@/lib/student';

import { BriefingScreen } from '../briefing/BriefingScreen';
import { ReportScreen } from '../report/ReportScreen';
import { SelectScreen } from '../select/SelectScreen';
import { DEMO_SCRIPTS } from './demo';
import { LiveSession } from './LiveSession';
import { SceneBackdrop } from './SceneBackdrop';

export interface SessionFlowProps {
  student: Student;
  onSignOut: () => void;
}

type Step =
  | { name: 'select' }
  | { name: 'briefing'; choice: StationChoice }
  | { name: 'live'; choice: StationChoice }
  | { name: 'report'; choice: StationChoice; endReason: 'student' | 'timeout' };

const timeLimitOf = (choice: StationChoice) => (choice.mode === 'test' ? TEST_TIME_LIMIT_SEC : (choice.timeLimitSec ?? TEST_TIME_LIMIT_SEC));

const OverScene = ({ choice, children }: { choice: StationChoice; children: ReactNode }) => (
  <div className='screen sheet-screen'>
    <SceneBackdrop phase='briefing' mood='neutral' speaking={null} onSeated={() => {}} dimmed pan={false} />
    <MenuBar label='Session menu bar'>
      <span className='menubar__brand'>
        <Logo className='menubar__logo' />
        CATE AI
      </span>
      <span className='menubar__end live__station'>{stationLine(choice)}</span>
    </MenuBar>
    {children}
  </div>
);

export const SessionFlow = ({ student, onSignOut }: SessionFlowProps) => {
  const [step, setStep] = useState<Step>({ name: 'select' });

  switch (step.name) {
    case 'select':
      return <SelectScreen student={student} onSignOut={onSignOut} onStart={(choice) => setStep({ name: 'briefing', choice })} />;
    case 'briefing': {
      const script = DEMO_SCRIPTS[step.choice.block];
      return (
        <OverScene choice={step.choice}>
          <BriefingScreen
            choice={step.choice}
            station={script.station}
            task={script.task}
            timeLimitSec={timeLimitOf(step.choice)}
            onBack={() => setStep({ name: 'select' })}
            onEnter={() => setStep({ name: 'live', choice: step.choice })}
          />
        </OverScene>
      );
    }
    case 'live':
      return (
        <LiveSession
          choice={step.choice}
          timeLimitSec={timeLimitOf(step.choice)}
          onEnd={(endReason) => setStep({ name: 'report', choice: step.choice, endReason })}
        />
      );
    case 'report':
      return (
        <OverScene choice={step.choice}>
          <ReportScreen
            endReason={step.endReason}
            onSubmit={async () => {
              // TODO: remove stub
              // POST /api/sessions/:id/finish (WS4) replaces this; the session id comes from POST /api/sessions (WS3).
              await new Promise((resolve) => setTimeout(resolve, 600));
              navigate({ name: 'feedback', sessionId: 'demo' });
            }}
          />
        </OverScene>
      );
  }
};
