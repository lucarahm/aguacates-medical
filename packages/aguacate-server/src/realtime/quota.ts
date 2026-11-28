import { env } from '../env';

const SUBSCRIPTION_URL = 'https://api.elevenlabs.io/v1/user/subscription';
const CACHE_MS = 60_000;
/** Below this share of the limit the status is `low`. */
const LOW_SHARE = 0.05;

export interface VoiceQuota {
  status: 'ok' | 'low' | 'empty';
  /** Credits left in the current billing period. */
  remaining: number;
  limit: number;
  /** When the credits reset, as an ISO date, if ElevenLabs reports it. */
  resetsAt: string | null;
}

let cached: { at: number; quota: VoiceQuota | null } | null = null;
let pending: Promise<VoiceQuota | null> | null = null;

const SubscriptionShape = (value: unknown): value is { character_count: number; character_limit: number; next_character_count_reset_unix?: number } =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as Record<string, unknown>).character_count === 'number' &&
  typeof (value as Record<string, unknown>).character_limit === 'number';

/**
 * The ElevenLabs credits left on ELEVENLABS_API_KEY, cached for a minute.
 * Null when the key is missing, lacks the `user_read` permission, or ElevenLabs does not answer: callers then go on without the check.
 */
export const getVoiceQuota = (): Promise<VoiceQuota | null> => {
  if (cached && Date.now() - cached.at < CACHE_MS) {
    return Promise.resolve(cached.quota);
  }
  pending ??= fetchVoiceQuota().finally(() => {
    pending = null;
  });
  return pending;
};

const fetchVoiceQuota = async (): Promise<VoiceQuota | null> => {
  let quota: VoiceQuota | null = null;
  if (env.ELEVENLABS_API_KEY) {
    try {
      const response = await fetch(SUBSCRIPTION_URL, { headers: { 'xi-api-key': env.ELEVENLABS_API_KEY }, signal: AbortSignal.timeout(5_000) });
      const body: unknown = response.ok ? await response.json() : null;
      if (SubscriptionShape(body)) {
        const remaining = Math.max(0, body.character_limit - body.character_count);
        quota = {
          status: remaining <= 0 ? 'empty' : remaining < body.character_limit * LOW_SHARE ? 'low' : 'ok',
          remaining,
          limit: body.character_limit,
          resetsAt: body.next_character_count_reset_unix ? new Date(body.next_character_count_reset_unix * 1000).toISOString() : null,
        };
      } else if (!response.ok) {
        console.warn(`voice quota: ElevenLabs answered ${response.status}; the key may lack the user_read permission`);
      }
    } catch (error) {
      console.warn('voice quota: ElevenLabs did not answer', error instanceof Error ? error.message : error);
    }
  }
  cached = { at: Date.now(), quota };
  return quota;
};

/** The last known quota without waiting; starts a refresh when the cache is stale. For the health check, which must answer at once. */
export const peekVoiceQuota = (): VoiceQuota | null => {
  if (!cached || Date.now() - cached.at >= CACHE_MS) {
    void getVoiceQuota();
  }
  return cached?.quota ?? null;
};
