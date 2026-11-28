import { env } from '../env';
import { issueVoiceTicket } from './relay';
import { voiceIdFor } from './voices';

export { upgradeVoiceSocket, voiceSocketHandlers, VOICE_SOCKET_PATH } from './relay';
export { getVoiceQuota, peekVoiceQuota, type VoiceQuota } from './quota';

const CLIENT_SECRETS_URL = 'https://api.elevenlabs.io/v1/convai/realtime/client_secrets';
export const VOICE_MODELS = ['eleven_realtime_v1_max', 'eleven_realtime_v1_mini'] as const;

interface ClientSecretResponse {
  value?: string;
  expires_at?: number;
  detail?: { message?: unknown } | string;
}

const upstreamMessage = (result: ClientSecretResponse | null): string => {
  const detail = result?.detail;
  const message = typeof detail === 'string' ? detail : detail?.message;
  return typeof message === 'string' && message ? `: ${message.slice(0, 300)}` : '';
};

export interface MintEphemeralKeyInput {
  voice: string;
  instructions: string;
  openingLine?: string;
}

export interface MintEphemeralKeyArgs extends MintEphemeralKeyInput {
  enableStateTool?: boolean;
  /** Defaults to ELEVENLABS_REALTIME_MODEL from the environment. */
  model?: (typeof VOICE_MODELS)[number];
}

export type RealtimeErrorCode = 'missing_api_key' | 'invalid_input' | 'upstream_failed';

/** Thrown by mintEphemeralKey. Routes map `code` to an HTTP status. */
export class RealtimeError extends Error {
  readonly code: RealtimeErrorCode;
  readonly status: number | undefined;

  constructor(code: RealtimeErrorCode, message: string, status?: number) {
    super(message);
    this.name = 'RealtimeError';
    this.code = code;
    this.status = status;
  }
}

export interface EphemeralKey {
  key: string;
  model: string;
}

/** Mints an upstream credential and returns an opaque, single-use ticket for the browser. */
export const mintEphemeralKey = async ({
  voice,
  instructions,
  openingLine,
  enableStateTool = true,
  model = env.ELEVENLABS_REALTIME_MODEL,
}: MintEphemeralKeyArgs): Promise<EphemeralKey> => {
  const apiKey = env.ELEVENLABS_API_KEY;

  if (!apiKey) {
    throw new RealtimeError('missing_api_key', 'ELEVENLABS_API_KEY is empty. Set it in packages/aguacate-server/.env.');
  }

  const voiceId = voiceIdFor(voice);
  if (!voiceId || !instructions.trim()) {
    throw new RealtimeError('invalid_input', 'A case voice and patient instructions are required to create a Realtime session');
  }

  const response = await fetch(CLIENT_SECRETS_URL, {
    method: 'POST',
    headers: {
      'xi-api-key': apiKey,
      'Content-Type': 'application/json',
    },
    signal: AbortSignal.timeout(10_000),
    body: JSON.stringify({
      expires_after: { anchor: 'created_at', seconds: 600 },
      session: {
        type: 'realtime',
        model,
        instructions,
        output_modalities: ['audio'],
        max_duration_seconds: 7200,
        ...(enableStateTool
          ? {
              tools: [
                {
                  type: 'function',
                  name: 'set_state',
                  description: 'Report the patient emotional state after a reply.',
                  parameters: {
                    type: 'object',
                    properties: {
                      anxiety: { type: 'number', minimum: 0, maximum: 10 },
                      trust: { type: 'number', minimum: 0, maximum: 10 },
                      frustration: { type: 'number', minimum: 0, maximum: 10 },
                      understanding: { type: 'number', minimum: 0, maximum: 10 },
                      mood: { type: 'string', enum: ['neutral', 'happy', 'tired', 'angry', 'worried', 'confused', 'curious'] },
                    },
                    required: ['anxiety', 'trust', 'frustration', 'understanding', 'mood'],
                    additionalProperties: false,
                  },
                },
                {
                  type: 'function',
                  name: 'leave_consultation',
                  description: 'Leave the room and end the consultation. Only after one warning, when the student keeps insulting you.',
                  parameters: {
                    type: 'object',
                    properties: {
                      reason: { type: 'string', description: 'What the student said or did, in a few words.' },
                    },
                    required: ['reason'],
                    additionalProperties: false,
                  },
                },
                {
                  type: 'function',
                  name: 'go_to_waiting_room',
                  description:
                    'Leave the room calmly and end the consultation. Call it right after your short goodbye, when the doctor has clearly told you to go now, for example to wait in the waiting room. Never call it for a plan for later.',
                  parameters: { type: 'object', properties: {}, additionalProperties: false },
                },
              ],
              tool_choice: 'auto',
            }
          : {}),
        audio: {
          input: {
            format: { type: 'audio/pcm', rate: 24000 },
            transcription: { language: 'en' },
            turn_detection: { type: 'semantic_vad', eagerness: 'medium', create_response: true, interrupt_response: true },
          },
          output: {
            format: { type: 'audio/pcm' },
            voice: voiceId,
          },
        },
      },
    }),
  });

  const result = (await response.json().catch(() => null)) as ClientSecretResponse | null;

  if (
    !response.ok ||
    typeof result?.value !== 'string' ||
    !result.value ||
    typeof result.expires_at !== 'number' ||
    !Number.isFinite(result.expires_at) ||
    result.expires_at * 1000 <= Date.now()
  ) {
    throw new RealtimeError(
      'upstream_failed',
      `ElevenLabs client secret request failed (${response.status})${upstreamMessage(result)}`,
      response.status,
    );
  }

  return { key: issueVoiceTicket(result.value, result.expires_at, openingLine), model };
};
