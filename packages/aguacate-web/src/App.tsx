import { useEffect, useState } from 'react';

import { postJson } from '@/app/api';
import { navigate, useRoute } from '@/app/router';
import { AppIssueToasts, ToastProvider } from '@/components/Toast';
import { TEST_TIME_LIMIT_SEC } from '@/lib/labels';
import { useStudent, type Student } from '@/lib/student';
import { AdminScreen } from '@/screens/admin';
import { CreatorScreen } from '@/screens/creator';
import { FeedbackLab, FeedbackScreen } from '@/screens/feedback';
import { HistoryScreen } from '@/screens/history';
import { IdentifyScreen } from '@/screens/identify';
import { SessionFlow } from '@/screens/session';
import { VoiceLabScreen } from '@/screens/voice-lab';

import { hasCreatorRights, StudentSchema } from '@aguacate/shared';

/** A shared patient link: a signed-in student starts it as themselves, anybody else as an anonymous guest. */
const SharedPatient = ({
  code,
  student,
  onIdentify,
  onSignOut,
}: {
  code: string;
  student: Student | null;
  onIdentify: (name: string, birthDate: string) => Promise<Student>;
  onSignOut: () => void;
}) => {
  const [guest, setGuest] = useState<Student | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (student) {
      return;
    }
    let active = true;
    const load = async () => {
      try {
        const made = await postJson('/students/guest', {}, StudentSchema);
        if (active) {
          setGuest({ id: made.id, displayName: made.displayName, birthDate: made.birthDate, role: made.role });
        }
      } catch {
        if (active) {
          setFailed(true);
        }
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [student]);

  const who = student ?? guest;
  const home = () => navigate({ name: 'session' });
  if (!who) {
    return (
      <main className='shared-loading'>{failed ? 'The patient could not be loaded. Check the link and try again.' : 'Preparing the patient…'}</main>
    );
  }
  // Guests never sign in again: a lost guest id must not create a named student.
  const identifyAgain = student ? onIdentify : () => Promise.reject(new Error('guest'));
  return (
    <SessionFlow
      key={code}
      student={who}
      onIdentify={identifyAgain}
      onSignOut={student ? onSignOut : home}
      onExit={home}
      initialChoice={{
        block: 'urology',
        level: 'medium',
        mode: 'practice',
        code,
        tutorial: !student,
        subtitles: true,
        timeLimitSec: TEST_TIME_LIMIT_SEC,
      }}
    />
  );
};

const Routes = () => {
  const route = useRoute();
  const { student, identify, signOut } = useStudent();

  switch (route.name) {
    case 'admin':
      return <AdminScreen />;
    case 'creator':
      if (!student) {
        return <IdentifyScreen onIdentify={identify} />;
      }
      return hasCreatorRights(student.role) ? (
        <CreatorScreen student={student} />
      ) : (
        <SessionFlow student={student} onIdentify={identify} onSignOut={signOut} />
      );
    case 'patient':
      return <SharedPatient code={route.code} student={student} onIdentify={identify} onSignOut={signOut} />;
    case 'feedback':
      return <FeedbackScreen sessionId={route.sessionId} />;
    case 'history':
      return student ? <HistoryScreen student={student} /> : <IdentifyScreen onIdentify={identify} />;
    case 'voice-lab':
      return import.meta.env.DEV ? <VoiceLabScreen /> : <IdentifyScreen onIdentify={identify} />;
    case 'feedback-lab':
      return import.meta.env.DEV ? <FeedbackLab /> : <IdentifyScreen onIdentify={identify} />;
    case 'session':
      return student ? <SessionFlow student={student} onIdentify={identify} onSignOut={signOut} /> : <IdentifyScreen onIdentify={identify} />;
  }
};

export const App = () => (
  <ToastProvider>
    <AppIssueToasts />
    <Routes />
  </ToastProvider>
);
