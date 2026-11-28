import { useState } from 'react';

import { StartSessionResponseSchema, type SessionRecord } from '@aguacate/shared';

import { useSession } from './index';

const recordContext = {
  studentId: 'ws2-local-test',
  caseId: 'ws2-voice-fixture',
  maskId: 'calm',
  block: 'urology' as const,
  level: 'easy' as const,
  mode: 'practice' as const,
};

const median = (values: number[]): number | null => {
  if (values.length === 0) {
    return null;
  }
  const ordered = [...values].sort((left, right) => left - right);
  return ordered[Math.floor(ordered.length / 2)] ?? null;
};

/** Small WS2-only panel for manual local audio and latency smoke tests. */
export const DevVoiceSession = () => {
  const session = useSession(recordContext);
  const [record, setRecord] = useState<SessionRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [stateToolEnabled, setStateToolEnabled] = useState(true);
  const [completedStateToolEnabled, setCompletedStateToolEnabled] = useState(true);
  const [model, setModel] = useState<'gpt-realtime-2.1-mini' | 'gpt-realtime-2.1'>('gpt-realtime-2.1-mini');
  const [completedModel, setCompletedModel] = useState(model);

  const connect = async () => {
    setError(null);
    setRecord(null);
    setCompletedStateToolEnabled(stateToolEnabled);
    setCompletedModel(model);
    setBusy(true);
    try {
      const stateTool = stateToolEnabled ? 'on' : 'off';
      const apiUrl = import.meta.env.VITE_WS2_DEV_API_URL ?? '';
      const response = await fetch(`${apiUrl}/api/dev/realtime-session?set_state=${stateTool}&model=${model}`, { method: 'POST' });
      if (!response.ok) {
        throw new Error(`Session setup failed (${response.status}): ${await response.text()}`);
      }
      const start = StartSessionResponseSchema.parse(await response.json());
      await session.connect(start);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not connect to the test patient');
    } finally {
      setBusy(false);
    }
  };

  const finish = () => {
    try {
      setRecord(session.end(session.phase === 'closing' ? 'timeout' : 'student'));
      setCompletedStateToolEnabled(stateToolEnabled);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not finish the session');
    }
  };

  return (
    <main className='mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-6 p-6 text-neutral-900'>
      <header className='space-y-2'>
        <p className='text-sm font-medium tracking-wide text-neutral-500 uppercase'>WS2 · Local developer panel</p>
        <h1 className='text-3xl font-semibold'>Voice connection test</h1>
        <p className='text-sm text-neutral-600'>
          Uses a fixed fictional patient to check microphone, audio, transcription, and response latency. Connecting starts a billable Realtime
          session; keep each run short.
        </p>
      </header>

      <section className='flex flex-wrap gap-3'>
        <button className='rounded bg-neutral-900 px-4 py-2 text-white disabled:opacity-50' onClick={connect} disabled={busy}>
          {busy ? 'Connecting…' : 'Connect patient'}
        </button>
        <button
          className='rounded border border-neutral-300 px-4 py-2 disabled:opacity-50'
          onClick={session.goLive}
          disabled={session.phase !== 'entering'}>
          Start talking
        </button>
        <button
          className='rounded border border-neutral-300 px-4 py-2 disabled:opacity-50'
          onClick={finish}
          disabled={session.phase !== 'live' && session.phase !== 'closing'}>
          End session
        </button>
        <span className='self-center text-sm text-neutral-600'>Phase: {session.phase}</span>
      </section>

      <label className='flex items-center gap-2 text-sm'>
        <input
          type='checkbox'
          checked={stateToolEnabled}
          onChange={(event) => setStateToolEnabled(event.currentTarget.checked)}
          disabled={busy || session.phase === 'live' || session.phase === 'entering'}
        />
        Enable <code>set_state</code> for this session
      </label>

      <label className='flex w-fit items-center gap-2 text-sm'>
        Realtime model
        <select
          className='rounded border border-neutral-300 bg-white px-2 py-1'
          value={model}
          onChange={(event) => setModel(event.currentTarget.value as typeof model)}
          disabled={busy || session.phase === 'live' || session.phase === 'entering'}>
          <option value='gpt-realtime-2.1-mini'>GPT-Realtime-2.1 mini · recommended for first tests</option>
          <option value='gpt-realtime-2.1'>GPT-Realtime-2.1</option>
        </select>
      </label>

      {error && <p className='rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800'>{error}</p>}

      <section className='grid gap-3 rounded border border-neutral-200 p-4 sm:grid-cols-2'>
        <p>Time left: {session.timeLeftSec}s</p>
        <p>Speaking: {session.speaking ?? 'nobody'}</p>
        <p>Mood: {session.mood}</p>
        <p>State: {JSON.stringify(session.state)}</p>
      </section>

      <section className='space-y-2'>
        <h2 className='font-semibold'>Transcript</h2>
        <ol className='max-h-80 space-y-2 overflow-auto rounded border border-neutral-200 p-4'>
          {session.transcript.length === 0 && <li className='text-sm text-neutral-500'>No transcript entries yet.</li>}
          {session.transcript.map((entry) => (
            <li className='text-sm' key={`${entry.at}-${entry.speaker}-${entry.text}`}>
              <span className='mr-2 text-neutral-500'>
                [{(entry.at / 1000).toFixed(1)}s] {entry.speaker}:
              </span>
              {entry.text}
            </li>
          ))}
        </ol>
      </section>

      {record && (
        <section className='space-y-2 rounded border border-neutral-200 p-4'>
          <h2 className='font-semibold'>Run summary</h2>
          <p className='text-sm'>Model: {completedModel}</p>
          <p className='text-sm'>set_state: {completedStateToolEnabled ? 'enabled' : 'disabled'}</p>
          <p className='text-sm'>Latency samples: {record.latency.length}</p>
          <p className='text-sm'>Median response start: {median(record.latency.map((sample) => sample.ms)) ?? '—'} ms</p>
          <details>
            <summary className='cursor-pointer text-sm'>Show session record</summary>
            <pre className='mt-3 overflow-auto text-xs'>{JSON.stringify(record, null, 2)}</pre>
          </details>
        </section>
      )}
    </main>
  );
};
