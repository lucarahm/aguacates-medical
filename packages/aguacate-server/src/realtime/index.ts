import { env } from '../env';

/** Team decision: every patient speaks at speed 1.0; other speeds sound unnatural. */
const VOICE_SPEED = 1;
const CLIENT_SECRETS_URL = 'https://api.openai.com/v1/realtime/client_secrets';

interface ClientSecretResponse {
  value?: string;
  expires_at?: number;
  error?: { message?: string };
}

export interface MintEphemeralKeyInput {
  voice: string;
  instructions: string;
}

export interface MintEphemeralKeyArgs extends MintEphemeralKeyInput {
  enableStateTool?: boolean;
  /** Defaults to REALTIME_MODEL from the environment. */
  model?: string;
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

/** Creates a short-lived Realtime credential without exposing the server API key. */
export const mintEphemeralKey = async ({
  voice,
  instructions,
  enableStateTool = true,
  model = env.REALTIME_MODEL,
}: MintEphemeralKeyArgs): Promise<EphemeralKey> => {
  const apiKey = env.OPENAI_API_KEY;

  if (!apiKey.trim()) {
    throw new RealtimeError('missing_api_key', 'OPENAI_API_KEY is empty. Set it in packages/aguacate-server/.env.');
  }

  if (!voice.trim() || !instructions.trim()) {
    throw new RealtimeError('invalid_input', 'Voice and instructions are required to create a Realtime session');
  }

  const response = await fetch(CLIENT_SECRETS_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      session: {
        type: 'realtime',
        model,
        instructions,
        reasoning: { effort: env.REALTIME_REASONING },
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
              ],
              tool_choice: 'auto',
            }
          : {}),
        audio: {
          input: {
            transcription: { model: 'gpt-4o-mini-transcribe' },
            turn_detection: { type: 'semantic_vad', eagerness: 'medium' },
          },
          output: {
            voice,
            speed: VOICE_SPEED,
          },
        },
      },
    }),
  });

  const result = (await response.json().catch(() => ({}))) as ClientSecretResponse;

  if (!response.ok || !result.value) {
    throw new RealtimeError(
      'upstream_failed',
      result.error?.message ?? `Realtime client secret request failed (${response.status})`,
      response.status,
    );
  }

  return { key: result.value, model };
};
