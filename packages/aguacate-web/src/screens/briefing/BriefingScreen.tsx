import { useEffect, useRef, useState } from 'react';

import { Icon } from '@/components/Icon';
import { MicLevel } from '@/components/MicLevel';
import { Sheet } from '@/components/Sheet';
import { BLOCK_LABEL, LEVEL_LABEL, MODE_LABEL, type StationChoice } from '@/lib/labels';
import { readNoiseGatePreference, writeNoiseGatePreference } from '@/lib/noiseGate';
import { useMicrophone } from '@/lib/useMicrophone';

import './briefing.css';

export interface BriefingScreenProps {
  choice: StationChoice;
  station: string;
  task: string;
  timeLimitSec: number;
  /** The station is still being prepared on the server. */
  loading?: boolean;
  /** Shown above the actions, for example the demo mode notice. */
  note?: string;
  onEnter: () => void;
  onBack: () => void;
}

const MIC_TEXT = {
  idle: 'The patient talks with you by voice. Allow the microphone to continue.',
  pending: 'Allow the microphone in the browser prompt.',
  granted: 'Say a few words to test the microphone.',
  denied: 'The browser blocked the microphone. Allow it in the site settings next to the address bar, then try again.',
  unsupported: 'This browser cannot use a microphone here. Use a current Chrome, Firefox or Safari over https or localhost.',
} as const;

const TEST_NEEDS_MIC = 'Test mode needs the microphone.';

export const BriefingScreen = ({ choice, station, task, timeLimitSec, loading = false, note, onEnter, onBack }: BriefingScreenProps) => {
  const meterRef = useRef<HTMLDivElement>(null);
  const [noiseGate, setNoiseGate] = useState(readNoiseGatePreference);
  const mic = useMicrophone({ levelTarget: meterRef, threshold: noiseGate });
  // The live session reads the same preference when it connects.
  useEffect(() => writeNoiseGatePreference(noiseGate), [noiseGate]);
  const canEnter = mic.status === 'granted' || (choice.mode === 'practice' && (mic.status === 'denied' || mic.status === 'unsupported'));

  return (
    <Sheet title='Station card' titleId='briefing-title' className='briefing'>
      <div className='sheet__body'>
        <div>
          <p className='eyebrow'>{loading ? 'Preparing the station…' : station}</p>
          <p className='briefing__name'>{BLOCK_LABEL[choice.block]}</p>
        </div>
        <dl className='facts briefing__facts'>
          <div>
            <dt>Difficulty</dt>
            <dd>{LEVEL_LABEL[choice.level]}</dd>
          </div>
          <div>
            <dt>Mode</dt>
            <dd>{MODE_LABEL[choice.mode]}</dd>
          </div>
          <div>
            <dt>Time limit</dt>
            <dd>{Math.round(timeLimitSec / 60)} minutes</dd>
          </div>
        </dl>
        <p className='briefing__task' aria-busy={loading}>
          {loading ? 'The patient is getting ready.' : task}
        </p>
        {note && (
          <p className='briefing__note' role='status'>
            {note}
          </p>
        )}

        <div className={`mic-check is-${mic.status}`}>
          <span className='mic-check__icon'>
            <Icon name={mic.status === 'denied' || mic.status === 'unsupported' ? 'micOff' : 'mic'} />
          </span>
          <div className='mic-check__text'>
            <p className='mic-check__title'>Microphone</p>
            <p className='hint-text' role={mic.status === 'denied' ? 'alert' : undefined}>
              {MIC_TEXT[mic.status]}
              {choice.mode === 'test' && (mic.status === 'denied' || mic.status === 'unsupported') ? ` ${TEST_NEEDS_MIC}` : ''}
            </p>
            {mic.status === 'granted' && <MicLevel levelRef={meterRef} threshold={noiseGate} onThresholdChange={setNoiseGate} heard={mic.talking} />}
          </div>
          {mic.status !== 'granted' && (
            <button className='btn' type='button' disabled={mic.status === 'pending'} onClick={() => void mic.request()}>
              {mic.status === 'denied' ? 'Try again' : 'Allow'}
            </button>
          )}
        </div>

        <div className='sheet__actions'>
          <button className='btn btn--lg' type='button' onClick={onBack}>
            <Icon name='arrowLeft' size='sm' />
            Back
          </button>
          <button className='btn btn--primary btn--lg' type='button' disabled={!canEnter || loading} onClick={onEnter}>
            {mic.status === 'denied' || mic.status === 'unsupported' ? 'Enter without voice' : 'Enter the room'}
            <Icon name='arrowRight' size='sm' />
          </button>
        </div>
      </div>
    </Sheet>
  );
};
