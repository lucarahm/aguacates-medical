import type { Server, WebSocketHandler } from 'bun';

import { SetStateArgsSchema } from '@aguacate/shared';

export const VOICE_SOCKET_PATH = '/api/realtime';
const ELEVENLABS_SOCKET = 'wss://api.elevenlabs.io/v1/convai/realtime';
const VOICE_PROTOCOL = 'cate-realtime';

interface VoiceTicket {
  secret: string;
  openingLine: string | undefined;
  expiresAt: number;
}

interface VoiceSocketData {
  ticket: VoiceTicket;
  upstream?: WebSocket;
  ready?: boolean;
}

const tickets = new Map<string, VoiceTicket>();

export const issueVoiceTicket = (secret: string, expiresAtSec: number, openingLine?: string): string => {
  const key = crypto.randomUUID();
  const expiresAt = Math.min(expiresAtSec * 1000, Date.now() + 600_000);
  tickets.set(key, { secret, openingLine, expiresAt });
  setTimeout(() => tickets.delete(key), Math.max(0, expiresAt - Date.now())).unref();
  return key;
};

export const upgradeVoiceSocket = (request: Request, server: Pick<Server<VoiceSocketData>, 'upgrade'>): Response | undefined => {
  const protocols = (request.headers.get('sec-websocket-protocol') ?? '').split(',').map((part) => part.trim());
  const key = protocols.find((protocol) => protocol.startsWith(`${VOICE_PROTOCOL}.`))?.slice(VOICE_PROTOCOL.length + 1);
  const ticket = key && tickets.get(key);
  if (!key || !ticket || ticket.expiresAt <= Date.now() || !protocols.includes(VOICE_PROTOCOL)) {
    return new Response('Voice session credential is invalid or expired', { status: 401 });
  }
  if (!server.upgrade(request, { data: { ticket }, headers: { 'Sec-WebSocket-Protocol': VOICE_PROTOCOL } })) {
    return new Response('WebSocket upgrade required', { status: 426 });
  }
  tickets.delete(key);
  return undefined;
};

interface Event {
  type?: string;
  item_id?: string;
  response_id?: string;
  content_index?: number;
  audio_end_ms?: number;
  call_id?: string;
  name?: string;
  arguments?: string;
  transcript?: string;
  audio?: string;
  delta?: string;
  response?: { id?: string; status?: string };
  item?: { type?: string; role?: string; content?: { type?: string; text?: string }[]; call_id?: string; output?: string };
}

const parseEvent = (message: string): Event | null => {
  try {
    const event: unknown = JSON.parse(message);
    return event !== null && typeof event === 'object' ? (event as Event) : null;
  } catch {
    return null;
  }
};

// Only the fields CATE consumes cross the relay. Session configuration can contain the complete case prompt.
const browserEvent = (event: Event): unknown => {
  const { type, item_id, response_id, content_index, delta, transcript } = event;
  switch (type) {
    case 'input_audio_buffer.speech_started':
    case 'input_audio_buffer.speech_stopped':
    case 'conversation.item.input_audio_transcription.failed':
      return { type, item_id };
    case 'conversation.item.input_audio_transcription.delta':
    case 'conversation.item.input_audio_transcription.completed':
    case 'response.audio_transcript.delta':
    case 'response.audio_transcript.done':
    case 'response.output_audio_transcript.delta':
    case 'response.output_audio_transcript.done':
    case 'response.output_audio.delta':
    case 'response.audio.delta':
    case 'response.output_audio.done':
    case 'response.audio.done':
      return { type, item_id, response_id, content_index, delta, transcript };
    case 'response.function_call_arguments.done': {
      if (event.name !== 'set_state' || typeof event.call_id !== 'string') {
        break;
      }
      let args: unknown = null;
      try {
        const state = SetStateArgsSchema.safeParse(JSON.parse(event.arguments ?? 'null'));
        args = state.success ? state.data : null;
      } catch {
        // Let the client acknowledge a malformed call with its existing validation path.
      }
      return { type, response_id, name: event.name, call_id: event.call_id, arguments: JSON.stringify(args) };
    }
    case 'response.created':
    case 'response.done':
      return { type, response: { id: event.response?.id, status: event.response?.status } };
    case 'error':
      return { type };
  }
  return undefined;
};

// Rebuild client events so the browser cannot replace the case instructions or impersonate the patient.
const providerEvent = (event: Event, data: VoiceSocketData): unknown => {
  const { type, item } = event;
  switch (type) {
    case 'input_audio_buffer.append':
      return typeof event.audio === 'string' ? { type, audio: event.audio } : undefined;
    case 'response.create':
      return { type };
    case 'cate.opening':
      if (data.ticket.openingLine) {
        const line = data.ticket.openingLine;
        data.ticket.openingLine = undefined;
        return { type: 'response.create', response: { instructions: `Say this opening line exactly, in character: ${JSON.stringify(line)}` } };
      }
      break;
    case 'conversation.item.truncate':
      if (typeof event.item_id === 'string' && Number.isInteger(event.audio_end_ms) && Number.isInteger(event.content_index)) {
        return { type, item_id: event.item_id, content_index: event.content_index, audio_end_ms: event.audio_end_ms };
      }
      break;
    case 'conversation.item.create': {
      const content = Array.isArray(item?.content) ? item.content[0] : undefined;
      if (item?.type === 'message' && item.role === 'user' && content?.type === 'input_text' && typeof content.text === 'string') {
        return { type, item: { type: 'message', role: 'user', content: [{ type: 'input_text', text: content.text }] } };
      }
      if (item?.type === 'function_call_output' && typeof item.call_id === 'string' && typeof item.output === 'string') {
        // The client validates emotion values for its state log; only the acknowledgement goes back to the model.
        return {
          type,
          item: { type: 'function_call_output', call_id: item.call_id, output: item.output === '{"ok":true}' ? '{"ok":true}' : '{"ok":false}' },
        };
      }
      break;
    }
  }
  return undefined;
};

const connectProvider = (secret: string): WebSocket => new WebSocket(ELEVENLABS_SOCKET, ['realtime', `openai-insecure-api-key.${secret}`]);

export const createVoiceSocketHandlers = (connect = connectProvider) =>
  ({
    maxPayloadLength: 64 * 1024,
    idleTimeout: 0,
    open(socket) {
      let upstream: WebSocket;
      try {
        upstream = connect(socket.data.ticket.secret);
      } catch {
        socket.close(1011, 'ElevenLabs connection failed');
        return;
      }
      socket.data.upstream = upstream;
      upstream.addEventListener('message', ({ data }) => {
        if (socket.readyState !== WebSocket.OPEN || typeof data !== 'string') {
          return;
        }
        const event = parseEvent(data);
        if (!event) {
          return;
        }
        if (event.type === 'session.created') {
          socket.data.ready = true;
          socket.send(JSON.stringify({ type: 'cate.ready' }));
          return;
        }
        const forwarded = browserEvent(event);
        if (forwarded) {
          socket.send(JSON.stringify(forwarded));
        }
      });
      upstream.addEventListener('error', () => socket.close(1011, 'ElevenLabs connection failed'));
      upstream.addEventListener('close', () => {
        if (socket.readyState === WebSocket.OPEN) {
          socket.close(1011, 'ElevenLabs connection closed');
        }
      });
    },
    message(socket, data) {
      const upstream = socket.data.upstream;
      if (!socket.data.ready || upstream?.readyState !== WebSocket.OPEN || typeof data !== 'string') {
        return;
      }
      const event = parseEvent(data);
      const forwarded = event && providerEvent(event, socket.data);
      if (forwarded) {
        upstream.send(JSON.stringify(forwarded));
      }
    },
    close(socket) {
      socket.data.upstream?.close();
    },
  }) satisfies WebSocketHandler<VoiceSocketData>;

export const voiceSocketHandlers = createVoiceSocketHandlers();
