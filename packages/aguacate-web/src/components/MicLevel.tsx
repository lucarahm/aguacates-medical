import { useId, type CSSProperties, type Ref } from 'react';

import { MAX_NOISE_GATE } from '@/lib/noiseGate';

import './mic-level.css';

export interface MicLevelProps {
  /** Noise gate on the meter scale, 0 to `MAX_NOISE_GATE`. */
  threshold: number;
  onThresholdChange: (threshold: number) => void;
  /** The input is above the threshold now. */
  heard: boolean;
  /** Receives the live level as `--mic`. Leave it out when an ancestor already gets `--mic`. */
  levelRef?: Ref<HTMLDivElement>;
}

/** Live microphone loudness against the noise threshold, with a slider for the threshold. */
export const MicLevel = ({ threshold, onThresholdChange, heard, levelRef }: MicLevelProps) => {
  const hintId = useId();
  const off = threshold === 0;
  return (
    <div ref={levelRef} className='mic-level' data-heard={heard} style={{ '--gate': threshold } as CSSProperties}>
      <div className='mic-level__meter' aria-hidden='true'>
        <span className='mic-level__quiet' />
        <span className='mic-level__fill' />
        {!off && <span className='mic-level__gate' />}
      </div>
      <p className='mic-level__status' aria-live='polite'>
        <span className='mic-level__dot' aria-hidden='true' />
        {heard ? 'The patient hears you' : off ? 'Noise filter off' : 'Below the threshold: the patient hears silence'}
      </p>
      <label className='mic-level__control'>
        <span className='label'>Noise threshold</span>
        <input
          type='range'
          min={0}
          // Same scale as the meter, so the thumb sits under the line. Values above the cap snap back.
          max={1}
          step={0.02}
          value={threshold}
          aria-describedby={hintId}
          aria-valuetext={off ? 'Off' : `${Math.round((threshold / MAX_NOISE_GATE) * 100)} percent`}
          onChange={(e) => onThresholdChange(Math.min(MAX_NOISE_GATE, Number(e.target.value)))}
        />
        <span className='mic-level__ends' aria-hidden='true'>
          <span>More sensitive</span>
          <span>Ignores more noise</span>
        </span>
      </label>
      <p className='hint-text' id={hintId}>
        Speak at a normal volume: the bar must pass the line. If the patient misses quiet words, lower the threshold. In a loud room, raise it.
      </p>
    </div>
  );
};
