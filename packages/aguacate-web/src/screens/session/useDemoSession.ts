import { useCallback, useEffect, useRef, useState } from 'react';

// TODO: remove stub
// Local stand-in for `useSession` (WS2). It also covers controls that the `SessionController` contract does not have yet:
// pause, extend, connection state, a partial student line and the subtitle reveal.
import type { Block, Mode, Mood } from '@aguacate/shared';

import { DEMO_SCRIPTS, type DemoLine } from './demo';

export interface Subtitle {
  words: string[];
  shown: number;
}

export interface DemoSessionOptions {
  block: Block;
  mode: Mode;
  timeLimitSec: number;
  /** False while the tutorial runs: the timer and the patient wait. */
  ready?: boolean;
  onTimeout: () => void;
}

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Splits a line into chunks of whole sentences, each short enough for two subtitle lines. */
const chunks = (line: string): string[] => {
  const sentences = (line.match(/[^.!?]+[.!?]+/g) ?? [line]).map((s) => s.trim());
  const out: string[] = [];
  for (const sentence of sentences) {
    const last = out.at(-1);
    if (last !== undefined && last.length + sentence.length < 70) {
      out[out.length - 1] = `${last} ${sentence}`;
    } else {
      out.push(sentence);
    }
  }
  return out;
};

/** Roughly the pace of calm speech, with a pause after punctuation. */
const wordTime = (word: string) => 120 + word.length * 42 + (/[.,!?]$/.test(word) ? 260 : 0);

export const useDemoSession = ({ block, mode, timeLimitSec, ready = true, onTimeout }: DemoSessionOptions) => {
  const script = DEMO_SCRIPTS[block];
  const startAt = script.transcript.at(-1)?.at ?? 0;
  const [transcript, setTranscript] = useState<DemoLine[]>(script.transcript);
  const [partial, setPartial] = useState<string | null>(script.partial);
  const [elapsed, setElapsed] = useState(startAt + 60);
  const [limit, setLimit] = useState(timeLimitSec);
  const [paused, setPaused] = useState(false);
  const [lost, setLost] = useState(false);
  const [speech, setSpeech] = useState<{ id: number; line: string } | null>(null);
  const [subtitle, setSubtitle] = useState<Subtitle | null>(null);
  const partialRef = useRef<string | null>(script.partial);
  const lineIndex = useRef(0);
  const timeoutRef = useRef(onTimeout);

  useEffect(() => {
    timeoutRef.current = onTimeout;
  }, [onTimeout]);

  const timeLeftSec = Math.max(0, limit - elapsed);
  const mood: Mood = 'worried';

  useEffect(() => {
    if (!ready || paused || lost || timeLeftSec === 0) {
      return;
    }
    const id = window.setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => window.clearInterval(id);
  }, [ready, paused, lost, timeLeftSec]);

  useEffect(() => {
    if (timeLeftSec === 0 && mode === 'test') {
      timeoutRef.current();
    }
  }, [timeLeftSec, mode]);

  const speakNext = useCallback(() => {
    const line = script.patientLines[lineIndex.current % script.patientLines.length] ?? '';
    lineIndex.current += 1;
    setSpeech({ id: Date.now(), line });
  }, [script]);

  useEffect(() => {
    if (!speech) {
      return;
    }
    let cancelled = false;
    let timer = 0;
    const wait = (ms: number) =>
      new Promise<void>((resolve) => {
        timer = window.setTimeout(resolve, ms);
      });
    const stamp = elapsed;

    const run = async () => {
      const pending = partialRef.current;
      if (pending) {
        partialRef.current = null;
        setPartial(null);
        setTranscript((t) => [...t, { at: stamp - 4, speaker: 'student', text: `${pending}?` }]);
      }
      for (const chunk of chunks(speech.line)) {
        const words = chunk.split(/\s+/);
        for (let i = 1; i <= words.length; i += 1) {
          if (cancelled) {
            return;
          }
          setSubtitle({ words, shown: reduceMotion() ? words.length : i });
          if (!reduceMotion()) {
            // oxlint-disable-next-line no-await-in-loop
            await wait(wordTime(words[i - 1] ?? ''));
          }
        }
        // oxlint-disable-next-line no-await-in-loop
        await wait(reduceMotion() ? 2400 : 900);
      }
      if (cancelled) {
        return;
      }
      setSubtitle(null);
      setTranscript((t) => [...t, { at: stamp, speaker: 'patient', text: speech.line }]);
      setSpeech(null);
    };
    void run();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      setSubtitle(null);
    };
    // The reveal restarts only for a new line; the elapsed time is read once as its timestamp.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [speech]);

  useEffect(() => {
    if (!ready) {
      return;
    }
    const id = window.setTimeout(speakNext, 1800);
    return () => window.clearTimeout(id);
  }, [ready, speakNext]);

  const sendText = useCallback(
    (text: string) => {
      setTranscript((t) => [...t, { at: elapsed, speaker: 'student', text }]);
    },
    [elapsed],
  );

  return {
    script,
    transcript,
    partial,
    subtitle,
    speaking: speech ? ('patient' as const) : null,
    mood,
    elapsedSec: elapsed,
    timeLeftSec,
    paused,
    lost,
    togglePause: () => setPaused((p) => !p),
    extend: () => setLimit((l) => l + 120),
    setLost,
    lastMinute: () => setElapsed(limit - 52),
    speakNext,
    stopSpeaking: () => setSpeech(null),
    sendText,
  };
};

export type DemoSession = ReturnType<typeof useDemoSession>;
