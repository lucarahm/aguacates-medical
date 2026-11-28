import captureUrl from './pcmCapture.js?url&no-inline';
import { createRoomSound } from './roomSound';

const SAMPLE_RATE = 24_000;
const CONNECT_TIMEOUT_MS = 12_000;
const AUDIO_BUFFER_SEC = 0.03;
const VOICE_PROTOCOL = 'cate-realtime';
/** Silence between audio chunks shorter than this does not end the patient's turn. */
const STOP_DEBOUNCE_MS = 300;
/** Upper bound for a stalled stream before the turn counts as ended. */
const STALL_TIMEOUT_MS = 1500;
/** About +12 dB on the patient voice before the limiter. */
const OUTPUT_GAIN = 4;

export interface RealtimeEvent {
  type?: string;
  item_id?: string;
  response_id?: string;
  content_index?: number;
  call_id?: string;
  name?: string;
  arguments?: string;
  transcript?: string;
  delta?: string;
  response?: { id?: string; status?: string };
}

interface RealtimeOptions {
  key: string;
  microphone?: boolean;
  roomSound: boolean;
  /** Input below this level (dBFS) reaches the provider as silence. */
  noiseGateDb?: number;
  signal?: AbortSignal;
  onEvent: (event: RealtimeEvent) => void;
  onLost?: () => void;
}

/** Local playback position of the patient audio that is audible now, or was audible last. */
export interface Playback {
  itemId: string;
  playedSec: number;
  totalSec: number;
  /** The provider sent the whole audio for this item. */
  complete: boolean;
}

export interface RealtimeConnection {
  playback: () => Playback | null;
  close: () => void;
  send: (event: Record<string, unknown>) => void;
  setMicEnabled: (enabled: boolean) => void;
  setRoomSound: (enabled: boolean) => void;
  setNoiseGate: (db: number) => void;
  resumeAudio: () => void;
}

interface AudioItem {
  id?: string;
  responseId?: string;
  contentIndex: number;
  chunks: { start: number; duration: number }[];
  complete: boolean;
  sources: number;
  transcript?: RealtimeEvent;
}

/** Streams audio and translates actual local playback into the events used by the session controller. */
export const connectRealtime = async ({
  key,
  microphone,
  roomSound,
  noiseGateDb = -60,
  signal,
  onEvent,
  onLost,
}: RealtimeOptions): Promise<RealtimeConnection> => {
  signal?.throwIfAborted();
  if (microphone && !navigator.mediaDevices?.getUserMedia) {
    throw new Error('Microphone access is unavailable in this browser');
  }

  const context = new AudioContext();
  const resumeAudio = () => {
    if (context.state === 'suspended') {
      void context.resume().catch(() => undefined);
    }
  };
  resumeAudio();
  // Eleven Realtime PCM arrives far below full scale. Boost it, and let the compressor catch the peaks.
  const loudness = context.createGain();
  loudness.gain.value = OUTPUT_GAIN;
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -12;
  limiter.knee.value = 6;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.2;
  loudness.connect(limiter).connect(context.destination);
  const room = createRoomSound(context, loudness, roomSound);
  const address = new URL('/api/realtime', location.href);
  address.protocol = address.protocol === 'https:' ? 'wss:' : 'ws:';
  let socket: WebSocket;
  try {
    socket = new WebSocket(address, [VOICE_PROTOCOL, `${VOICE_PROTOCOL}.${key}`]);
  } catch (error) {
    void context.close();
    throw error;
  }
  let stream: MediaStream | undefined;
  let capture: AudioWorkletNode | undefined;
  let micEnabled = false;
  let gateDb = noiseGateDb;
  let closed = false;
  let ready = false;
  let playbackFrame = 0;
  let playing = false;
  let playhead = 0;
  let firstStart = 0;
  let silentSince = 0;
  // The newest item receives audio; earlier items can still be playing and hold their transcripts until they end.
  let audioItem: AudioItem | undefined;
  let earlierItems: AudioItem[] = [];
  let audibleItem: AudioItem | undefined;
  let interruptedResponseId: string | undefined;
  let interruptedItemId: string | undefined;
  const sources = new Set<AudioBufferSourceNode>();

  const send = (event: Record<string, unknown>) => {
    if (ready && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(event));
    }
  };

  const stopPlayback = () => {
    cancelAnimationFrame(playbackFrame);
    playbackFrame = 0;
    for (const source of sources) {
      source.onended = null;
      source.stop();
      source.disconnect();
    }
    sources.clear();
    playhead = 0;
    playing = false;
    silentSince = 0;
  };

  const close = () => {
    if (closed) {
      return;
    }
    closed = true;
    signal?.removeEventListener('abort', close);
    stopPlayback();
    capture?.port.close();
    stream?.getTracks().forEach((track) => track.stop());
    socket.close();
    void context.close();
  };
  signal?.addEventListener('abort', close, { once: true });

  const finishTranscript = (item: AudioItem | undefined) => {
    if (item && item.sources === 0 && item.complete && item.transcript) {
      const event = item.transcript;
      item.transcript = undefined;
      onEvent(event);
    }
    earlierItems = earlierItems.filter((earlier) => earlier.transcript || earlier.sources > 0);
  };

  const flushTranscripts = () => {
    for (const item of [...earlierItems, audioItem]) {
      if (item?.transcript) {
        onEvent(item.transcript);
        item.transcript = undefined;
      }
    }
    earlierItems = [];
  };

  const watchPlayback = () => {
    playbackFrame = 0;
    const now = performance.now();
    if (!playing && sources.size > 0 && context.currentTime >= firstStart) {
      playing = true;
      onEvent({ type: 'output_audio_buffer.started' });
    }
    if (sources.size > 0) {
      silentSince = 0;
    } else if (!playing) {
      return;
    } else if (!silentSince) {
      silentSince = now;
    }
    // Real-time paced streams leave short gaps between chunks. Only a longer silence ends the turn.
    const waiting = audioItem && !audioItem.complete ? STALL_TIMEOUT_MS : STOP_DEBOUNCE_MS;
    if (silentSince && now - silentSince >= waiting) {
      playing = false;
      silentSince = 0;
      onEvent({ type: 'output_audio_buffer.stopped' });
      return;
    }
    playbackFrame = requestAnimationFrame(watchPlayback);
  };

  const playback = (): Playback | null => {
    const now = context.currentTime;
    const current = [...earlierItems, audioItem].find((item) =>
      item?.chunks.some((chunk) => chunk.start <= now && now < chunk.start + chunk.duration),
    );
    if (current) {
      audibleItem = current;
    }
    const item = audibleItem;
    if (!item?.id) {
      return null;
    }
    const played = item.chunks.reduce((total, chunk) => total + Math.max(0, Math.min(chunk.duration, now - chunk.start)), 0);
    const total = item.chunks.reduce((sum, chunk) => sum + chunk.duration, 0);
    return { itemId: item.id, playedSec: played, totalSec: total, complete: item.complete };
  };

  const queueAudio = (event: RealtimeEvent) => {
    if (!event.delta) {
      return;
    }
    const bytes = atob(event.delta);
    if (bytes.length === 0 || bytes.length % 2 !== 0) {
      return;
    }
    const buffer = context.createBuffer(1, bytes.length / 2, SAMPLE_RATE);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i += 1) {
      const unsigned = bytes.charCodeAt(i * 2) | (bytes.charCodeAt(i * 2 + 1) << 8);
      samples[i] = (unsigned >= 32768 ? unsigned - 65536 : unsigned) / 32768;
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(room.input);
    const start = playhead > context.currentTime ? playhead : context.currentTime + AUDIO_BUFFER_SEC;
    if (sources.size === 0 && !playing) {
      firstStart = start;
    }
    if (!audioItem || audioItem.id !== event.item_id || audioItem.responseId !== event.response_id) {
      if (audioItem && (audioItem.sources > 0 || audioItem.transcript)) {
        earlierItems.push(audioItem);
      }
      audioItem = {
        id: event.item_id,
        responseId: event.response_id,
        contentIndex: event.content_index ?? 0,
        chunks: [],
        complete: false,
        sources: 0,
      };
    }
    const item = audioItem;
    item.chunks.push({ start, duration: buffer.duration });
    item.sources += 1;
    playhead = start + buffer.duration;
    sources.add(source);
    source.onended = () => {
      sources.delete(source);
      source.disconnect();
      item.sources -= 1;
      finishTranscript(item);
    };
    source.start(start);
    if (!playbackFrame) {
      playbackFrame = requestAnimationFrame(watchPlayback);
    }
  };

  const interrupt = () => {
    if (sources.size === 0 || !audioItem) {
      return;
    }
    playback();
    const truncated = audibleItem ?? audioItem;
    const { id, contentIndex, chunks } = truncated;
    interruptedItemId = audioItem.id;
    interruptedResponseId = audioItem.responseId;
    flushTranscripts();
    audioItem = undefined;
    const now = context.currentTime;
    const audibleSeconds = chunks.reduce((total, chunk) => total + Math.max(0, Math.min(chunk.duration, now - chunk.start)), 0);
    // Freeze the playback position at the cut, so captions do not advance past it.
    truncated.chunks = chunks
      .map((chunk) => ({ start: chunk.start, duration: Math.max(0, Math.min(chunk.duration, now - chunk.start)) }))
      .filter((chunk) => chunk.duration > 0);
    if (id) {
      send({ type: 'conversation.item.truncate', item_id: id, content_index: contentIndex, audio_end_ms: Math.floor(audibleSeconds * 1000) });
    }
    stopPlayback();
    onEvent({ type: 'output_audio_buffer.cleared' });
  };

  const connected = new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => fail('ElevenLabs connection timed out'), CONNECT_TIMEOUT_MS);
    const fail = (message: string) => {
      clearTimeout(timeout);
      if (ready && !closed) {
        onLost?.();
      }
      reject(new Error(message));
      close();
    };
    socket.addEventListener('error', () => fail('Could not connect to ElevenLabs'));
    socket.addEventListener('close', ({ code, reason }) => {
      if (!closed) {
        console.warn(`Voice socket closed: ${code} ${reason}`);
      }
      fail('ElevenLabs connection closed');
    });
    socket.addEventListener('message', ({ data }) => {
      if (closed) {
        return;
      }
      try {
        const event = JSON.parse(String(data)) as RealtimeEvent;
        if (event.type === 'cate.ready') {
          ready = true;
          clearTimeout(timeout);
          resolve();
          return;
        }
        if (!ready && event.type === 'error') {
          fail('ElevenLabs could not start the session');
          return;
        }
        if (
          event.type === 'input_audio_buffer.speech_started' ||
          (event.type === 'response.done' && event.response?.status === 'cancelled' && event.response.id === audioItem?.responseId)
        ) {
          interrupt();
        }
        const interrupted =
          (event.item_id && event.item_id === interruptedItemId) || (event.response_id && event.response_id === interruptedResponseId);
        // The transcript of an interrupted reply still goes to the transcript; only its remaining audio is dropped.
        const audioEvent = event.type?.startsWith('response.output_audio.') || event.type?.startsWith('response.audio.');
        if (interrupted && audioEvent) {
          return;
        }
        if (event.type === 'response.output_audio.delta' || event.type === 'response.audio.delta') {
          queueAudio(event);
        }
        const item = [audioItem, ...earlierItems].find((candidate) => candidate && candidate.id === event.item_id);
        if (item) {
          if (event.type === 'response.output_audio_transcript.done' || event.type === 'response.audio_transcript.done') {
            item.transcript = event;
            finishTranscript(item);
            return;
          }
          if (event.type === 'response.output_audio.done' || event.type === 'response.audio.done') {
            item.complete = true;
            finishTranscript(item);
          }
        }
        if (event.type === 'response.done') {
          for (const done of [audioItem, ...earlierItems]) {
            if (done && done.responseId === event.response?.id) {
              done.complete = true;
              finishTranscript(done);
            }
          }
        }
        onEvent(event);
      } catch {
        console.warn('Ignoring unreadable Realtime event');
      }
    });
  });

  const setupMic = async () => {
    if (!microphone) {
      return;
    }
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    if (closed) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    stream.getAudioTracks().forEach((track) => (track.enabled = false));
    await context.audioWorklet.addModule(captureUrl);
    if (closed) {
      return;
    }
    capture = new AudioWorkletNode(context, 'cate-pcm-capture', { channelCount: 1, outputChannelCount: [1] });
    capture.port.postMessage({ gateDb });
    // The worklet outputs silence. Connecting it keeps the capture graph active.
    context.createMediaStreamSource(stream).connect(capture).connect(context.destination);
    capture.port.onmessage = ({ data }: MessageEvent<ArrayBuffer>) => {
      if (micEnabled) {
        send({ type: 'input_audio_buffer.append', audio: btoa(String.fromCharCode(...new Uint8Array(data))) });
      }
    };
  };

  try {
    await Promise.all([connected, setupMic()]);
    signal?.throwIfAborted();
    if (closed) {
      throw new Error('ElevenLabs connection closed');
    }
  } catch (error) {
    close();
    throw error;
  }

  return {
    playback,
    close,
    send,
    resumeAudio,
    setRoomSound: room.setEnabled,
    setNoiseGate: (db) => {
      gateDb = db;
      capture?.port.postMessage({ gateDb });
    },
    setMicEnabled: (enabled) => {
      micEnabled = enabled;
      stream?.getAudioTracks().forEach((track) => (track.enabled = enabled));
      capture?.port.postMessage(enabled);
    },
  };
};
