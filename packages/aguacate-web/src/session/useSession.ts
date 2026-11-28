import { useCallback, useEffect, useRef, useState } from 'react';

import {
  SessionRecordSchema,
  SetStateArgsSchema,
  type Channel,
  type EmotionalState,
  type EndReason,
  type Mode,
  type Mood,
  type SessionPhase,
  type SessionRecord,
  type Speaker,
  type StartSessionResponse,
  type StateLogEntry,
  type TranscriptEntry,
} from '@aguacate/shared';

import { connectRealtime, type RealtimeConnection, type RealtimeEvent } from './realtime';
import { readRoomSoundPreference, writeRoomSoundPreference } from './roomSound';

export type ConnectionStatus = 'connecting' | 'live' | 'lost';

/** Debug data only: end of student speech to first audible patient audio. */
export interface LatencySample {
  at: number;
  ms: number;
}

export interface SessionOptions {
  /** In test mode, togglePause does nothing. */
  mode?: Mode;
}

export interface SessionController {
  phase: SessionPhase;
  state: EmotionalState;
  mood: Mood;
  speaking: Speaker | null;
  transcript: TranscriptEntry[];
  /** The student's in-progress voice transcript, cleared when the turn completes. */
  partial: string | null;
  /** The text of the patient's current or last spoken response, filled while the audio plays. For subtitles. */
  patientLine: string | null;
  timeLeftSec: number;
  paused: boolean;
  connection: ConnectionStatus;
  /** Debug data for the dev overlay; not part of the SessionRecord. */
  latency: LatencySample[];
  connect: (start: StartSessionResponse) => Promise<void>;
  goLive: () => void;
  sendText: (text: string) => void;
  togglePause: () => void;
  extend: (seconds: number) => void;
  end: (reason: EndReason) => SessionRecord;
  /** Room acoustics on the patient voice, stored per browser. */
  roomSound: boolean;
  setRoomSound: (on: boolean) => void;
}

const defaultState: EmotionalState = {
  anxiety: 0,
  trust: 5,
  frustration: 0,
  understanding: 5,
};

const elapsed = (startedAt: number): number => Math.max(0, Date.now() - startedAt);

const moodForState = (state: EmotionalState): Mood => {
  if (state.frustration >= 7) {
    return 'angry';
  }
  if (state.anxiety >= 7) {
    return 'worried';
  }
  if (state.understanding <= 3) {
    return 'confused';
  }
  if (state.trust >= 7 && state.anxiety <= 4) {
    return 'happy';
  }
  if (state.anxiety <= 2 && state.trust <= 3) {
    return 'tired';
  }
  return 'neutral';
};

/** Realtime voice session controller for the live screen. */
export const useSession = (options: SessionOptions = {}): SessionController => {
  const { mode } = options;
  const [phase, setPhase] = useState<SessionPhase>('briefing');
  const [state, setState] = useState<EmotionalState>(defaultState);
  const [mood, setMood] = useState<Mood>('neutral');
  const [speaking, setSpeaking] = useState<Speaker | null>(null);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [partial, setPartial] = useState<string | null>(null);
  const [patientLine, setPatientLine] = useState<string | null>(null);
  const [timeLeftSec, setTimeLeftSec] = useState(0);
  const [paused, setPaused] = useState(false);
  const [connection, setConnection] = useState<ConnectionStatus>('connecting');
  const [latency, setLatency] = useState<LatencySample[]>([]);

  const realtimeRef = useRef<RealtimeConnection | null>(null);
  const [roomSound, setRoomSoundState] = useState(readRoomSoundPreference);
  const roomSoundRef = useRef(roomSound);
  const stateRef = useRef<EmotionalState>(defaultState);
  const moodRef = useRef<Mood>('neutral');
  const transcriptRef = useRef<TranscriptEntry[]>([]);
  const stateLogRef = useRef<StateLogEntry[]>([]);
  const latencyRef = useRef<LatencySample[]>([]);
  const startRef = useRef<StartSessionResponse | null>(null);
  const liveStartedAtRef = useRef<number | null>(null);
  const limitSecRef = useRef(0);
  const activeMsRef = useRef(0);
  const lastTickRef = useRef(0);
  const pausedRef = useRef(false);
  const studentSpeechStoppedAtRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const openingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const studentHasSpokenRef = useRef(false);
  const outputTextRef = useRef(new Map<string, string>());
  const inputTextRef = useRef(new Map<string, string>());
  const pendingResponseRef = useRef(false);
  const playingRef = useRef(false);
  const responseSpokeRef = useRef(false);
  const mountedRef = useRef(true);
  const connectAbortRef = useRef<AbortController | null>(null);

  const releaseResources = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (openingTimerRef.current) {
      clearTimeout(openingTimerRef.current);
      openingTimerRef.current = null;
    }
    realtimeRef.current?.close();
    realtimeRef.current = null;
  }, []);

  /** Also cancels a connect that is still running. */
  const closeConnection = useCallback(() => {
    connectAbortRef.current?.abort();
    connectAbortRef.current = null;
    releaseResources();
  }, [releaseResources]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      // The live screen reuses an in-flight connection across StrictMode's synchronous effect replay.
      queueMicrotask(() => {
        if (!mountedRef.current) {
          closeConnection();
        }
      });
    };
  }, [closeConnection]);

  const setMicEnabled = useCallback((enabled: boolean) => {
    realtimeRef.current?.setMicEnabled(enabled);
  }, []);

  const addTranscript = useCallback((speaker: Speaker, channel: Channel, text: string) => {
    const liveStartedAt = liveStartedAtRef.current;
    if (!text.trim() || liveStartedAt === null) {
      return;
    }
    const entry: TranscriptEntry = { at: elapsed(liveStartedAt), speaker, channel, text: text.trim() };
    transcriptRef.current = [...transcriptRef.current, entry];
    if (mountedRef.current) {
      setTranscript(transcriptRef.current);
    }
  }, []);

  const sendEvent = useCallback((event: Record<string, unknown>) => {
    realtimeRef.current?.send(event);
  }, []);

  const onRealtimeEvent = useCallback(
    (event: RealtimeEvent) => {
      switch (event.type) {
        case 'input_audio_buffer.speech_started':
          studentHasSpokenRef.current = true;
          studentSpeechStoppedAtRef.current = null;
          if (openingTimerRef.current) {
            clearTimeout(openingTimerRef.current);
            openingTimerRef.current = null;
          }
          if (mountedRef.current) {
            setSpeaking('student');
          }
          break;
        case 'input_audio_buffer.speech_stopped':
          studentSpeechStoppedAtRef.current = Date.now();
          if (mountedRef.current) {
            setSpeaking(null);
          }
          break;
        case 'response.created':
          responseSpokeRef.current = false;
          if (mountedRef.current) {
            setPatientLine(null);
          }
          break;
        case 'response.output_audio.delta':
        case 'response.audio.delta':
          responseSpokeRef.current = true;
          break;
        case 'output_audio_buffer.started': {
          playingRef.current = true;
          responseSpokeRef.current = true;
          const speechStoppedAt = studentSpeechStoppedAtRef.current;
          const liveStartedAt = liveStartedAtRef.current;
          if (speechStoppedAt !== null && liveStartedAt !== null) {
            latencyRef.current = [...latencyRef.current, { at: elapsed(liveStartedAt), ms: elapsed(speechStoppedAt) }];
            studentSpeechStoppedAtRef.current = null;
            if (mountedRef.current) {
              setLatency(latencyRef.current);
            }
          }
          if (mountedRef.current) {
            setSpeaking('patient');
          }
          break;
        }
        case 'output_audio_buffer.stopped':
        case 'output_audio_buffer.cleared':
          playingRef.current = false;
          if (mountedRef.current) {
            setSpeaking((current) => (current === 'patient' ? null : current));
          }
          break;
        case 'conversation.item.input_audio_transcription.delta': {
          if (!event.item_id || !event.delta) {
            break;
          }
          const next = (inputTextRef.current.get(event.item_id) ?? '') + event.delta;
          inputTextRef.current.set(event.item_id, next);
          if (mountedRef.current) {
            setPartial(next);
          }
          break;
        }
        case 'conversation.item.input_audio_transcription.completed':
        case 'conversation.item.input_audio_transcription.failed':
          if (event.type.endsWith('completed') && event.transcript) {
            addTranscript('student', 'voice', event.transcript);
          }
          if (event.item_id) {
            inputTextRef.current.delete(event.item_id);
          }
          if (mountedRef.current) {
            setPartial(null);
          }
          break;
        case 'response.output_audio_transcript.delta':
        case 'response.audio_transcript.delta': {
          if (!event.item_id || !event.delta) {
            break;
          }
          responseSpokeRef.current = true;
          const previous = outputTextRef.current.get(event.item_id) ?? '';
          outputTextRef.current.set(event.item_id, previous + event.delta);
          if (mountedRef.current) {
            setPatientLine(previous + event.delta);
          }
          break;
        }
        case 'response.output_audio_transcript.done':
        case 'response.audio_transcript.done': {
          const text = event.transcript ?? (event.item_id ? outputTextRef.current.get(event.item_id) : undefined);
          if (text) {
            addTranscript('patient', 'voice', text);
            if (mountedRef.current) {
              setPatientLine(text);
            }
          }
          if (event.item_id) {
            outputTextRef.current.delete(event.item_id);
          }
          break;
        }
        case 'response.function_call_arguments.done': {
          if (event.name !== 'set_state' || !event.call_id || !event.arguments) {
            break;
          }
          try {
            const next = SetStateArgsSchema.parse(JSON.parse(event.arguments));
            stateRef.current = {
              anxiety: next.anxiety,
              trust: next.trust,
              frustration: next.frustration,
              understanding: next.understanding,
            };
            moodRef.current = next.mood;
            if (mountedRef.current) {
              setState(stateRef.current);
              setMood(moodRef.current);
            }
            const liveStartedAt = liveStartedAtRef.current;
            if (liveStartedAt !== null) {
              stateLogRef.current.push({ at: elapsed(liveStartedAt), state: stateRef.current, mood: moodRef.current });
            }
            sendEvent({
              type: 'conversation.item.create',
              item: { type: 'function_call_output', call_id: event.call_id, output: JSON.stringify({ ok: true }) },
            });
            pendingResponseRef.current = true;
          } catch (error) {
            console.warn('Ignoring invalid set_state tool arguments', error);
            sendEvent({
              type: 'conversation.item.create',
              item: { type: 'function_call_output', call_id: event.call_id, output: JSON.stringify({ ok: false }) },
            });
            pendingResponseRef.current = true;
          }
          break;
        }
        case 'response.done':
          // The response can finish generating while its audio still plays; output_audio_buffer.stopped ends that.
          if (mountedRef.current && !playingRef.current) {
            setSpeaking((current) => (current === 'patient' ? null : current));
          }
          // Ask for a follow-up only if the turn was a bare set_state call. If the patient already spoke,
          // a second response makes the model fill the silence with meta talk ("Let me share this...").
          if (pendingResponseRef.current && !responseSpokeRef.current) {
            sendEvent({ type: 'response.create' });
          }
          pendingResponseRef.current = false;
          break;
      }
    },
    [addTranscript, sendEvent],
  );

  const connect = useCallback(
    async (start: StartSessionResponse) => {
      closeConnection();
      const controller = new AbortController();
      connectAbortRef.current = controller;

      startRef.current = start;
      stateRef.current = start.startState;
      moodRef.current = moodForState(start.startState);
      stateLogRef.current = [{ at: 0, state: start.startState, mood: moodRef.current }];
      transcriptRef.current = [];
      latencyRef.current = [];
      setLatency([]);
      liveStartedAtRef.current = null;
      limitSecRef.current = start.timeLimitSec;
      activeMsRef.current = 0;
      pausedRef.current = false;
      playingRef.current = false;
      pendingResponseRef.current = false;
      responseSpokeRef.current = false;
      studentHasSpokenRef.current = false;
      studentSpeechStoppedAtRef.current = null;
      outputTextRef.current.clear();
      inputTextRef.current.clear();
      setState(start.startState);
      setMood(moodRef.current);
      setTranscript([]);
      setPartial(null);
      setPatientLine(null);
      setPaused(false);
      setTimeLeftSec(start.timeLimitSec);
      setConnection('connecting');
      setPhase('connecting');

      try {
        const realtime = await connectRealtime({
          key: start.ephemeralKey,
          microphone: true,
          roomSound: roomSoundRef.current,
          signal: controller.signal,
          onEvent: onRealtimeEvent,
          onLost: () => {
            if (!controller.signal.aborted && mountedRef.current) {
              setConnection('lost');
              setSpeaking(null);
            }
          },
        });
        if (controller.signal.aborted) {
          realtime.close();
          controller.signal.throwIfAborted();
        }
        realtime.setRoomSound(roomSoundRef.current);
        realtimeRef.current = realtime;
      } catch (error) {
        if (!controller.signal.aborted) {
          setConnection('lost');
          setPhase('briefing');
        }
        controller.signal.throwIfAborted();
        throw error;
      } finally {
        if (connectAbortRef.current === controller) {
          connectAbortRef.current = null;
        }
      }
      setConnection('live');
      setPhase('entering');
    },
    [closeConnection, onRealtimeEvent],
  );

  const goLive = useCallback(() => {
    const start = startRef.current;
    if (!start || !realtimeRef.current) {
      throw new Error('Connect the Realtime session before going live');
    }
    // The seat timeout and the scene can both report the patient seated.
    if (liveStartedAtRef.current !== null) {
      return;
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
    }

    const now = Date.now();
    liveStartedAtRef.current = now;
    lastTickRef.current = now;
    activeMsRef.current = 0;
    realtimeRef.current.resumeAudio();
    setMicEnabled(!pausedRef.current);
    setPhase('live');
    setTimeLeftSec(limitSecRef.current);
    openingTimerRef.current = setTimeout(() => {
      if (!studentHasSpokenRef.current) {
        sendEvent({ type: 'cate.opening' });
      }
      openingTimerRef.current = null;
    }, 10_000);
    timerRef.current = setInterval(() => {
      const tick = Date.now();
      if (!pausedRef.current) {
        activeMsRef.current += tick - lastTickRef.current;
      }
      lastTickRef.current = tick;
      const remaining = Math.max(0, limitSecRef.current - Math.floor(activeMsRef.current / 1000));
      setTimeLeftSec(remaining);
      // Practice has a soft timer: it stays at zero and the student can extend it.
      if (remaining === 0 && mode !== 'practice') {
        if (timerRef.current) {
          clearInterval(timerRef.current);
        }
        timerRef.current = null;
        setMicEnabled(false);
        setPhase('closing');
      }
    }, 250);
  }, [mode, sendEvent, setMicEnabled]);

  const sendText = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || phase !== 'live' || connection !== 'live') {
        return;
      }

      addTranscript('student', 'text', trimmed);
      sendEvent({
        type: 'conversation.item.create',
        item: {
          type: 'message',
          role: 'user',
          content: [{ type: 'input_text', text: trimmed }],
        },
      });
      sendEvent({ type: 'response.create' });
    },
    [addTranscript, connection, phase, sendEvent],
  );

  const togglePause = useCallback(() => {
    if (mode === 'test') {
      return;
    }
    const next = !pausedRef.current;
    pausedRef.current = next;
    lastTickRef.current = Date.now();
    if (liveStartedAtRef.current !== null && timerRef.current) {
      setMicEnabled(!next);
    }
    setPaused(next);
  }, [mode, setMicEnabled]);

  const extend = useCallback((seconds: number) => {
    if (!Number.isFinite(seconds) || seconds <= 0 || !timerRef.current) {
      return;
    }
    limitSecRef.current += Math.round(seconds);
    setTimeLeftSec(Math.max(0, limitSecRef.current - Math.floor(activeMsRef.current / 1000)));
  }, []);

  const end = useCallback(
    (reason: EndReason): SessionRecord => {
      const start = startRef.current;
      if (!start) {
        closeConnection();
        throw new Error('Start a session before ending it');
      }

      const liveStartedAt = liveStartedAtRef.current;
      const record = SessionRecordSchema.parse({
        sessionId: start.sessionId,
        liveAt: liveStartedAt === null ? null : new Date(liveStartedAt).toISOString(),
        endedAt: new Date().toISOString(),
        endReason: reason,
        transcript: transcriptRef.current,
        stateLog: stateLogRef.current,
        report: null,
      });
      closeConnection();
      pausedRef.current = false;
      playingRef.current = false;
      setPaused(false);
      setPartial(null);
      setSpeaking(null);
      setPhase(reason === 'walkout' ? 'walkout' : 'report');
      return record;
    },
    [closeConnection],
  );

  const setRoomSound = useCallback((on: boolean) => {
    roomSoundRef.current = on;
    realtimeRef.current?.setRoomSound(on);
    writeRoomSoundPreference(on);
    setRoomSoundState(on);
  }, []);

  return {
    phase,
    state,
    mood,
    speaking,
    transcript,
    partial,
    patientLine,
    timeLeftSec,
    paused,
    connection,
    latency,
    connect,
    goLive,
    sendText,
    togglePause,
    extend,
    end,
    roomSound,
    setRoomSound,
  };
};
