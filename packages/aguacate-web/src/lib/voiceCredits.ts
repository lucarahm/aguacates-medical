import { useEffect, useState } from 'react';
import { z } from 'zod';

import { getJson } from '@/app/api';

const HealthSchema = z.object({
  voice: z.object({ status: z.enum(['ok', 'low', 'empty', 'unknown']), resetsAt: z.string().nullish() }).optional(),
});

const POLL_MS = 60_000;

export interface VoiceCredits {
  /** True only when the server reports that the ElevenLabs credits are used up. An unknown status never blocks. */
  empty: boolean;
  resetsAt: string | null;
}

/** The voice credit status from `/api/health`, checked on mount and every minute. */
export const useVoiceCredits = (): VoiceCredits => {
  const [credits, setCredits] = useState<VoiceCredits>({ empty: false, resetsAt: null });
  useEffect(() => {
    let active = true;
    const check = () =>
      getJson('/health', HealthSchema)
        .then((health) => active && setCredits({ empty: health.voice?.status === 'empty', resetsAt: health.voice?.resetsAt ?? null }))
        .catch(() => undefined);
    void check();
    const id = window.setInterval(check, POLL_MS);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, []);
  return credits;
};
