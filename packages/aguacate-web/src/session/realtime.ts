import captureUrl from './pcmCapture.js?url&no-inline';
import { createRoomSound } from './roomSound';

const SAMPLE_RATE = 24_000;
const CONNECT_TIMEOUT_MS = 12_000;
const AUDIO_BUFFER_SEC = 0.03;
const VOICE_PROTOCOL = 'cate-realtime';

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
  signal?: AbortSignal;
  onEvent: (event: RealtimeEvent) => void;
  onLost?: () => void;
}

export interface RealtimeConnection {
  close: () => void;
  send: (event: Record<string, unknown>) => void;
  setMicEnabled: (enabled: boolean) => void;
  setRoomSound: (enabled: boolean) => void;
  resumeAudio: () => void;
}

interface AudioItem {
  id?: string;
  responseId?: string;
  contentIndex: number;
  chunks: { start: number; duration: number }[];
  complete: boolean;
  transcript?: RealtimeEvent;
}

/** Streams audio and translates actual local playback into the events used by the session controller. */
export const connectRealtime = async ({ key, microphone, roomSound, signal, onEvent, onLost }: RealtimeOptions): Promise<RealtimeConnection> => {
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
  const room = createRoomSound(context, context.destination, roomSound);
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
  let closed = false;
  let ready = false;
  let playbackFrame = 0;
  let playing = false;
  let playhead = 0;
  let firstStart = 0;
  let audioItem: AudioItem | undefined;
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

  const finishTranscript = () => {
    if (sources.size === 0 && audioItem?.complete && audioItem.transcript) {
      const event = audioItem.transcript;
      audioItem.transcript = undefined;
      onEvent(event);
    }
  };

  const watchPlayback = () => {
    playbackFrame = 0;
    if (!playing && context.currentTime >= firstStart) {
      playing = true;
      onEvent({ type: 'output_audio_buffer.started' });
    }
    if (sources.size === 0) {
      playing = false;
      onEvent({ type: 'output_audio_buffer.stopped' });
    } else {
      playbackFrame = requestAnimationFrame(watchPlayback);
    }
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
      audioItem = { id: event.item_id, responseId: event.response_id, contentIndex: event.content_index ?? 0, chunks: [], complete: false };
    }
    audioItem.chunks.push({ start, duration: buffer.duration });
    playhead = start + buffer.duration;
    sources.add(source);
    source.onended = () => {
      sources.delete(source);
      source.disconnect();
      finishTranscript();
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
    const { id, responseId, contentIndex, chunks } = audioItem;
    interruptedItemId = id;
    interruptedResponseId = responseId;
    audioItem = undefined;
    const audibleSeconds = chunks.reduce((total, chunk) => total + Math.max(0, Math.min(chunk.duration, context.currentTime - chunk.start)), 0);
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
    socket.addEventListener('close', () => fail('ElevenLabs connection closed'));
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
        if (interrupted && (event.type?.startsWith('response.output_audio') || event.type?.startsWith('response.audio'))) {
          return;
        }
        if (event.type === 'response.output_audio.delta' || event.type === 'response.audio.delta') {
          queueAudio(event);
        }
        if (audioItem && audioItem.id === event.item_id) {
          if (event.type === 'response.output_audio_transcript.done' || event.type === 'response.audio_transcript.done') {
            audioItem.transcript = event;
            finishTranscript();
            return;
          }
          if (event.type === 'response.output_audio.done' || event.type === 'response.audio.done') {
            audioItem.complete = true;
            finishTranscript();
          }
        }
        if (event.type === 'response.done' && audioItem && audioItem.responseId === event.response?.id) {
          audioItem.complete = true;
          finishTranscript();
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
    close,
    send,
    resumeAudio,
    setRoomSound: room.setEnabled,
    setMicEnabled: (enabled) => {
      micEnabled = enabled;
      stream?.getAudioTracks().forEach((track) => (track.enabled = enabled));
      capture?.port.postMessage(enabled);
    },
  };
};
