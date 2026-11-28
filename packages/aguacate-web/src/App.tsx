import { useRoute } from '@/app/router';
import { ToastProvider } from '@/components/Toast';
import { useStudent } from '@/lib/student';
import { AdminScreen } from '@/screens/admin';
import { CreatorScreen } from '@/screens/creator';
import { FeedbackScreen } from '@/screens/feedback';
import { HistoryScreen } from '@/screens/history';
import { IdentifyScreen } from '@/screens/identify';
import { SessionFlow } from '@/screens/session';
import { VoiceLabScreen } from '@/screens/voice-lab';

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
      return student.role === 'creator' ? (
        <CreatorScreen student={student} />
      ) : (
        <SessionFlow student={student} onIdentify={identify} onSignOut={signOut} />
      );
    case 'feedback':
      return <FeedbackScreen sessionId={route.sessionId} />;
    case 'history':
      return student ? <HistoryScreen /> : <IdentifyScreen onIdentify={identify} />;
    case 'voice-lab':
      return import.meta.env.DEV ? <VoiceLabScreen /> : <IdentifyScreen onIdentify={identify} />;
    case 'session':
      return student ? <SessionFlow student={student} onIdentify={identify} onSignOut={signOut} /> : <IdentifyScreen onIdentify={identify} />;
  }
};

export const App = () => (
  <ToastProvider>
    <Routes />
  </ToastProvider>
);
