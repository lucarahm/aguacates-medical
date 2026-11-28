import { Hono } from 'hono';
import { z } from 'zod';

import { BLOCKS, VOICES } from '@aguacate/shared';

import { getDb } from '../db/instance';
import { listCasesForBlock, listMasks } from '../patient/loader';
import { buildInstructions } from '../patient/prompt';
import { mintEphemeralKey, RealtimeError } from '../realtime';

export const VOICE_LAB_MODELS = ['gpt-realtime-2.1-mini', 'gpt-realtime-2.1'] as const;

const SampleRequestSchema = z.object({
  caseId: z.uuid(),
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
    const cases = BLOCKS.flatMap((block) => listCasesForBlock(db, block).map((item) => ({ item, block }))).map(({ item, block }) => ({
      id: item.id,
      name: item.demographics.name,
      title: item.title,
      block,
      voice: item.voice,
      openingLine: item.openingLine,
      maskIds: masks.filter((m) => !item.excludedMaskIds.includes(m.id)).map((m) => m.id),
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
    const { caseId, maskId, voice, model } = parsed.data;
    const db = getDb();
    const masks = listMasks(db);
    const item = BLOCKS.flatMap((block) => listCasesForBlock(db, block)).find((x) => x.id === caseId);
    const mask = masks.find((m) => m.id === maskId) ?? masks.find((m) => item && !item.excludedMaskIds.includes(m.id));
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
