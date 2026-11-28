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
  turn?: TurnState;
}

/**
 * Eleven Realtime starts a response by itself after every tool output. If the response that called the tool already
 * spoke, that extra response makes the patient talk twice, so the relay cancels it. After a bare tool call it passes.
 */
interface TurnState {
  spoke: Map<string, boolean>;
  toolResponse: Map<string, string>;
  /** The response whose tool output went upstream last; decides the fate of the next response. */
  awaitingFollowUp: string | null;
  suppressed: Set<string>;
  /** Fallback for provider events that omit `response_id`. */
  open: string | null;
}

const SPOKEN_EVENTS = new Set([
  'response.output_audio.delta',
  'response.audio.delta',
  'response.output_audio_transcript.delta',
  'response.audio_transcript.delta',
]);
const KEPT_RESPONSES = 16;

const newTurnState = (): TurnState => ({ spoke: new Map(), toolResponse: new Map(), awaitingFollowUp: null, suppressed: new Set(), open: null });

const remember = <K, V>(map: Map<K, V>, key: K, value: V) => {
  map.set(key, value);
  if (map.size > KEPT_RESPONSES) {
    map.delete(map.keys().next().value as K);
  }
};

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
  error?: unknown;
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
      if (typeof event.call_id !== 'string') {
        break;
      }
      if (event.name === 'leave_consultation') {
        let reason = '';
        try {
          const args: unknown = JSON.parse(event.arguments ?? 'null');
          if (args !== null && typeof args === 'object' && 'reason' in args && typeof args.reason === 'string') {
            reason = args.reason.slice(0, 200);
          }
        } catch {
          // The walkout still happens without a readable reason.
        }
        return { type, response_id, name: event.name, call_id: event.call_id, arguments: JSON.stringify({ reason }) };
      }
      if (event.name === 'go_to_waiting_room') {
        return { type, response_id, name: event.name, call_id: event.call_id, arguments: '{}' };
      }
      if (event.name !== 'set_state') {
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

const OPENING_CUE = '(The doctor looks at you and waits. You start the conversation.)';

// Rebuild client events so the browser cannot replace the case instructions or impersonate the patient.
const providerEvents = (event: Event, data: VoiceSocketData): unknown[] => {
  const { type, item } = event;
  switch (type) {
    case 'input_audio_buffer.append':
      return typeof event.audio === 'string' ? [{ type, audio: event.audio }] : [];
    case 'response.create':
      return [{ type }];
    case 'cate.opening':
      // Eleven Realtime ignores response.create on an empty conversation and ignores system items; a user cue works.
      if (data.ticket.openingLine) {
        const line = data.ticket.openingLine;
        data.ticket.openingLine = undefined;
        return [
          { type: 'conversation.item.create', item: { type: 'message', role: 'user', content: [{ type: 'input_text', text: OPENING_CUE }] } },
          { type: 'response.create', response: { instructions: `Say this opening line exactly, in character: ${JSON.stringify(line)}` } },
        ];
      }
      break;
    case 'conversation.item.truncate':
      if (typeof event.item_id === 'string' && Number.isInteger(event.audio_end_ms) && Number.isInteger(event.content_index)) {
        return [{ type, item_id: event.item_id, content_index: event.content_index, audio_end_ms: event.audio_end_ms }];
      }
      break;
    case 'conversation.item.create': {
      const content = Array.isArray(item?.content) ? item.content[0] : undefined;
      if (item?.type === 'message' && item.role === 'user' && content?.type === 'input_text' && typeof content.text === 'string') {
        return [{ type, item: { type: 'message', role: 'user', content: [{ type: 'input_text', text: content.text }] } }];
      }
      if (item?.type === 'function_call_output' && typeof item.call_id === 'string' && typeof item.output === 'string') {
        // The client validates emotion values for its state log; only the acknowledgement goes back to the model.
        return [
          {
            type,
            item: { type: 'function_call_output', call_id: item.call_id, output: item.output === '{"ok":true}' ? '{"ok":true}' : '{"ok":false}' },
          },
        ];
      }
      break;
    }
  }
  return [];
};

const toolOutput = (callId: string) => ({
  type: 'conversation.item.create',
  item: { type: 'function_call_output', call_id: callId, output: '{"ok":true}' },
});

/** Applies the follow-up rule to a provider event. Returns false if the browser must not see it. */
const trackProviderEvent = (event: Event, turn: TurnState, upstream: WebSocket): boolean => {
  const responseId = event.response_id ?? event.response?.id ?? (event.type?.startsWith('response.') ? turn.open : null) ?? undefined;
  if (event.type === 'input_audio_buffer.speech_started') {
    turn.awaitingFollowUp = null;
    return true;
  }
  if (event.type === 'response.created' && responseId) {
    const caller = turn.awaitingFollowUp;
    turn.awaitingFollowUp = null;
    turn.open = responseId;
    if (caller !== null && turn.spoke.get(caller)) {
      turn.suppressed.add(responseId);
      upstream.send(JSON.stringify({ type: 'response.cancel', response_id: responseId }));
      return false;
    }
    remember(turn.spoke, responseId, false);
    return true;
  }
  if (event.type === 'response.done' && turn.open === responseId) {
    turn.open = null;
  }
  if (!responseId || !turn.suppressed.has(responseId)) {
    if (responseId && event.type && SPOKEN_EVENTS.has(event.type)) {
      turn.spoke.set(responseId, true);
    }
    if (responseId && event.type === 'response.function_call_arguments.done' && typeof event.call_id === 'string') {
      remember(turn.toolResponse, event.call_id, responseId);
    }
    return true;
  }
  if (event.type === 'response.function_call_arguments.done' && (event.name === 'leave_consultation' || event.name === 'go_to_waiting_room')) {
    // Leaving the room must reach the browser even from a cancelled response. The browser acknowledges it.
    remember(turn.toolResponse, event.call_id ?? '', responseId);
    return true;
  }
  if (event.type === 'response.function_call_arguments.done' && typeof event.call_id === 'string') {
    // A cancelled response can still carry a tool call. Acknowledge it so the conversation stays valid.
    upstream.send(JSON.stringify(toolOutput(event.call_id)));
    turn.awaitingFollowUp = responseId;
    turn.spoke.set(responseId, true);
  }
  if (event.type === 'response.done') {
    turn.suppressed.delete(responseId);
  }
  return false;
};

/** Records which response a tool output belongs to, and resets the rule when the student starts a turn. */
const trackBrowserEvent = (event: Record<string, unknown>, turn: TurnState) => {
  const item = event.item as Event['item'];
  if (event.type === 'conversation.item.create' && item?.type === 'function_call_output' && typeof item.call_id === 'string') {
    turn.awaitingFollowUp = turn.toolResponse.get(item.call_id) ?? null;
    return;
  }
  if (event.type === 'response.create' || event.type === 'conversation.item.create') {
    turn.awaitingFollowUp = null;
  }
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
      const turn = newTurnState();
      socket.data.turn = turn;
      upstream.addEventListener('message', ({ data }) => {
        if (socket.readyState !== WebSocket.OPEN || typeof data !== 'string') {
          return;
        }
        const event = parseEvent(data);
        if (!event) {
          return;
        }
        if (event.type === 'error') {
          console.warn('ElevenLabs Realtime error', JSON.stringify(event.error ?? event));
        }
        if (event.type === 'session.created') {
          socket.data.ready = true;
          socket.send(JSON.stringify({ type: 'cate.ready' }));
          return;
        }
        if (!trackProviderEvent(event, turn, upstream)) {
          return;
        }
        const forwarded = browserEvent(event);
        if (forwarded) {
          socket.send(JSON.stringify(forwarded));
        }
      });
      upstream.addEventListener('error', () => {
        console.warn('ElevenLabs Realtime socket error');
        socket.close(1011, 'ElevenLabs connection failed');
      });
      upstream.addEventListener('close', ({ code, reason }) => {
        console.warn(`ElevenLabs Realtime closed: ${code} ${reason}`);
        if (socket.readyState === WebSocket.OPEN) {
          socket.close(1011, `ElevenLabs closed: ${code} ${reason}`.slice(0, 120));
        }
      });
    },
    message(socket, data) {
      const upstream = socket.data.upstream;
      if (!socket.data.ready || upstream?.readyState !== WebSocket.OPEN || typeof data !== 'string') {
        return;
      }
      const event = parseEvent(data);
      if (!event) {
        return;
      }
      for (const forwarded of providerEvents(event, socket.data) as Record<string, unknown>[]) {
        if (socket.data.turn) {
          trackBrowserEvent(forwarded, socket.data.turn);
        }
        upstream.send(JSON.stringify(forwarded));
      }
    },
    close(socket, code, reason) {
      if (code !== 1000 && code !== 1005) {
        console.warn(`Voice socket closed by browser side: ${code} ${reason}`);
      }
      socket.data.upstream?.close();
    },
  }) satisfies WebSocketHandler<VoiceSocketData>;

export const voiceSocketHandlers = createVoiceSocketHandlers();
