import { useRoute } from '@/app/router';
import { ToastProvider } from '@/components/Toast';
import { useStudent } from '@/lib/student';
import { AdminScreen } from '@/screens/admin';
import { CreatorScreen } from '@/screens/creator';
import { FeedbackLab, FeedbackScreen } from '@/screens/feedback';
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
      return <CreatorScreen />;
    case 'feedback':
      return <FeedbackScreen sessionId={route.sessionId} />;
    case 'history':
      return student ? <HistoryScreen /> : <IdentifyScreen onIdentify={identify} />;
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
    <Routes />
  </ToastProvider>
);
