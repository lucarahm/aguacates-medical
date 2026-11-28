export interface FeedbackScreenProps {
  sessionId: string;
}

export const FeedbackScreen = ({ sessionId }: FeedbackScreenProps) => (
  <main className='grid min-h-screen place-items-center bg-white text-neutral-400'>WS4: feedback for session {sessionId}</main>
);
