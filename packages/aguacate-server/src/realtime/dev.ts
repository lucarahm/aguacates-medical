import { Hono } from 'hono';

import { StartSessionResponseSchema } from '@aguacate/shared';

import { mintEphemeralKey } from './index';

/** Local-only smoke-test route. Mount this from the server entry point in development. */
export const realtimeDevRoutes = new Hono();

realtimeDevRoutes.post('/api/dev/realtime-session', async (c) => {
  if (process.env.NODE_ENV === 'production' || process.env.ENABLE_DEV_REALTIME_ROUTE !== 'true') {
    return c.json({ error: 'Realtime dev route is disabled' }, 404);
  }

  const voice = 'marin';
  const model = c.req.query('model') === 'gpt-realtime-2.1' ? 'gpt-realtime-2.1' : 'gpt-realtime-2.1-mini';
  const stateToolEnabled = c.req.query('set_state') !== 'off';
  const instructions = [
    'This is a fictional voice connection smoke test, not a graded clinical case.',
    'You are Alex, a cooperative standardized patient speaking natural, simple English.',
    'You have had a mild headache since this morning. You have no fever, weakness, vision changes, or other symptoms.',
    'Answer only what the student asks. Do not invent additional symptoms or medical history.',
    'Keep each answer to one or two short sentences.',
    ...(stateToolEnabled ? ['After answering, call set_state with a calm state and neutral mood.'] : []),
  ].join(' ');

  try {
    const ephemeral = await mintEphemeralKey({ voice, instructions, enableStateTool: stateToolEnabled, model });
    const response = StartSessionResponseSchema.parse({
      sessionId: crypto.randomUUID(),
      ephemeralKey: ephemeral.key,
      model: ephemeral.model,
      voice,
      instructions,
      startState: { anxiety: 2, trust: 5, frustration: 0, understanding: 5 },
      openingLine: "Hello, I'm Alex. I've had a headache since this morning.",
      timeLimitSec: 120,
      briefing: {
        station: 'WS2 voice connection test',
        task: 'Check the microphone, patient audio, transcription, and turn latency.',
      },
    });

    c.header('Cache-Control', 'no-store');
    return c.json(response);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not create Realtime session';
    return c.json({ error: message }, 502);
  }
});
