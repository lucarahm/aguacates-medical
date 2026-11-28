import type { EmotionalState, Mood, SessionPhase, SessionRecord, StartSessionResponse, TranscriptEntry } from '@aguacate/shared';

export interface SessionController {
  phase: SessionPhase;
  state: EmotionalState;
  mood: Mood;
  speaking: 'student' | 'patient' | null;
  transcript: TranscriptEntry[];
  timeLeftSec: number;
  connect: (start: StartSessionResponse) => Promise<void>;
  goLive: () => void;
  sendText: (text: string) => void;
  end: (reason: 'student' | 'timeout' | 'walkout') => SessionRecord;
}

// TODO: remove stub
const notImplemented = (name: string) => () => {
  throw new Error(`WS2: ${name} is not implemented`);
};

// TODO: remove stub
export const useSession = (): SessionController => ({
  phase: 'briefing',
  state: { anxiety: 5, trust: 5, frustration: 0, understanding: 0 },
  mood: 'neutral',
  speaking: null,
  transcript: [],
  timeLeftSec: 480,
  connect: async () => notImplemented('connect')(),
  goLive: notImplemented('goLive'),
  sendText: notImplemented('sendText'),
  end: notImplemented('end'),
});
