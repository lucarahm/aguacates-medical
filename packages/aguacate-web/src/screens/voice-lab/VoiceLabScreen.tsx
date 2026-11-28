import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';

import { ApiError, getJson, postJson } from '@/app/api';
import { navigate } from '@/app/router';
import { Icon } from '@/components/Icon';
import { Logo } from '@/components/Logo';
import { MenuBar } from '@/components/Menu';
import { readRoomSoundPreference, speakSample, writeRoomSoundPreference } from '@/session';

import './voice-lab.css';

const OptionsSchema = z.object({
  cases: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      title: z.string(),
      block: z.string(),
      voice: z.string().nullable(),
      openingLine: z.string(),
      maskIds: z.array(z.string()),
    }),
  ),
  masks: z.array(z.object({ id: z.string(), name: z.string() })),
  voices: z.array(z.string()),
  models: z.array(z.string()),
});
type Options = z.infer<typeof OptionsSchema>;

const SessionSchema = z.object({ ephemeralKey: z.string(), model: z.string(), openingLine: z.string() });

const DOCTOR_LINES = [
  "Hello, I'm Alex, a medical student. What brings you in today?",
  'Does it hurt?',
  'Have you ever had any problems down there before, maybe as a child?',
  "I can see you're really worried. That's completely understandable.",
];

export const VoiceLabScreen = () => {
  const [options, setOptions] = useState<Options | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [caseId, setCaseId] = useState('');
  const [maskId, setMaskId] = useState('');
  const [voice, setVoice] = useState('markus');
  const [model, setModel] = useState('');
  const [roomSound, setRoomSound] = useState(readRoomSoundPreference);
  const [line, setLine] = useState(DOCTOR_LINES[0]!);
  const [status, setStatus] = useState<'idle' | 'connecting' | 'speaking' | 'done'>('idle');
  const [heard, setHeard] = useState('');
  const stop = useRef<(() => void) | null>(null);

  useEffect(() => {
    getJson('/voice-lab/options', OptionsSchema)
      .then((o) => {
        setOptions(o);
        setModel(o.models[0] ?? '');
        const first = o.cases[0];
        if (first) {
          setCaseId(first.id);
          setMaskId(first.maskIds[0] ?? '');
          setVoice(first.voice ?? 'markus');
        }
      })
      .catch(() => setError('The voice lab needs the dev server (bun run dev).'));
    return () => stop.current?.();
  }, []);

  const current = options?.cases.find((c) => c.id === caseId);

  const pickCase = (id: string) => {
    const next = options?.cases.find((c) => c.id === id);
    setCaseId(id);
    if (next) {
      setMaskId(next.maskIds[0] ?? '');
      setVoice(next.voice ?? voice);
    }
  };

  const play = async () => {
    stop.current?.();
    setError(null);
    setHeard('');
    setStatus('connecting');
    try {
      const session = await postJson('/voice-lab/session', { patientId: caseId, maskId: maskId || undefined, voice, model }, SessionSchema);
      stop.current = await speakSample({
        ephemeralKey: session.ephemeralKey,
        doctorLine: line,
        roomSound,
        onSpeaking: (on) => setStatus(on ? 'speaking' : 'done'),
        onTranscript: setHeard,
      });
    } catch (err) {
      setStatus('idle');
      setError(
        err instanceof ApiError && err.status === 503
          ? 'Set ELEVENLABS_API_KEY in packages/aguacate-server/.env and restart the server.'
          : String(err),
      );
    }
  };

  return (
    <div className='screen voice-lab'>
      <MenuBar label='Voice lab menu bar'>
        <span className='menubar__brand'>
          <Logo className='menubar__logo' />
          CATE AI · Voice lab
        </span>
        <div className='menubar__end'>
          <button className='menu__trigger' type='button' onClick={() => navigate({ name: 'session' })}>
            <Icon name='arrowLeft' size='xs' />
            Dashboard
          </button>
        </div>
      </MenuBar>

      <main className='voice-lab__body'>
        <section className='voice-lab__card glass glass--frost' aria-labelledby='vl-title'>
          <h1 id='vl-title' className='voice-lab__title'>
            Compare patient voices
          </h1>
          <p className='hint-text'>The patient answers one doctor line with the real case prompt. Change one setting at a time and listen again.</p>

          <div className='voice-lab__grid'>
            <label className='field'>
              <span className='label'>Patient</span>
              <span className='select-wrap'>
                <select className='input' value={caseId} onChange={(e) => pickCase(e.target.value)}>
                  {options?.cases.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} · {c.block}
                    </option>
                  ))}
                </select>
                <Icon name='chevDown' size='sm' />
              </span>
            </label>
            <label className='field'>
              <span className='label'>Mask</span>
              <span className='select-wrap'>
                <select className='input' value={maskId} onChange={(e) => setMaskId(e.target.value)}>
                  {options?.masks
                    .filter((m) => current?.maskIds.includes(m.id))
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                </select>
                <Icon name='chevDown' size='sm' />
              </span>
            </label>
            <label className='field'>
              <span className='label'>Voice</span>
              <span className='select-wrap'>
                <select className='input' value={voice} onChange={(e) => setVoice(e.target.value)}>
                  {options?.voices.map((v) => (
                    <option key={v} value={v}>
                      {v}
                      {v === current?.voice ? ' (case default)' : ''}
                    </option>
                  ))}
                </select>
                <Icon name='chevDown' size='sm' />
              </span>
            </label>
            <label className='field'>
              <span className='label'>Model</span>
              <span className='select-wrap'>
                <select className='input' value={model} onChange={(e) => setModel(e.target.value)}>
                  {options?.models.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <Icon name='chevDown' size='sm' />
              </span>
            </label>
          </div>

          <label className='switch'>
            <span>Room sound</span>
            <input
              type='checkbox'
              role='switch'
              aria-checked={roomSound}
              checked={roomSound}
              onChange={(e) => {
                setRoomSound(e.target.checked);
                writeRoomSoundPreference(e.target.checked);
              }}
            />
            <span className='switch__track' />
          </label>

          <label className='field'>
            <span className='label'>The doctor says</span>
            <input className='input' value={line} onChange={(e) => setLine(e.target.value)} />
          </label>
          <div className='voice-lab__chips'>
            {DOCTOR_LINES.map((l) => (
              <button key={l} className='voice-lab__chip' type='button' onClick={() => setLine(l)}>
                {l}
              </button>
            ))}
          </div>

          <div className='voice-lab__actions'>
            <button className='btn btn--primary btn--lg' type='button' disabled={!caseId || status === 'connecting'} onClick={() => void play()}>
              {status === 'connecting' ? 'Connecting…' : status === 'speaking' ? 'Speaking…' : 'Play answer'}
            </button>
            <button className='btn btn--lg' type='button' onClick={() => stop.current?.()}>
              Stop
            </button>
          </div>

          {heard && <p className='voice-lab__heard'>“{heard}”</p>}
          {error && (
            <p className='error-text' role='alert'>
              {error}
            </p>
          )}
          <p className='hint-text'>
            When you like a voice, set <code>voice</code> in the case file in <code>data/seed/cases/</code> and the model in{' '}
            <code>ELEVENLABS_REALTIME_MODEL</code>.
          </p>
        </section>
      </main>
    </div>
  );
};
