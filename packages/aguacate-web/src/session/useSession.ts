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

import { createRoomSound, readRoomSoundPreference, writeRoomSoundPreference, type RoomSound } from './roomSound';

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
  /** The patient left the room in anger (`leave_consultation`, or frustration 10 twice). Its last line has finished. */
  leaving: boolean;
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

interface RealtimeEvent {
  type?: string;
  item_id?: string;
  call_id?: string;
  name?: string;
  arguments?: string;
  transcript?: string;
  delta?: string;
}

const defaultState: EmotionalState = {
  anxiety: 0,
  trust: 5,
  frustration: 0,
  understanding: 5,
};

/** Upper bound between the leave request and the walkout, if the last line never reports its end. */
const LEAVE_FALLBACK_MS = 8000;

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

const connectionFor = (state: RTCPeerConnectionState): ConnectionStatus => {
  if (state === 'connected') {
    return 'live';
  }
  if (state === 'disconnected' || state === 'failed' || state === 'closed') {
    return 'lost';
  }
  return 'connecting';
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
  const [leaving, setLeaving] = useState(false);

  const peerRef = useRef<RTCPeerConnection | null>(null);
  const channelRef = useRef<RTCDataChannel | null>(null);
  const micRef = useRef<MediaStream | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioFrameRef = useRef<number | null>(null);
  const roomRef = useRef<RoomSound | null>(null);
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
  const responseAwaitingAudioRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const openingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const studentHasSpokenRef = useRef(false);
  const outputTextRef = useRef(new Map<string, string>());
  const inputTextRef = useRef(new Map<string, string>());
  const pendingResponseRef = useRef(false);
  /** WebRTC only: the patient's audio is playing, from output_audio_buffer.started to stopped or cleared. */
  const playingRef = useRef(false);
  const responseSpokeRef = useRef(false);
  const mountedRef = useRef(true);
  const responseRunningRef = useRef(false);
  const leaveRequestedRef = useRef(false);
  const leaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const maxFrustrationStreakRef = useRef(0);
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
    channelRef.current?.close();
    channelRef.current = null;
    if (peerRef.current) {
      peerRef.current.onconnectionstatechange = null;
      peerRef.current.close();
      peerRef.current = null;
    }
    micRef.current?.getTracks().forEach((track) => track.stop());
    micRef.current = null;
    if (audioFrameRef.current !== null) {
      cancelAnimationFrame(audioFrameRef.current);
      audioFrameRef.current = null;
    }
    roomRef.current = null;
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    if (audioContextRef.current) {
      void audioContextRef.current.close();
      audioContextRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.srcObject = null;
      audioRef.current = null;
    }
  }, []);

  /** Also cancels a connect that is still running. */
  const closeConnection = useCallback(() => {
    connectAbortRef.current?.abort();
    connectAbortRef.current = null;
    releaseResources();
  }, [releaseResources]);

  // Unmount does not abort: StrictMode remounts at once, and connect checks mountedRef instead.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      releaseResources();
    };
  }, [releaseResources]);

  const setMicEnabled = useCallback((enabled: boolean) => {
    micRef.current?.getAudioTracks().forEach((track) => (track.enabled = enabled));
  }, []);

  /** Leaves once the patient's last response is done and its audio has played out. */
  const leaveWhenQuiet = useCallback(() => {
    if (leaveRequestedRef.current && !responseRunningRef.current && !playingRef.current && mountedRef.current) {
      setLeaving(true);
    }
  }, []);

  const requestLeave = useCallback(() => {
    if (leaveRequestedRef.current) {
      return;
    }
    leaveRequestedRef.current = true;
    setMicEnabled(false);
    moodRef.current = 'angry';
    if (mountedRef.current) {
      setMood('angry');
    }
    // The model can call the tool without speaking, or the audio events can go missing.
    leaveTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setLeaving(true);
      }
    }, LEAVE_FALLBACK_MS);
    leaveWhenQuiet();
  }, [leaveWhenQuiet, setMicEnabled]);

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
    const channel = channelRef.current;
    if (channel?.readyState === 'open') {
      channel.send(JSON.stringify(event));
    }
  }, []);

  const onRealtimeEvent = useCallback(
    (event: RealtimeEvent) => {
      switch (event.type) {
        case 'input_audio_buffer.speech_started':
          studentHasSpokenRef.current = true;
          responseAwaitingAudioRef.current = false;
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
          responseAwaitingAudioRef.current = false;
          if (mountedRef.current) {
            setSpeaking(null);
          }
          break;
        case 'response.created':
          responseRunningRef.current = true;
          responseAwaitingAudioRef.current = studentSpeechStoppedAtRef.current !== null;
          responseSpokeRef.current = false;
          if (mountedRef.current) {
            setPatientLine(null);
          }
          break;
        case 'response.output_audio.delta':
        case 'response.audio.delta':
          responseSpokeRef.current = true;
          if (mountedRef.current) {
            setSpeaking('patient');
          }
          break;
        // Over WebRTC the audio arrives on the media track, so these mark when the patient is audible.
        case 'output_audio_buffer.started':
          playingRef.current = true;
          responseSpokeRef.current = true;
          if (mountedRef.current) {
            setSpeaking('patient');
          }
          break;
        case 'output_audio_buffer.stopped':
        case 'output_audio_buffer.cleared':
          playingRef.current = false;
          if (mountedRef.current) {
            setSpeaking((current) => (current === 'patient' ? null : current));
          }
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
          if (event.name === 'leave_consultation' && event.call_id) {
            sendEvent({
              type: 'conversation.item.create',
              item: { type: 'function_call_output', call_id: event.call_id, output: JSON.stringify({ ok: true }) },
            });
            requestLeave();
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
            moodRef.current = leaveRequestedRef.current ? 'angry' : next.mood;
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
            // Fallback if the model never calls leave_consultation: frustration 10 on two replies in a row.
            maxFrustrationStreakRef.current = next.frustration >= 10 ? maxFrustrationStreakRef.current + 1 : 0;
            if (maxFrustrationStreakRef.current >= 2) {
              requestLeave();
            }
          } catch (error) {
            console.warn('Ignoring invalid set_state tool arguments', error);
          }
          break;
        }
        case 'response.done':
          responseAwaitingAudioRef.current = false;
          // The response can finish generating while its audio still plays; output_audio_buffer.stopped ends that.
          if (mountedRef.current && !playingRef.current) {
            setSpeaking((current) => (current === 'patient' ? null : current));
          }
          // Ask for a follow-up only if the turn was a bare set_state call. If the patient already spoke,
          // a second response makes the model fill the silence with meta talk ("Let me share this...").
          if (pendingResponseRef.current && !responseSpokeRef.current && !leaveRequestedRef.current) {
            sendEvent({ type: 'response.create' });
          }
          pendingResponseRef.current = false;
          responseRunningRef.current = false;
          leaveWhenQuiet();
          break;
      }
    },
    [addTranscript, sendEvent, requestLeave, leaveWhenQuiet],
  );

  const connect = useCallback(
    async (start: StartSessionResponse) => {
      closeConnection();
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Microphone access is unavailable in this browser');
      }
      const controller = new AbortController();
      connectAbortRef.current = controller;
      const cancelled = () => controller.signal.aborted || !mountedRef.current;
      let mic: MediaStream | null = null;
      let peer: RTCPeerConnection | null = null;
      // Releases only what this call opened; a newer connect may own the refs by now.
      const dropOwn = () => {
        mic?.getTracks().forEach((track) => track.stop());
        peer?.close();
        if (micRef.current === mic) {
          micRef.current = null;
        }
        if (peerRef.current === peer) {
          peerRef.current = null;
        }
        if (connectAbortRef.current === controller) {
          connectAbortRef.current = null;
        }
      };
      const bailIfCancelled = () => {
        if (cancelled()) {
          dropOwn();
          throw new DOMException('The session ended while connecting', 'AbortError');
        }
      };

      startRef.current = start;
      stateRef.current = start.startState;
      moodRef.current = moodForState(start.startState);
      stateLogRef.current = [];
      transcriptRef.current = [];
      latencyRef.current = [];
      setLatency([]);
      liveStartedAtRef.current = null;
      limitSecRef.current = start.timeLimitSec;
      activeMsRef.current = 0;
      pausedRef.current = false;
      playingRef.current = false;
      studentHasSpokenRef.current = false;
      studentSpeechStoppedAtRef.current = null;
      responseAwaitingAudioRef.current = false;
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
        mic = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
      } catch (error) {
        if (!cancelled()) {
          setPhase('briefing');
        }
        throw error;
      }
      bailIfCancelled();
      const stream = mic;
      stream.getAudioTracks().forEach((track) => (track.enabled = false));
      micRef.current = stream;
      stateLogRef.current = [{ at: 0, state: start.startState, mood: moodRef.current }];

      const pc = new RTCPeerConnection();
      peer = pc;
      peerRef.current = pc;
      pc.onconnectionstatechange = () => {
        if (mountedRef.current) {
          setConnection(connectionFor(pc.connectionState));
        }
      };
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      const audio = new Audio();
      audio.autoplay = true;
      audioRef.current = audio;
      pc.ontrack = (event) => {
        audio.srcObject = event.streams[0] ?? new MediaStream([event.track]);
        const audioContext = new AudioContext();
        const analyser = audioContext.createAnalyser();
        analyser.fftSize = 1024;
        const source = audioContext.createMediaElementSource(audio);
        source.connect(analyser);
        const room = createRoomSound(audioContext, audioContext.destination, roomSoundRef.current);
        source.connect(room.input);
        roomRef.current = room;
        audioContextRef.current = audioContext;
        void audioContext.resume().catch(() => {
          console.warn('Browser suspended the patient audio context until user interaction');
        });

        const samples = new Float32Array(analyser.fftSize);
        const observeAudio = () => {
          analyser.getFloatTimeDomainData(samples);
          let sumSquares = 0;
          for (const sample of samples) {
            sumSquares += sample * sample;
          }
          const rms = Math.sqrt(sumSquares / samples.length);
          const speechStoppedAt = studentSpeechStoppedAtRef.current;
          if (rms > 0.015 && responseAwaitingAudioRef.current && speechStoppedAt !== null) {
            const sample: LatencySample = {
              at: elapsed(liveStartedAtRef.current ?? Date.now()),
              ms: Date.now() - speechStoppedAt,
            };
            latencyRef.current = [...latencyRef.current, sample];
            if (mountedRef.current) {
              setLatency(latencyRef.current);
            }
            studentSpeechStoppedAtRef.current = null;
            responseAwaitingAudioRef.current = false;
            if (mountedRef.current) {
              setSpeaking('patient');
            }
          }
          audioFrameRef.current = requestAnimationFrame(observeAudio);
        };
        observeAudio();

        void audio.play().catch(() => {
          console.warn('Browser blocked patient audio playback; user interaction may be required');
        });
      };

      const channel = pc.createDataChannel('oai-events');
      channelRef.current = channel;
      channel.addEventListener('message', (message) => {
        try {
          onRealtimeEvent(JSON.parse(String(message.data)) as RealtimeEvent);
        } catch (error) {
          console.warn('Ignoring unreadable Realtime event', error);
        }
      });

      try {
        const offer = await pc.createOffer();
        bailIfCancelled();
        await pc.setLocalDescription(offer);
        bailIfCancelled();
        const response = await fetch('https://api.openai.com/v1/realtime/calls', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${start.ephemeralKey}`,
            'Content-Type': 'application/sdp',
          },
          body: offer.sdp,
          signal: controller.signal,
        });
        const answer = await response.text();
        bailIfCancelled();
        if (!response.ok) {
          throw new Error(`Could not connect to Realtime (${response.status}): ${answer}`);
        }
        await pc.setRemoteDescription({ type: 'answer', sdp: answer });
        bailIfCancelled();
      } catch (error) {
        const wasCancelled = cancelled();
        dropOwn();
        if (!wasCancelled) {
          releaseResources();
          setPhase('briefing');
        }
        throw wasCancelled ? new DOMException('The session ended while connecting', 'AbortError') : error;
      }
      if (connectAbortRef.current === controller) {
        connectAbortRef.current = null;
      }
      setPhase('entering');
    },
    [closeConnection, releaseResources, onRealtimeEvent],
  );

  const goLive = useCallback(() => {
    const start = startRef.current;
    if (!start || !micRef.current) {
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
    void audioContextRef.current?.resume().catch(() => {
      console.warn('Browser blocked patient audio playback; tap the page and try again');
    });
    setMicEnabled(!pausedRef.current);
    setPhase('live');
    setTimeLeftSec(limitSecRef.current);
    openingTimerRef.current = setTimeout(() => {
      if (!studentHasSpokenRef.current) {
        sendEvent({
          type: 'response.create',
          response: { instructions: `Say this opening line exactly, in character: ${JSON.stringify(start.openingLine)}` },
        });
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
      const channel = channelRef.current;
      if (!trimmed || phase !== 'live' || channel?.readyState !== 'open' || leaveRequestedRef.current) {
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
    [addTranscript, phase, sendEvent],
  );

  const togglePause = useCallback(() => {
    if (mode === 'test' || leaveRequestedRef.current) {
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
    roomRef.current?.setEnabled(on);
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
    leaving,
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
