import { useRoute } from '@/app/router';
import { AdminScreen } from '@/screens/admin';
import { CreatorScreen } from '@/screens/creator';
import { FeedbackScreen } from '@/screens/feedback';
import { HistoryScreen } from '@/screens/history';
import { SessionFlow } from '@/screens/session';

export const App = () => {
  const route = useRoute();
  switch (route.name) {
    case 'feedback':
      return <FeedbackScreen sessionId={route.sessionId} />;
    case 'history':
      return <HistoryScreen />;
    case 'admin':
      return <AdminScreen />;
    case 'creator':
      return <CreatorScreen />;
    case 'session':
      return <SessionFlow />;
  }
};
