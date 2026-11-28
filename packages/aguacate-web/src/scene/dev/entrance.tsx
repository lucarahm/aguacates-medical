import { useState } from 'react';
import { createRoot } from 'react-dom/client';

import type { SessionPhase } from '@aguacate/shared';

import { ConsultationView } from '../PatientScene';

import type { PatientModel } from '../patient/loadPatient';

const EntrancePreview = () => {
  const [model, setModel] = useState<PatientModel>('masculine');
  const [phase, setPhase] = useState<SessionPhase>('entering');
  const [run, setRun] = useState(0);

  const replay = () => {
    setPhase('entering');
    setRun((count) => count + 1);
  };

  return (
    <>
      <ConsultationView replayKey={run} phase={phase} mood='neutral' speaking={null} onSeated={() => setPhase('live')} model={model} />
      <nav aria-label='Preview controls'>
        <button type='button' onClick={replay}>
          Replay entrance
        </button>
        <button type='button' disabled={phase !== 'live'} onClick={() => setPhase('walkout')}>
          Stand up and leave
        </button>
        <select
          aria-label='Patient model'
          value={model}
          onChange={(event) => {
            setPhase('entering');
            setModel(event.currentTarget.value === 'feminine' ? 'feminine' : 'masculine');
          }}>
          <option value='masculine'>Masculine patient</option>
          <option value='feminine'>Feminine patient</option>
        </select>
      </nav>
    </>
  );
};

createRoot(document.querySelector('#root')!).render(<EntrancePreview />);
