import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';

import { MOODS, type Mood, type SessionPhase } from '@aguacate/shared';

import { ConsultationView } from '../PatientScene';

import type { PatientModel } from '../patient/loadPatient';

const EntrancePreview = () => {
  const [model, setModel] = useState<PatientModel>('masculine');
  const [phase, setPhase] = useState<SessionPhase>('entering');
  const [run, setRun] = useState(0);
  const [mood, setMood] = useState<Mood>(() => MOODS.find((m) => m === new URLSearchParams(location.search).get('mood')) ?? 'neutral');
  const [speaking, setSpeaking] = useState(false);
  const [angry, setAngry] = useState(false);

  // Keys 1 to 7 select a mood.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const next = MOODS[Number(event.key) - 1];
      if (next) {
        setMood(next);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const replay = () => {
    setPhase('entering');
    setRun((count) => count + 1);
  };

  return (
    <>
      <ConsultationView
        replayKey={run}
        angryExit={angry}
        mood={angry && phase === 'walkout' ? 'angry' : mood}
        phase={phase}
        speaking={speaking ? 'patient' : null}
        onSeated={() => setPhase('live')}
        model={model}
      />
      <nav aria-label='Preview controls'>
        <button type='button' onClick={replay}>
          Replay entrance
        </button>
        <button
          type='button'
          disabled={phase !== 'live'}
          onClick={() => {
            setAngry(true);
            setPhase('walkout');
          }}>
          Storm out
        </button>
        <button
          type='button'
          disabled={phase !== 'live'}
          onClick={() => {
            setAngry(false);
            setPhase('walkout');
          }}>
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
        <select aria-label='Mood' value={mood} onChange={(event) => setMood(event.currentTarget.value as Mood)}>
          {MOODS.map((m, i) => (
            <option key={m} value={m}>
              {i + 1} {m}
            </option>
          ))}
        </select>
        <label>
          <input type='checkbox' checked={speaking} onChange={(event) => setSpeaking(event.currentTarget.checked)} /> Speaking
        </label>
      </nav>
    </>
  );
};

createRoot(document.querySelector('#root')!).render(<EntrancePreview />);
