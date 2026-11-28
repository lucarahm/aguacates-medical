import { useCallback, useEffect, useRef, useState } from 'react';

import {
  SetStateArgsSchema,
  type Block,
  type EmotionalState,
  type Level,
  type Mode,
  type Mood,
  type SessionRecord,
  type SessionPhase,
  type StartSessionResponse,
  type StateLogEntry,
  type TranscriptEntry,
  type LatencySample,
} from '@aguacate/shared';

export interface SessionRecordContext {
  studentId: string;
  caseId: string;
  maskId: string;
  block: Block;
  level: Level;
  mode: Mode;
}

export interface SessionController {
  phase: SessionPhase;
  state: EmotionalState;
  mood: Mood;
  speaking: 'student' | 'patient' | null;
  transcript: TranscriptEntry[];
  timeLeftSec: number;
  connect: (start: StartSessionResponse) => Promise<void>;
  goLive: () => void;
  sendText: (text: string) => void;
  end: (reason: 'student' | 'timeout' | 'walkout') => SessionRecord;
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

/**
 * Realtime voice session controller. Pass record context from the session start flow
 * so `end()` can create the shared SessionRecord without inventing case/student ids.
 */
export const useSession = (recordContext?: SessionRecordContext): SessionController => {
  const [phase, setPhase] = useState<SessionPhase>('briefing');
  const [state, setState] = useState<EmotionalState>(defaultState);
  const [mood, setMood] = useState<Mood>('neutral');
  const [speaking, setSpeaking] = useState<'student' | 'patient' | null>(null);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [timeLeftSec, setTimeLeftSec] = useState(0);

  const peerRef = useRef<RTCPeerConnection | null>(null);
  const channelRef = useRef<RTCDataChannel | null>(null);
  const micRef = useRef<MediaStream | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioAnalyserRef = useRef<AnalyserNode | null>(null);
  const audioFrameRef = useRef<number | null>(null);
  const stateRef = useRef<EmotionalState>(defaultState);
  const moodRef = useRef<Mood>('neutral');
  const transcriptRef = useRef<TranscriptEntry[]>([]);
  const stateLogRef = useRef<StateLogEntry[]>([]);
  const latencyRef = useRef<LatencySample[]>([]);
  const startRef = useRef<StartSessionResponse | null>(null);
  const liveStartedAtRef = useRef<number | null>(null);
  const studentSpeechStoppedAtRef = useRef<number | null>(null);
  const responseAwaitingAudioRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const openingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const studentHasSpokenRef = useRef(false);
  const outputTextRef = useRef(new Map<string, string>());
  const pendingResponseRef = useRef(false);
  const mountedRef = useRef(true);

  const closeConnection = useCallback(() => {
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
    peerRef.current?.close();
    peerRef.current = null;
    micRef.current?.getTracks().forEach((track) => track.stop());
    micRef.current = null;
    if (audioFrameRef.current !== null) {
      cancelAnimationFrame(audioFrameRef.current);
      audioFrameRef.current = null;
    }
    audioAnalyserRef.current = null;
    if (audioContextRef.current) {
      void audioContextRef.current.close();
      audioContextRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.srcObject = null;
      audioRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      closeConnection();
    };
  }, [closeConnection]);

  const addTranscript = useCallback((speaker: 'student' | 'patient', text: string) => {
    const liveStartedAt = liveStartedAtRef.current;
    if (!text.trim() || liveStartedAt === null) {
      return;
    }
    const entry: TranscriptEntry = { at: elapsed(liveStartedAt), speaker, text: text.trim() };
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
          responseAwaitingAudioRef.current = studentSpeechStoppedAtRef.current !== null;
          break;
        case 'response.output_audio.delta':
        case 'response.audio.delta': {
          if (mountedRef.current) {
            setSpeaking('patient');
          }
          break;
        }
        case 'conversation.item.input_audio_transcription.completed':
          if (event.transcript) {
            addTranscript('student', event.transcript);
          }
          break;
        case 'response.output_audio_transcript.delta':
        case 'response.audio_transcript.delta': {
          if (!event.item_id || !event.delta) {
            break;
          }
          const previous = outputTextRef.current.get(event.item_id) ?? '';
          outputTextRef.current.set(event.item_id, previous + event.delta);
          break;
        }
        case 'response.output_audio_transcript.done':
        case 'response.audio_transcript.done': {
          const text = event.transcript ?? (event.item_id ? outputTextRef.current.get(event.item_id) : undefined);
          if (text) {
            addTranscript('patient', text);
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
          }
          break;
        }
        case 'response.done':
          responseAwaitingAudioRef.current = false;
          if (mountedRef.current) {
            setSpeaking(null);
          }
          if (pendingResponseRef.current) {
            pendingResponseRef.current = false;
            sendEvent({ type: 'response.create' });
          }
          break;
      }
    },
    [addTranscript, sendEvent],
  );

  const connect = useCallback(
    async (start: StartSessionResponse) => {
      closeConnection();
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Microphone access is unavailable in this browser');
      }

      startRef.current = start;
      stateRef.current = start.startState;
      moodRef.current = moodForState(start.startState);
      stateLogRef.current = [];
      transcriptRef.current = [];
      latencyRef.current = [];
      studentHasSpokenRef.current = false;
      studentSpeechStoppedAtRef.current = null;
      responseAwaitingAudioRef.current = false;
      outputTextRef.current.clear();
      setState(start.startState);
      setMood(moodRef.current);
      setTranscript([]);
      setPhase('connecting');

      let mic: MediaStream;
      try {
        mic = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
      } catch (error) {
        setPhase('briefing');
        throw error;
      }
      mic.getAudioTracks().forEach((track) => (track.enabled = false));
      micRef.current = mic;
      stateLogRef.current = [{ at: 0, state: start.startState, mood: moodRef.current }];

      const peer = new RTCPeerConnection();
      peerRef.current = peer;
      mic.getTracks().forEach((track) => peer.addTrack(track, mic));

      const audio = new Audio();
      audio.autoplay = true;
      audioRef.current = audio;
      peer.ontrack = (event) => {
        audio.srcObject = event.streams[0] ?? new MediaStream([event.track]);
        const audioContext = new AudioContext();
        const analyser = audioContext.createAnalyser();
        analyser.fftSize = 1024;
        const source = audioContext.createMediaElementSource(audio);
        source.connect(analyser);
        analyser.connect(audioContext.destination);
        audioContextRef.current = audioContext;
        audioAnalyserRef.current = analyser;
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
            latencyRef.current.push({
              at: elapsed(liveStartedAtRef.current ?? Date.now()),
              ms: Date.now() - speechStoppedAt,
            });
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

      const channel = peer.createDataChannel('oai-events');
      channelRef.current = channel;
      channel.addEventListener('message', (message) => {
        try {
          onRealtimeEvent(JSON.parse(String(message.data)) as RealtimeEvent);
        } catch (error) {
          console.warn('Ignoring unreadable Realtime event', error);
        }
      });

      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      const response = await fetch('https://api.openai.com/v1/realtime/calls', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${start.ephemeralKey}`,
          'Content-Type': 'application/sdp',
        },
        body: offer.sdp,
      });
      if (!response.ok) {
        const message = await response.text();
        closeConnection();
        setPhase('briefing');
        throw new Error(`Could not connect to Realtime (${response.status}): ${message}`);
      }

      await peer.setRemoteDescription({ type: 'answer', sdp: await response.text() });
      setPhase('entering');
    },
    [closeConnection, onRealtimeEvent],
  );

  const goLive = useCallback(() => {
    const start = startRef.current;
    if (!start || !micRef.current) {
      throw new Error('Connect the Realtime session before going live');
    }

    const now = Date.now();
    liveStartedAtRef.current = now;
    void audioContextRef.current?.resume().catch(() => {
      console.warn('Browser blocked patient audio playback; tap the page and try again');
    });
    micRef.current.getAudioTracks().forEach((track) => (track.enabled = true));
    setPhase('live');
    setTimeLeftSec(start.timeLimitSec);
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
      const liveStartedAt = liveStartedAtRef.current;
      if (liveStartedAt === null) {
        return;
      }
      const remaining = Math.max(0, start.timeLimitSec - Math.floor((Date.now() - liveStartedAt) / 1000));
      setTimeLeftSec(remaining);
      if (remaining === 0) {
        if (timerRef.current) {
          clearInterval(timerRef.current);
        }
        timerRef.current = null;
        micRef.current?.getAudioTracks().forEach((track) => (track.enabled = false));
        setPhase('closing');
      }
    }, 250);
  }, [sendEvent]);

  const sendText = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      const channel = channelRef.current;
      if (!trimmed || phase !== 'live' || channel?.readyState !== 'open') {
        return;
      }

      addTranscript('student', trimmed);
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

  const end = useCallback(
    (reason: 'student' | 'timeout' | 'walkout'): SessionRecord => {
      const start = startRef.current;
      const context = recordContext;
      const startedAt = liveStartedAtRef.current;
      if (!start || !context || startedAt === null) {
        closeConnection();
        throw new Error('SessionRecord needs the session start metadata (student, case, mask, block, level and mode)');
      }

      const endedAt = Date.now();
      const record: SessionRecord = {
        id: start.sessionId,
        studentId: context.studentId,
        caseId: context.caseId,
        maskId: context.maskId,
        block: context.block,
        level: context.level,
        mode: context.mode,
        startedAt: new Date(startedAt).toISOString(),
        endedAt: new Date(endedAt).toISOString(),
        endReason: reason,
        transcript: transcriptRef.current,
        stateLog: stateLogRef.current,
        latency: latencyRef.current,
        report: null,
      };
      closeConnection();
      setSpeaking(null);
      setPhase(reason === 'walkout' ? 'walkout' : 'report');
      return record;
    },
    [closeConnection, recordContext],
  );

  return { phase, state, mood, speaking, transcript, timeLeftSec, connect, goLive, sendText, end };
};
