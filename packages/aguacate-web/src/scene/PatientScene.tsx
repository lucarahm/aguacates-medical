import type { Mood, SessionPhase } from '@aguacate/shared';

export interface PatientSceneProps {
  phase: SessionPhase;
  mood: Mood;
  speaking: 'student' | 'patient' | null;
  onSeated: () => void;
}

// TODO: remove stub
export const PatientScene = ({ phase, mood, speaking }: PatientSceneProps) => (
  <div className='grid h-full place-items-center bg-white text-neutral-400'>
    WS1 scene placeholder: {phase}, {mood}, {speaking ?? 'silent'}
  </div>
);
