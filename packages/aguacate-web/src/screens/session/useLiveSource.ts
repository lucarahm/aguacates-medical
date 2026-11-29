import { useCallback, useEffect, useRef, useState } from 'react';

import { useSession } from '@/session';

import type { Block, EndReason, Mode, Mood, SessionPhase, SessionRecord, StartSessionResponse } from '@aguacate/shared';

import { DEMO_SCRIPTS } from './demo';
import { chunks, useDemoSession, type Subtitle } from './useDemoSession';

export interface LiveLine {
  /** Seconds since the session went live. */
  at: number;
  speaker: 'student' | 'patient';
  text: string;
}

/** Controls for the dev "Preview state" menu. Demo mode only. */
export interface LivePreview {
  speakNext: () => void;
  stopSpeaking: () => void;
  setLost: (lost: boolean) => void;
  lastMinute: () => void;
}

/** What the live screen renders, from either the voice session or the scripted demo. */
export interface LiveSource {
  demo: boolean;
  station: string;
  task: string;
  scenePhase: SessionPhase;
  onSeated: () => void;
  transcript: LiveLine[];
  partial: string | null;
  subtitle: Subtitle | null;
  speaking: 'student' | 'patient' | null;
  mood: Mood;
  elapsedSec: number;
  timeLeftSec: number;
  /** The tour is over but the voice connection is not ready yet. */
  waiting: boolean;
  paused: boolean;
  /** The patient does not hear the student. */
  muted: boolean;
  lost: boolean;
  togglePause: () => void;
  toggleMute: () => void;
  extend: (seconds: number) => void;
  sendText: (text: string) => void;
  finish: (reason: EndReason) => void;
  preview: LivePreview | null;
  /** Room acoustics on the patient voice; null in demo mode, which has no voice. */
  roomSound: { on: boolean; set: (on: boolean) => void } | null;
  /** Sets the noise gate of the voice stream (meter scale 0 to 1). Null in demo mode. */
  setNoiseGate: ((level: number) => void) | null;
}

interface SourceOptions {
  block: Block;
  mode: Mode;
  timeLimitSec: number;
  /** False while the tutorial runs: the patient waits outside. */
  ready: boolean;
  onEnd: (reason: EndReason, record: SessionRecord | null) => void;
}

const useLatest = <T>(value: T) => {
  const ref = useRef(value);
  useEffect(() => {
    ref.current = value;
  }, [value]);
  return ref;
};

export interface DemoSourceOptions extends SourceOptions {
  /** Station card text from the server, if a real session was started before the fallback. */
  briefing?: { station: string; task: string };
}

/** Scripted patient for demo mode, when the voice service is not configured. */
export const useDemoSource = ({ block, mode, timeLimitSec, ready, onEnd, briefing }: DemoSourceOptions): LiveSource => {
  const [seated, setSeated] = useState(false);
  const onEndRef = useLatest(onEnd);
  const endedRef = useRef(false);

  const finish = useCallback(
    (reason: EndReason) => {
      if (!endedRef.current) {
        endedRef.current = true;
        onEndRef.current(reason, null);
      }
    },
    [onEndRef],
  );

  const demo = useDemoSession({ block, mode, timeLimitSec, ready: ready && seated, onTimeout: () => finish('timeout') });
  const onSeated = useCallback(() => setSeated(true), []);
  const script = DEMO_SCRIPTS[block];

  return {
    demo: true,
    station: briefing?.station ?? script.station,
    task: briefing?.task ?? script.task,
    scenePhase: !ready ? 'briefing' : seated ? 'live' : 'entering',
    onSeated,
    transcript: demo.transcript,
    partial: demo.partial,
    subtitle: demo.subtitle,
    speaking: demo.speaking,
    mood: demo.mood,
    elapsedSec: demo.elapsedSec,
    timeLeftSec: demo.timeLeftSec,
    waiting: false,
    paused: demo.paused,
    muted: demo.muted,
    lost: demo.lost,
    togglePause: demo.togglePause,
    toggleMute: demo.toggleMute,
    extend: demo.extend,
    sendText: demo.sendText,
    finish,
    preview: { speakNext: demo.speakNext, stopSpeaking: demo.stopSpeaking, setLost: demo.setLost, lastMinute: demo.lastMinute },
    roomSound: null,
    setNoiseGate: null,
  };
};

/** The chunk that holds the newest spoken word, revealed up to that word. A new chunk starts with its first spoken word. */
const captionFor = (line: string | null, spoken: number): Subtitle | null => {
  if (!line || spoken <= 0) {
    return null;
  }
  let before = 0;
  for (const chunk of chunks(line)) {
    const words = chunk.split(/\s+/).filter(Boolean);
    if (spoken <= before + words.length) {
      return { words, shown: spoken - before };
    }
    before += words.length;
  }
  const last = chunks(line).at(-1)?.split(/\s+/).filter(Boolean);
  return last ? { words: last, shown: last.length } : null;
};

export interface RealSourceOptions extends SourceOptions {
  start: StartSessionResponse;
  /** The voice connection failed before the session went live. */
  onFailed: () => void;
}

/** Realtime voice session (WS2) mapped to the live screen. */
export const useRealSource = ({ mode, timeLimitSec, ready, onEnd, start, onFailed }: RealSourceOptions): LiveSource => {
  const session = useSession({ mode });
  const [seated, setSeated] = useState(false);
  const [extendedSec, setExtendedSec] = useState(0);
  const onEndRef = useLatest(onEnd);
  const failedRef = useLatest(onFailed);
  const connectedFor = useRef<string | null>(null);
  const endedRef = useRef(false);
  const { connect, goLive, end, phase } = session;

  useEffect(() => {
    // StrictMode runs effects twice; one session gets one connection.
    if (connectedFor.current === start.sessionId) {
      return;
    }
    connectedFor.current = start.sessionId;
    connect({ ...start, timeLimitSec }).catch((error: unknown) => {
      // AbortError: the session ended or the screen closed while connecting.
      const aborted = error instanceof DOMException && error.name === 'AbortError';
      if (!endedRef.current && !aborted) {
        failedRef.current();
      }
    });
  }, [connect, start, timeLimitSec, failedRef]);

  const finish = useCallback(
    (reason: EndReason) => {
      if (endedRef.current) {
        return;
      }
      endedRef.current = true;
      let record: SessionRecord | null = null;
      try {
        record = end(reason);
      } catch {
        record = null;
      }
      onEndRef.current(reason, record);
    },
    [end, onEndRef],
  );

  // Test mode only: the hook stops the timer and mutes the microphone at zero. Practice keeps running.
  useEffect(() => {
    if (phase === 'closing') {
      finish('timeout');
    }
  }, [phase, finish]);

  // An insulted patient walks out after its warning. A patient sent to the waiting room ends the consultation as the student would.
  useEffect(() => {
    if (session.leaving) {
      finish(session.leaving === 'walkout' ? 'walkout' : 'student');
    }
  }, [session.leaving, finish]);

  const onSeated = useCallback(() => {
    setSeated(true);
    try {
      goLive();
    } catch {
      failedRef.current();
    }
  }, [goLive, failedRef]);

  const running = phase === 'live' || phase === 'closing';
  const timeLeftSec = running ? session.timeLeftSec : timeLimitSec;
  const transcript = session.transcript.map((line) => ({ at: Math.floor(line.at / 1000), speaker: line.speaker, text: line.text }));
  const subtitle = captionFor(session.patientLine, session.patientWordsShown);

  return {
    demo: false,
    station: start.briefing.station,
    task: start.briefing.task,
    scenePhase: !ready || phase === 'connecting' || phase === 'briefing' ? 'briefing' : seated ? 'live' : 'entering',
    onSeated,
    transcript,
    partial: session.partial,
    subtitle,
    speaking: session.speaking,
    mood: session.mood,
    elapsedSec: Math.max(0, timeLimitSec + extendedSec - timeLeftSec),
    timeLeftSec,
    waiting: ready && (phase === 'connecting' || phase === 'briefing'),
    paused: session.paused,
    muted: session.muted,
    lost: session.connection === 'lost',
    togglePause: session.togglePause,
    toggleMute: session.toggleMute,
    extend: (seconds) => {
      if (!running) {
        return;
      }
      session.extend(seconds);
      setExtendedSec((e) => e + seconds);
    },
    sendText: session.sendText,
    finish,
    preview: null,
    roomSound: { on: session.roomSound, set: session.setRoomSound },
    setNoiseGate: session.setNoiseGate,
  };
};
