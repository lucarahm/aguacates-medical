import { Hono } from 'hono';
import { z } from 'zod';

import { BLOCKS, VOICES } from '@aguacate/shared';

import { getDb } from '../db/instance';
import { listMasks, listPatientsForBlock } from '../patient/loader';
import { buildInstructions } from '../patient/prompt';
import { mintEphemeralKey, RealtimeError } from '../realtime';

export const VOICE_LAB_MODELS = ['gpt-realtime-2.1-mini', 'gpt-realtime-2.1'] as const;

const SampleRequestSchema = z.object({
  patientId: z.uuid(),
  maskId: z.uuid().optional(),
  voice: z.enum(VOICES),
  model: z.enum(VOICE_LAB_MODELS),
});

/**
 * Development tool to compare voices and models on a real patient prompt.
 * Mounted only outside production; it mints keys without a student or a stored session.
 */
export const voiceLabRoutes = new Hono()
  .get('/voice-lab/options', (c) => {
    const db = getDb();
    const masks = listMasks(db);
    const cases = BLOCKS.flatMap((block) => listPatientsForBlock(db, block)).map(({ patient, item, block }) => ({
      id: patient.id,
      name: item.demographics.name,
      title: item.title,
      block,
      voice: item.voice,
      openingLine: item.openingLine,
      maskIds: [patient.maskId, ...masks.filter((m) => m.id !== patient.maskId).map((m) => m.id)],
    }));
    return c.json({
      cases,
      masks: masks.map((m) => ({ id: m.id, name: m.name })),
      voices: VOICES,
      models: VOICE_LAB_MODELS,
    });
  })
  .post('/voice-lab/session', async (c) => {
    const parsed = SampleRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: 'invalid_input' }, 400);
    }
    const { patientId, maskId, voice, model } = parsed.data;
    const db = getDb();
    const pick = BLOCKS.flatMap((block) => listPatientsForBlock(db, block)).find((x) => x.patient.id === patientId);
    const item = pick?.item;
    const mask = listMasks(db).find((m) => m.id === maskId) ?? pick?.mask;
    if (!item || !mask) {
      return c.json({ error: 'not_found' }, 404);
    }
    try {
      const key = await mintEphemeralKey({
        voice,
        model,
        instructions: buildInstructions(item, mask),
        enableStateTool: false,
      });
      return c.json({ ephemeralKey: key.key, model: key.model, openingLine: item.openingLine });
    } catch (error) {
      const status = error instanceof RealtimeError && error.code === 'missing_api_key' ? 503 : 502;
      return c.json({ error: 'voice_unavailable', message: error instanceof Error ? error.message : 'minting failed' }, status);
    }
  });
