import { Hono } from 'hono';

import { StartSessionRequestSchema, StartSessionResponseSchema, VOICES, type Block, type CaseSnapshot, type Voice } from '@aguacate/shared';

import { getStudent, insertSession, type Db } from '../db';
import { getDb } from '../db/instance';
import { env } from '../env';
import { getVoiceQuota, mintEphemeralKey, type VoiceQuota } from '../realtime';
import { loadDiagnosesForCase } from './loader';
import { pickPatient } from './picker';
import { buildInstructions } from './prompt';

export { seedDatabase } from './seed';

// 2: the case snapshot carries the demographic of the session; demographicId and patientId are set.
const SCHEMA_VERSION = 2;
// TODO: remove stub
// Fixed until the request carries the practice time limit.
const TIME_LIMIT_SEC = 8 * 60;

const STATIONS: Record<Block, string> = {
  urology: 'Urology outpatient clinic',
  emergency: 'Emergency department',
};

export interface PatientDeps {
  db: Db;
  apiKey: string;
  mint: (input: { voice: Voice; instructions: string; openingLine: string }) => Promise<{ key: string; model: string }>;
  /** The credits left on the voice key. Without it, or when it returns null, the session starts unchecked. */
  quota?: () => Promise<VoiceQuota | null>;
}

// TODO: remove stub
// Keep the stored case voice choices independent of the provider's voice IDs.
const voiceFor = (item: CaseSnapshot): Voice =>
  item.voice && VOICES.includes(item.voice) ? item.voice : item.demographics.sex === 'female' ? 'manus_sister' : 'markus';

/** Builds the routes on top of injected dependencies, so tests can run without a voice provider. */
export const createPatientRoutes = (resolve: () => PatientDeps) =>
  new Hono().post('/sessions', async (c) => {
    const deps = resolve();
    const parsed = StartSessionRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: 'invalid request', issues: parsed.error.issues.slice(0, 5) }, 400);
    }
    const request = parsed.data;
    if (!getStudent(deps.db, request.studentId)) {
      return c.json({ error: 'student not found' }, 404);
    }
    const pick = pickPatient(deps.db, request.block, request.code);
    if (!pick) {
      return request.code ? c.json({ error: 'no patient with this code' }, 404) : c.json({ error: 'no case available for this block' }, 404);
    }
    const { item, mask, patient, block } = pick;
    const voice = voiceFor(item);
    const instructions = buildInstructions(item, mask);

    if (!deps.apiKey) {
      return c.json({ error: 'voice_unavailable', message: 'ELEVENLABS_API_KEY is not configured on the server' }, 503);
    }
    const quota = await deps.quota?.();
    if (quota?.status === 'empty') {
      const reset = quota.resetsAt ? ` They reset on ${quota.resetsAt.slice(0, 10)}.` : '';
      return c.json({ error: 'voice_unavailable', message: `The ElevenLabs credits are used up.${reset}` }, 503);
    }
    let key: { key: string; model: string };
    try {
      key = await deps.mint({ voice, instructions, openingLine: item.openingLine });
    } catch (error) {
      return c.json({ error: 'voice_unavailable', message: error instanceof Error ? error.message : 'minting the ephemeral key failed' }, 503);
    }

    const session = insertSession(deps.db, {
      id: crypto.randomUUID(),
      studentId: request.studentId,
      caseId: item.id,
      maskId: mask.id,
      demographicId: patient.demographicId,
      patientId: patient.id,
      viaCode: request.code !== undefined,
      block,
      level: request.level,
      mode: request.mode,
      status: 'started',
      startedAt: new Date().toISOString(),
      schemaVersion: SCHEMA_VERSION,
      caseSnapshot: item,
      maskSnapshot: mask,
      diagnosisSnapshot: loadDiagnosesForCase(deps.db, item),
      instructions,
      transcript: [],
      stateLog: [],
    });

    const { name, age } = item.demographics;
    const response = StartSessionResponseSchema.parse({
      sessionId: session.id,
      block,
      ephemeralKey: key.key,
      model: key.model,
      voice,
      sex: item.demographics.sex,
      // TODO: remove stub
      // The relay keeps the case prompt server-side. Drop this empty field in a future contract revision.
      instructions: '',
      startState: mask.startState,
      openingLine: item.openingLine,
      timeLimitSec: TIME_LIMIT_SEC,
      // TODO: remove stub
      briefing: {
        station: STATIONS[block],
        task: `${name}, ${age}, has come to see you. Take a focused history. Then give your working diagnosis, your differential diagnoses and the next steps.`,
      },
    });
    return c.json(response, 200);
  });

export const patientRoutes = createPatientRoutes(() => ({
  db: getDb(),
  apiKey: env.ELEVENLABS_API_KEY,
  mint: mintEphemeralKey,
  quota: getVoiceQuota,
}));
