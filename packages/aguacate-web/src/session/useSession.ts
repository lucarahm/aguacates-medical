import { useCallback, useEffect, useRef, useState } from 'react';

import { noiseGateToDb, readNoiseGatePreference } from '@/lib/noiseGate';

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

import { stripAudioTags, wordsSpoken } from './captions';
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
  /** The patient's audible line without audio tags, held for a moment after the audio ends. For subtitles. */
  patientLine: string | null;
  /** How many words of `patientLine` the patient has spoken so far. */
  patientWordsShown: number;
  timeLeftSec: number;
  /** Practice only: the timer, the microphone and the patient's voice stop together. */
  paused: boolean;
  /** The patient does not hear the student. The timer keeps running. */
  muted: boolean;
  connection: ConnectionStatus;
  /** Debug data for the dev overlay; not part of the SessionRecord. */
  latency: LatencySample[];
  /**
   * The patient leaves the room and its last line has finished. `walkout`: in anger (`leave_consultation`, or frustration 10 twice).
   * `dismissed`: the student sent the patient to the waiting room (`go_to_waiting_room`).
   */
  leaving: LeaveKind | null;
  connect: (start: StartSessionResponse) => Promise<void>;
  goLive: () => void;
  sendText: (text: string) => void;
  togglePause: () => void;
  toggleMute: () => void;
  extend: (seconds: number) => void;
  end: (reason: EndReason) => SessionRecord;
  /** Room acoustics on the patient voice, stored per browser. */
  roomSound: boolean;
  setRoomSound: (on: boolean) => void;
  /** Noise gate of the microphone stream, on the meter scale 0 to 1. */
  setNoiseGate: (level: number) => void;
}

export type LeaveKind = 'walkout' | 'dismissed';

const defaultState: EmotionalState = {
  anxiety: 0,
  trust: 5,
  frustration: 0,
  understanding: 5,
};

/** Upper bound between the leave request and the walkout, if the last line never reports its end. */
const LEAVE_FALLBACK_MS = 8000;
/** The caption stays this long after the patient's audio ends. */
const CAPTION_HOLD_MS = 1000;

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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
  const [muted, setMuted] = useState(false);
  const [connection, setConnection] = useState<ConnectionStatus>('connecting');
  const [latency, setLatency] = useState<LatencySample[]>([]);
  const [leaving, setLeaving] = useState<LeaveKind | null>(null);
  const [patientWordsShown, setPatientWordsShown] = useState(0);

  const realtimeRef = useRef<RealtimeConnection | null>(null);
  const [roomSound, setRoomSoundState] = useState(readRoomSoundPreference);
  const roomSoundRef = useRef(roomSound);
  const noiseGateRef = useRef(readNoiseGatePreference());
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
  const mutedRef = useRef(false);
  const studentSpeechStoppedAtRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const openingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const studentHasSpokenRef = useRef(false);
  const outputTextRef = useRef(new Map<string, string>());
  const inputTextRef = useRef(new Map<string, string>());
  const playingRef = useRef(false);
  const mountedRef = useRef(true);
  const responseRunningRef = useRef(false);
  const leaveRequestedRef = useRef<LeaveKind | null>(null);
  const leaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const maxFrustrationStreakRef = useRef(0);
  const captionFrameRef = useRef(0);
  const captionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const captionRef = useRef<{ line: string | null; shown: number }>({ line: null, shown: 0 });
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
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    if (captionTimerRef.current) {
      clearTimeout(captionTimerRef.current);
      captionTimerRef.current = null;
    }
    cancelAnimationFrame(captionFrameRef.current);
    captionFrameRef.current = 0;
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

  /** Leaves once the patient's last response is done and its audio has played out. */
  const leaveWhenQuiet = useCallback(() => {
    if (leaveRequestedRef.current && !responseRunningRef.current && !playingRef.current && mountedRef.current) {
      setLeaving(leaveRequestedRef.current);
    }
  }, []);

  const requestLeave = useCallback(
    (kind: LeaveKind) => {
      if (leaveRequestedRef.current) {
        return;
      }
      leaveRequestedRef.current = kind;
      setMicEnabled(false);
      if (kind === 'walkout') {
        moodRef.current = 'angry';
        if (mountedRef.current) {
          setMood('angry');
        }
      }
      // The model can call the tool without speaking, or the audio events can go missing.
      leaveTimerRef.current = setTimeout(() => {
        if (mountedRef.current) {
          setLeaving(kind);
        }
      }, LEAVE_FALLBACK_MS);
      leaveWhenQuiet();
    },
    [leaveWhenQuiet, setMicEnabled],
  );

  const showCaption = useCallback((line: string | null, shown: number) => {
    const caption = captionRef.current;
    if (caption.line === line && caption.shown === shown) {
      return;
    }
    captionRef.current = { line, shown };
    if (mountedRef.current) {
      setPatientLine(line);
      setPatientWordsShown(shown);
    }
  }, []);

  /** Reveals the audible line word by word in step with local playback. Runs only while the patient speaks. */
  const trackCaption = useCallback(() => {
    const step = () => {
      const playback = realtimeRef.current?.playback();
      if (playback) {
        const line = outputTextRef.current.get(playback.itemId);
        const text = line ? stripAudioTags(line) : '';
        const words = text ? text.split(' ') : [];
        const spoken = reduceMotion() ? words.length : wordsSpoken(words, playback);
        const previous = captionRef.current;
        // One reply never shrinks or jumps back, even when the estimate switches to exact timing.
        const shown = previous.line !== null && text.startsWith(previous.line) ? Math.max(spoken, Math.min(previous.shown, words.length)) : spoken;
        if (text) {
          showCaption(text, shown);
        }
      }
      captionFrameRef.current = playingRef.current ? requestAnimationFrame(step) : 0;
    };
    cancelAnimationFrame(captionFrameRef.current);
    step();
  }, [showCaption]);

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
          responseRunningRef.current = true;
          break;
        case 'output_audio_buffer.started': {
          playingRef.current = true;
          if (captionTimerRef.current) {
            clearTimeout(captionTimerRef.current);
            captionTimerRef.current = null;
          }
          trackCaption();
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
          trackCaption();
          if (mountedRef.current) {
            setSpeaking((current) => (current === 'patient' ? null : current));
          }
          if (captionTimerRef.current) {
            clearTimeout(captionTimerRef.current);
          }
          captionTimerRef.current = setTimeout(() => {
            captionTimerRef.current = null;
            if (!playingRef.current) {
              const finished = realtimeRef.current?.playback()?.itemId;
              if (finished) {
                outputTextRef.current.delete(finished);
              }
              showCaption(null, 0);
            }
          }, CAPTION_HOLD_MS);
          leaveWhenQuiet();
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
          // Keep the raw text: an audio tag can span two deltas. The caption loop strips the tags.
          outputTextRef.current.set(event.item_id, (outputTextRef.current.get(event.item_id) ?? '') + event.delta);
          break;
        }
        case 'response.output_audio_transcript.done':
        case 'response.audio_transcript.done': {
          const raw = event.transcript ?? (event.item_id ? outputTextRef.current.get(event.item_id) : undefined);
          if (raw) {
            addTranscript('patient', 'voice', stripAudioTags(raw));
            if (event.item_id && event.transcript) {
              outputTextRef.current.set(event.item_id, event.transcript);
            }
          }
          break;
        }
        case 'response.function_call_arguments.done': {
          if ((event.name === 'leave_consultation' || event.name === 'go_to_waiting_room') && event.call_id) {
            sendEvent({
              type: 'conversation.item.create',
              item: { type: 'function_call_output', call_id: event.call_id, output: JSON.stringify({ ok: true }) },
            });
            requestLeave(event.name === 'leave_consultation' ? 'walkout' : 'dismissed');
            break;
          }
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
            moodRef.current = leaveRequestedRef.current === 'walkout' ? 'angry' : next.mood;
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
            // Fallback if the model never calls leave_consultation: frustration 10 on two replies in a row.
            maxFrustrationStreakRef.current = next.frustration >= 10 ? maxFrustrationStreakRef.current + 1 : 0;
            if (maxFrustrationStreakRef.current >= 2) {
              requestLeave('walkout');
            }
          } catch (error) {
            console.warn('Ignoring invalid set_state tool arguments', error);
            sendEvent({
              type: 'conversation.item.create',
              item: { type: 'function_call_output', call_id: event.call_id, output: JSON.stringify({ ok: false }) },
            });
          }
          break;
        }
        case 'response.done':
          // The response can finish generating while its audio still plays; output_audio_buffer.stopped ends that.
          if (mountedRef.current && !playingRef.current) {
            setSpeaking((current) => (current === 'patient' ? null : current));
          }
          // Eleven Realtime continues by itself after a tool output; the relay cancels a second spoken reply.
          responseRunningRef.current = false;
          leaveWhenQuiet();
          break;
      }
    },
    [addTranscript, sendEvent, requestLeave, leaveWhenQuiet, trackCaption, showCaption],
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
      mutedRef.current = false;
      playingRef.current = false;
      responseRunningRef.current = false;
      leaveRequestedRef.current = null;
      maxFrustrationStreakRef.current = 0;
      captionRef.current = { line: null, shown: 0 };
      studentHasSpokenRef.current = false;
      studentSpeechStoppedAtRef.current = null;
      outputTextRef.current.clear();
      inputTextRef.current.clear();
      setState(start.startState);
      setMood(moodRef.current);
      setTranscript([]);
      setPartial(null);
      setPatientLine(null);
      setPatientWordsShown(0);
      setLeaving(null);
      setPaused(false);
      setMuted(false);
      setTimeLeftSec(start.timeLimitSec);
      setConnection('connecting');
      setPhase('connecting');

      try {
        const realtime = await connectRealtime({
          key: start.ephemeralKey,
          microphone: true,
          roomSound: roomSoundRef.current,
          noiseGateDb: noiseGateToDb(noiseGateRef.current),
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
    setMicEnabled(!pausedRef.current && !mutedRef.current);
    setPhase('live');
    setTimeLeftSec(limitSecRef.current);
    openingTimerRef.current = setTimeout(() => {
      if (!studentHasSpokenRef.current && !pausedRef.current) {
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
      if (!trimmed || phase !== 'live' || connection !== 'live' || leaveRequestedRef.current) {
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
    if (mode === 'test' || leaveRequestedRef.current) {
      return;
    }
    const next = !pausedRef.current;
    pausedRef.current = next;
    lastTickRef.current = Date.now();
    if (liveStartedAtRef.current !== null && timerRef.current) {
      setMicEnabled(!next && !mutedRef.current);
    }
    realtimeRef.current?.setOutputPaused(next);
    setPaused(next);
  }, [mode, setMicEnabled]);

  const toggleMute = useCallback(() => {
    const next = !mutedRef.current;
    mutedRef.current = next;
    if (liveStartedAtRef.current !== null && timerRef.current) {
      setMicEnabled(!next && !pausedRef.current);
    }
    setMuted(next);
  }, [setMicEnabled]);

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
      mutedRef.current = false;
      playingRef.current = false;
      setPaused(false);
      setMuted(false);
      setPartial(null);
      setSpeaking(null);
      setPhase(reason === 'walkout' ? 'walkout' : 'report');
      return record;
    },
    [closeConnection],
  );

  const setNoiseGate = useCallback((level: number) => {
    noiseGateRef.current = level;
    realtimeRef.current?.setNoiseGate(noiseGateToDb(level));
  }, []);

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
    patientWordsShown,
    timeLeftSec,
    paused,
    muted,
    connection,
    latency,
    leaving,
    connect,
    goLive,
    sendText,
    togglePause,
    toggleMute,
    extend,
    end,
    roomSound,
    setRoomSound,
    setNoiseGate,
  };
};
